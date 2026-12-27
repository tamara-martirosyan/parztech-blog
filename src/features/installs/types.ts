import type { InstallPlatform } from "@/db/schema";

export type InstallStats = {
  total: number;
  /** Opened the app within the last ACTIVE_DAYS days */
  active: number;
  byPlatform: Record<InstallPlatform, number>;
};
