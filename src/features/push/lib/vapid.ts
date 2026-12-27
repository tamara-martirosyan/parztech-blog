import "server-only";

function resolveVapidKeys() {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  return publicKey && privateKey ? { publicKey, privateKey } : null;
}

/** Identifies the site to push services; null hides the whole feature */
export const vapidKeys = resolveVapidKeys();
