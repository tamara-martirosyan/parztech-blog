import { routes } from "@/lib/routes";

const OFFERED_KEY = "pt_push_offered";

/** True only once per device, and never if the reader already chose */
export function claimFirstOffer() {
  if (Notification.permission !== "default") return false;
  if (localStorage.getItem(OFFERED_KEY)) return false;
  localStorage.setItem(OFFERED_KEY, "1");
  return true;
}

async function callPushApi(method: "POST" | "DELETE", body: unknown) {
  const res = await fetch(routes.pushApi, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Push request failed: ${res.status}`);
}

export async function getSubscription() {
  const registration = await navigator.serviceWorker.ready;
  return registration.pushManager.getSubscription();
}

export async function subscribe(publicKey: string) {
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: publicKey,
  });
  try {
    await callPushApi("POST", subscription);
  } catch (error) {
    // Otherwise the bell would look on while the server knows nothing
    await subscription.unsubscribe();
    throw error;
  }
}

export async function unsubscribe() {
  const subscription = await getSubscription();
  if (!subscription) return;
  await subscription.unsubscribe();
  // The device is already off; the server also drops dead addresses itself
  await callPushApi("DELETE", { endpoint: subscription.endpoint }).catch(
    (error) => console.error("Push unsubscribe report failed", error),
  );
}
