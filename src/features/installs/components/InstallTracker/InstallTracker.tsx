"use client";

import { useEffect } from "react";

import type { InstallPlatform } from "@/db/schema";
import { routes } from "@/lib/routes";

const LAST_REPORT_KEY = "pt_app_open";

function isInstalledApp() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    // Older iOS versions only expose this non-standard flag
    ("standalone" in navigator && navigator.standalone === true)
  );
}

function getPlatform(): InstallPlatform {
  const { userAgent, maxTouchPoints } = navigator;
  if (/android/i.test(userAgent)) return "android";
  if (/iphone|ipad|ipod/i.test(userAgent)) return "ios";
  // iPads identify as Macs, but no Mac has a touchscreen
  if (/macintosh/i.test(userAgent) && maxTouchPoints > 1) return "ios";
  return "desktop";
}

async function sendAppOpen() {
  const res = await fetch(routes.installsApi, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ platform: getPlatform() }),
    keepalive: true,
  });
  if (!res.ok) throw new Error(`Installs request failed: ${res.status}`);
}

/** Reports that the installed app was opened, at most once a day per device */
async function reportAppOpen() {
  const today = new Date().toISOString().slice(0, 10);
  if (localStorage.getItem(LAST_REPORT_KEY) === today) return;

  // Set before the request so a second page load can't report twice
  localStorage.setItem(LAST_REPORT_KEY, today);
  try {
    await sendAppOpen();
  } catch (error) {
    // Lets the next page load try again
    localStorage.removeItem(LAST_REPORT_KEY);
    throw error;
  }
}

/** Counts app installs, since browsers don't report them on every platform */
export default function InstallTracker() {
  useEffect(() => {
    if (!isInstalledApp()) return;
    // Only statistics, so a failure is only worth a log
    reportAppOpen().catch((error) =>
      console.error("App open report failed", error),
    );
  }, []);

  return null;
}
