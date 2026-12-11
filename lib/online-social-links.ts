import { supabase, describeSupabaseError, isSupabaseConfigured } from "@/lib/supabase";
import type {
  OnlineSocialLink,
  OnlineSocialPlatform,
  OnlineSocialVisibility,
} from "@/lib/online-types";

export type OnlineSocialStorageSource =
  | "online_social_links"
  | "shop_settings_fallback";

const FALLBACK_ROW_ID = "online_social_links";

const VALID_PLATFORMS = new Set<OnlineSocialPlatform>([
  "whatsapp",
  "instagram",
  "youtube",
  "playstore",
  "website",
  "facebook",
  "telegram",
  "x",
  "custom",
]);

const VALID_VISIBILITY = new Set<OnlineSocialVisibility>(["all", "website", "apk"]);

export const DEFAULT_SOCIAL_LINKS: OnlineSocialLink[] = [
  {
    id: "social-whatsapp-default",
    platform: "whatsapp",
    name: "WhatsApp",
    url: "https://wa.me/919583252256?text=Hello%20KHERWAL%20BAZAAR%2C%20I%20need%20assistance.",
    iconType: "preset",
    iconUrl: "",
    tooltip: "Chat with us on WhatsApp",
    visibility: "all",
    isActive: true,
    sortOrder: 0,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "social-website-default",
    platform: "website",
    name: "Website",
    url: "https://kherwalbazaar.in",
    iconType: "preset",
    iconUrl: "",
    tooltip: "Open Kherwal Bazaar Website",
    visibility: "all",
    isActive: true,
    sortOrder: 1,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "social-playstore-default",
    platform: "playstore",
    name: "Google Play",
    url: "https://play.google.com/store/apps/details?id=com.kherwalbazaar.app",
    iconType: "preset",
    iconUrl: "",
    tooltip: "Get Kherwal Bazaar on Google Play",
    visibility: "all",
    isActive: true,
    sortOrder: 2,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "social-youtube-default",
    platform: "youtube",
    name: "YouTube",
    url: "https://www.youtube.com/@kherwalbazaar",
    iconType: "preset",
    iconUrl: "",
    tooltip: "Visit our official YouTube channel",
    visibility: "all",
    isActive: true,
    sortOrder: 3,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "social-instagram-default",
    platform: "instagram",
    name: "Instagram",
    url: "https://www.instagram.com/kherwalbazaar/",
    iconType: "preset",
    iconUrl: "",
    tooltip: "Follow us on Instagram",
    visibility: "all",
    isActive: true,
    sortOrder: 4,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "social-facebook-default",
    platform: "facebook",
    name: "Facebook",
    url: "https://www.facebook.com/kherwalbazaar/",
    iconType: "preset",
    iconUrl: "",
    tooltip: "Follow us on Facebook",
    visibility: "all",
    isActive: true,
    sortOrder: 5,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
];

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

function normalizeSocialLink(raw: Record<string, unknown>, index: number): OnlineSocialLink {
  const rawPlatform = String(raw.platform || "custom").toLowerCase() as OnlineSocialPlatform;
  const platform: OnlineSocialPlatform = VALID_PLATFORMS.has(rawPlatform)
    ? rawPlatform
    : "custom";
  const rawVis = String(raw.visibility || "all").toLowerCase() as OnlineSocialVisibility;
  const visibility: OnlineSocialVisibility = VALID_VISIBILITY.has(rawVis)
    ? rawVis
    : "all";
  const iconType = raw.icon_type === "image" || raw.iconType === "image" ? "image" : "preset";
  const nowIso = new Date().toISOString();

  return {
    id: String(raw.id || `social-${Date.now()}-${index}`),
    platform,
    name: String(raw.name || "Social Link").trim() || "Social Link",
    url: String(raw.url || "").trim(),
    iconType,
    iconUrl: String(raw.icon_url ?? raw.iconUrl ?? "").trim(),
    tooltip: String(raw.tooltip || raw.name || "Visit link").trim(),
    visibility,
    isActive:
      typeof raw.is_active === "boolean"
        ? raw.is_active
        : typeof raw.isActive === "boolean"
          ? raw.isActive
          : true,
    sortOrder: Number.isFinite(Number(raw.sort_order ?? raw.sortOrder))
      ? Number(raw.sort_order ?? raw.sortOrder)
      : index,
    createdAt: String(raw.created_at ?? raw.createdAt ?? nowIso),
    updatedAt: String(raw.updated_at ?? raw.updatedAt ?? nowIso),
  };
}

function sortLinks(links: OnlineSocialLink[]): OnlineSocialLink[] {
  return [...links].sort((a, b) => a.sortOrder - b.sortOrder);
}

export async function fetchOnlineSocialLinks(): Promise<{
  links: OnlineSocialLink[];
  source: OnlineSocialStorageSource;
}> {
  if (!supabase || !isSupabaseConfigured) {
    throw new Error(describeSupabaseError(null));
  }

  const { data, error } = await supabase
    .from("online_social_links")
    .select("*")
    .order("sort_order", { ascending: true });

  if (!error) {
    const rows = Array.isArray(data)
      ? data.map((r, i) => normalizeSocialLink(r as Record<string, unknown>, i))
      : [];
    return {
      links: rows.length > 0 ? sortLinks(rows) : DEFAULT_SOCIAL_LINKS,
      source: "online_social_links",
    };
  }

  if (!isMissingTableError(error)) {
    throw new Error(describeSupabaseError(error, "Failed to load social media links"));
  }

  const { data: fbData, error: fbError } = await supabase
    .from("shop_settings")
    .select("id, shop, updated_at")
    .eq("id", FALLBACK_ROW_ID)
    .maybeSingle();

  if (fbError) {
    throw new Error(describeSupabaseError(fbError, "Failed to load social media links"));
  }

  const shopObj =
    fbData?.shop && typeof fbData.shop === "object"
      ? (fbData.shop as { links?: unknown })
      : null;
  const rawList = Array.isArray(shopObj?.links) ? shopObj.links : [];
  const normalized = rawList.map((item, idx) =>
    normalizeSocialLink((item || {}) as Record<string, unknown>, idx)
  );

  return {
    links: normalized.length > 0 ? sortLinks(normalized) : DEFAULT_SOCIAL_LINKS,
    source: "shop_settings_fallback",
  };
}

export async function saveOnlineSocialLinks(links: OnlineSocialLink[]): Promise<{
  links: OnlineSocialLink[];
  source: OnlineSocialStorageSource;
}> {
  if (!supabase || !isSupabaseConfigured) {
    throw new Error(describeSupabaseError(null));
  }

  const nowIso = new Date().toISOString();
  const normalized = links.map((l, idx) => ({
    ...l,
    sortOrder: idx,
    updatedAt: l.updatedAt || nowIso,
  }));

  const dbRows = normalized.map((l) => ({
    id: l.id,
    platform: l.platform,
    name: l.name,
    url: l.url,
    icon_type: l.iconType,
    icon_url: l.iconUrl || "",
    tooltip: l.tooltip || l.name,
    visibility: l.visibility,
    is_active: l.isActive,
    sort_order: l.sortOrder,
    created_at: l.createdAt || nowIso,
    updated_at: nowIso,
  }));

  const { error: delErr } = await supabase
    .from("online_social_links")
    .delete()
    .neq("id", "__none__");

  if (!delErr) {
    if (dbRows.length > 0) {
      const { error: insErr } = await supabase
        .from("online_social_links")
        .upsert(dbRows, { onConflict: "id" });
      if (insErr) {
        throw new Error(describeSupabaseError(insErr, "Failed to save social media links"));
      }
    }
    return {
      links: normalized,
      source: "online_social_links",
    };
  }

  if (!isMissingTableError(delErr)) {
    throw new Error(describeSupabaseError(delErr, "Failed to save social media links"));
  }

  const { error: fbError } = await supabase.from("shop_settings").upsert(
    {
      id: FALLBACK_ROW_ID,
      shop: { links: normalized, updatedAt: nowIso },
      billing: {},
      reminders: {},
      updated_at: Date.now(),
    },
    { onConflict: "id" }
  );

  if (fbError) {
    throw new Error(describeSupabaseError(fbError, "Failed to save social media links"));
  }

  return {
    links: normalized,
    source: "shop_settings_fallback",
  };
}

export function subscribeOnlineSocialLinksRealtime(
  onChange: () => void
): () => void {
  if (!supabase || !isSupabaseConfigured) return () => {};

  const channel = supabase
    .channel("admin-online-social-links-realtime")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "online_social_links" },
      () => onChange()
    )
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "shop_settings",
        filter: `id=eq.${FALLBACK_ROW_ID}`,
      },
      () => onChange()
    )
    .subscribe();

  return () => {
    void supabase?.removeChannel(channel);
  };
}
