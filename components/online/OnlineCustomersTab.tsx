"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, MapPin, Phone, Search, UserPlus, Users } from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import {
  syncOnlineCustomerToKhata,
  type MergedOnlineCustomer,
} from "@/lib/online-sync";

const fmtMoney = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

export default function OnlineCustomersTab({
  customers,
  loading,
  onReload,
}: {
  customers: MergedOnlineCustomer[];
  loading: boolean;
  onReload: () => Promise<void>;
}) {
  const { showToast } = useToast();
  const [query, setQuery] = useState("");
  const [syncingKey, setSyncingKey] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter((c) =>
      [c.name, c.phone, c.address].some((v) => v.toLowerCase().includes(q))
    );
  }, [customers, query]);

  const handleSyncToKhata = async (customer: MergedOnlineCustomer) => {
    setSyncingKey(customer.key);
    try {
      await syncOnlineCustomerToKhata(customer);
      showToast("success", `${customer.name} synced to Udhar Khata (Firebase).`);
      await onReload();
    } catch (err: unknown) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Failed to sync customer to Khata"
      );
    } finally {
      setSyncingKey(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-indigo-600" />
          <h2 className="text-sm font-bold text-slate-900">
            Online Customers ({customers.length})
          </h2>
          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
            {customers.filter((c) => c.khataCustomerId).length} linked with Khata
          </span>
        </div>
        <div className="relative min-w-[220px] flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search customer name, phone, address..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
        <table className="min-w-full text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th className="p-3 text-left">Customer</th>
              <th className="p-3 text-left">Phone</th>
              <th className="p-3 text-left">Delivery Address</th>
              <th className="p-3 text-right">Orders</th>
              <th className="p-3 text-right">Total Spent</th>
              <th className="p-3 text-left">Udhar Khata Sync</th>
              <th className="p-3 text-right">Last Order</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-slate-500">
                  Loading &amp; merging online customers with Khata...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-10 text-center text-slate-500">
                  <Users className="mx-auto mb-2 h-7 w-7 text-slate-300" />
                  {customers.length === 0
                    ? "Online customers will appear automatically when orders are placed."
                    : "No matching online customers."}
                </td>
              </tr>
            ) : (
              filtered.map((c) => (
                <tr key={c.key} className="border-t border-slate-100 hover:bg-slate-50">
                  <td className="p-3 font-bold text-slate-900">{c.name}</td>
                  <td className="p-3 text-slate-700">
                    <span className="inline-flex items-center gap-1">
                      <Phone className="h-3 w-3 text-slate-400" />
                      {c.phone || "—"}
                    </span>
                  </td>
                  <td className="p-3 text-slate-600">
                    <span className="inline-flex items-start gap-1">
                      <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-slate-400" />
                      <span>{c.address || "—"}</span>
                    </span>
                  </td>
                  <td className="p-3 text-right font-semibold">{c.orderCount}</td>
                  <td className="p-3 text-right font-bold text-emerald-700">
                    {fmtMoney(c.totalSpent)}
                  </td>
                  <td className="p-3">
                    {c.khataCustomerId ? (
                      <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>
                          In Khata
                          {c.khataBalance && c.khataBalance > 0
                            ? ` (Due ${fmtMoney(c.khataBalance)})`
                            : ""}
                        </span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={syncingKey === c.key}
                        onClick={() => void handleSyncToKhata(c)}
                        className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                      >
                        <UserPlus className="h-3 w-3" />
                        {syncingKey === c.key ? "Syncing..." : "Sync to Khata"}
                      </button>
                    )}
                  </td>
                  <td className="p-3 text-right text-slate-500">
                    {new Date(c.lastOrderAt).toLocaleDateString("en-IN")}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
