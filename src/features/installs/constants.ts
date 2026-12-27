import type { InstallPlatform } from "@/db/schema";

export const ACTIVE_DAYS = 30;

export const PLATFORM_LABELS: Record<InstallPlatform, string> = {
  android: "Android",
  ios: "iPhone / iPad",
  desktop: "Համակարգիչ",
};
