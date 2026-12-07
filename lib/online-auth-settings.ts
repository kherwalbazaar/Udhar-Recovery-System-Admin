import { supabase, describeSupabaseError, isSupabaseConfigured } from "@/lib/supabase";
import {
  DEFAULT_CUSTOMER_AUTH_SETTINGS,
  type CustomerAuthSettings,
} from "@/lib/online-types";

export type CustomerAuthStorageSource =
  | "online_auth_settings"
  | "shop_settings_fallback"
  | "default";

const FALLBACK_ROW_ID = "online_auth";

function isMissingTableError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = "code" in error ? String((error as { code?: unknown }).code || "") : "";
  const message =
    "message" in error ? String((error as { message?: unknown }).message || "") : "";
  const lower = message.toLowerCase();
  return (
    code === "PGRST205" ||
    code === "42P01" ||
    message.includes("Could not find the table") ||
    lower.includes("does not exist")
  );
}

function normalizeAuthSettingsRow(row: {
  phone_otp_enabled?: unknown;
  google_signin_enabled?: unknown;
  updated_at?: unknown;
}): CustomerAuthSettings {
  return {
    phoneOtpEnabled:
      typeof row.phone_otp_enabled === "boolean"
        ? row.phone_otp_enabled
        : DEFAULT_CUSTOMER_AUTH_SETTINGS.phoneOtpEnabled,
    googleSignInEnabled:
      typeof row.google_signin_enabled === "boolean"
        ? row.google_signin_enabled
        : DEFAULT_CUSTOMER_AUTH_SETTINGS.googleSignInEnabled,
    updatedAt: row.updated_at
      ? String(row.updated_at)
      : DEFAULT_CUSTOMER_AUTH_SETTINGS.updatedAt,
  };
}

function normalizeFallbackShopPayload(shop: unknown): CustomerAuthSettings {
  if (!shop || typeof shop !== "object") return DEFAULT_CUSTOMER_AUTH_SETTINGS;
  const record = shop as Record<string, unknown>;
  return {
    phoneOtpEnabled:
      typeof record.phoneOtpEnabled === "boolean"
        ? record.phoneOtpEnabled
        : DEFAULT_CUSTOMER_AUTH_SETTINGS.phoneOtpEnabled,
    googleSignInEnabled:
      typeof record.googleSignInEnabled === "boolean"
        ? record.googleSignInEnabled
        : DEFAULT_CUSTOMER_AUTH_SETTINGS.googleSignInEnabled,
    updatedAt: record.updatedAt
      ? String(record.updatedAt)
      : DEFAULT_CUSTOMER_AUTH_SETTINGS.updatedAt,
  };
}

export async function fetchCustomerAuthSettings(): Promise<{
  settings: CustomerAuthSettings;
  source: CustomerAuthStorageSource;
}> {
  if (!supabase || !isSupabaseConfigured) {
    throw new Error(describeSupabaseError(null));
  }

  const { data, error } = await supabase
    .from("online_auth_settings")
    .select("id, phone_otp_enabled, google_signin_enabled, updated_at")
    .eq("id", "default")
    .maybeSingle();

  if (!error) {
    if (!data) {
      return {
        settings: DEFAULT_CUSTOMER_AUTH_SETTINGS,
        source: "online_auth_settings",
      };
    }
    return {
      settings: normalizeAuthSettingsRow(data),
      source: "online_auth_settings",
    };
  }

  if (!isMissingTableError(error)) {
    throw new Error(describeSupabaseError(error, "Failed to load customer login settings"));
  }

  // Fallback to existing shared shop_settings row if online_auth_settings migration hasn't been run yet
  const { data: fbData, error: fbError } = await supabase
    .from("shop_settings")
    .select("id, shop, updated_at")
    .eq("id", FALLBACK_ROW_ID)
    .maybeSingle();

  if (fbError) {
    throw new Error(describeSupabaseError(fbError, "Failed to load customer login settings"));
  }

  return {
    settings: fbData ? normalizeFallbackShopPayload(fbData.shop) : DEFAULT_CUSTOMER_AUTH_SETTINGS,
    source: "shop_settings_fallback",
  };
}

export async function saveCustomerAuthSettings(input: {
  phoneOtpEnabled: boolean;
  googleSignInEnabled: boolean;
}): Promise<{
  settings: CustomerAuthSettings;
  source: CustomerAuthStorageSource;
}> {
  if (!supabase || !isSupabaseConfigured) {
    throw new Error(describeSupabaseError(null));
  }

  const nowIso = new Date().toISOString();
  const nextSettings: CustomerAuthSettings = {
    phoneOtpEnabled: Boolean(input.phoneOtpEnabled),
    googleSignInEnabled: Boolean(input.googleSignInEnabled),
    updatedAt: nowIso,
  };

  const { data, error } = await supabase
    .from("online_auth_settings")
    .upsert(
      {
        id: "default",
        phone_otp_enabled: nextSettings.phoneOtpEnabled,
        google_signin_enabled: nextSettings.googleSignInEnabled,
        updated_at: nowIso,
      },
      { onConflict: "id" }
    )
    .select("id, phone_otp_enabled, google_signin_enabled, updated_at")
    .maybeSingle();

  if (!error) {
    return {
      settings: data ? normalizeAuthSettingsRow(data) : nextSettings,
      source: "online_auth_settings",
    };
  }

  if (!isMissingTableError(error)) {
    throw new Error(describeSupabaseError(error, "Failed to save customer login settings"));
  }

  const { error: fbError } = await supabase.from("shop_settings").upsert(
    {
      id: FALLBACK_ROW_ID,
      shop: nextSettings,
      billing: {},
      reminders: {},
      updated_at: Date.now(),
    },
    { onConflict: "id" }
  );

  if (fbError) {
    throw new Error(describeSupabaseError(fbError, "Failed to save customer login settings"));
  }

  return {
    settings: nextSettings,
    source: "shop_settings_fallback",
  };
}

export function subscribeCustomerAuthSettingsRealtime(
  onChange: (settings: CustomerAuthSettings, source: CustomerAuthStorageSource) => void
): () => void {
  if (!supabase || !isSupabaseConfigured) return () => {};

  const channel = supabase
    .channel("admin-online-auth-settings-realtime")
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "online_auth_settings",
        filter: "id=eq.default",
      },
      (payload) => {
        if (payload.eventType === "DELETE") {
          onChange(DEFAULT_CUSTOMER_AUTH_SETTINGS, "online_auth_settings");
          return;
        }
        if (payload.new && typeof payload.new === "object") {
          onChange(
            normalizeAuthSettingsRow(payload.new as Record<string, unknown>),
            "online_auth_settings"
          );
        }
      }
    )
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "shop_settings",
        filter: `id=eq.${FALLBACK_ROW_ID}`,
      },
      (payload) => {
        if (payload.eventType === "DELETE") {
          onChange(DEFAULT_CUSTOMER_AUTH_SETTINGS, "shop_settings_fallback");
          return;
        }
        if (payload.new && typeof payload.new === "object") {
          const row = payload.new as Record<string, unknown>;
          onChange(normalizeFallbackShopPayload(row.shop), "shop_settings_fallback");
        }
      }
    )
    .subscribe();

  return () => {
    void supabase?.removeChannel(channel);
  };
}
