import "server-only";

import { count, gte, sql } from "drizzle-orm";

import { db } from "@/db";
import { installs, type InstallPlatform } from "@/db/schema";

import { ACTIVE_DAYS } from "../constants";
import type { InstallStats } from "../types";

export async function recordAppOpen(
  visitorHash: string,
  platform: InstallPlatform,
) {
  await db
    .insert(installs)
    .values({ visitorHash, platform })
    .onConflictDoUpdate({
      target: installs.visitorHash,
      set: { lastOpenedAt: new Date() },
    });
}

export async function getInstallStats(): Promise<InstallStats> {
  const activeSince = new Date(Date.now() - ACTIVE_DAYS * 24 * 60 * 60 * 1000);
  const rows = await db
    .select({
      platform: installs.platform,
      total: count(),
      active:
        sql<number>`sum(${gte(installs.lastOpenedAt, activeSince)})`.mapWith(
          Number,
        ),
    })
    .from(installs)
    .groupBy(installs.platform);

  const stats: InstallStats = {
    total: 0,
    active: 0,
    byPlatform: { android: 0, ios: 0, desktop: 0 },
  };
  for (const row of rows) {
    stats.total += row.total;
    stats.active += row.active;
    stats.byPlatform[row.platform] = row.total;
  }
  return stats;
}
