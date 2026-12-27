import { eq } from "drizzle-orm";

import { db } from "@/db";
import { pushSubscriptions } from "@/db/schema";
import {
  subscriptionInput,
  unsubscribeInput,
} from "@/features/push/lib/subscription";

/** Called by PushToggle when a reader turns notifications on */
export async function POST(req: Request) {
  const parsed = subscriptionInput.safeParse(
    await req.json().catch(() => null),
  );
  if (!parsed.success) return new Response(null, { status: 400 });

  const { endpoint, keys } = parsed.data;
  await db
    .insert(pushSubscriptions)
    .values({ endpoint, ...keys })
    .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: keys });
  return new Response(null, { status: 204 });
}

/** Called by PushToggle when a reader turns notifications off */
export async function DELETE(req: Request) {
  const parsed = unsubscribeInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });

  await db
    .delete(pushSubscriptions)
    .where(eq(pushSubscriptions.endpoint, parsed.data.endpoint));
  return new Response(null, { status: 204 });
}
