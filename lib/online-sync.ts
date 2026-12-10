import { supabase, describeSupabaseError } from "@/lib/supabase";
import {
  deleteShopSalesByIds,
  fetchCustomersRawMap,
  fetchProductsRawMap,
  hasShopCompletedBillMarker,
  insertShopCashbookEntries,
  insertShopSales,
  markShopCompletedBill,
} from "@/lib/supabase-db";
import { createCustomer } from "@/lib/store";
import { buildKhata, type KhataCustomer } from "@/lib/khata";
import { triggerActionRefresh } from "@/lib/cache";
import {
  DEFAULT_PAYMENT_CHARGE_SETTINGS,
  ONLINE_CATEGORIES,
  type OnlineCategory,
  type OnlineGalleryImage,
  type OnlineOrderRecord,
  type OnlineProduct,
  type PaymentAndChargeSettings,
  type PaymentTransactionRecord,
  type RefundRecord,
} from "@/lib/online-types";

export type SyncStatusSummary = {
  firebaseConnected: boolean;
  supabaseConnected: boolean;
  supabaseNote?: string;
  localStoreConnected: boolean;
  lastSyncedAt: string;
};

export type MergedOnlineProduct = OnlineProduct & {
  shopName?: string;
  shopStock?: number;
  shopCost?: number;
  shopMrp?: number;
  syncedToFirebase?: boolean;
};

export type OnlineCustomerSavedAddress = {
  id?: string;
  label?: string;
  recipientName?: string;
  phone?: string;
  formattedAddress?: string;
  isDefault?: boolean;
  structuredAddress?: Record<string, unknown>;
};

export type OnlineCustomerProfileRecord = {
  key: string;
  uid?: string;
  name: string;
  phone: string;
  email?: string;
  photoUrl?: string;
  authProvider?: "phone" | "google";
  address: string;
  structuredAddress?: Record<string, unknown> | null;
  savedAddresses?: OnlineCustomerSavedAddress[];
  garmentSizes?: Record<string, unknown>;
  refundPreference?: Record<string, unknown>;
  notificationPrefs?: Record<string, unknown>;
  walletBalance?: number;
  blocked?: boolean;
  blockedAt?: string;
  appLanguage?: string;
  createdAt?: string;
  updatedAt?: string;
};

export type MergedOnlineCustomer = {
  key: string;
  uid?: string;
  name: string;
  phone: string;
  email?: string;
  photoUrl?: string;
  authProvider?: "phone" | "google";
  address: string;
  structuredAddress?: Record<string, unknown> | null;
  savedAddresses?: OnlineCustomerSavedAddress[];
  savedAddressesCount?: number;
  garmentSizes?: Record<string, unknown>;
  refundPreference?: Record<string, unknown>;
  notificationPrefs?: Record<string, unknown>;
  walletBalance?: number;
  blocked?: boolean;
  blockedAt?: string;
  appLanguage?: string;
  orderCount: number;
  totalSpent: number;
  lastOrderAt?: string;
  createdAt?: string;
  updatedAt?: string;
  khataCustomerId?: string;
  khataBalance?: number;
};

export type ShopInventoryItem = {
  name: string;
  mrp: number;
  sale: number;
  cost: number;
  stock: number;
  category?: string;
};

export function sanitizeFirebaseKey(raw: string): string {
  return String(raw || "item")
    .trim()
    .replace(/[.#$\[\]/]/g, "_")
    .slice(0, 120);
}

function normalizePhone10(raw: string): string {
  const digits = String(raw || "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function normalizeName(raw: string): string {
  return String(raw || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function makeSlug(raw: string): string {
  return String(raw || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function newerIso(a?: string, b?: string): number {
  const ta = a ? new Date(a).getTime() : 0;
  const tb = b ? new Date(b).getTime() : 0;
  return (Number.isFinite(ta) ? ta : 0) - (Number.isFinite(tb) ? tb : 0);
}

// ============================================================================
// 1. Commerce Sync & Merge (Local Store <-> Supabase <-> Shop Cashbook/Sales)
// ============================================================================

function mapSupabaseOrderRow(row: Record<string, unknown>): OnlineOrderRecord {
  const addr = (row.address_snapshot as Record<string, unknown>) || {};
  const items = Array.isArray(row.items_snapshot)
    ? (row.items_snapshot as OnlineOrderRecord["items"])
    : [];
  const paymentMode = row.payment_method === "COD" ? "COD" : "ONLINE";

  return {
    orderId: String(row.order_id || ""),
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || row.created_at || new Date().toISOString()),
    currency: "INR",
    items,
    subtotal: Number(row.subtotal || 0),
    productDiscount: Number(row.product_discount || 0),
    couponDiscount: Number(row.coupon_discount || 0),
    couponCode: row.coupon_code ? String(row.coupon_code) : null,
    deliveryCharge: Number(row.delivery_charge || 0),
    platformFee: Number(row.platform_fee || 0),
    packagingFee: Number(row.packaging_fee || 0),
    finalTotal: Number(row.final_total || 0),
    finalTotalPaise: Number(row.final_total || 0) * 100,
    paymentMode,
    paymentMethod: String(row.payment_gateway_method || row.payment_method || paymentMode),
    advancePercentage: Number(row.advance_percentage || (paymentMode === "COD" ? 20 : 100)),
    advanceAmount: Number(row.advance_amount || 0),
    advanceAmountPaise: Number(row.advance_amount || 0) * 100,
    advancePaymentStatus: (row.advance_payment_status as OnlineOrderRecord["advancePaymentStatus"]) || "PENDING",
    advanceTransactionId: row.advance_transaction_id ? String(row.advance_transaction_id) : null,
    advancePaidAt: row.advance_paid_at ? String(row.advance_paid_at) : null,
    remainingCodAmount: Number(row.remaining_cod_amount || 0),
    codCollectedAmount: Number(row.cod_collected_amount || 0),
    codCollectionMethod: row.cod_collection_method ? String(row.cod_collection_method) : null,
    codCollectedAt: row.cod_collected_at ? String(row.cod_collected_at) : null,
    paymentStatus: (row.payment_status as OnlineOrderRecord["paymentStatus"]) || "PENDING",
    orderStatus: (row.order_status as OnlineOrderRecord["orderStatus"]) || "PENDING_PAYMENT",
    customer: {
      name: String(addr.name || "Online Customer"),
      phone: String(addr.phone || ""),
      address: String(addr.address || ""),
      addressLabel: addr.addressLabel ? String(addr.addressLabel) : undefined,
      note: addr.note ? String(addr.note) : undefined,
    },
  };
}

function toSupabaseOrderRow(o: OnlineOrderRecord) {
  return {
    order_id: o.orderId,
    subtotal: Math.round(o.subtotal || 0),
    product_discount: Math.round(o.productDiscount || 0),
    coupon_discount: Math.round(o.couponDiscount || 0),
    coupon_code: o.couponCode || null,
    delivery_charge: Math.round(o.deliveryCharge || 0),
    platform_fee: Math.round(o.platformFee || 0),
    packaging_fee: Math.round(o.packagingFee || 0),
    final_total: Math.round(o.finalTotal || 0),
    currency: o.currency || "INR",
    payment_method: o.paymentMode,
    payment_gateway_method: o.paymentMethod || o.paymentMode,
    advance_percentage: Math.round(o.advancePercentage || 100),
    advance_amount: Math.round(o.advanceAmount || 0),
    advance_payment_status: o.advancePaymentStatus || "PENDING",
    advance_transaction_id: o.advanceTransactionId || null,
    advance_paid_at: o.advancePaidAt || null,
    remaining_cod_amount: Math.round(o.remainingCodAmount || 0),
    cod_collected_amount: Math.round(o.codCollectedAmount || 0),
    cod_collection_method: o.codCollectionMethod || null,
    cod_collected_at: o.codCollectedAt || null,
    payment_status: o.paymentStatus || "PENDING",
    order_status: o.orderStatus || "PENDING_PAYMENT",
    items_snapshot: o.items || [],
    price_snapshot: {
      subtotal: o.subtotal,
      finalTotal: o.finalTotal,
      deliveryCharge: o.deliveryCharge,
      platformFee: o.platformFee,
      packagingFee: o.packagingFee,
    },
    address_snapshot: o.customer || {},
    created_at: o.createdAt,
    updated_at: o.updatedAt,
  };
}

export async function mergeOnlineSalesAndCashbookToUdhar(
  orders: OnlineOrderRecord[],
  transactions: PaymentTransactionRecord[],
  refunds: RefundRecord[]
): Promise<void> {
  const cashbookRows: Parameters<typeof insertShopCashbookEntries>[0] = [];
  const saleRows: Parameters<typeof insertShopSales>[0] = [];
  const deleteSaleIds: string[] = [];

  for (const tx of transactions) {
    if (tx.status !== "PAID" || tx.amountRupees <= 0) continue;
    const key = `online_${sanitizeFirebaseKey(tx.id)}`;
    const isCash = tx.paymentMethod.toLowerCase().includes("cash");
    const ts = new Date(tx.createdAt).getTime();
    cashbookRows.push({
      id: key,
      amount: tx.amountRupees,
      category: "Online Sales",
      mode: isCash ? "cash" : "online",
      remark: `Online ${tx.orderId} (${tx.transactionType.replace(/_/g, " ")})`,
      date: (tx.createdAt || new Date().toISOString()).slice(0, 10),
      type: "in",
      createdAt: Number.isFinite(ts) ? ts : Date.now(),
      source: "online",
      orderId: tx.orderId,
    });
  }

  for (const r of refunds) {
    if (r.refundAmount <= 0) continue;
    const key = `online_ref_${sanitizeFirebaseKey(r.id)}`;
    const ts = new Date(r.refundedAt).getTime();
    cashbookRows.push({
      id: key,
      amount: r.refundAmount,
      category: "Online Refund",
      mode: "online",
      remark: `Online Refund ${r.orderId}`,
      date: (r.refundedAt || new Date().toISOString()).slice(0, 10),
      type: "out",
      createdAt: Number.isFinite(ts) ? ts : Date.now(),
      source: "online",
      orderId: r.orderId,
    });
  }

  for (const o of orders) {
    const key = `online_${sanitizeFirebaseKey(o.orderId)}`;
    if (o.orderStatus === "CANCELLED" || o.orderStatus === "PENDING_PAYMENT") {
      deleteSaleIds.push(key);
      continue;
    }
    const ts = new Date(o.createdAt).getTime();
    const summaryName =
      o.items && o.items.length > 0
        ? o.items.map((i) => `${i.name} x${i.qty}`).join(", ")
        : `Online Order ${o.orderId}`;
    saleRows.push({
      id: key,
      productName: summaryName,
      mrp: o.subtotal || o.finalTotal,
      salePrice: o.finalTotal,
      quantity: 1,
      sale: o.finalTotal,
      date: (o.createdAt || new Date().toISOString()).slice(0, 10),
      createdAt: Number.isFinite(ts) ? ts : Date.now(),
      customerName: o.customer?.name || "Online Customer",
      paymentMethod: o.paymentMode === "COD" ? "COD" : "Online",
      invoiceNo: o.orderId,
      saleType: "cash",
      source: "online",
      orderId: o.orderId,
    });
  }

  try {
    await Promise.all([
      cashbookRows.length > 0 ? insertShopCashbookEntries(cashbookRows) : Promise.resolve(),
      saleRows.length > 0 ? insertShopSales(saleRows) : Promise.resolve(),
      deleteSaleIds.length > 0 ? deleteShopSalesByIds(deleteSaleIds) : Promise.resolve(),
    ]);
    if (
      (cashbookRows.length > 0 || saleRows.length > 0 || deleteSaleIds.length > 0) &&
      typeof window !== "undefined"
    ) {
      triggerActionRefresh();
    }
  } catch {
    // Non-blocking if shop_* tables have not been migrated yet
  }
}

export async function recordOnlineAmountToSupabase(
  txKey: string,
  amount: number
): Promise<void> {
  if (!supabase || amount <= 0) return;
  try {
    const markerId = `online_amt_${sanitizeFirebaseKey(txKey)}`;
    const alreadySynced = await hasShopCompletedBillMarker(markerId);
    if (alreadySynced) return;
    const { error } = await supabase.from("amount_value").insert({ amount });
    if (!error) {
      await markShopCompletedBill(markerId, null).catch(() => {});
    }
  } catch {
    // Non-blocking fallback
  }
}

export async function syncOnlineCommerce(localPayload: {
  orders: OnlineOrderRecord[];
  transactions: PaymentTransactionRecord[];
  refunds: RefundRecord[];
  settings: PaymentAndChargeSettings;
  connected: boolean;
}): Promise<{
  orders: OnlineOrderRecord[];
  transactions: PaymentTransactionRecord[];
  refunds: RefundRecord[];
  settings: PaymentAndChargeSettings;
  status: SyncStatusSummary;
}> {
  let supabaseConnected = false;
  let supabaseNote: string | undefined;

  const orderMap = new Map<string, OnlineOrderRecord>();
  const txMap = new Map<string, PaymentTransactionRecord>();
  const refundMap = new Map<string, RefundRecord>();
  let mergedSettings = localPayload.settings || DEFAULT_PAYMENT_CHARGE_SETTINGS;

  for (const o of localPayload.orders) orderMap.set(o.orderId, o);
  for (const t of localPayload.transactions) txMap.set(t.id, t);
  for (const r of localPayload.refunds) refundMap.set(r.id, r);

  if (supabase) {
    try {
      const [ordersRes, txRes, refRes, setRes, couponsRes] = await Promise.all([
        supabase.from("orders").select("*").order("created_at", { ascending: false }),
        supabase
          .from("payment_transactions")
          .select("*")
          .order("created_at", { ascending: false }),
        supabase
          .from("refund_records")
          .select("*")
          .order("refunded_at", { ascending: false }),
        supabase
          .from("payment_charge_settings")
          .select("*")
          .eq("id", "default")
          .maybeSingle(),
        supabase
          .from("online_coupons")
          .select("*")
          .order("created_at", { ascending: false }),
      ]);

      if (!ordersRes.error) {
        supabaseConnected = true;
        for (const row of (ordersRes.data || []) as Record<string, unknown>[]) {
          const mapped = mapSupabaseOrderRow(row);
          if (!mapped.orderId) continue;
          const existing = orderMap.get(mapped.orderId);
          if (!existing || newerIso(mapped.updatedAt, existing.updatedAt) > 0) {
            orderMap.set(mapped.orderId, mapped);
          }
        }
      } else {
        supabaseNote = describeSupabaseError(ordersRes.error);
      }

      if (!txRes.error && Array.isArray(txRes.data)) {
        for (const row of txRes.data as Record<string, unknown>[]) {
          const id = String(row.id || "");
          if (!id || txMap.has(id)) continue;
          txMap.set(id, {
            id,
            orderId: String(row.order_id || ""),
            transactionType:
              (row.transaction_type as PaymentTransactionRecord["transactionType"]) ||
              "PREPAID_FULL",
            paymentMethod: String(row.payment_method || ""),
            gatewayTransactionId: String(row.gateway_transaction_id || ""),
            amountPaise: Number(row.amount_paise || 0),
            amountRupees: Math.round(Number(row.amount_paise || 0) / 100),
            currency: "INR",
            status: (row.status as PaymentTransactionRecord["status"]) || "PAID",
            verifiedBy:
              (row.verified_by as PaymentTransactionRecord["verifiedBy"]) ||
              "SERVER_VERIFY",
            createdAt: String(row.created_at || new Date().toISOString()),
          });
        }
      }

      if (!refRes.error && Array.isArray(refRes.data)) {
        for (const row of refRes.data as Record<string, unknown>[]) {
          const id = String(row.id || "");
          if (!id || refundMap.has(id)) continue;
          refundMap.set(id, {
            id,
            orderId: String(row.order_id || ""),
            originalTransactionId: row.original_transaction_id
              ? String(row.original_transaction_id)
              : undefined,
            refundAmountPaise: Number(row.refund_amount_paise || 0),
            refundAmount: Math.round(Number(row.refund_amount_paise || 0) / 100),
            cancellationFee: Math.round(Number(row.cancellation_fee_paise || 0) / 100),
            refundTransactionId: String(row.refund_transaction_id || ""),
            status: "PROCESSED",
            reason: String(row.reason || "Refund processed"),
            refundedAt: String(row.refunded_at || new Date().toISOString()),
          });
        }
      }

      if (!setRes.error && setRes.data) {
        const s = setRes.data as Record<string, unknown>;
        if (newerIso(String(s.updated_at || ""), mergedSettings.updatedAt) > 0) {
          mergedSettings = {
            ...mergedSettings,
            deliveryEnabled: Boolean(s.delivery_enabled),
            standardDeliveryFee: Math.round(Number(s.standard_delivery_fee_paise || 0) / 100),
            freeDeliveryThreshold: Math.round(
              Number(s.free_delivery_threshold_paise || 0) / 100
            ),
            defaultEstimatedDelivery: String(
              s.default_estimated_delivery || mergedSettings.defaultEstimatedDelivery
            ),
            pinCodeRules: Array.isArray(s.pin_code_rules)
              ? (s.pin_code_rules as PaymentAndChargeSettings["pinCodeRules"])
              : mergedSettings.pinCodeRules,
            platformFeeEnabled: Boolean(s.platform_fee_enabled),
            platformFee: Math.round(Number(s.platform_fee_paise || 0) / 100),
            packagingFeeEnabled: Boolean(s.packaging_fee_enabled),
            packagingFee: Math.round(Number(s.packaging_fee_paise || 0) / 100),
            codEnabled: Boolean(s.cod_enabled),
            codAdvancePercentage: Number(s.cod_advance_percentage || 20),
            codMinOrderAmount: Math.round(Number(s.cod_min_order_paise || 0) / 100),
            codMaxOrderAmount: Math.round(Number(s.cod_max_order_paise || 0) / 100),
            allowPartialCodCollection: Boolean(s.allow_partial_cod_collection),
            prepaidEnabled: Boolean(s.prepaid_enabled),
            prepaidAdvancePercentage: Number(s.prepaid_advance_percentage || 100),
            coupons: Array.isArray(s.coupons)
              ? (s.coupons as PaymentAndChargeSettings["coupons"])
              : mergedSettings.coupons,
            refundPolicy:
              s.refund_policy && typeof s.refund_policy === "object"
                ? {
                    ...mergedSettings.refundPolicy,
                    ...(s.refund_policy as PaymentAndChargeSettings["refundPolicy"]),
                  }
                : mergedSettings.refundPolicy,
            updatedAt: String(s.updated_at || mergedSettings.updatedAt),
          };
        }
      }

      if (!couponsRes.error && Array.isArray(couponsRes.data)) {
        mergedSettings = {
          ...mergedSettings,
          coupons: (couponsRes.data as Record<string, unknown>[]).map((r) => {
            const type =
              String(r.discount_type || "").toUpperCase() === "FLAT"
                ? "FLAT"
                : "PERCENT";
            return {
              id: r.id ? String(r.id) : undefined,
              code: String(r.code || "").trim().toUpperCase(),
              type,
              value: Math.max(0, Number(r.discount_value || 0)),
              minOrderAmount: Math.max(0, Number(r.min_order_amount || 0)),
              maxDiscount:
                type === "PERCENT" &&
                r.max_discount_amount != null &&
                Number(r.max_discount_amount) > 0
                  ? Number(r.max_discount_amount)
                  : null,
              startDate: r.start_date ? String(r.start_date) : null,
              expiresAt: r.expiry_date ? String(r.expiry_date) : null,
              usageLimit:
                r.usage_limit != null && Number(r.usage_limit) >= 1
                  ? Math.floor(Number(r.usage_limit))
                  : null,
              perCustomerLimit: Math.max(
                1,
                Math.floor(Number(r.per_customer_limit || 1))
              ),
              usedCount: Math.max(0, Math.floor(Number(r.used_count || 0))),
              active: typeof r.is_active === "boolean" ? r.is_active : true,
              description: r.description ? String(r.description) : "",
              createdAt: r.created_at ? String(r.created_at) : null,
              updatedAt: r.updated_at ? String(r.updated_at) : null,
            };
          }),
        };
      }
    } catch (err: unknown) {
      supabaseNote = err instanceof Error ? err.message : "Supabase unreachable";
    }
  }

  const orders = Array.from(orderMap.values()).sort(
    (a, b) => newerIso(b.createdAt, a.createdAt)
  );
  const transactions = Array.from(txMap.values()).sort(
    (a, b) => newerIso(b.createdAt, a.createdAt)
  );
  const refunds = Array.from(refundMap.values()).sort(
    (a, b) => newerIso(b.refundedAt, a.refundedAt)
  );

  await mergeOnlineSalesAndCashbookToUdhar(orders, transactions, refunds);

  if (supabase && supabaseConnected) {
    try {
      if (orders.length > 0) {
        await supabase.from("orders").upsert(orders.map(toSupabaseOrderRow), {
          onConflict: "order_id",
        });
      }
      if (transactions.length > 0) {
        await supabase.from("payment_transactions").upsert(
          transactions.map((t) => ({
            id: t.id,
            order_id: t.orderId,
            transaction_type: t.transactionType,
            payment_method: t.paymentMethod,
            gateway_transaction_id: t.gatewayTransactionId,
            amount_paise: t.amountPaise || Math.round(t.amountRupees * 100),
            currency: t.currency || "INR",
            status: t.status,
            verified_by: t.verifiedBy,
            created_at: t.createdAt,
          })),
          { onConflict: "id" }
        );
      }
      if (refunds.length > 0) {
        await supabase.from("refund_records").upsert(
          refunds.map((r) => ({
            id: r.id,
            order_id: r.orderId,
            original_transaction_id: r.originalTransactionId || null,
            refund_amount_paise: r.refundAmountPaise || Math.round(r.refundAmount * 100),
            cancellation_fee_paise: Math.round((r.cancellationFee || 0) * 100),
            refund_transaction_id: r.refundTransactionId,
            status: r.status,
            reason: r.reason,
            refunded_at: r.refundedAt,
          })),
          { onConflict: "id" }
        );
      }
      await supabase.from("payment_charge_settings").upsert(
        {
          id: "default",
          delivery_enabled: mergedSettings.deliveryEnabled,
          standard_delivery_fee_paise: Math.round(mergedSettings.standardDeliveryFee * 100),
          free_delivery_threshold_paise: Math.round(
            mergedSettings.freeDeliveryThreshold * 100
          ),
          default_estimated_delivery: mergedSettings.defaultEstimatedDelivery,
          pin_code_rules: mergedSettings.pinCodeRules,
          platform_fee_enabled: mergedSettings.platformFeeEnabled,
          platform_fee_paise: Math.round(mergedSettings.platformFee * 100),
          packaging_fee_enabled: mergedSettings.packagingFeeEnabled,
          packaging_fee_paise: Math.round(mergedSettings.packagingFee * 100),
          cod_enabled: mergedSettings.codEnabled,
          cod_advance_percentage: mergedSettings.codAdvancePercentage,
          cod_min_order_paise: Math.round(mergedSettings.codMinOrderAmount * 100),
          cod_max_order_paise: Math.round(mergedSettings.codMaxOrderAmount * 100),
          allow_partial_cod_collection: mergedSettings.allowPartialCodCollection,
          prepaid_enabled: mergedSettings.prepaidEnabled,
          prepaid_advance_percentage: mergedSettings.prepaidAdvancePercentage,
          coupons: mergedSettings.coupons,
          refund_policy: mergedSettings.refundPolicy,
          updated_at: mergedSettings.updatedAt,
        },
        { onConflict: "id" }
      );
    } catch {
      // Non-blocking sync
    }
  }

  return {
    orders,
    transactions,
    refunds,
    settings: mergedSettings,
    status: {
      firebaseConnected: supabaseConnected,
      supabaseConnected,
      supabaseNote,
      localStoreConnected: localPayload.connected,
      lastSyncedAt: new Date().toISOString(),
    },
  };
}

// ============================================================================
// 2. Online Products <-> Supabase online_products + Shop Inventory (shop_products)
// ============================================================================

export async function syncOnlineProductsWithShop(
  sheetProducts: OnlineProduct[]
): Promise<{
  products: MergedOnlineProduct[];
  shopInventory: ShopInventoryItem[];
}> {
  const bySlug = new Map<string, OnlineProduct>();
  for (const p of sheetProducts) {
    if (p.slug) bySlug.set(p.slug, p);
  }

  const shopInventory: ShopInventoryItem[] = [];
  const shopByKey = new Map<string, ShopInventoryItem>();

  try {
    const shopRaw = await fetchProductsRawMap();
    for (const raw of Object.values(shopRaw ?? {})) {
      const name = String(raw.name || "").trim();
      if (!name) continue;
      const item: ShopInventoryItem = {
        name,
        mrp: Number(raw.mrp || 0),
        sale: Number(raw.sale || raw.mrp || 0),
        cost: Number(raw.cost || 0),
        stock: Number(raw.stock || 0),
        category: raw.category ? String(raw.category) : undefined,
      };
      shopInventory.push(item);
      shopByKey.set(normalizeName(name), item);
      shopByKey.set(makeSlug(name), item);
    }
  } catch {
    // Non-blocking
  }

  if (supabase) {
    try {
      const { data, error } = await supabase.from("online_products").select("*");
      if (!error && Array.isArray(data)) {
        for (const row of data as Record<string, unknown>[]) {
          const slug = String(row.slug || "");
          if (!slug || bySlug.has(slug)) continue;
          const price = Number(row.price || 0);
          const sellingPrice = row.selling_price ? Number(row.selling_price) : price;
          bySlug.set(slug, {
            slug,
            name: String(row.name || ""),
            price,
            sellingPrice,
            discountPercent:
              price > 0 && sellingPrice ? Math.round(((price - sellingPrice) / price) * 100) : 0,
            category: row.category ? String(row.category) : undefined,
            image: String(row.image || ""),
            quantity: row.quantity !== undefined ? Number(row.quantity) : undefined,
          });
        }
      }
    } catch {
      // Non-blocking
    }
  }

  const mergedList = Array.from(bySlug.values());

  if (supabase && mergedList.length > 0) {
    try {
      await supabase.from("online_products").upsert(
        mergedList.map((p) => ({
          slug: p.slug,
          name: p.name,
          price: p.price || 0,
          selling_price: p.sellingPrice || p.price || 0,
          category: p.category || null,
          image: p.image || "",
          quantity: p.quantity ?? 0,
          updated_at: new Date().toISOString(),
        })),
        { onConflict: "slug" }
      );
    } catch {
      // Non-blocking
    }
  }

  const enriched: MergedOnlineProduct[] = mergedList.map((p) => {
    const match =
      shopByKey.get(normalizeName(p.name)) || shopByKey.get(makeSlug(p.slug));
    return {
      ...p,
      syncedToFirebase: true,
      ...(match
        ? {
            shopName: match.name,
            shopStock: match.stock,
            shopCost: match.cost,
            shopMrp: match.mrp,
          }
        : {}),
    };
  });

  return {
    products: enriched,
    shopInventory: shopInventory.sort((a, b) => a.name.localeCompare(b.name)),
  };
}

export async function saveOnlineProductToFirebaseAndSupabase(
  product: OnlineProduct
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from("online_products").upsert(
    {
      slug: product.slug,
      name: product.name,
      price: product.price || 0,
      selling_price: product.sellingPrice || product.price || 0,
      category: product.category || null,
      image: product.image || "",
      quantity: product.quantity ?? 0,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "slug" }
  );
  if (error) {
    throw new Error(describeSupabaseError(error, "Failed to save online product"));
  }
}

export async function deleteOnlineProductFromFirebaseAndSupabase(
  slug: string
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from("online_products").delete().eq("slug", slug);
  if (error) {
    throw new Error(describeSupabaseError(error, "Failed to delete online product"));
  }
}

// ============================================================================
// 3. Gallery Sync & Merge (Local JSON <-> Supabase online_gallery)
// ============================================================================

export async function syncOnlineGallery(
  localImages: OnlineGalleryImage[]
): Promise<OnlineGalleryImage[]> {
  const byUrl = new Map<string, OnlineGalleryImage>();
  for (const img of localImages) {
    const clean = img.url.trim();
    if (clean) byUrl.set(clean.toLowerCase(), { ...img, url: clean });
  }

  if (supabase) {
    try {
      const { data, error } = await supabase.from("online_gallery").select("*");
      if (!error && Array.isArray(data)) {
        for (const row of data as Record<string, unknown>[]) {
          const clean = String(row.url || "").trim();
          if (clean && !byUrl.has(clean.toLowerCase())) {
            byUrl.set(clean.toLowerCase(), {
              id: String(row.id || `IMG-${Date.now()}`),
              url: clean,
              label: row.label ? String(row.label) : undefined,
              createdAt: String(row.created_at || new Date().toISOString()),
            });
          }
        }
      }
    } catch {
      // Non-blocking
    }
  }

  const merged = Array.from(byUrl.values()).sort(
    (a, b) => newerIso(b.createdAt, a.createdAt)
  );

  if (supabase && merged.length > 0) {
    try {
      await supabase.from("online_gallery").upsert(
        merged.map((img) => ({
          id: img.id,
          url: img.url,
          label: img.label || null,
          created_at: img.createdAt,
        })),
        { onConflict: "url" }
      );
    } catch {
      // Non-blocking
    }
  }

  return merged;
}

export async function saveOnlineGalleryToFirebaseAndSupabase(
  img: OnlineGalleryImage
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from("online_gallery").upsert(
    {
      id: img.id,
      url: img.url,
      label: img.label || null,
      created_at: img.createdAt,
    },
    { onConflict: "url" }
  );
  if (error) {
    throw new Error(describeSupabaseError(error, "Failed to save gallery image"));
  }
}

export async function deleteOnlineGalleryFromFirebaseAndSupabase(
  id: string
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from("online_gallery").delete().eq("id", id);
  if (error) {
    throw new Error(describeSupabaseError(error, "Failed to delete gallery image"));
  }
}

// ============================================================================
// 4. Online Customers <-> Udhar Khata Customers (Supabase shop_customers + online_customers)
// ============================================================================

export async function mergeOnlineCustomersWithKhata(
  orders: OnlineOrderRecord[],
  _registeredProfiles: OnlineCustomerProfileRecord[] = [],
  _options: { writeBack?: boolean } = {}
): Promise<MergedOnlineCustomer[]> {
  let khataList: KhataCustomer[] = [];
  try {
    const rawCustomers = await fetchCustomersRawMap();
    khataList = buildKhata(rawCustomers).customers;
  } catch {
    khataList = [];
  }

  const khataByPhone = new Map<string, KhataCustomer>();
  const khataByName = new Map<string, KhataCustomer>();
  for (const kc of khataList) {
    const phone10 = normalizePhone10(kc.phone);
    if (phone10.length === 10) khataByPhone.set(phone10, kc);
    const nName = normalizeName(kc.name);
    if (nName) khataByName.set(nName, kc);
  }

  const map = new Map<string, MergedOnlineCustomer>();

  const findMatchedKhata = (phone: string, name: string) => {
    const phone10 = normalizePhone10(phone);
    return (
      (phone10.length === 10 ? khataByPhone.get(phone10) : undefined) ||
      khataByName.get(normalizeName(name))
    );
  };

  const mergeProfileRecord = (
    p: OnlineCustomerProfileRecord,
    mergeOpts: { preferIncoming?: boolean } = {}
  ) => {
    const phone = String(p.phone || "").trim();
    const phone10 = normalizePhone10(phone);
    const email = p.email ? String(p.email).trim().toLowerCase() : undefined;
    const key =
      phone10 ||
      p.key ||
      (email ? sanitizeFirebaseKey(email) : "") ||
      (p.uid ? sanitizeFirebaseKey(p.uid) : "") ||
      normalizeName(p.name || "customer");
    if (!key) return;

    const existing =
      map.get(key) ||
      (p.key ? map.get(p.key) : undefined) ||
      (email
        ? Array.from(map.values()).find(
            (c) => c.email && c.email.toLowerCase() === email
          )
        : undefined) ||
      (p.uid
        ? Array.from(map.values()).find((c) => c.uid && c.uid === p.uid)
        : undefined);

    const matchedKhata = findMatchedKhata(phone, p.name || "");

    if (!existing) {
      map.set(key, {
        key,
        uid: p.uid,
        name: p.name || "Kherwal Member",
        phone: phone10 || phone,
        email,
        photoUrl: p.photoUrl,
        authProvider: p.authProvider,
        address: p.address || "",
        structuredAddress: p.structuredAddress ?? null,
        savedAddresses: Array.isArray(p.savedAddresses) ? p.savedAddresses : undefined,
        savedAddressesCount: Array.isArray(p.savedAddresses)
          ? p.savedAddresses.length
          : undefined,
        garmentSizes: p.garmentSizes,
        refundPreference: p.refundPreference,
        notificationPrefs: p.notificationPrefs,
        walletBalance: p.walletBalance,
        blocked: Boolean(p.blocked),
        blockedAt: p.blockedAt,
        appLanguage: p.appLanguage,
        orderCount: 0,
        totalSpent: 0,
        createdAt: p.createdAt || p.updatedAt,
        updatedAt: p.updatedAt || p.createdAt,
        khataCustomerId: matchedKhata?.id,
        khataBalance: matchedKhata?.balance,
      });
    } else {
      if (existing.key !== key && phone10) {
        map.delete(existing.key);
        existing.key = key;
        map.set(key, existing);
      }
      if (p.uid && !existing.uid) existing.uid = p.uid;
      const tsDiff = newerIso(p.updatedAt, existing.updatedAt);
      const incomingIsNewer =
        tsDiff > 0 || (tsDiff === 0 && Boolean(mergeOpts.preferIncoming));
      if (p.name && (existing.name === "Customer" || existing.name === "Kherwal Member" || incomingIsNewer)) {
        existing.name = p.name;
      }
      if (phone10 || phone) {
        if (!existing.phone || incomingIsNewer) {
          existing.phone = phone10 || phone;
        }
      }
      if (email && (!existing.email || incomingIsNewer)) {
        existing.email = email;
      }
      if (p.photoUrl && (!existing.photoUrl || incomingIsNewer)) existing.photoUrl = p.photoUrl;
      if (p.authProvider && !existing.authProvider) existing.authProvider = p.authProvider;
      if (p.address && (!existing.address || incomingIsNewer)) {
        existing.address = p.address;
      }
      if (p.structuredAddress && (!existing.structuredAddress || incomingIsNewer)) {
        existing.structuredAddress = p.structuredAddress;
      }
      if (Array.isArray(p.savedAddresses) && p.savedAddresses.length > 0 && (!existing.savedAddresses?.length || incomingIsNewer)) {
        existing.savedAddresses = p.savedAddresses;
        existing.savedAddressesCount = p.savedAddresses.length;
      }
      if (p.garmentSizes && Object.keys(p.garmentSizes).length > 0) {
        existing.garmentSizes = p.garmentSizes;
      }
      if (p.refundPreference && Object.keys(p.refundPreference).length > 0) {
        existing.refundPreference = p.refundPreference;
      }
      if (p.notificationPrefs && Object.keys(p.notificationPrefs).length > 0) {
        existing.notificationPrefs = p.notificationPrefs;
      }
      if (typeof p.walletBalance === "number") {
        existing.walletBalance = p.walletBalance;
      }
      if (typeof p.blocked === "boolean" && (mergeOpts.preferIncoming || p.blocked)) {
        existing.blocked = p.blocked;
        existing.blockedAt = p.blocked ? p.blockedAt : undefined;
      }
      if (p.appLanguage) existing.appLanguage = p.appLanguage;
      if (p.createdAt && (!existing.createdAt || newerIso(existing.createdAt, p.createdAt) > 0)) {
        existing.createdAt = p.createdAt;
      }
      if (p.updatedAt && newerIso(p.updatedAt, existing.updatedAt) > 0) {
        existing.updatedAt = p.updatedAt;
      }
      if (matchedKhata && !existing.khataCustomerId) {
        existing.khataCustomerId = matchedKhata.id;
        existing.khataBalance = matchedKhata.balance;
      }
    }
  };

  // Supabase online_customers is the single source of truth.
  // Never inject fallback/local/order-derived rows when it is empty or fails.
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("online_customers")
    .select("*")
    .order("updated_at", { ascending: true });

  if (error || !Array.isArray(data) || data.length === 0) {
    return [];
  }

  for (const row of data as Record<string, unknown>[]) {
    const phoneOrKey = String(row.phone_or_key || "").trim();
    if (!phoneOrKey) continue;
    const notifPrefs =
      row.notification_prefs && typeof row.notification_prefs === "object"
        ? (row.notification_prefs as Record<string, unknown>)
        : undefined;
    const isBlocked =
      typeof row.blocked === "boolean"
        ? row.blocked
        : Boolean(notifPrefs?.blocked);
    const blockedAt =
      typeof row.blocked_at === "string"
        ? row.blocked_at
        : typeof notifPrefs?.blockedAt === "string"
          ? notifPrefs.blockedAt
          : undefined;
    mergeProfileRecord(
      {
        key: phoneOrKey,
        uid: row.uid ? String(row.uid) : undefined,
        name: String(row.name || "Kherwal Member"),
        phone: String(row.phone || ""),
        email: row.email ? String(row.email) : undefined,
        photoUrl: row.photo_url ? String(row.photo_url) : undefined,
        authProvider:
          row.auth_provider === "google" || row.auth_provider === "phone"
            ? row.auth_provider
            : undefined,
        address: String(row.address || ""),
        structuredAddress:
          row.structured_address && typeof row.structured_address === "object"
            ? (row.structured_address as Record<string, unknown>)
            : null,
        savedAddresses: Array.isArray(row.saved_addresses)
          ? (row.saved_addresses as OnlineCustomerSavedAddress[])
          : undefined,
        garmentSizes:
          row.garment_sizes && typeof row.garment_sizes === "object"
            ? (row.garment_sizes as Record<string, unknown>)
            : undefined,
        refundPreference:
          row.refund_preference && typeof row.refund_preference === "object"
            ? (row.refund_preference as Record<string, unknown>)
            : undefined,
        notificationPrefs: notifPrefs,
        walletBalance:
          typeof row.wallet_balance === "number"
            ? row.wallet_balance
            : undefined,
        blocked: isBlocked,
        blockedAt,
        appLanguage: row.app_language ? String(row.app_language) : undefined,
        createdAt: row.created_at ? String(row.created_at) : undefined,
        updatedAt: row.updated_at ? String(row.updated_at) : undefined,
      },
      { preferIncoming: true }
    );
  }

  // Enrich stats only for customers that actually exist in Supabase online_customers.
  for (const o of orders) {
    const phone = (o.customer.phone || "").trim();
    const phone10 = normalizePhone10(phone);
    const key = phone10 || normalizeName(o.customer.name || o.orderId);
    const spent = o.orderStatus === "CANCELLED" ? 0 : o.finalTotal || 0;
    const matchedKhata = findMatchedKhata(phone, o.customer.name || "");

    const existing = map.get(key);
    if (!existing) continue;

    existing.orderCount += 1;
    existing.totalSpent += spent;
    if (!existing.lastOrderAt || newerIso(o.createdAt, existing.lastOrderAt) > 0) {
      existing.lastOrderAt = o.createdAt;
      if (o.customer.address && !existing.address) existing.address = o.customer.address;
      if (o.customer.name && existing.name === "Kherwal Member") {
        existing.name = o.customer.name;
      }
    }
    if (matchedKhata && !existing.khataCustomerId) {
      existing.khataCustomerId = matchedKhata.id;
      existing.khataBalance = matchedKhata.balance;
    }
  }

  return Array.from(map.values()).sort((a, b) =>
    newerIso(
      b.lastOrderAt || b.updatedAt || b.createdAt,
      a.lastOrderAt || a.updatedAt || a.createdAt
    )
  );
}

export async function syncOnlineCustomerToKhata(
  customer: MergedOnlineCustomer
): Promise<string> {
  const created = await createCustomer({
    name: customer.name,
    phone: customer.phone || "0000000000",
    address: customer.address || "",
  });

  if (supabase) {
    try {
      await supabase.from("online_customers").upsert(
        {
          phone_or_key: customer.key,
          name: customer.name,
          phone: customer.phone || "",
          address: customer.address || "",
          khata_customer_id: created.id,
          order_count: customer.orderCount,
          total_spent: customer.totalSpent,
          last_order_at: customer.lastOrderAt || null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "phone_or_key" }
      );
    } catch {
      // Non-blocking
    }
  }

  return created.id;
}

export async function toggleOnlineCustomerBlock(
  customer: MergedOnlineCustomer,
  blocked: boolean
): Promise<void> {
  const nowIso = new Date().toISOString();

  if (supabase) {
    const nextPrefs = {
      ...(customer.notificationPrefs || {
        orderUpdates: true,
        offersAndPromos: true,
      }),
      blocked,
      blockedAt: blocked ? nowIso : null,
    };

    const matchKeys = Array.from(
      new Set(
        [
          customer.key,
          normalizePhone10(customer.phone),
          customer.email ? sanitizeFirebaseKey(customer.email.toLowerCase()) : "",
        ].filter(Boolean)
      )
    );

    let updatedSupabase = false;
    for (const k of matchKeys) {
      const { error } = await supabase
        .from("online_customers")
        .update({
          blocked,
          notification_prefs: nextPrefs,
          updated_at: nowIso,
        })
        .eq("phone_or_key", k);
      if (!error) {
        updatedSupabase = true;
      } else {
        const fallbackRes = await supabase
          .from("online_customers")
          .update({
            notification_prefs: nextPrefs,
            updated_at: nowIso,
          })
          .eq("phone_or_key", k);
        if (!fallbackRes.error) updatedSupabase = true;
      }
    }

    if (!updatedSupabase && customer.uid) {
      const { error } = await supabase
        .from("online_customers")
        .update({
          notification_prefs: nextPrefs,
          updated_at: nowIso,
        })
        .eq("uid", customer.uid);
      if (error) {
        throw new Error(describeSupabaseError(error, "Failed to update block status"));
      }
    }
  }

  try {
    await fetch("/api/online/customers", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        key: customer.key,
        email: customer.email,
        uid: customer.uid,
        blocked,
      }),
    });
  } catch {
    // Local file store optional
  }
}

export async function deleteOnlineCustomer(
  customer: MergedOnlineCustomer
): Promise<void> {
  if (!supabase) {
    throw new Error("Supabase is not configured. Cannot delete customer.");
  }

  const cleanPhone10 = normalizePhone10(customer.phone);
  const candidateKeys = Array.from(
    new Set(
      [
        customer.key,
        cleanPhone10,
        customer.email ? sanitizeFirebaseKey(customer.email.toLowerCase()) : "",
        customer.uid ? sanitizeFirebaseKey(customer.uid) : "",
      ].filter(Boolean)
    )
  );

  if (candidateKeys.length > 0) {
    const { error } = await supabase
      .from("online_customers")
      .delete()
      .in("phone_or_key", candidateKeys);
    if (error) {
      throw new Error(describeSupabaseError(error, "Failed to delete customer from Supabase"));
    }
  }

  if (cleanPhone10) {
    const { error } = await supabase
      .from("online_customers")
      .delete()
      .eq("phone", cleanPhone10);
    if (error) {
      throw new Error(describeSupabaseError(error, "Failed to delete customer by phone from Supabase"));
    }
  }

  const rawPhone = String(customer.phone || "").trim();
  if (rawPhone && rawPhone !== cleanPhone10) {
    const { error } = await supabase
      .from("online_customers")
      .delete()
      .eq("phone", rawPhone);
    if (error) {
      throw new Error(describeSupabaseError(error, "Failed to delete customer by raw phone from Supabase"));
    }
  }

  if (customer.uid) {
    const { error } = await supabase
      .from("online_customers")
      .delete()
      .eq("uid", customer.uid);
    if (error) {
      throw new Error(describeSupabaseError(error, "Failed to delete customer by UID from Supabase"));
    }
  }

  if (customer.email) {
    const { error } = await supabase
      .from("online_customers")
      .delete()
      .eq("email", customer.email.toLowerCase());
    if (error) {
      throw new Error(describeSupabaseError(error, "Failed to delete customer by email from Supabase"));
    }
  }

  // Confirm the customer row was actually removed from Supabase (catches RLS blocks)
  if (customer.key) {
    const { data: remaining, error: checkErr } = await supabase
      .from("online_customers")
      .select("phone_or_key")
      .eq("phone_or_key", customer.key)
      .limit(1);
    if (checkErr) {
      throw new Error(describeSupabaseError(checkErr, "Failed to verify customer deletion in Supabase"));
    }
    if (Array.isArray(remaining) && remaining.length > 0) {
      throw new Error(
        "Customer still exists in Supabase online_customers. Check DELETE RLS policy."
      );
    }
  }

  try {
    await fetch("/api/online/customers", {
      method: "DELETE",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        key: customer.key,
        email: customer.email,
        uid: customer.uid,
        phone: customer.phone,
      }),
    });
  } catch {
    // Local file store cleanup is best-effort after Supabase confirms deletion
  }
}

// ============================================================================
// 5. Online Categories <-> Supabase online_categories
// ============================================================================

export async function syncOnlineCategories(
  products: OnlineProduct[]
): Promise<OnlineCategory[]> {
  const byId = new Map<string, OnlineCategory>();
  for (const c of ONLINE_CATEGORIES) {
    byId.set(c.id.toLowerCase(), c);
  }

  if (supabase) {
    try {
      const { data, error } = await supabase.from("online_categories").select("*");
      if (!error && Array.isArray(data)) {
        for (const row of data as Record<string, unknown>[]) {
          const id = String(row.id || "").trim();
          const name = String(row.name || "").trim();
          if (!id || !name) continue;
          byId.set(id.toLowerCase(), {
            id,
            name,
            subtitle: String(row.subtitle || "Online Category"),
            color: String(row.color || "bg-indigo-500"),
            image: String(row.image || ""),
          });
        }
      }
    } catch {
      // Non-blocking
    }
  }

  const existingNames = new Set(
    Array.from(byId.values()).map((c) => c.name.trim().toLowerCase())
  );
  for (const p of products) {
    const rawName = (p.category || "").trim();
    if (!rawName) continue;
    const key = rawName.toLowerCase();
    if (existingNames.has(key) || byId.has(makeSlug(rawName))) continue;
    const id = makeSlug(rawName) || key;
    byId.set(id, {
      id,
      name: rawName,
      subtitle: "Catalog Category",
      color: "bg-indigo-500",
      image: p.image || "",
    });
    existingNames.add(key);
  }

  const merged = Array.from(byId.values());

  if (supabase && merged.length > 0) {
    try {
      await supabase.from("online_categories").upsert(
        merged.map((c) => ({
          id: c.id,
          name: c.name,
          subtitle: c.subtitle || "",
          color: c.color || "bg-indigo-500",
          image: c.image || "",
          updated_at: new Date().toISOString(),
        })),
        { onConflict: "id" }
      );
    } catch {
      // Non-blocking
    }
  }

  return merged;
}

export async function saveOnlineCategoryToDb(
  category: OnlineCategory
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from("online_categories").upsert(
    {
      id: category.id,
      name: category.name,
      subtitle: category.subtitle || "",
      color: category.color || "bg-indigo-500",
      image: category.image || "",
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" }
  );
  if (error) {
    throw new Error(describeSupabaseError(error, "Failed to save online category"));
  }
}

export async function deleteOnlineCategoryFromDb(id: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from("online_categories").delete().eq("id", id);
  if (error) {
    throw new Error(describeSupabaseError(error, "Failed to delete online category"));
  }
}

// ============================================================================
// 6. Direct DB Persistence Helpers for Orders & Settings
// ============================================================================

export async function saveOnlineOrderMutationToDb(params: {
  order: OnlineOrderRecord;
  transaction?: PaymentTransactionRecord;
  refund?: RefundRecord | null;
}): Promise<void> {
  const { order, transaction, refund } = params;

  await mergeOnlineSalesAndCashbookToUdhar(
    [order],
    transaction ? [transaction] : [],
    refund ? [refund] : []
  );

  if (supabase) {
    await supabase
      .from("orders")
      .upsert(toSupabaseOrderRow(order), { onConflict: "order_id" });
    if (transaction) {
      await supabase.from("payment_transactions").upsert(
        {
          id: transaction.id,
          order_id: transaction.orderId,
          transaction_type: transaction.transactionType,
          payment_method: transaction.paymentMethod,
          gateway_transaction_id: transaction.gatewayTransactionId,
          amount_paise:
            transaction.amountPaise || Math.round(transaction.amountRupees * 100),
          currency: transaction.currency || "INR",
          status: transaction.status,
          verified_by: transaction.verifiedBy,
          created_at: transaction.createdAt,
        },
        { onConflict: "id" }
      );
    }
    if (refund) {
      await supabase.from("refund_records").upsert(
        {
          id: refund.id,
          order_id: refund.orderId,
          original_transaction_id: refund.originalTransactionId || null,
          refund_amount_paise:
            refund.refundAmountPaise || Math.round(refund.refundAmount * 100),
          cancellation_fee_paise: Math.round((refund.cancellationFee || 0) * 100),
          refund_transaction_id: refund.refundTransactionId,
          status: refund.status,
          reason: refund.reason,
          refunded_at: refund.refundedAt,
        },
        { onConflict: "id" }
      );
    }
  }
}

export async function saveOnlineSettingsToDb(
  settings: PaymentAndChargeSettings
): Promise<void> {
  const next = { ...settings, updatedAt: new Date().toISOString() };
  if (!supabase) return;
  const { error } = await supabase.from("payment_charge_settings").upsert(
    {
      id: "default",
      delivery_enabled: next.deliveryEnabled,
      standard_delivery_fee_paise: Math.round(next.standardDeliveryFee * 100),
      free_delivery_threshold_paise: Math.round(next.freeDeliveryThreshold * 100),
      default_estimated_delivery: next.defaultEstimatedDelivery,
      pin_code_rules: next.pinCodeRules,
      platform_fee_enabled: next.platformFeeEnabled,
      platform_fee_paise: Math.round(next.platformFee * 100),
      packaging_fee_enabled: next.packagingFeeEnabled,
      packaging_fee_paise: Math.round(next.packagingFee * 100),
      cod_enabled: next.codEnabled,
      cod_advance_percentage: next.codAdvancePercentage,
      cod_min_order_paise: Math.round(next.codMinOrderAmount * 100),
      cod_max_order_paise: Math.round(next.codMaxOrderAmount * 100),
      allow_partial_cod_collection: next.allowPartialCodCollection,
      prepaid_enabled: next.prepaidEnabled,
      prepaid_advance_percentage: next.prepaidAdvancePercentage,
      coupons: next.coupons,
      refund_policy: next.refundPolicy,
      updated_at: next.updatedAt,
    },
    { onConflict: "id" }
  );
  if (error) {
    throw new Error(describeSupabaseError(error, "Failed to save online settings"));
  }
}

export function subscribeAdminOnlineRealtime(handlers: {
  onCommerceChange?: () => void;
  onCustomersChange?: () => void;
  onCatalogChange?: () => void;
  onGalleryChange?: () => void;
  onCouponsChange?: () => void;
}): () => void {
  if (!supabase) return () => {};

  const channel = supabase
    .channel("admin-online-realtime")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "orders" },
      () => handlers.onCommerceChange?.()
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "online_customers" },
      () => {
        if (handlers.onCustomersChange) handlers.onCustomersChange();
        else handlers.onCommerceChange?.();
      }
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "payment_charge_settings" },
      () => handlers.onCommerceChange?.()
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "online_coupons" },
      () => {
        handlers.onCouponsChange?.();
        handlers.onCommerceChange?.();
      }
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "online_products" },
      () => handlers.onCatalogChange?.()
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "online_categories" },
      () => handlers.onCatalogChange?.()
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "online_gallery" },
      () => handlers.onGalleryChange?.()
    )
    .subscribe();

  return () => {
    void supabase?.removeChannel(channel);
  };
}
