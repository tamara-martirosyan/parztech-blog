import { z } from "zod";

import { installPlatforms } from "@/db/schema";
import { recordAppOpen } from "@/features/installs/lib/queries";
import { getOrCreateVisitorHash } from "@/lib/visitor";

const input = z.object({ platform: z.enum(installPlatforms) });

/** Called by InstallTracker when the site is opened as an installed app */
export async function POST(req: Request) {
  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });

  // Renewed so a regular reader isn't counted again when the cookie expires
  const visitorHash = await getOrCreateVisitorHash({ renew: true });
  await recordAppOpen(visitorHash, parsed.data.platform);
  return new Response(null, { status: 204 });
}
