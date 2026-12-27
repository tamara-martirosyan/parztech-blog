/** Whether the page runs as an app added to the home screen (browser only) */
export function isInstalledApp() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    // Older iOS versions only expose this non-standard flag
    ("standalone" in navigator && navigator.standalone === true)
  );
}
