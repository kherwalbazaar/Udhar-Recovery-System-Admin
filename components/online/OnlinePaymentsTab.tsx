"use client";

import { CreditCard, RotateCcw } from "lucide-react";
import type { PaymentTransactionRecord, RefundRecord } from "@/lib/online-types";

const fmtMoney = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

export default function OnlinePaymentsTab({
  transactions,
  refunds,
  loading,
}: {
  transactions: PaymentTransactionRecord[];
  refunds: RefundRecord[];
  loading: boolean;
}) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
          <div className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-emerald-600" />
            <h2 className="text-sm font-bold text-slate-900">
              Payment Transactions ({transactions.length})
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="p-2.5 text-left">Order ID</th>
                  <th className="p-2.5 text-left">Type / Method</th>
                  <th className="p-2.5 text-right">Amount</th>
                  <th className="p-2.5 text-left">Status</th>
                  <th className="p-2.5 text-right">Date</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-slate-500">
                      Loading transactions...
                    </td>
                  </tr>
                ) : transactions.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-500">
                      No payment transactions recorded yet.
                    </td>
                  </tr>
                ) : (
                  transactions.map((t) => (
                    <tr key={t.id} className="border-t border-slate-100">
                      <td className="p-2.5 font-bold text-slate-900">{t.orderId}</td>
                      <td className="p-2.5 text-slate-600">
                        <p className="font-semibold text-slate-800">{t.transactionType}</p>
                        <p className="text-[11px] text-slate-500">{t.paymentMethod}</p>
                      </td>
                      <td className="p-2.5 text-right font-bold text-emerald-700">
                        {fmtMoney(t.amountRupees)}
                      </td>
                      <td className="p-2.5">
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                          {t.status}
                        </span>
                      </td>
                      <td className="p-2.5 text-right text-[11px] text-slate-500">
                        {new Date(t.createdAt).toLocaleDateString("en-IN")}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
          <div className="flex items-center gap-2">
            <RotateCcw className="h-4 w-4 text-purple-600" />
            <h2 className="text-sm font-bold text-slate-900">
              Refund History ({refunds.length})
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="p-2.5 text-left">Order ID</th>
                  <th className="p-2.5 text-right">Refund</th>
                  <th className="p-2.5 text-left">Reason</th>
                  <th className="p-2.5 text-left">Status</th>
                  <th className="p-2.5 text-right">Date</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-slate-500">
                      Loading refunds...
                    </td>
                  </tr>
                ) : refunds.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-500">
                      No refunds processed yet.
                    </td>
                  </tr>
                ) : (
                  refunds.map((r) => (
                    <tr key={r.id} className="border-t border-slate-100">
                      <td className="p-2.5 font-bold text-slate-900">{r.orderId}</td>
                      <td className="p-2.5 text-right font-bold text-purple-700">
                        {fmtMoney(r.refundAmount)}
                      </td>
                      <td className="p-2.5 text-slate-600">{r.reason}</td>
                      <td className="p-2.5">
                        <span className="rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-bold text-purple-700">
                          {r.status}
                        </span>
                      </td>
                      <td className="p-2.5 text-right text-[11px] text-slate-500">
                        {new Date(r.refundedAt).toLocaleDateString("en-IN")}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
