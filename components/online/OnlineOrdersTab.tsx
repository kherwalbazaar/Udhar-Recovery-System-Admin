"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  Banknote,
  CheckCircle2,
  Clock,
  MapPin,
  Package,
  Phone,
  Printer,
  RotateCcw,
  Search,
  ShoppingBag,
  Truck,
  X,
} from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import ShippingLabel, { type ShippingLabelData } from "@/components/ShippingLabel";
import { readCachedSettings } from "@/lib/settings";
import {
  recordOnlineAmountToSupabase,
  saveOnlineOrderMutationToDb,
} from "@/lib/online-sync";
import type {
  OnlineOrderRecord,
  OrderStatus,
  PaymentTransactionRecord,
  RefundRecord,
} from "@/lib/online-types";

const STATUS_BADGES: Record<string, string> = {
  PAID: "bg-emerald-100 text-emerald-700",
  FULLY_PAID: "bg-emerald-100 text-emerald-700",
  DELIVERED: "bg-emerald-100 text-emerald-700",
  CONFIRMED: "bg-indigo-100 text-indigo-700",
  PACKED: "bg-blue-100 text-blue-700",
  OUT_FOR_DELIVERY: "bg-purple-100 text-purple-700",
  PARTIAL_PAID: "bg-amber-100 text-amber-800",
  PENDING: "bg-slate-100 text-slate-700",
  PENDING_PAYMENT: "bg-slate-100 text-slate-700",
  REFUNDED: "bg-purple-100 text-purple-700",
  FAILED: "bg-rose-100 text-rose-700",
  CANCELLED: "bg-rose-100 text-rose-700",
  PROCESSED: "bg-emerald-100 text-emerald-700",
};

const COURIER_PRESETS = [
  "Kherwal Express",
  "India Post",
  "Delhivery",
  "Ekart Logistics",
  "DTDC",
] as const;

function StatusPill({ status }: { status: string }) {
  const cls = STATUS_BADGES[status] || "bg-slate-100 text-slate-700";
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${cls}`}>
      {status.replace(/_/g, " ")}
    </span>
  );
}

const fmtMoney = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

function formatShortDayMonth(date: Date): string {
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  return `${dd} - ${mm}`;
}

function splitAddressLines(address: string): string[] {
  const clean = String(address || "").trim();
  if (!clean) return ["Address not provided"];
  const parts = clean
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length <= 2) return [parts.join(", ")];
  const mid = Math.ceil(parts.length / 2);
  return [parts.slice(0, mid).join(", "), parts.slice(mid).join(", ")];
}

function buildInitialLabelData(order: OnlineOrderRecord): ShippingLabelData {
  const shopSettings = readCachedSettings().shop;
  const created = new Date(order.createdAt || Date.now());
  const validCreated = Number.isNaN(created.getTime()) ? new Date() : created;
  const cpd = new Date(validCreated.getTime() + 3 * 24 * 60 * 60 * 1000);
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const min = String(now.getMinutes()).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const yy = String(now.getFullYear()).slice(-2);

  const compactId = order.orderId.replace(/[^A-Z0-9]/gi, "").toUpperCase();
  const defaultAwb = `KB${compactId.slice(0, 12) || "000001"}`;

  return {
    serviceType: "STD",
    courierName: "Kherwal Express",
    orderId: order.orderId,
    paymentMode: order.paymentMode === "COD" ? "COD" : "PREPAID",
    zoneCode: "E",
    marketplaceName: "Kherwal Bazaar",
    awbNumber: defaultAwb,
    routingCode: "(Z) BHD/KNT",
    hbdDate: formatShortDayMonth(validCreated),
    cpdDate: formatShortDayMonth(cpd),
    customerName: (order.customer.name || "Customer").toUpperCase(),
    customerAddress: splitAddressLines(order.customer.address),
    customerPhone: order.customer.phone || "-",
    sellerName: (shopSettings.shopName || "KHERWAL BAZAAR").toUpperCase(),
    sellerAddress:
      shopSettings.address || "Bahanada, Khunta, Mayurbhanj, Odisha - 757104",
    sellerGstin: shopSettings.gstin || "21XXXXX0000X1Z5",
    items: (order.items || []).map((item, idx) => ({
      skuId: (item.slug || `ITEM-${idx + 1}`).toUpperCase(),
      description: item.name || "Product",
      qty: Number(item.qty || 1),
    })),
    sortCode: "B4",
    printedAt: `${hh}${min} hrs, ${dd}/${mm}/${yy}`,
  };
}

export default function OnlineOrdersTab({
  orders,
  transactions,
  refunds,
  loading,
  storeConnected,
  cloudConnected = false,
  onReload,
}: {
  orders: OnlineOrderRecord[];
  transactions: PaymentTransactionRecord[];
  refunds: RefundRecord[];
  loading: boolean;
  storeConnected: boolean;
  cloudConnected?: boolean;
  onReload: () => Promise<void>;
}) {
  const { showToast, confirmAction } = useToast();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const [collectOrder, setCollectOrder] = useState<OnlineOrderRecord | null>(null);
  const [collectAmount, setCollectAmount] = useState("");
  const [collectMethod, setCollectMethod] = useState<"Cash" | "UPI">("Cash");
  const [collectNote, setCollectNote] = useState("");
  const [collecting, setCollecting] = useState(false);

  const [printLabelData, setPrintLabelData] = useState<ShippingLabelData | null>(null);

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {
      ALL: orders.length,
      PENDING_PAYMENT: 0,
      CONFIRMED: 0,
      PACKED: 0,
      OUT_FOR_DELIVERY: 0,
      DELIVERED: 0,
      CANCELLED: 0,
    };
    let pendingCodTotal = 0;
    for (const o of orders) {
      counts[o.orderStatus] = (counts[o.orderStatus] || 0) + 1;
      if (o.paymentMode === "COD" && o.orderStatus !== "CANCELLED") {
        pendingCodTotal += Math.max(0, Number(o.remainingCodAmount || 0));
      }
    }
    return { counts, pendingCodTotal };
  }, [orders]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== "ALL" && o.orderStatus !== statusFilter) return false;
      if (!q) return true;
      return [
        o.orderId,
        o.customer.name,
        o.customer.phone,
        o.customer.address,
      ].some((v) => (v || "").toLowerCase().includes(q));
    });
  }, [orders, query, statusFilter]);

  const handleStatusChange = async (orderId: string, orderStatus: OrderStatus) => {
    setUpdatingId(orderId);
    try {
      const targetOrder = orders.find((o) => o.orderId === orderId);
      if (storeConnected) {
        const res = await fetch(
          `/api/online/orders/${encodeURIComponent(orderId)}/status`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ orderStatus }),
          }
        );
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error || "Failed to update status");
        if (json?.order) {
          await saveOnlineOrderMutationToDb({ order: json.order });
        }
      } else if (targetOrder) {
        if (
          orderStatus === "DELIVERED" &&
          targetOrder.paymentMode === "COD" &&
          targetOrder.remainingCodAmount > 0
        ) {
          throw new Error(
            `Collect remaining ₹${targetOrder.remainingCodAmount} COD before marking order DELIVERED.`
          );
        }
        await saveOnlineOrderMutationToDb({
          order: {
            ...targetOrder,
            orderStatus,
            updatedAt: new Date().toISOString(),
          },
        });
      }
      showToast("success", `Order ${orderId} marked ${orderStatus.replace(/_/g, " ")}.`);
      await onReload();
    } catch (err: unknown) {
      showToast("error", err instanceof Error ? err.message : "Failed to update order status");
    } finally {
      setUpdatingId(null);
    }
  };

  const openCollectModal = (order: OnlineOrderRecord) => {
    setCollectOrder(order);
    setCollectAmount(String(order.remainingCodAmount));
    setCollectMethod("Cash");
    setCollectNote("");
  };

  const openPrintLabelModal = (order: OnlineOrderRecord) => {
    setPrintLabelData(buildInitialLabelData(order));
  };

  const handleConfirmCodCollection = async (e: FormEvent) => {
    e.preventDefault();
    if (!collectOrder) return;
    setCollecting(true);
    try {
      const amount = Math.round(Number(collectAmount) || 0);
      let updatedOrder: OnlineOrderRecord | undefined;
      let txRecord: PaymentTransactionRecord | undefined;

      if (storeConnected) {
        const res = await fetch(
          `/api/online/orders/${encodeURIComponent(collectOrder.orderId)}/cod-collect`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              collectedAmount: amount,
              collectionMethod: collectMethod,
              note: collectNote,
            }),
          }
        );
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error || "Failed to collect COD");
        updatedOrder = json?.order;
        txRecord = json?.transaction;
      } else {
        const nowIso = new Date().toISOString();
        const remaining = Math.max(0, collectOrder.remainingCodAmount - amount);
        updatedOrder = {
          ...collectOrder,
          codCollectedAmount: collectOrder.codCollectedAmount + amount,
          remainingCodAmount: remaining,
          codCollectionMethod: collectMethod,
          codCollectedAt: nowIso,
          paymentStatus: remaining === 0 ? "FULLY_PAID" : "PARTIAL_PAID",
          orderStatus: remaining === 0 ? "DELIVERED" : collectOrder.orderStatus,
          updatedAt: nowIso,
        };
        txRecord = {
          id: `TXN-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          orderId: collectOrder.orderId,
          transactionType: "COD_COLLECTION",
          paymentMethod: `COD Collection (${collectMethod})`,
          gatewayTransactionId: `COD-COL-${collectOrder.orderId}-${Date.now()}`,
          amountPaise: amount * 100,
          amountRupees: amount,
          currency: "INR",
          status: "PAID",
          verifiedBy: "ADMIN_COLLECTION",
          note: collectNote?.trim() || undefined,
          createdAt: nowIso,
        };
      }

      if (updatedOrder) {
        await saveOnlineOrderMutationToDb({
          order: updatedOrder,
          transaction: txRecord,
        });
      }
      await recordOnlineAmountToSupabase(
        txRecord?.id || `COD-${collectOrder.orderId}-${Date.now()}`,
        amount
      );
      showToast(
        "success",
        `COD collected & saved to Firebase, Supabase & Cashbook for ${collectOrder.orderId}.`
      );
      setCollectOrder(null);
      await onReload();
    } catch (err: unknown) {
      showToast("error", err instanceof Error ? err.message : "COD collection failed");
    } finally {
      setCollecting(false);
    }
  };

  const handleCancelRefund = async (order: OnlineOrderRecord) => {
    const ok = await confirmAction({
      title: `Cancel & Refund ${order.orderId}?`,
      message: `This will cancel order ${order.orderId} for ${order.customer.name} and process any eligible refund per store policy.`,
      confirmLabel: "Cancel & Refund",
      cancelLabel: "Keep Order",
      tone: "danger",
    });
    if (!ok) return;

    setUpdatingId(order.orderId);
    try {
      let updatedOrder: OnlineOrderRecord | undefined;
      let refundRecord: RefundRecord | null | undefined;

      if (storeConnected) {
        const res = await fetch(
          `/api/online/orders/${encodeURIComponent(order.orderId)}/cancel-refund`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ reason: "Cancelled & refunded by Admin" }),
          }
        );
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error || "Failed to cancel/refund order");
        updatedOrder = json?.order;
        refundRecord = json?.refund;
      } else {
        const nowIso = new Date().toISOString();
        const paidAmt =
          (order.advancePaymentStatus === "PAID" ? order.advanceAmount : 0) +
          order.codCollectedAmount;
        refundRecord =
          paidAmt > 0
            ? {
                id: `REF-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
                orderId: order.orderId,
                originalTransactionId: order.advanceTransactionId || undefined,
                refundAmount: paidAmt,
                refundAmountPaise: paidAmt * 100,
                cancellationFee: 0,
                refundTransactionId: `RFND-${order.orderId}-${Date.now()}`,
                status: "PROCESSED",
                reason: "Cancelled & refunded by Admin",
                refundedAt: nowIso,
              }
            : null;
        updatedOrder = {
          ...order,
          orderStatus: "CANCELLED",
          paymentStatus: refundRecord ? "REFUNDED" : "CANCELLED",
          advancePaymentStatus: refundRecord ? "REFUNDED" : order.advancePaymentStatus,
          refundRecord,
          updatedAt: nowIso,
        };
      }

      if (updatedOrder) {
        await saveOnlineOrderMutationToDb({
          order: updatedOrder,
          refund: refundRecord,
        });
      }
      showToast("success", `Order ${order.orderId} cancelled & saved to databases.`);
      await onReload();
    } catch (err: unknown) {
      showToast("error", err instanceof Error ? err.message : "Cancel/refund failed");
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {!loading && !storeConnected && !cloudConnected && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
          Kherwal Bazaar Online order store file was not detected automatically and cloud databases are offline. Ensure the{" "}
          <strong>Kherwal Bazaar Online</strong> folder sits beside this project, set{" "}
          <code>KHERWAL_ONLINE_STORE_PATH</code>, or connect Supabase/Firebase.
        </div>
      )}

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <button
          type="button"
          onClick={() => setStatusFilter("ALL")}
          className="rounded-xl border border-slate-200 bg-white p-3 text-left shadow-2xs transition hover:border-indigo-300"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            <span>Total Orders</span>
            <ShoppingBag className="h-3.5 w-3.5 text-slate-400" />
          </div>
          <p className="mt-1 text-lg font-extrabold text-slate-900">{orders.length}</p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter("CONFIRMED")}
          className="rounded-xl border border-slate-200 bg-white p-3 text-left shadow-2xs transition hover:border-indigo-300"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            <span>Ready to Pack</span>
            <Package className="h-3.5 w-3.5 text-indigo-500" />
          </div>
          <p className="mt-1 text-lg font-extrabold text-indigo-700">
            {(statusCounts.counts.CONFIRMED || 0) + (statusCounts.counts.PACKED || 0)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter("OUT_FOR_DELIVERY")}
          className="rounded-xl border border-slate-200 bg-white p-3 text-left shadow-2xs transition hover:border-purple-300"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            <span>Out for Delivery</span>
            <Truck className="h-3.5 w-3.5 text-purple-500" />
          </div>
          <p className="mt-1 text-lg font-extrabold text-purple-700">
            {statusCounts.counts.OUT_FOR_DELIVERY || 0}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter("DELIVERED")}
          className="rounded-xl border border-slate-200 bg-white p-3 text-left shadow-2xs transition hover:border-emerald-300"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            <span>Delivered</span>
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
          </div>
          <p className="mt-1 text-lg font-extrabold text-emerald-700">
            {statusCounts.counts.DELIVERED || 0}
          </p>
        </button>

        <div className="col-span-2 sm:col-span-1 rounded-xl border border-slate-200 bg-white p-3 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            <span>Pending COD</span>
            <Clock className="h-3.5 w-3.5 text-amber-500" />
          </div>
          <p className="mt-1 text-lg font-extrabold text-amber-700">
            {fmtMoney(statusCounts.pendingCodTotal)}
          </p>
        </div>
      </div>

      {/* Search & Status Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-2xs">
        <div className="relative min-w-[220px] flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search order ID, customer name, phone, address..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs focus:border-indigo-500 focus:bg-white focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            "ALL",
            "PENDING_PAYMENT",
            "CONFIRMED",
            "PACKED",
            "OUT_FOR_DELIVERY",
            "DELIVERED",
            "CANCELLED",
          ].map((st) => {
            const count = statusCounts.counts[st] || 0;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                  statusFilter === st
                    ? "bg-[#db2777] text-white shadow-xs"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {st === "ALL"
                  ? `All (${orders.length})`
                  : `${st.replace(/_/g, " ")} (${count})`}
              </button>
            );
          })}
        </div>
      </div>

      {/* Orders List */}
      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
          Loading online orders...
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-10 text-center">
          <ShoppingBag className="mb-2 h-8 w-8 text-slate-300" />
          <p className="text-sm font-semibold text-slate-700">No online orders found</p>
          <p className="mt-1 text-xs text-slate-500">
            {orders.length === 0
              ? "Customer orders placed on Kherwal Bazaar Online will appear here."
              : "Try clearing your search or status filter."}
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filtered.map((o) => {
            const isCod = o.paymentMode === "COD";
            const busy = updatingId === o.orderId;
            const totalItemsCount = (o.items || []).reduce(
              (sum, it) => sum + Number(it.qty || 1),
              0
            );
            return (
              <div
                key={o.orderId}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition hover:border-slate-300"
              >
                {/* Order Card Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-extrabold tracking-tight text-slate-900">
                      {o.orderId}
                    </span>
                    <StatusPill status={o.orderStatus} />
                    <StatusPill status={o.paymentStatus} />
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        isCod
                          ? "bg-amber-100 text-amber-800"
                          : "bg-sky-100 text-sky-800"
                      }`}
                    >
                      {isCod ? "COD" : "PREPAID"}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-medium text-slate-500">
                      {totalItemsCount} {totalItemsCount === 1 ? "item" : "items"} •{" "}
                      {new Date(o.createdAt).toLocaleString("en-IN")}
                    </span>
                    <button
                      type="button"
                      onClick={() => openPrintLabelModal(o)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-800 shadow-2xs transition hover:border-slate-900 hover:bg-slate-900 hover:text-white"
                      title="Print 4×6 Courier Delivery Label"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Print Label
                    </button>
                  </div>
                </div>

                {/* Order Card Body */}
                <div className="grid grid-cols-1 gap-4 p-4 text-xs lg:grid-cols-12">
                  {/* Customer & Items (5 cols) */}
                  <div className="space-y-2 lg:col-span-5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Customer &amp; Delivery Address
                    </p>
                    <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-slate-900">{o.customer.name}</span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700">
                          <Phone className="h-3 w-3" />
                          {o.customer.phone}
                        </span>
                      </div>
                      <p className="flex items-start gap-1.5 text-[11px] text-slate-600 leading-relaxed">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span>{o.customer.address}</span>
                      </p>
                      {o.customer.note && (
                        <p className="text-[11px] text-amber-800 bg-amber-50 rounded-md px-2 py-1 mt-1">
                          Note: {o.customer.note}
                        </p>
                      )}
                    </div>

                    {o.items?.length > 0 && (
                      <div className="space-y-1.5 rounded-xl border border-slate-100 bg-white p-2.5">
                        {o.items.map((item, idx) => (
                          <div
                            key={`${item.slug}-${idx}`}
                            className="flex items-center justify-between gap-2 text-[11px]"
                          >
                            <span className="truncate font-medium text-slate-800">
                              <span className="font-bold text-slate-500 mr-1">
                                {idx + 1}.
                              </span>
                              {item.name} × {item.qty}
                            </span>
                            <span className="shrink-0 font-bold text-slate-900">
                              {fmtMoney((item.sellingPrice ?? item.price) * item.qty)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Payment Breakdown (4 cols) */}
                  <div className="space-y-2 lg:col-span-4">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Payment Summary
                    </p>
                    <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-600">Order Total</span>
                        <strong className="text-sm font-extrabold text-slate-900">
                          {fmtMoney(o.finalTotal)}
                        </strong>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-600">
                          {isCod ? "Advance Paid" : "Paid Online"} ({o.advancePercentage}%)
                        </span>
                        <strong className="text-emerald-700">
                          {fmtMoney(o.advancePaymentStatus === "PAID" ? o.advanceAmount : 0)}
                        </strong>
                      </div>
                      {isCod && (
                        <div className="flex items-center justify-between border-t border-slate-200/80 pt-1.5">
                          <span className="font-medium text-slate-700">Remaining COD</span>
                          <strong
                            className={
                              o.remainingCodAmount > 0 ? "text-indigo-700" : "text-emerald-700"
                            }
                          >
                            {fmtMoney(o.remainingCodAmount)}
                          </strong>
                        </div>
                      )}
                      {o.codCollectedAmount > 0 && (
                        <p className="text-[11px] text-emerald-700">
                          Collected {fmtMoney(o.codCollectedAmount)} via {o.codCollectionMethod}
                        </p>
                      )}
                      {o.advanceTransactionId && (
                        <p className="truncate text-[10.5px] text-slate-500 pt-0.5">
                          Txn ID: {o.advanceTransactionId}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Fulfillment & Actions (3 cols) */}
                  <div className="flex flex-col justify-between gap-3 lg:col-span-3">
                    <div>
                      <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Update Order Status
                      </label>
                      <select
                        value={o.orderStatus}
                        disabled={o.orderStatus === "CANCELLED" || busy}
                        onChange={(e) =>
                          handleStatusChange(o.orderId, e.target.value as OrderStatus)
                        }
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none disabled:opacity-60"
                      >
                        <option value="PENDING_PAYMENT">PENDING PAYMENT</option>
                        <option value="CONFIRMED">CONFIRMED</option>
                        <option value="PACKED">PACKED</option>
                        <option value="OUT_FOR_DELIVERY">OUT FOR DELIVERY</option>
                        <option value="DELIVERED">DELIVERED</option>
                        <option value="CANCELLED">CANCELLED</option>
                      </select>
                    </div>

                    <div className="flex flex-col gap-2">
                      <button
                        type="button"
                        onClick={() => openPrintLabelModal(o)}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-slate-800"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        Print Courier Delivery Label
                      </button>

                      {isCod &&
                        o.advancePaymentStatus === "PAID" &&
                        o.remainingCodAmount > 0 &&
                        o.orderStatus !== "CANCELLED" && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => openCollectModal(o)}
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                          >
                            <Banknote className="h-3.5 w-3.5" />
                            Collect COD ({fmtMoney(o.remainingCodAmount)})
                          </button>
                        )}

                      {o.orderStatus !== "CANCELLED" && o.orderStatus !== "DELIVERED" && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleCancelRefund(o)}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/50 px-3 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-100 disabled:opacity-50"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Cancel &amp; Refund
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Audit Tables */}
      {(transactions.length > 0 || refunds.length > 0) && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
            <h3 className="text-xs font-bold text-slate-900">
              Payment Transactions ({transactions.length})
            </h3>
            <div className="max-h-60 overflow-auto">
              <table className="min-w-full text-xs">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="p-2 text-left">Order</th>
                    <th className="p-2 text-left">Type</th>
                    <th className="p-2 text-right">Amount</th>
                    <th className="p-2 text-left">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.map((t) => (
                    <tr key={t.id} className="border-t border-slate-100">
                      <td className="p-2 font-semibold">{t.orderId}</td>
                      <td className="p-2">{t.transactionType}</td>
                      <td className="p-2 text-right font-semibold">{fmtMoney(t.amountRupees)}</td>
                      <td className="p-2">
                        <StatusPill status={t.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
            <h3 className="text-xs font-bold text-slate-900">
              Refund History ({refunds.length})
            </h3>
            <div className="max-h-60 overflow-auto">
              <table className="min-w-full text-xs">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="p-2 text-left">Order</th>
                    <th className="p-2 text-right">Refund</th>
                    <th className="p-2 text-left">Txn ID</th>
                    <th className="p-2 text-left">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {refunds.map((r) => (
                    <tr key={r.id} className="border-t border-slate-100">
                      <td className="p-2 font-semibold">{r.orderId}</td>
                      <td className="p-2 text-right font-semibold">{fmtMoney(r.refundAmount)}</td>
                      <td className="p-2 text-[11px] text-slate-500">{r.refundTransactionId}</td>
                      <td className="p-2">
                        <StatusPill status={r.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Courier Shipping Label Print Modal */}
      {printLabelData && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-4 backdrop-blur-xs print:static print:bg-transparent print:p-0"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setPrintLabelData(null);
          }}
        >
          <div className="flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl print:max-h-none print:shadow-none print:rounded-none">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 print:hidden">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Courier Delivery Label — {printLabelData.orderId}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Customize courier details or AWB before printing 4×6 thermal / A4 label.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPrintLabelData(null)}
                aria-label="Close print preview"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 print:overflow-visible print:p-0">
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 print:block">
                {/* Editable Courier Controls (Hidden on Print) */}
                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs lg:col-span-5 print:hidden">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Courier &amp; Dispatch Details
                  </p>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                      Courier Partner
                    </label>
                    <input
                      type="text"
                      value={printLabelData.courierName}
                      onChange={(e) =>
                        setPrintLabelData((prev) =>
                          prev ? { ...prev, courierName: e.target.value } : prev
                        )
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {COURIER_PRESETS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() =>
                            setPrintLabelData((prev) =>
                              prev ? { ...prev, courierName: c } : prev
                            )
                          }
                          className={`rounded-md px-2 py-0.5 text-[10px] font-semibold border transition ${
                            printLabelData.courierName === c
                              ? "border-slate-900 bg-slate-900 text-white"
                              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                          }`}
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                      AWB / Tracking Number
                    </label>
                    <input
                      type="text"
                      value={printLabelData.awbNumber}
                      onChange={(e) =>
                        setPrintLabelData((prev) =>
                          prev ? { ...prev, awbNumber: e.target.value } : prev
                        )
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                        Service
                      </label>
                      <input
                        type="text"
                        value={printLabelData.serviceType}
                        onChange={(e) =>
                          setPrintLabelData((prev) =>
                            prev ? { ...prev, serviceType: e.target.value } : prev
                          )
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                        Zone
                      </label>
                      <input
                        type="text"
                        value={printLabelData.zoneCode}
                        onChange={(e) =>
                          setPrintLabelData((prev) =>
                            prev ? { ...prev, zoneCode: e.target.value } : prev
                          )
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                        Sort Code
                      </label>
                      <input
                        type="text"
                        value={printLabelData.sortCode}
                        onChange={(e) =>
                          setPrintLabelData((prev) =>
                            prev ? { ...prev, sortCode: e.target.value } : prev
                          )
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                        Routing
                      </label>
                      <input
                        type="text"
                        value={printLabelData.routingCode}
                        onChange={(e) =>
                          setPrintLabelData((prev) =>
                            prev ? { ...prev, routingCode: e.target.value } : prev
                          )
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                        HBD
                      </label>
                      <input
                        type="text"
                        value={printLabelData.hbdDate}
                        onChange={(e) =>
                          setPrintLabelData((prev) =>
                            prev ? { ...prev, hbdDate: e.target.value } : prev
                          )
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                        CPD
                      </label>
                      <input
                        type="text"
                        value={printLabelData.cpdDate}
                        onChange={(e) =>
                          setPrintLabelData((prev) =>
                            prev ? { ...prev, cpdDate: e.target.value } : prev
                          )
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                      Seller GSTIN
                    </label>
                    <input
                      type="text"
                      value={printLabelData.sellerGstin}
                      onChange={(e) =>
                        setPrintLabelData((prev) =>
                          prev ? { ...prev, sellerGstin: e.target.value } : prev
                        )
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>

                {/* Live 4x6 Printable Label Preview */}
                <div className="lg:col-span-7 flex justify-center">
                  <ShippingLabel data={printLabelData} showToolbar={true} />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Collect COD Modal */}
      {collectOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setCollectOrder(null);
          }}
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
            <div className="mb-3 flex items-start justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Collect Remaining COD</h3>
                <p className="text-xs text-slate-500">
                  {collectOrder.orderId} • {collectOrder.customer.name} ({collectOrder.customer.phone})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCollectOrder(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmCodCollection} className="space-y-3 text-xs">
              <div className="space-y-1 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex justify-between">
                  <span>Order Total</span>
                  <strong>{fmtMoney(collectOrder.finalTotal)}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Advance Paid</span>
                  <strong className="text-emerald-700">{fmtMoney(collectOrder.advanceAmount)}</strong>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-1">
                  <span>Remaining COD</span>
                  <strong className="text-indigo-700">
                    {fmtMoney(collectOrder.remainingCodAmount)}
                  </strong>
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Collected Amount (₹)
                </label>
                <input
                  type="number"
                  min={1}
                  max={collectOrder.remainingCodAmount}
                  value={collectAmount}
                  onChange={(e) => setCollectAmount(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Collection Method
                </label>
                <select
                  value={collectMethod}
                  onChange={(e) =>
                    setCollectMethod(e.target.value === "UPI" ? "UPI" : "Cash")
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                >
                  <option value="Cash">Cash</option>
                  <option value="UPI">UPI</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Delivery Note (Optional)
                </label>
                <input
                  type="text"
                  value={collectNote}
                  onChange={(e) => setCollectNote(e.target.value)}
                  placeholder="Collected by delivery executive"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCollectOrder(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={collecting}
                  className="rounded-lg bg-emerald-600 px-4 py-2 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {collecting ? "Saving..." : "Confirm COD Collection"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
