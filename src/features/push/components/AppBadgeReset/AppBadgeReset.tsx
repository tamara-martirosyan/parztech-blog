"use client";

import { useEffect } from "react";

/** Clears the new-article number on the app icon when the reader comes back */
export default function AppBadgeReset() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    function reset() {
      if (document.visibilityState !== "visible") return;
      navigator.serviceWorker.ready
        .then(({ active }) => active?.postMessage({ type: "site-opened" }))
        .catch((error) => console.error("App badge reset failed", error));
    }

    reset();
    // An installed app usually resumes from the background without reloading
    document.addEventListener("visibilitychange", reset);
    return () => document.removeEventListener("visibilitychange", reset);
  }, []);

  return null;
}
