import "server-only";

import { createHash } from "node:crypto";

import { cookies } from "next/headers";

const VISITOR_COOKIE = "pt_vid";
const VISITOR_COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // 1 year

function hashVisitor(id: string) {
  // Salted with AUTH_SECRET so stored hashes can't be matched to cookies elsewhere
  return createHash("sha256")
    .update(`${process.env.AUTH_SECRET ?? ""}:${id}`)
    .digest("hex");
}

/** Hash of the visitor's anonymous ID, or null if they don't have one yet */
export async function getVisitorHash() {
  const id = (await cookies()).get(VISITOR_COOKIE)?.value;
  return id ? hashVisitor(id) : null;
}

type VisitorOptions = {
  /** Restart the cookie's lifetime even if it already exists */
  renew?: boolean;
};

/**
 * Like getVisitorHash, but creates the cookie if needed (server actions and
 * route handlers only). Setting a cookie in a server action re-renders the
 * page, so an existing one is left alone unless `renew` is set.
 */
export async function getOrCreateVisitorHash({
  renew = false,
}: VisitorOptions = {}) {
  const store = await cookies();
  const existingId = store.get(VISITOR_COOKIE)?.value;
  const id = existingId || crypto.randomUUID();
  if (!existingId || renew) {
    store.set(VISITOR_COOKIE, id, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: VISITOR_COOKIE_MAX_AGE,
      path: "/",
    });
  }
  return hashVisitor(id);
}
