import { NextRequest, NextResponse } from "next/server";
import { ADMIN_EMAIL, computeAdminSessionToken } from "@/lib/auth";

const ALLOWED_ADMIN_EMAILS = new Set(
  [
    ADMIN_EMAIL,
    "admin@kherwalbazaar.com",
    "admin@kherwalbazaar.in",
    "balakramtudu1993@gmail.com",
    process.env.NEXT_PUBLIC_ADMIN_EMAIL || "",
  ]
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
);

export function requireAdminApiAuth(req: NextRequest):
  | { ok: true; adminEmail: string }
  | { ok: false; response: NextResponse } {
  const authed = req.headers.get("x-admin-auth") === "1";
  const email = (req.headers.get("x-admin-email") || "").trim().toLowerCase();
  const token = (req.headers.get("x-admin-token") || "").trim();

  if (!authed || !email || !token) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Unauthorized: Admin authentication required." },
        { status: 401 }
      ),
    };
  }

  const expectedSupabase = computeAdminSessionToken(email, "supabase");
  const expectedLocal = computeAdminSessionToken(email, "local");
  const tokenMatches = token === expectedSupabase || token === expectedLocal;

  if (!tokenMatches || (token === expectedLocal && !ALLOWED_ADMIN_EMAILS.has(email))) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Unauthorized: Invalid admin session token." },
        { status: 401 }
      ),
    };
  }

  return { ok: true, adminEmail: email };
}
