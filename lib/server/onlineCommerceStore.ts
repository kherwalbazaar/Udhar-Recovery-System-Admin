import fs from "node:fs/promises";
import path from "node:path";
import {
  DEFAULT_PAYMENT_CHARGE_SETTINGS,
  type OnlineGalleryImage,
  type OnlineOrderRecord,
  type OnlineProduct,
  type OrderStatus,
  type PaymentAndChargeSettings,
  type PaymentTransactionRecord,
  type RefundPolicyConfig,
  type RefundRecord,
} from "@/lib/online-types";

const GOOGLE_SHEET_READ_URL =
  process.env.KHERWAL_ONLINE_PRODUCTS_READ_URL ||
  "https://script.google.com/macros/s/AKfycbw6YxbL9aG5t51zl0ydSNZKsX0TJXYYceCTMVj92yV6Iub0m4W8MPd2sYKuZD9HhFYD7g/exec";

const GOOGLE_SHEET_WRITE_URL =
  process.env.KHERWAL_ONLINE_PRODUCTS_WRITE_URL ||
  "https://script.google.com/macros/s/AKfycbxfS9LHroqTnXhbw91D3DyjjjTjMwV_qVKo_v1ZDHvLwf4cSN1MZ4XXfbiU-TfGPYeCRg/exec";

export type OnlineCustomerProfileRecord = {
  key: string;
  uid?: string;
  name: string;
  phone: string;
  email?: string;
  photoUrl?: string;
  authProvider?: "phone" | "google";
  address: string;
  blocked?: boolean;
  blockedAt?: string;
  createdAt: string;
  updatedAt: string;
};

type CommerceStoreFile = {
  sequence: number;
  settings: PaymentAndChargeSettings;
  orders: OnlineOrderRecord[];
  transactions: PaymentTransactionRecord[];
  refunds: RefundRecord[];
  customers: OnlineCustomerProfileRecord[];
  processedWebhookIds: string[];
};

const STORE_PATH =
  process.env.KHERWAL_ONLINE_STORE_PATH ||
  path.resolve(process.cwd(), "..", "Kherwal Bazaar Online", "lib", "data", "commerce-store.json");

const GALLERY_PATH = path.resolve(process.cwd(), "lib", "data", "online-gallery.json");

let mutexQueue: Promise<unknown> = Promise.resolve();

function withStoreLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = mutexQueue.then(fn, fn);
  mutexQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

function toPaise(rupees: number): number {
  const n = Number(rupees);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n * 100);
}

function paiseToRupees(paise: number): number {
  return Math.round(paise / 100);
}

function calculateEligibleRefund({
  paidAmount,
  createdAt,
  policy,
}: {
  paidAmount: number;
  createdAt: string;
  policy: RefundPolicyConfig;
}): { eligible: boolean; refundAmount: number; feeDeducted: number; reason: string } {
  const paidPaise = toPaise(paidAmount);
  if (paidPaise <= 0) {
    return {
      eligible: false,
      refundAmount: 0,
      feeDeducted: 0,
      reason: "No online/advance amount was paid for this order.",
    };
  }

  const elapsedHours = Math.max(
    0,
    (Date.now() - new Date(createdAt).getTime()) / (1000 * 60 * 60)
  );
  const withinFullWindow = elapsedHours <= (policy.fullRefundWindowHours || 24);
  const feePct = withinFullWindow
    ? 0
    : Math.min(100, Math.max(0, policy.cancellationFeePercent || 0));
  const feePaise = Math.round((paidPaise * feePct) / 100);
  const refundPaise = Math.max(0, paidPaise - feePaise);

  return {
    eligible: refundPaise > 0,
    refundAmount: paiseToRupees(refundPaise),
    feeDeducted: paiseToRupees(feePaise),
    reason: withinFullWindow
      ? `Full refund eligible within ${policy.fullRefundWindowHours}h cancellation window.`
      : feePct > 0
      ? `${feePct}% cancellation fee applied per policy.`
      : "Eligible for full refund per store cancellation policy.",
  };
}

async function readStore(): Promise<{ store: CommerceStoreFile; connected: boolean }> {
  try {
    const raw = await fs.readFile(/*turbopackIgnore: true*/ STORE_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<CommerceStoreFile>;
    return {
      connected: true,
      store: {
        sequence: typeof parsed.sequence === "number" ? parsed.sequence : 10000,
        settings: {
          ...DEFAULT_PAYMENT_CHARGE_SETTINGS,
          ...(parsed.settings || {}),
          refundPolicy: {
            ...DEFAULT_PAYMENT_CHARGE_SETTINGS.refundPolicy,
            ...(parsed.settings?.refundPolicy || {}),
          },
        },
        orders: Array.isArray(parsed.orders) ? parsed.orders : [],
        transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
        refunds: Array.isArray(parsed.refunds) ? parsed.refunds : [],
        customers: Array.isArray(parsed.customers) ? parsed.customers : [],
        processedWebhookIds: Array.isArray(parsed.processedWebhookIds)
          ? parsed.processedWebhookIds
          : [],
      },
    };
  } catch {
    return {
      connected: false,
      store: {
        sequence: 10000,
        settings: structuredClone(DEFAULT_PAYMENT_CHARGE_SETTINGS),
        orders: [],
        transactions: [],
        refunds: [],
        customers: [],
        processedWebhookIds: [],
      },
    };
  }
}

async function writeStore(store: CommerceStoreFile): Promise<void> {
  await fs.mkdir(/*turbopackIgnore: true*/ path.dirname(STORE_PATH), { recursive: true });
  const tmpPath = `${STORE_PATH}.tmp`;
  await fs.writeFile(/*turbopackIgnore: true*/ tmpPath, JSON.stringify(store, null, 2), "utf8");
  await fs.rename(/*turbopackIgnore: true*/ tmpPath, /*turbopackIgnore: true*/ STORE_PATH);
}

export async function listOnlineCommerceData() {
  const { store, connected } = await readStore();
  return {
    connected,
    storePath: STORE_PATH,
    orders: store.orders,
    transactions: store.transactions,
    refunds: store.refunds,
    customers: [],
    settings: store.settings,
  };
}

export async function setOnlineCustomerBlockedInStore({
  key,
  email,
  uid,
  blocked,
}: {
  key?: string;
  email?: string;
  uid?: string;
  blocked: boolean;
}): Promise<{ connected: boolean; updated: boolean }> {
  return withStoreLock(async () => {
    const { store, connected } = await readStore();
    if (!connected) return { connected: false, updated: false };

    const cleanKey = (key || "").trim();
    const cleanEmail = (email || "").trim().toLowerCase();
    const cleanUid = (uid || "").trim();
    let updated = false;
    const nowIso = new Date().toISOString();

    store.customers = store.customers.map((c) => {
      const match =
        (cleanKey && c.key === cleanKey) ||
        (cleanUid && c.uid === cleanUid) ||
        (cleanEmail && c.email?.toLowerCase() === cleanEmail);
      if (!match) return c;
      updated = true;
      return {
        ...c,
        blocked,
        blockedAt: blocked ? nowIso : undefined,
        updatedAt: nowIso,
      };
    });

    if (updated) {
      await writeStore(store);
    }
    return { connected: true, updated };
  });
}

export async function deleteOnlineCustomerFromStore({
  key,
  email,
  uid,
  phone,
}: {
  key?: string;
  email?: string;
  uid?: string;
  phone?: string;
}): Promise<{ connected: boolean; deleted: boolean }> {
  return withStoreLock(async () => {
    const { store, connected } = await readStore();
    if (!connected) return { connected: false, deleted: false };

    const cleanKey = (key || "").trim();
    const cleanEmail = (email || "").trim().toLowerCase();
    const cleanUid = (uid || "").trim();
    const cleanPhone = (phone || "").replace(/\D/g, "").slice(-10);

    const before = store.customers.length;
    store.customers = store.customers.filter((c) => {
      if (cleanKey && c.key === cleanKey) return false;
      if (cleanUid && c.uid === cleanUid) return false;
      if (cleanEmail && c.email?.toLowerCase() === cleanEmail) return false;
      if (cleanPhone && c.phone.replace(/\D/g, "").slice(-10) === cleanPhone) {
        return false;
      }
      return true;
    });

    const deleted = store.customers.length !== before;
    if (deleted) {
      await writeStore(store);
    }
    return { connected: true, deleted };
  });
}

export async function updateOnlineOrderStatus({
  orderId,
  orderStatus,
}: {
  orderId: string;
  orderStatus: OrderStatus;
}): Promise<OnlineOrderRecord> {
  return withStoreLock(async () => {
    const { store, connected } = await readStore();
    if (!connected) {
      throw new Error(`Online store file not found at ${STORE_PATH}`);
    }
    const order = store.orders.find((o) => o.orderId === orderId);
    if (!order) {
      throw new Error(`Order "${orderId}" not found.`);
    }
    if (
      orderStatus === "DELIVERED" &&
      order.paymentMode === "COD" &&
      order.remainingCodAmount > 0
    ) {
      throw new Error(
        `Collect remaining ₹${order.remainingCodAmount} COD before marking order DELIVERED.`
      );
    }
    order.orderStatus = orderStatus;
    order.updatedAt = new Date().toISOString();
    await writeStore(store);
    return order;
  });
}

export async function collectOnlineCodRemaining({
  orderId,
  collectedAmount,
  collectionMethod,
  note,
}: {
  orderId: string;
  collectedAmount: number;
  collectionMethod: "Cash" | "UPI";
  note?: string;
}): Promise<{ order: OnlineOrderRecord; transaction: PaymentTransactionRecord }> {
  return withStoreLock(async () => {
    const { store, connected } = await readStore();
    if (!connected) {
      throw new Error(`Online store file not found at ${STORE_PATH}`);
    }
    const order = store.orders.find((o) => o.orderId === orderId);
    if (!order) {
      throw new Error(`Order "${orderId}" not found.`);
    }
    if (order.paymentMode !== "COD") {
      throw new Error("COD collection applies only to Cash on Delivery orders.");
    }
    if (order.advancePaymentStatus !== "PAID") {
      throw new Error("Cannot collect COD before the advance payment is verified.");
    }
    if (order.orderStatus === "CANCELLED") {
      throw new Error("Cannot collect COD for a cancelled order.");
    }
    if (order.remainingCodAmount <= 0) {
      throw new Error("Remaining COD balance is already ₹0 (Fully Paid).");
    }

    const amount = Math.round(Number(collectedAmount) || 0);
    if (amount <= 0 || amount > order.remainingCodAmount) {
      throw new Error(
        `Collected amount must be between ₹1 and ₹${order.remainingCodAmount}.`
      );
    }
    if (
      !store.settings.allowPartialCodCollection &&
      amount !== order.remainingCodAmount
    ) {
      throw new Error(
        `Partial COD collection is disabled. Full remaining ₹${order.remainingCodAmount} must be collected.`
      );
    }

    const nowIso = new Date().toISOString();
    order.codCollectedAmount += amount;
    order.remainingCodAmount = Math.max(0, order.remainingCodAmount - amount);
    order.codCollectionMethod = collectionMethod;
    order.codCollectedAt = nowIso;

    if (order.remainingCodAmount === 0) {
      order.paymentStatus = "FULLY_PAID";
      if (order.orderStatus !== "DELIVERED") {
        order.orderStatus = "DELIVERED";
      }
    } else {
      order.paymentStatus = "PARTIAL_PAID";
    }
    order.updatedAt = nowIso;

    const txRecord: PaymentTransactionRecord = {
      id: `TXN-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      orderId: order.orderId,
      transactionType: "COD_COLLECTION",
      paymentMethod: `COD Collection (${collectionMethod})`,
      gatewayTransactionId: `COD-COL-${order.orderId}-${Date.now()}`,
      amountPaise: toPaise(amount),
      amountRupees: amount,
      currency: "INR",
      status: "PAID",
      verifiedBy: "ADMIN_COLLECTION",
      note: note?.trim() || undefined,
      createdAt: nowIso,
    };

    store.transactions.unshift(txRecord);
    await writeStore(store);

    return { order, transaction: txRecord };
  });
}

export async function cancelAndRefundOnlineOrder({
  orderId,
  reason,
}: {
  orderId: string;
  reason?: string;
}): Promise<{ order: OnlineOrderRecord; refund: RefundRecord | null }> {
  return withStoreLock(async () => {
    const { store, connected } = await readStore();
    if (!connected) {
      throw new Error(`Online store file not found at ${STORE_PATH}`);
    }
    const order = store.orders.find((o) => o.orderId === orderId);
    if (!order) {
      throw new Error(`Order "${orderId}" not found.`);
    }
    if (order.orderStatus === "CANCELLED") {
      return { order, refund: order.refundRecord || null };
    }
    if (order.orderStatus === "DELIVERED") {
      throw new Error("Delivered orders require manual support return review.");
    }

    const nowIso = new Date().toISOString();
    const paidOnlineAmount =
      (order.advancePaymentStatus === "PAID" ? order.advanceAmount : 0) +
      order.codCollectedAmount;

    let refund: RefundRecord | null = null;

    if (paidOnlineAmount > 0) {
      const eligibility = calculateEligibleRefund({
        paidAmount: paidOnlineAmount,
        createdAt: order.createdAt,
        policy: store.settings.refundPolicy,
      });

      if (
        order.paymentMode === "COD" &&
        !store.settings.refundPolicy.codAdvanceRefundable &&
        order.codCollectedAmount === 0
      ) {
        refund = null;
      } else if (eligibility.eligible) {
        refund = {
          id: `REF-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          orderId: order.orderId,
          originalTransactionId: order.advanceTransactionId || undefined,
          refundAmount: eligibility.refundAmount,
          refundAmountPaise: toPaise(eligibility.refundAmount),
          cancellationFee: eligibility.feeDeducted,
          refundTransactionId: `RFND-${order.orderId}-${Date.now()}`,
          status: "PROCESSED",
          reason: reason?.trim() || eligibility.reason,
          refundedAt: nowIso,
        };
        store.refunds.unshift(refund);
        order.advancePaymentStatus = "REFUNDED";
        order.paymentStatus = "REFUNDED";
      }
    } else {
      order.paymentStatus = "CANCELLED";
    }

    order.orderStatus = "CANCELLED";
    order.refundRecord = refund;
    order.updatedAt = nowIso;
    await writeStore(store);

    if (order.couponCode) {
      const sbUrl = (
        process.env.NEXT_PUBLIC_SUPABASE_URL ||
        "https://fwzdgblpujqddqdlhpdr.supabase.co"
      ).replace(/\/+$/, "");
      const sbKey =
        process.env.SUPABASE_SERVICE_ROLE_KEY ||
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
        "";
      if (sbKey) {
        await fetch(`${sbUrl}/rest/v1/rpc/release_online_coupon_redemption`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            apikey: sbKey,
            Authorization: `Bearer ${sbKey}`,
          },
          body: JSON.stringify({ p_order_id: order.orderId }),
        }).catch(() => {});
      }
    }

    return { order, refund };
  });
}

export async function updateOnlinePaymentSettings(
  patch: Partial<PaymentAndChargeSettings>
): Promise<PaymentAndChargeSettings> {
  return withStoreLock(async () => {
    const { store, connected } = await readStore();
    if (!connected) {
      throw new Error(`Online store file not found at ${STORE_PATH}`);
    }
    const current = store.settings;
    const nextCodAdvance =
      patch.codAdvancePercentage !== undefined
        ? Math.min(99, Math.max(1, Math.round(Number(patch.codAdvancePercentage))))
        : current.codAdvancePercentage;

    const next: PaymentAndChargeSettings = {
      ...current,
      ...patch,
      standardDeliveryFee: Math.max(
        0,
        Number(patch.standardDeliveryFee ?? current.standardDeliveryFee)
      ),
      freeDeliveryThreshold: Math.max(
        0,
        Number(patch.freeDeliveryThreshold ?? current.freeDeliveryThreshold)
      ),
      platformFee: Math.max(
        0,
        Number(patch.platformFee ?? current.platformFee)
      ),
      packagingFee: Math.max(
        0,
        Number(patch.packagingFee ?? current.packagingFee)
      ),
      codAdvancePercentage: nextCodAdvance,
      codMinOrderAmount: Math.max(
        0,
        Number(patch.codMinOrderAmount ?? current.codMinOrderAmount)
      ),
      codMaxOrderAmount: Math.max(
        0,
        Number(patch.codMaxOrderAmount ?? current.codMaxOrderAmount)
      ),
      prepaidAdvancePercentage: 100,
      pinCodeRules: Array.isArray(patch.pinCodeRules)
        ? patch.pinCodeRules
        : current.pinCodeRules,
      coupons: Array.isArray(patch.coupons) ? patch.coupons : current.coupons,
      refundPolicy: {
        ...current.refundPolicy,
        ...(patch.refundPolicy || {}),
      },
      updatedAt: new Date().toISOString(),
    };

    store.settings = next;
    await writeStore(store);
    return next;
  });
}

export async function fetchOnlineProducts(): Promise<OnlineProduct[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(GOOGLE_SHEET_READ_URL, {
      cache: "no-store",
      signal: controller.signal,
    });
    const text = await res.text();
    const raw = JSON.parse(text);
    if (!Array.isArray(raw)) {
      throw new Error("Unexpected response format from Google Sheet API.");
    }

    const mapped: OnlineProduct[] = raw.map((p: Record<string, unknown>) => {
      const price = Number(p.price) || 0;
      const sellingPrice = p.sellingPrice
        ? Number(p.sellingPrice)
        : p.salePrice
        ? Number(p.salePrice)
        : undefined;
      const offset = sellingPrice ? price - sellingPrice : 0;
      const discountPercent =
        price > 0 && sellingPrice ? Math.round((offset / price) * 100) : 0;

      return {
        slug: String(p.slug || ""),
        name: String(p.name || p.productName || ""),
        price,
        sellingPrice,
        discountPercent,
        image: String(p.image || ""),
        quantity: p.quantity !== undefined ? Number(p.quantity) : undefined,
        category:
          p.category || p.categorySlug
            ? String(p.category || p.categorySlug)
            : undefined,
        categorySlug: p.categorySlug ? String(p.categorySlug) : undefined,
      };
    });

    return Array.from(new Map(mapped.map((item) => [item.slug, item])).values());
  } finally {
    clearTimeout(timer);
  }
}

export async function mutateOnlineProduct(
  action: "create" | "update" | "delete",
  payload: Record<string, unknown>
): Promise<{ status: "success" | "error"; message?: string; data?: unknown }> {
  const res = await fetch(GOOGLE_SHEET_WRITE_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action, ...payload }),
    redirect: "follow",
  });

  const text = await res.text();
  if (
    text.trim().startsWith("<!DOCTYPE html>") ||
    text.includes("accounts.google.com")
  ) {
    return {
      status: "error",
      message:
        "Google Apps Script permission error. Ensure Web App deployment access is set to Anyone.",
    };
  }

  try {
    return JSON.parse(text);
  } catch {
    return { status: "success", message: "Request processed." };
  }
}

async function readGalleryFile(): Promise<OnlineGalleryImage[]> {
  try {
    const raw = await fs.readFile(/*turbopackIgnore: true*/ GALLERY_PATH, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeGalleryFile(images: OnlineGalleryImage[]): Promise<void> {
  await fs.mkdir(/*turbopackIgnore: true*/ path.dirname(GALLERY_PATH), { recursive: true });
  const tmpPath = `${GALLERY_PATH}.tmp`;
  await fs.writeFile(/*turbopackIgnore: true*/ tmpPath, JSON.stringify(images, null, 2), "utf8");
  await fs.rename(/*turbopackIgnore: true*/ tmpPath, /*turbopackIgnore: true*/ GALLERY_PATH);
}

export async function listOnlineGalleryImages(): Promise<OnlineGalleryImage[]> {
  return readGalleryFile();
}

export async function addOnlineGalleryImage({
  url,
  label,
}: {
  url: string;
  label?: string;
}): Promise<OnlineGalleryImage> {
  return withStoreLock(async () => {
    const trimmed = url.trim();
    if (!trimmed) {
      throw new Error("Image URL is required.");
    }
    const existing = await readGalleryFile();
    const duplicate = existing.find(
      (img) => img.url.trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (duplicate) {
      return duplicate;
    }

    const record: OnlineGalleryImage = {
      id: `IMG-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      url: trimmed,
      label: label?.trim() || undefined,
      createdAt: new Date().toISOString(),
    };
    const next = [record, ...existing];
    await writeGalleryFile(next);
    return record;
  });
}

export async function deleteOnlineGalleryImage(id: string): Promise<void> {
  return withStoreLock(async () => {
    const existing = await readGalleryFile();
    const next = existing.filter((img) => img.id !== id);
    await writeGalleryFile(next);
  });
}
