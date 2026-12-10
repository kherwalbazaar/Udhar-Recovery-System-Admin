import { NextRequest, NextResponse } from "next/server";
import type { CouponConfig, CouponRedemptionRecord } from "@/lib/online-types";
import { requireAdminApiAuth } from "@/lib/server/adminApiAuth";
import {
  listOnlineCommerceData,
  updateOnlinePaymentSettings,
} from "@/lib/server/onlineCommerceStore";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const DEFAULT_SUPABASE_URL = "https://fwzdgblpujqddqdlhpdr.supabase.co";
const DEFAULT_SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZ3emRnYmxwdWpxZGRxZGxocGRyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY0NzQwODEsImV4cCI6MjExMjA1MDA4MX0.dRcRSBCyp7MmV7qxBa3ruCo2w8aPtPbOU_smbmyZtGo";

function getSupabaseRestConfig() {
  const url = (
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    DEFAULT_SUPABASE_URL
  )
    .trim()
    .replace(/\/+$/, "");
  const key = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    DEFAULT_SUPABASE_ANON_KEY
  ).trim();
  return { url, key };
}

async function callSupabase<T>(
  path: string,
  init: RequestInit = {}
): Promise<{ ok: boolean; status: number; data: T | null; errorText?: string }> {
  const sb = getSupabaseRestConfig();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(`${sb.url}/rest/v1/${path}`, {
      ...init,
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        apikey: sb.key,
        Authorization: `Bearer ${sb.key}`,
        ...(init.headers || {}),
      },
      signal: controller.signal,
    });
    const text = await res.text();
    if (!res.ok) {
      return { ok: false, status: res.status, data: null, errorText: text };
    }
    if (!text) return { ok: true, status: res.status, data: null };
    return { ok: true, status: res.status, data: JSON.parse(text) as T };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      data: null,
      errorText: err instanceof Error ? err.message : "Supabase request failed",
    };
  } finally {
    clearTimeout(timer);
  }
}

function mapSupabaseCoupon(row: Record<string, unknown>): CouponConfig {
  const type =
    String(row.discount_type || "").toUpperCase() === "FLAT"
      ? "FLAT"
      : "PERCENT";
  return {
    id: row.id ? String(row.id) : undefined,
    code: String(row.code || "").trim().toUpperCase(),
    type,
    value: Math.max(0, Number(row.discount_value || 0)),
    minOrderAmount: Math.max(0, Number(row.min_order_amount || 0)),
    maxDiscount:
      type === "PERCENT" &&
      row.max_discount_amount != null &&
      Number(row.max_discount_amount) > 0
        ? Number(row.max_discount_amount)
        : null,
    startDate: row.start_date ? String(row.start_date) : null,
    expiresAt: row.expiry_date ? String(row.expiry_date) : null,
    usageLimit:
      row.usage_limit != null && Number(row.usage_limit) >= 1
        ? Math.floor(Number(row.usage_limit))
        : null,
    perCustomerLimit: Math.max(
      1,
      Math.floor(Number(row.per_customer_limit || 1))
    ),
    usedCount: Math.max(0, Math.floor(Number(row.used_count || 0))),
    active: typeof row.is_active === "boolean" ? row.is_active : true,
    description: row.description ? String(row.description) : "",
    createdAt: row.created_at ? String(row.created_at) : null,
    updatedAt: row.updated_at ? String(row.updated_at) : null,
  };
}

function parseSupabaseErrorMessage(raw?: string): string {
  if (!raw) return "Database operation failed.";
  try {
    const parsed = JSON.parse(raw) as { message?: string; details?: string; hint?: string };
    return parsed.message || parsed.details || parsed.hint || raw;
  } catch {
    return raw;
  }
}

function isMissingMigrationError(status: number, errorText?: string): boolean {
  const txt = (errorText || "").toLowerCase();
  return (
    status === 404 ||
    txt.includes("could not find the function") ||
    txt.includes("does not exist") ||
    txt.includes("schema cache")
  );
}

async function fetchTableCoupons(): Promise<{
  ok: boolean;
  migrationReady: boolean;
  coupons: CouponConfig[];
}> {
  const res = await callSupabase<Array<Record<string, unknown>>>(
    "online_coupons?select=*&order=created_at.desc"
  );
  if (res.ok && Array.isArray(res.data)) {
    return {
      ok: true,
      migrationReady: true,
      coupons: res.data.map(mapSupabaseCoupon).filter((c) => Boolean(c.code)),
    };
  }
  const missing = isMissingMigrationError(res.status, res.errorText);
  return { ok: false, migrationReady: !missing, coupons: [] };
}

async function syncFallbackSettingsToSupabase(coupons: CouponConfig[]) {
  await callSupabase("payment_charge_settings?id=eq.default", {
    method: "PATCH",
    body: JSON.stringify({
      coupons,
      updated_at: new Date().toISOString(),
    }),
  });
}

function normalizeCouponInput(raw: Partial<CouponConfig>): CouponConfig {
  const code = String(raw.code || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");
  if (!code) throw new Error("Coupon code is required.");
  const type = raw.type === "FLAT" ? "FLAT" : "PERCENT";
  const value = Number(raw.value || 0);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error("Discount value must be greater than 0.");
  }
  if (type === "PERCENT" && value > 100) {
    throw new Error("Percentage discount cannot exceed 100%.");
  }
  const startDate = raw.startDate ? String(raw.startDate).trim() : null;
  const expiresAt = raw.expiresAt ? String(raw.expiresAt).trim() : null;
  if (startDate && expiresAt && startDate.slice(0, 10) > expiresAt.slice(0, 10)) {
    throw new Error("Expiry date must be on or after the start date.");
  }
  const minOrderAmount = Math.max(0, Number(raw.minOrderAmount || 0));
  const maxDiscount =
    type === "PERCENT" &&
    raw.maxDiscount != null &&
    Number(raw.maxDiscount) > 0
      ? Number(raw.maxDiscount)
      : null;
  const usageLimit =
    raw.usageLimit != null && Number(raw.usageLimit) >= 1
      ? Math.floor(Number(raw.usageLimit))
      : null;
  const perCustomerLimit = Math.max(
    1,
    Math.floor(Number(raw.perCustomerLimit || 1))
  );

  return {
    id: raw.id ? String(raw.id) : undefined,
    code,
    type,
    value,
    minOrderAmount,
    maxDiscount,
    startDate,
    expiresAt,
    usageLimit,
    perCustomerLimit,
    usedCount: Math.max(0, Math.floor(Number(raw.usedCount || 0))),
    active: raw.active !== undefined ? Boolean(raw.active) : true,
    description: String(raw.description || "").trim(),
  };
}

export async function GET(req: NextRequest) {
  const auth = requireAdminApiAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const action = req.nextUrl.searchParams.get("action");
    if (action === "usage") {
      const couponId = req.nextUrl.searchParams.get("couponId") || "";
      const couponCode = (req.nextUrl.searchParams.get("code") || "").trim().toUpperCase();

      const [rpcRes, localData] = await Promise.all([
        callSupabase<Array<Record<string, unknown>>>(
          "rpc/admin_get_coupon_redemptions",
          {
            method: "POST",
            body: JSON.stringify({
              p_admin_email: auth.adminEmail,
              p_coupon_id: couponId || null,
              p_coupon_code: couponCode || null,
            }),
          }
        ),
        listOnlineCommerceData(),
      ]);

      const merged = new Map<string, CouponRedemptionRecord>();
      if (rpcRes.ok && Array.isArray(rpcRes.data)) {
        for (const r of rpcRes.data) {
          const orderId = String(r.order_id || "");
          const code = String(r.coupon_code || couponCode).toUpperCase();
          if (!orderId) continue;
          merged.set(`${code}::${orderId}`, {
            id: String(r.id || `RED-${orderId}`),
            couponId: String(r.coupon_id || couponId),
            couponCode: code,
            orderId,
            customerKey: String(r.customer_key || ""),
            customerUid: r.customer_uid ? String(r.customer_uid) : undefined,
            customerName: String(r.customer_name || "Online Customer"),
            customerPhone: String(r.customer_phone || ""),
            customerEmail: r.customer_email ? String(r.customer_email) : undefined,
            discountAmount: Number(r.discount_amount || 0),
            orderTotal: Number(r.order_total || 0),
            status: r.status === "CANCELLED" ? "CANCELLED" : "APPLIED",
            orderStatus: r.order_status ? String(r.order_status) : undefined,
            paymentStatus: r.payment_status ? String(r.payment_status) : undefined,
            redeemedAt: String(r.redeemed_at || new Date().toISOString()),
            releasedAt: r.released_at ? String(r.released_at) : null,
          });
        }
      }

      // Also include any confirmed local orders matching the code cleanly
      for (const o of localData.orders || []) {
        const orderCode = String(o.couponCode || "").trim().toUpperCase();
        if (!orderCode) continue;
        if (couponCode && orderCode !== couponCode) continue;
        if (!["CONFIRMED", "PACKED", "OUT_FOR_DELIVERY", "DELIVERED"].includes(o.orderStatus)) {
          continue;
        }
        const k = `${orderCode}::${o.orderId}`;
        if (!merged.has(k)) {
          merged.set(k, {
            id: `ORD-${o.orderId}`,
            couponId: couponId || `CPN-${orderCode}`,
            couponCode: orderCode,
            orderId: o.orderId,
            customerKey: o.customerKey || o.customer.phone || "",
            customerUid: o.customer.uid,
            customerName: o.customer.name || "Online Customer",
            customerPhone: o.customer.phone || "",
            customerEmail: o.customer.email,
            discountAmount: o.couponDiscount || 0,
            orderTotal: o.finalTotal || 0,
            status: "APPLIED",
            orderStatus: o.orderStatus,
            paymentStatus: o.paymentStatus,
            redeemedAt: o.advancePaidAt || o.createdAt,
            releasedAt: null,
          });
        }
      }

      const usage = Array.from(merged.values()).sort(
        (a, b) => new Date(b.redeemedAt).getTime() - new Date(a.redeemedAt).getTime()
      );
      return NextResponse.json(
        { usage },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      );
    }

    const tableRes = await fetchTableCoupons();
    if (tableRes.ok) {
      return NextResponse.json(
        { coupons: tableRes.coupons, migrationReady: true },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      );
    }

    const localData = await listOnlineCommerceData();
    return NextResponse.json(
      {
        coupons: localData.settings.coupons || [],
        migrationReady: tableRes.migrationReady,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to load coupons",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = requireAdminApiAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as Partial<CouponConfig>;
    const normalized = normalizeCouponInput(body);

    const rpcRes = await callSupabase<Record<string, unknown>>(
      "rpc/admin_upsert_online_coupon",
      {
        method: "POST",
        body: JSON.stringify({
          p_admin_email: auth.adminEmail,
          p_id: normalized.id || null,
          p_code: normalized.code,
          p_discount_type: normalized.type,
          p_discount_value: normalized.value,
          p_min_order_amount: normalized.minOrderAmount || 0,
          p_max_discount_amount: normalized.maxDiscount ?? null,
          p_start_date: normalized.startDate ?? null,
          p_expiry_date: normalized.expiresAt ?? null,
          p_usage_limit: normalized.usageLimit ?? null,
          p_per_customer_limit: normalized.perCustomerLimit || 1,
          p_description: normalized.description || "",
          p_is_active: normalized.active,
        }),
      }
    );

    if (rpcRes.ok && rpcRes.data) {
      const saved = mapSupabaseCoupon(rpcRes.data);
      const tableRes = await fetchTableCoupons();
      const coupons = tableRes.ok ? tableRes.coupons : [saved];
      await updateOnlinePaymentSettings({ coupons }).catch(() => {});
      return NextResponse.json({ coupon: saved, coupons, migrationReady: true });
    }

    if (!isMissingMigrationError(rpcRes.status, rpcRes.errorText)) {
      return NextResponse.json(
        { error: parseSupabaseErrorMessage(rpcRes.errorText) },
        { status: 400 }
      );
    }

    // Graceful fallback before SQL migration is run
    const localData = await listOnlineCommerceData();
    const existingList = localData.settings.coupons || [];
    const matchedIdx = existingList.findIndex(
      (c) =>
        (normalized.id && c.id === normalized.id) ||
        c.code.toUpperCase() === normalized.code
    );
    const saved: CouponConfig = {
      ...normalized,
      id:
        normalized.id ||
        (matchedIdx >= 0 ? existingList[matchedIdx].id : undefined) ||
        `CPN-${normalized.code}-${Date.now().toString(36).slice(-4)}`,
      usedCount:
        matchedIdx >= 0 ? Number(existingList[matchedIdx].usedCount || 0) : 0,
      updatedAt: new Date().toISOString(),
      createdAt:
        matchedIdx >= 0
          ? existingList[matchedIdx].createdAt || new Date().toISOString()
          : new Date().toISOString(),
    };
    const coupons =
      matchedIdx >= 0
        ? existingList.map((c, idx) => (idx === matchedIdx ? saved : c))
        : [saved, ...existingList];

    await Promise.all([
      updateOnlinePaymentSettings({ coupons }).catch(() => {}),
      syncFallbackSettingsToSupabase(coupons),
    ]);
    return NextResponse.json({ coupon: saved, coupons, migrationReady: false });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save coupon" },
      { status: 400 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = requireAdminApiAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      id?: string;
      code?: string;
      active: boolean;
    };
    const idOrCode = String(body.id || body.code || "").trim();
    if (!idOrCode) {
      return NextResponse.json(
        { error: "Coupon ID or code is required." },
        { status: 400 }
      );
    }

    const rpcRes = await callSupabase<Record<string, unknown>>(
      "rpc/admin_set_online_coupon_active",
      {
        method: "POST",
        body: JSON.stringify({
          p_admin_email: auth.adminEmail,
          p_id: idOrCode,
          p_is_active: Boolean(body.active),
        }),
      }
    );

    if (rpcRes.ok && rpcRes.data) {
      const saved = mapSupabaseCoupon(rpcRes.data);
      const tableRes = await fetchTableCoupons();
      const coupons = tableRes.ok ? tableRes.coupons : [saved];
      await updateOnlinePaymentSettings({ coupons }).catch(() => {});
      return NextResponse.json({ coupon: saved, coupons, migrationReady: true });
    }

    if (!isMissingMigrationError(rpcRes.status, rpcRes.errorText)) {
      return NextResponse.json(
        { error: parseSupabaseErrorMessage(rpcRes.errorText) },
        { status: 400 }
      );
    }

    const localData = await listOnlineCommerceData();
    const coupons = (localData.settings.coupons || []).map((c) =>
      c.id === idOrCode || c.code.toUpperCase() === idOrCode.toUpperCase()
        ? { ...c, active: Boolean(body.active), updatedAt: new Date().toISOString() }
        : c
    );
    await Promise.all([
      updateOnlinePaymentSettings({ coupons }).catch(() => {}),
      syncFallbackSettingsToSupabase(coupons),
    ]);
    return NextResponse.json({ coupons, migrationReady: false });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update coupon" },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const auth = requireAdminApiAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const idOrCode =
      req.nextUrl.searchParams.get("id") ||
      req.nextUrl.searchParams.get("code") ||
      "";
    if (!idOrCode.trim()) {
      return NextResponse.json(
        { error: "Coupon ID or code is required." },
        { status: 400 }
      );
    }

    const rpcRes = await callSupabase<boolean>("rpc/admin_delete_online_coupon", {
      method: "POST",
      body: JSON.stringify({
        p_admin_email: auth.adminEmail,
        p_id: idOrCode.trim(),
      }),
    });

    if (rpcRes.ok) {
      const tableRes = await fetchTableCoupons();
      const coupons = tableRes.ok ? tableRes.coupons : [];
      await updateOnlinePaymentSettings({ coupons }).catch(() => {});
      return NextResponse.json({ deleted: true, coupons, migrationReady: true });
    }

    if (!isMissingMigrationError(rpcRes.status, rpcRes.errorText)) {
      return NextResponse.json(
        { error: parseSupabaseErrorMessage(rpcRes.errorText) },
        { status: 400 }
      );
    }

    const localData = await listOnlineCommerceData();
    const coupons = (localData.settings.coupons || []).filter(
      (c) =>
        c.id !== idOrCode &&
        c.code.toUpperCase() !== idOrCode.trim().toUpperCase()
    );
    await Promise.all([
      updateOnlinePaymentSettings({ coupons }).catch(() => {}),
      syncFallbackSettingsToSupabase(coupons),
    ]);
    return NextResponse.json({ deleted: true, coupons, migrationReady: false });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete coupon" },
      { status: 400 }
    );
  }
}
