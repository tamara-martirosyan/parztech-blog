import { createHash, timingSafeEqual } from "node:crypto";

import { NextResponse, type NextRequest } from "next/server";

import { routes } from "@/lib/routes";

const GATE_COOKIE = "pt_gate";
const GATE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // 1 year
const KEY_PARAM = "key";

function sha256(value: string) {
  return createHash("sha256").update(value).digest();
}

/** timingSafeEqual needs equal lengths, which hashing guarantees */
function safeEqual(a: string, b: string) {
  return timingSafeEqual(sha256(a), sha256(b));
}

/**
 * Hides /admin behind a normal 404 until the browser has opened
 * /admin/login/?key=<ADMIN_ACCESS_KEY> once. This only keeps the pages out of
 * sight; requireAdmin() is what protects them. Off when the key is not set.
 */
export function adminGate(request: NextRequest) {
  const accessKey = process.env.ADMIN_ACCESS_KEY;
  if (!accessKey) return NextResponse.next();

  // Changing the key changes this value, which locks every browser out again
  const unlockToken = sha256(`admin-gate:${accessKey}`).toString("hex");

  const key = request.nextUrl.searchParams.get(KEY_PARAM);
  if (key && safeEqual(key, accessKey)) {
    // Redirect so the key doesn't stay in the address bar
    const response = NextResponse.redirect(
      new URL(routes.adminLogin, request.url),
    );
    response.cookies.set(GATE_COOKIE, unlockToken, {
      httpOnly: true,
      // Lax, so the cookie is still sent when GitHub redirects back
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: GATE_COOKIE_MAX_AGE,
      path: "/admin",
    });
    return response;
  }

  const cookie = request.cookies.get(GATE_COOKIE)?.value;
  if (cookie && safeEqual(cookie, unlockToken)) return NextResponse.next();

  // No such route, so Next.js answers with the site's regular 404 page
  return NextResponse.rewrite(new URL("/page-not-found/", request.url));
}
