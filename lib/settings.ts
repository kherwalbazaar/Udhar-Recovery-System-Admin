import {
  checkShopDatabaseConnected,
  fetchSettingsRaw,
  upsertShopSettingsRow,
} from "./supabase-db";
import {
  CACHE_KEYS,
  onValueWithCache,
  readCache,
  triggerActionRefresh,
  writeCache,
} from "./cache";

export type DefaultPaymentMode = "Cash" | "UPI" | "Credit";

export type ShopSettings = {
  shopName: string;
  tagline: string;
  phone: string;
  address: string;
  gstin: string;
  receiptFooter: string;
};

export type BillingSettings = {
  upiId: string;
  upiName: string;
  invoicePrefix: string;
  gstRate: number;
  defaultPaymentMode: DefaultPaymentMode;
  roundPayable: boolean;
};

export type ReminderSettings = {
  defaultDueDays: number;
  includeUpiLink: boolean;
  autoSendReceipt: boolean;
  messageTemplate: string;
};

export type AppSettings = {
  shop: ShopSettings;
  billing: BillingSettings;
  reminders: ReminderSettings;
  updatedAt: number | null;
};

export const SETTINGS_UPDATED_EVENT = "udhar:settings-updated";

export const DEFAULT_REMINDER_TEMPLATE =
  "Dear {customer},\nThis is a friendly reminder that your garments purchase of ₹{amount} from {shop} is still pending. Kindly pay the amount at your earliest convenience.\n\n– {shop}\n📞 {phone}";

export function createDefaultSettings(): AppSettings {
  return {
    shop: {
      shopName: "KHERWAL BAZAAR",
      tagline: "Udhar Recovery System",
      phone: "9583252256",
      address: "Bahanada, Khunta, Mayurbhanj, Odisha",
      gstin: "",
      receiptFooter: "Thank you for shopping with us!",
    },
    billing: {
      upiId: process.env.NEXT_PUBLIC_UPI_ID?.trim() || "9583252256-3@axl",
      upiName: process.env.NEXT_PUBLIC_UPI_NAME?.trim() || "KHERWAL BAZAAR",
      invoicePrefix: "KB",
      gstRate: 18,
      defaultPaymentMode: "Cash",
      roundPayable: true,
    },
    reminders: {
      defaultDueDays: 15,
      includeUpiLink: true,
      autoSendReceipt: false,
      messageTemplate: DEFAULT_REMINDER_TEMPLATE,
    },
    updatedAt: null,
  };
}

function asString(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function asNumber(value: unknown, fallback: number, min: number, max: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function asPaymentMode(value: unknown, fallback: DefaultPaymentMode): DefaultPaymentMode {
  if (value === "Cash" || value === "UPI" || value === "Credit") return value;
  return fallback;
}

export function normalizeSettings(raw: unknown): AppSettings {
  const defaults = createDefaultSettings();
  if (!raw || typeof raw !== "object") return defaults;

  const source = raw as Partial<AppSettings>;
  const shop = (source.shop ?? {}) as Partial<ShopSettings>;
  const billing = (source.billing ?? {}) as Partial<BillingSettings>;
  const reminders = (source.reminders ?? {}) as Partial<ReminderSettings>;

  return {
    shop: {
      shopName: asString(shop.shopName, defaults.shop.shopName),
      tagline: asString(shop.tagline, defaults.shop.tagline),
      phone: asString(shop.phone, defaults.shop.phone),
      address: asString(shop.address, defaults.shop.address),
      gstin: asString(shop.gstin, defaults.shop.gstin),
      receiptFooter: asString(shop.receiptFooter, defaults.shop.receiptFooter),
    },
    billing: {
      upiId: asString(billing.upiId, defaults.billing.upiId),
      upiName: asString(billing.upiName, defaults.billing.upiName),
      invoicePrefix: asString(billing.invoicePrefix, defaults.billing.invoicePrefix),
      gstRate: asNumber(billing.gstRate, defaults.billing.gstRate, 0, 28),
      defaultPaymentMode: asPaymentMode(
        billing.defaultPaymentMode,
        defaults.billing.defaultPaymentMode
      ),
      roundPayable: asBoolean(billing.roundPayable, defaults.billing.roundPayable),
    },
    reminders: {
      defaultDueDays: Math.round(
        asNumber(reminders.defaultDueDays, defaults.reminders.defaultDueDays, 1, 365)
      ),
      includeUpiLink: asBoolean(reminders.includeUpiLink, defaults.reminders.includeUpiLink),
      autoSendReceipt: asBoolean(
        reminders.autoSendReceipt,
        defaults.reminders.autoSendReceipt
      ),
      messageTemplate: asString(
        reminders.messageTemplate,
        defaults.reminders.messageTemplate
      ),
    },
    updatedAt: typeof source.updatedAt === "number" ? source.updatedAt : null,
  };
}

export function readCachedSettings(): AppSettings {
  const cached = readCache<unknown>(CACHE_KEYS.SETTINGS);
  return cached ? normalizeSettings(cached) : createDefaultSettings();
}

export async function fetchSettings(): Promise<AppSettings> {
  const raw = await fetchSettingsRaw();
  const normalized = normalizeSettings(raw);
  if (raw) {
    writeCache(CACHE_KEYS.SETTINGS, normalized);
  }
  return normalized;
}

export async function ensureSettingsSeeded(): Promise<AppSettings> {
  const raw = await fetchSettingsRaw();
  if (raw !== null) {
    const normalized = normalizeSettings(raw);
    writeCache(CACHE_KEYS.SETTINGS, normalized);
    return normalized;
  }
  return saveSettings(createDefaultSettings());
}

export function subscribeSettings(
  onData: (settings: AppSettings) => void,
  onError?: (error: Error) => void
): () => void {
  const unsubDb = onValueWithCache(
    CACHE_KEYS.SETTINGS,
    (snap) => {
      onData(normalizeSettings(snap.val()));
    },
    onError
  );

  if (typeof window === "undefined") return unsubDb;

  const onLocalSettingsUpdated = (event: Event) => {
    const custom = event as CustomEvent<AppSettings>;
    if (custom.detail) {
      onData(normalizeSettings(custom.detail));
    }
  };
  window.addEventListener(SETTINGS_UPDATED_EVENT, onLocalSettingsUpdated);
  return () => {
    window.removeEventListener(SETTINGS_UPDATED_EVENT, onLocalSettingsUpdated);
    unsubDb();
  };
}

export function subscribeDatabaseConnected(
  onChange: (connected: boolean) => void
): () => void {
  let active = true;
  const check = async () => {
    const ok = await checkShopDatabaseConnected();
    if (active) onChange(ok);
  };
  void check();
  const timer = setInterval(() => {
    void check();
  }, 15000);
  return () => {
    active = false;
    clearInterval(timer);
  };
}

export async function saveSettings(settings: AppSettings): Promise<AppSettings> {
  const shopName = settings.shop.shopName.trim() || "KHERWAL BAZAAR";
  const payload: AppSettings = {
    shop: {
      shopName,
      tagline: settings.shop.tagline.trim() || "Udhar Recovery System",
      phone: settings.shop.phone.trim(),
      address: settings.shop.address.trim(),
      gstin: settings.shop.gstin.trim().toUpperCase(),
      receiptFooter: settings.shop.receiptFooter.trim() || "Thank you for shopping with us!",
    },
    billing: {
      upiId: settings.billing.upiId.trim(),
      upiName: settings.billing.upiName.trim() || shopName,
      invoicePrefix:
        settings.billing.invoicePrefix.trim().toUpperCase().replace(/[^A-Z0-9-]/g, "") || "KB",
      gstRate: Math.min(28, Math.max(0, Number(settings.billing.gstRate) || 0)),
      defaultPaymentMode: settings.billing.defaultPaymentMode,
      roundPayable: settings.billing.roundPayable,
    },
    reminders: {
      defaultDueDays: Math.min(
        365,
        Math.max(1, Math.round(Number(settings.reminders.defaultDueDays) || 15))
      ),
      includeUpiLink: settings.reminders.includeUpiLink,
      autoSendReceipt: settings.reminders.autoSendReceipt,
      messageTemplate: settings.reminders.messageTemplate.trim() || DEFAULT_REMINDER_TEMPLATE,
    },
    updatedAt: Date.now(),
  };

  await upsertShopSettingsRow({
    shop: payload.shop,
    billing: payload.billing,
    reminders: payload.reminders,
    updatedAt: payload.updatedAt ?? Date.now(),
  });
  writeCache(CACHE_KEYS.SETTINGS, payload);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(SETTINGS_UPDATED_EVENT, { detail: payload }));
  }
  triggerActionRefresh();
  return payload;
}

export async function resetSettings(): Promise<AppSettings> {
  return saveSettings(createDefaultSettings());
}

export function buildUpiPaymentUrl(
  settings: AppSettings,
  amount: number,
  note?: string
): string | null {
  const upiId = settings.billing.upiId.trim();
  if (!upiId) return null;
  const params = new URLSearchParams({
    pa: upiId,
    pn: settings.billing.upiName.trim() || settings.shop.shopName.trim() || "KHERWAL BAZAAR",
    am: Math.max(0, amount).toFixed(2),
    cu: "INR",
  });
  if (note?.trim()) {
    params.set("tn", note.trim());
  }
  return `upi://pay?${params.toString()}`;
}

export function formatReminderPreview(
  settings: AppSettings,
  sample: { customer: string; amount: number } = { customer: "Rajesh Hansda", amount: 1250 }
): string {
  const base = (settings.reminders.messageTemplate || DEFAULT_REMINDER_TEMPLATE)
    .replaceAll("{customer}", sample.customer)
    .replaceAll("{amount}", sample.amount.toLocaleString("en-IN"))
    .replaceAll("{shop}", settings.shop.shopName || "KHERWAL BAZAAR")
    .replaceAll("{phone}", settings.shop.phone || "N/A");

  if (!settings.reminders.includeUpiLink) {
    return base;
  }

  const upiUrl = buildUpiPaymentUrl(settings, sample.amount);
  if (!upiUrl) return base;
  return `${base}\n\n📱 Pay via UPI: ${upiUrl}`;
}
