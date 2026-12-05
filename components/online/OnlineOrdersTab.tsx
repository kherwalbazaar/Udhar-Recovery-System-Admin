"use client";

import { useMemo, useState, type FormEvent } from "react";
import { Banknote, RotateCcw, Search, ShoppingBag, X } from "lucide-react";
import { useToast } from "@/components/ToastProvider";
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

function StatusPill({ status }: { status: string }) {
  const cls = STATUS_BADGES[status] || "bg-slate-100 text-slate-700";
  return (
    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${cls}`}>
      {status.replace(/_/g, " ")}
    </span>
  );
}

const fmtMoney = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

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

      {/* Search & Status Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <div className="relative min-w-[220px] flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search order ID, customer name, phone, address..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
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
          ].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                statusFilter === st
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {st === "ALL" ? `All (${orders.length})` : st.replace(/_/g, " ")}
            </button>
          ))}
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
        <div className="space-y-3">
          {filtered.map((o) => {
            const isCod = o.paymentMode === "COD";
            const busy = updatingId === o.orderId;
            return (
              <div
                key={o.orderId}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">{o.orderId}</span>
                    <StatusPill status={o.orderStatus} />
                    <StatusPill status={o.paymentStatus} />
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                      {isCod ? "Cash on Delivery" : "Online Prepaid"}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-500">
                    {new Date(o.createdAt).toLocaleString("en-IN")}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-4 text-xs md:grid-cols-3">
                  {/* Customer & Items */}
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                      Customer &amp; Delivery
                    </p>
                    <p className="font-bold text-slate-900">
                      {o.customer.name} • {o.customer.phone}
                    </p>
                    <p className="text-slate-600">{o.customer.address}</p>
                    {o.items?.length > 0 && (
                      <div className="mt-2 space-y-1 rounded-lg bg-slate-50 p-2">
                        {o.items.map((item, idx) => (
                          <div
                            key={`${item.slug}-${idx}`}
                            className="flex items-center justify-between gap-2 text-[11px]"
                          >
                            <span className="truncate font-medium text-slate-700">
                              {item.name} × {item.qty}
                            </span>
                            <span className="shrink-0 font-semibold text-slate-800">
                              {fmtMoney((item.sellingPrice ?? item.price) * item.qty)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Payment Breakdown */}
                  <div className="space-y-1">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                      Payment Breakdown
                    </p>
                    <p>
                      Order Total: <strong className="text-slate-900">{fmtMoney(o.finalTotal)}</strong>
                    </p>
                    <p>
                      {isCod ? "Advance Paid" : "Paid Online"} ({o.advancePercentage}%):{" "}
                      <strong className="text-emerald-700">
                        {fmtMoney(o.advancePaymentStatus === "PAID" ? o.advanceAmount : 0)}
                      </strong>{" "}
                      <span className="text-[11px] text-slate-500">({o.advancePaymentStatus})</span>
                    </p>
                    {isCod && (
                      <p>
                        Remaining COD:{" "}
                        <strong
                          className={
                            o.remainingCodAmount > 0 ? "text-indigo-700" : "text-emerald-700"
                          }
                        >
                          {fmtMoney(o.remainingCodAmount)}
                        </strong>
                        {o.codCollectedAmount > 0 && (
                          <span className="text-slate-500">
                            {" "}
                            (Collected {fmtMoney(o.codCollectedAmount)} via {o.codCollectionMethod})
                          </span>
                        )}
                      </p>
                    )}
                    {o.advanceTransactionId && (
                      <p className="text-[11px] text-slate-500">
                        Txn ID: {o.advanceTransactionId}
                      </p>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex flex-col justify-between gap-2.5">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                        Order Status
                      </label>
                      <select
                        value={o.orderStatus}
                        disabled={o.orderStatus === "CANCELLED" || busy}
                        onChange={(e) =>
                          handleStatusChange(o.orderId, e.target.value as OrderStatus)
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium disabled:opacity-60"
                      >
                        <option value="PENDING_PAYMENT">PENDING PAYMENT</option>
                        <option value="CONFIRMED">CONFIRMED</option>
                        <option value="PACKED">PACKED</option>
                        <option value="OUT_FOR_DELIVERY">OUT FOR DELIVERY</option>
                        <option value="DELIVERED">DELIVERED</option>
                        <option value="CANCELLED">CANCELLED</option>
                      </select>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {isCod &&
                        o.advancePaymentStatus === "PAID" &&
                        o.remainingCodAmount > 0 &&
                        o.orderStatus !== "CANCELLED" && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => openCollectModal(o)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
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
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 disabled:opacity-50"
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
