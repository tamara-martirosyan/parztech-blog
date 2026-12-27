import "server-only";

import { inArray } from "drizzle-orm";
import { sendNotification, WebPushError } from "web-push";

import { db } from "@/db";
import { pushSubscriptions } from "@/db/schema";
import { routes } from "@/lib/routes";
import { productionUrl } from "@/lib/site-url";

import { vapidKeys } from "./vapid";

const REQUEST_TIMEOUT_MS = 8000;
const BATCH_SIZE = 50;

/** Statuses meaning the reader unsubscribed or removed the app */
const GONE_STATUSES = [404, 410];

/** Notifies every subscribed device about a new article */
export async function notifySubscribers(post: {
  slug: string;
  title: string;
  description: string;
}) {
  if (!vapidKeys) return;
  if (process.env.NODE_ENV === "development") {
    console.info(`[push] Skipped in development: ${post.slug}`);
    return;
  }

  const payload = JSON.stringify({
    title: post.title,
    // Push messages are limited to about 4 KB
    body: post.description.slice(0, 300),
    url: routes.post(post.slug),
  });
  const options = {
    vapidDetails: { subject: productionUrl, ...vapidKeys },
    timeout: REQUEST_TIMEOUT_MS,
  };

  const goneEndpoints: string[] = [];
  const subscriptions = await db.select().from(pushSubscriptions);
  for (let i = 0; i < subscriptions.length; i += BATCH_SIZE) {
    const batch = subscriptions.slice(i, i + BATCH_SIZE);
    const results = await Promise.allSettled(
      batch.map(({ endpoint, p256dh, auth }) =>
        sendNotification(
          { endpoint, keys: { p256dh, auth } },
          payload,
          options,
        ),
      ),
    );

    results.forEach((result, index) => {
      if (result.status === "fulfilled") return;
      const error: unknown = result.reason;
      if (
        error instanceof WebPushError &&
        GONE_STATUSES.includes(error.statusCode)
      ) {
        goneEndpoints.push(batch[index].endpoint);
      } else {
        console.error("Push notification failed", error);
      }
    });
  }

  // Only after every batch, so a database error can't stop the sending
  if (goneEndpoints.length > 0) {
    await db
      .delete(pushSubscriptions)
      .where(inArray(pushSubscriptions.endpoint, goneEndpoints));
  }
}
