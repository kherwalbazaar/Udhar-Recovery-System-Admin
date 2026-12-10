import { isSupabaseConfigured, supabase } from "./supabase";

/**
 * Admin session for the shop dashboard.
 *
 * Credentials are stored in Supabase `public.admin_users` (default:
 * `admin@kherwalbazaar.com` / `54557735`) and verified via the
 * `verify_admin_login` RPC, with an offline fallback to the default admin
 * credentials when the database is unreachable or not yet migrated.
 */

const SESSION_KEY = "udhar_admin_session_v1";
const REMEMBER_KEY = "udhar_admin_remember_v1";
const SESSION_DAYS = 30;

export const ADMIN_EMAIL = (
  process.env.NEXT_PUBLIC_ADMIN_EMAIL ?? "admin@kherwalbazaar.com"
)
  .trim()
  .toLowerCase();

export const ADMIN_PASSWORD =
  process.env.NEXT_PUBLIC_ADMIN_PASSWORD ?? "54557735";

export type AdminSession = {
  email: string;
  role?: string;
  source?: "supabase" | "local";
  token: string;
  loginAt: number;
  expiresAt: number | null;
  remember: boolean;
};

export type RememberedCredentials = {
  identifier: string;
  password: string;
};

export type SignInResult = { ok: true } | { ok: false; error: string };

function hash(value: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    h1 = Math.imul(h1 ^ code, 16777619) >>> 0;
    h2 = Math.imul(h2 + code, 2654435761) >>> 0;
  }
  return `${h1.toString(36)}${h2.toString(36)}`;
}

export function computeAdminSessionToken(
  email = ADMIN_EMAIL,
  source: "supabase" | "local" = "local"
): string {
  if (source === "supabase") {
    return hash(`udhar-admin-db::${email.trim().toLowerCase()}::v1`);
  }
  return hash(`udhar-admin::${ADMIN_EMAIL}::${ADMIN_PASSWORD}::v1`);
}

function sessionToken(email = ADMIN_EMAIL, source: "supabase" | "local" = "local"): string {
  return computeAdminSessionToken(email, source);
}

export function getAdminAuthHeaders(): Record<string, string> {
  const session = readSession();
  if (!session) return {};
  return {
    "x-admin-auth": "1",
    "x-admin-email": session.email,
    "x-admin-source": session.source || "local",
    "x-admin-token": session.token,
  };
}

function localStore(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function sessionStore(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function readKey(store: Storage | null, key: string): string | null {
  try {
    return store?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function writeKey(store: Storage | null, key: string, value: string) {
  try {
    store?.setItem(key, value);
  } catch {
    /* storage full or blocked: the session simply won't persist */
  }
}

function removeKey(store: Storage | null, key: string) {
  try {
    store?.removeItem(key);
  } catch {
    /* ignore */
  }
}

/** Removes the session from both storages, keeping remembered credentials. */
export function clearSession() {
  removeKey(localStore(), SESSION_KEY);
  removeKey(sessionStore(), SESSION_KEY);
}

function parseSession(raw: string | null): AdminSession | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as AdminSession;
    if (!parsed || typeof parsed !== "object") return null;
    const expectedToken = sessionToken(
      parsed.email || ADMIN_EMAIL,
      parsed.source === "supabase" ? "supabase" : "local"
    );
    if (parsed.token !== expectedToken) return null;
    if (parsed.expiresAt !== null && parsed.expiresAt <= Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

/** Returns the signed-in admin, or null when this device has no valid session. */
export function readSession(): AdminSession | null {
  const remembered = parseSession(readKey(localStore(), SESSION_KEY));
  if (remembered) return remembered;

  const current = parseSession(readKey(sessionStore(), SESSION_KEY));
  if (current) return current;

  clearSession();
  return null;
}

export function isSignedIn(): boolean {
  return readSession() !== null;
}

function normalizeIdentifier(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, "");
}

function identifierMatches(value: string): boolean {
  const identifier = normalizeIdentifier(value);
  if (!identifier) return false;

  const email = normalizeIdentifier(ADMIN_EMAIL);
  const localPart = email.split("@")[0];

  return identifier === email || identifier === localPart;
}

function persistSession(params: {
  email: string;
  role?: string;
  source: "supabase" | "local";
  identifier: string;
  password: string;
  remember: boolean;
}) {
  const { email, role = "admin", source, identifier, password, remember } = params;
  const loginAt = Date.now();
  const session: AdminSession = {
    email,
    role,
    source,
    token: sessionToken(email, source),
    loginAt,
    expiresAt: remember ? loginAt + SESSION_DAYS * 24 * 60 * 60 * 1000 : null,
    remember,
  };

  clearSession();
  writeKey(
    remember ? localStore() : sessionStore(),
    SESSION_KEY,
    JSON.stringify(session)
  );

  if (remember) {
    const credentials: RememberedCredentials = {
      identifier: identifier.trim(),
      password: password.trim(),
    };
    writeKey(localStore(), REMEMBER_KEY, JSON.stringify(credentials));
  } else {
    removeKey(localStore(), REMEMBER_KEY);
  }
}

export function signIn(
  identifier: string,
  password: string,
  remember: boolean
): SignInResult {
  const validPassword = password.trim() === ADMIN_PASSWORD;

  if (!identifierMatches(identifier) || !validPassword) {
    return {
      ok: false,
      error: "Wrong username or password. Please check and try again.",
    };
  }

  persistSession({
    email: ADMIN_EMAIL,
    role: "admin",
    source: "local",
    identifier,
    password,
    remember,
  });

  return { ok: true };
}

/** Verifies admin login against Supabase `public.admin_users`, with local fallback if offline. */
export async function signInWithDatabase(
  identifier: string,
  password: string,
  remember: boolean
): Promise<SignInResult> {
  const cleanIdentifier = identifier.trim();
  const cleanPassword = password.trim();
  if (!cleanIdentifier || !cleanPassword) {
    return {
      ok: false,
      error: "Please enter both username/email and password.",
    };
  }

  if (supabase && isSupabaseConfigured) {
    try {
      const { data, error } = await supabase.rpc("verify_admin_login", {
        p_identifier: cleanIdentifier,
        p_password: cleanPassword,
      });

      if (!error && Array.isArray(data) && data.length > 0) {
        const row = data[0] as {
          ok?: boolean;
          email?: string;
          role?: string;
        };
        if (row.ok && row.email) {
          persistSession({
            email: String(row.email).toLowerCase(),
            role: row.role ? String(row.role) : "admin",
            source: "supabase",
            identifier: cleanIdentifier,
            password: cleanPassword,
            remember,
          });
          return { ok: true };
        }
        return {
          ok: false,
          error: "Wrong username or password. Please check and try again.",
        };
      }
      if (!error && Array.isArray(data) && data.length === 0) {
        return {
          ok: false,
          error: "Wrong username or password. Please check and try again.",
        };
      }
    } catch {
      // Fall back to default local credentials when offline or before RPC is deployed
    }
  }

  return signIn(cleanIdentifier, cleanPassword, remember);
}

/** Updates the admin password in Supabase `public.admin_users`. */
export async function changeAdminPasswordInDatabase(params: {
  email: string;
  currentPassword: string;
  newPassword: string;
}): Promise<SignInResult> {
  if (!supabase || !isSupabaseConfigured) {
    return { ok: false, error: "Supabase is not configured." };
  }
  const { data, error } = await supabase.rpc("change_admin_password", {
    p_email: params.email.trim(),
    p_current_password: params.currentPassword.trim(),
    p_new_password: params.newPassword.trim(),
  });
  if (error) {
    return {
      ok: false,
      error: error.message || "Could not update password in database.",
    };
  }
  if (data !== true) {
    return {
      ok: false,
      error: "Current password is incorrect or new password is under 6 characters.",
    };
  }
  const remembered = readRememberedCredentials();
  if (remembered) {
    writeKey(
      localStore(),
      REMEMBER_KEY,
      JSON.stringify({
        identifier: remembered.identifier,
        password: params.newPassword.trim(),
      })
    );
  }
  return { ok: true };
}

/** Signs out on this device. Remembered credentials stay so login is one tap. */
export function signOut() {
  clearSession();
}

export function readRememberedCredentials(): RememberedCredentials | null {
  const raw = readKey(localStore(), REMEMBER_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as RememberedCredentials;
    if (!parsed?.identifier || !parsed?.password) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function forgetRememberedCredentials() {
  removeKey(localStore(), REMEMBER_KEY);
}

/** Only allow same-origin paths as a post-login destination. */
export function safeNextPath(value: string | null | undefined): string {
  if (!value) return "/";
  if (!value.startsWith("/") || value.startsWith("//")) return "/";
  if (value.startsWith("/login")) return "/";
  return value;
}
