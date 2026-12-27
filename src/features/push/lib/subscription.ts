import { z } from "zod";

// The server sends requests to these addresses, so only real push services
// are accepted: Chrome, Firefox, Safari and Edge
const PUSH_SERVICE_HOSTS =
  /^(fcm\.googleapis\.com|([a-z0-9-]+\.)+(push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com))$/;

function isPushServiceUrl(value: string) {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return (
    url.protocol === "https:" &&
    url.port === "" &&
    PUSH_SERVICE_HOSTS.test(url.hostname)
  );
}

const endpoint = z.string().max(2048).refine(isPushServiceUrl);

/** Base64url text that decodes to exactly this many bytes */
const keyOfLength = (bytes: number) =>
  z
    .string()
    .max(128)
    .regex(/^[\w-]+$/)
    .refine((value) => Buffer.from(value, "base64url").length === bytes);

/** What PushSubscription.toJSON() returns in the browser */
export const subscriptionInput = z.object({
  endpoint,
  keys: z.object({ p256dh: keyOfLength(65), auth: keyOfLength(16) }),
});

export const unsubscribeInput = z.object({ endpoint });
