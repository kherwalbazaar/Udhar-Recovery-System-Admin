import {
  fetchShopPathRaw,
  subscribeSupabasePath,
} from "./supabase-db";

// Versioned cache prefix - bump to invalidate old caches
const PREFIX = "udhar_cache_v1_";
const TS_SUFFIX = "_ts";

export const CACHE_KEYS = {
  PRODUCTS: "products",
  SALES: "sales",
  CUSTOMERS: "customers",
  CASHBOOK: "cashbook",
  SUPPLIERS: "suppliers",
  REMINDERS: "reminders",
  SETTINGS: "settings",
  PRODUCT_CATEGORIES: "productCategories",
  // composite keys
  METRICS_SALES: "sales",
  METRICS_CUSTOMERS: "customers",
  METRICS_PRODUCTS: "products",
} as const;

export type CacheSnapshotLike<T = unknown> = {
  val: () => T;
  exists: () => boolean;
};

function cacheKey(path: string) {
  return `${PREFIX}${path}`;
}
function tsKey(path: string) {
  return `${PREFIX}${path}${TS_SUFFIX}`;
}

export function readCache<T>(path: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(cacheKey(path));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && "data" in parsed) {
      return parsed.data as T;
    }
    return parsed as T;
  } catch {
    return null;
  }
}

export function writeCache<T>(path: string, data: T): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(cacheKey(path), JSON.stringify({ data, ts: Date.now() }));
    window.dispatchEvent(new CustomEvent("udhar:cache-update", { detail: { key: path } }));
  } catch {
    // quota exceeded - ignore
  }
}

export function clearCache(path?: string) {
  if (typeof window === "undefined") return;
  if (path) {
    localStorage.removeItem(cacheKey(path));
    localStorage.removeItem(tsKey(path));
  } else {
    Object.keys(localStorage).forEach((k) => {
      if (k.startsWith(PREFIX)) localStorage.removeItem(k);
    });
  }
}

function makeSnapshot<T>(val: T): CacheSnapshotLike<T> {
  return {
    val: () => val,
    exists: () => val !== null && val !== undefined,
  };
}

/**
 * Cached fetch from Supabase: returns cached value instantly if present,
 * fetches fresh from Supabase in background and updates cache.
 */
export async function getWithCache(
  pathKey: string
): Promise<CacheSnapshotLike> {
  if (typeof window !== "undefined") {
    const cached = readCache<unknown>(pathKey);
    if (cached !== null) {
      fetchShopPathRaw(pathKey)
        .then((fresh) => {
          writeCache(pathKey, fresh);
        })
        .catch(() => {});
      return makeSnapshot(cached);
    }
  }
  const fresh = await fetchShopPathRaw(pathKey);
  writeCache(pathKey, fresh);
  return makeSnapshot(fresh);
}

/**
 * Cached live subscription backed by Supabase Realtime + localStorage SWR cache.
 */
export function onValueWithCache(
  pathKey: string,
  onData: (snap: CacheSnapshotLike) => void,
  onError?: (error: Error) => void
): () => void {
  if (typeof window !== "undefined") {
    const cached = readCache<unknown>(pathKey);
    if (cached !== null) {
      setTimeout(() => onData(makeSnapshot(cached)), 0);
    }
  }

  return subscribeSupabasePath(
    pathKey,
    (val) => {
      writeCache(pathKey, val);
      onData(makeSnapshot(val));
    },
    onError
  );
}

export function triggerBackgroundRefresh() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("udhar:refresh"));
}

export function triggerActionRefresh() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("udhar:action-refresh"));
}
