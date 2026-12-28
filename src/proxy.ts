import type { NextRequest } from "next/server";

import { adminGate } from "@/features/auth/admin-gate";

export function proxy(request: NextRequest) {
  return adminGate(request);
}

export const config = { matcher: "/admin/:path*" };
