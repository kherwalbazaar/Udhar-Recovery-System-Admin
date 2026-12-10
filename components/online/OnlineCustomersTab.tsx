"use client";

import { useMemo, useState } from "react";
import {
  Ban,
  CheckCircle2,
  Eye,
  Mail,
  MapPin,
  Phone,
  Search,
  ShieldCheck,
  Trash2,
  User,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import {
  deleteOnlineCustomer,
  syncOnlineCustomerToKhata,
  toggleOnlineCustomerBlock,
  type MergedOnlineCustomer,
} from "@/lib/online-sync";

const fmtMoney = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

function fmtDate(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function OnlineCustomersTab({
  customers,
  loading,
  onReload,
  onCustomerDeleted,
}: {
  customers: MergedOnlineCustomer[];
  loading: boolean;
  onReload: () => Promise<void>;
  onCustomerDeleted?: (key: string) => void;
}) {
  const { showToast, confirmAction } = useToast();
  const [query, setQuery] = useState("");
  const [syncingKey, setSyncingKey] = useState<string | null>(null);
  const [viewCustomerKey, setViewCustomerKey] = useState<string | null>(null);
  const [blockingKey, setBlockingKey] = useState<string | null>(null);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);

  const selectedCustomer = useMemo(
    () =>
      viewCustomerKey
        ? customers.find((c) => c.key === viewCustomerKey) ?? null
        : null,
    [customers, viewCustomerKey]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter((c) =>
      [c.name, c.phone, c.email || "", c.address, c.key].some((v) =>
        v.toLowerCase().includes(q)
      )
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

  const handleToggleBlock = async (customer: MergedOnlineCustomer) => {
    const nextBlocked = !customer.blocked;
    const confirmed = await confirmAction({
      title: nextBlocked ? "Block Customer?" : "Unblock Customer?",
      message: nextBlocked
        ? `Block "${customer.name}" (${customer.phone || customer.email || customer.key})? They will be marked as blocked across the store.`
        : `Unblock "${customer.name}" so they can place orders normally again?`,
      confirmLabel: nextBlocked ? "Block Customer" : "Unblock Customer",
      cancelLabel: "Cancel",
      tone: nextBlocked ? "danger" : "normal",
    });
    if (!confirmed) return;

    setBlockingKey(customer.key);
    try {
      await toggleOnlineCustomerBlock(customer, nextBlocked);
      showToast(
        "success",
        nextBlocked
          ? `${customer.name} has been blocked.`
          : `${customer.name} has been unblocked.`
      );
      await onReload();
    } catch (err: unknown) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Failed to update block status"
      );
    } finally {
      setBlockingKey(null);
    }
  };

  const handleDeleteCustomer = async (customer: MergedOnlineCustomer) => {
    const orderNote =
      customer.orderCount > 0
        ? ` Note: ${customer.orderCount} past order record(s) will remain in order history.`
        : "";
    const confirmed = await confirmAction({
      title: "Delete Customer Profile?",
      message: `Permanently delete "${customer.name}" (${customer.phone || customer.email || customer.key}) from Supabase and Firebase?${orderNote}`,
      confirmLabel: "Delete Customer",
      cancelLabel: "Cancel",
      tone: "danger",
    });
    if (!confirmed) return;

    setDeletingKey(customer.key);
    try {
      await deleteOnlineCustomer(customer);
      onCustomerDeleted?.(customer.key);
      showToast("success", `${customer.name} deleted from database.`);
      setViewCustomerKey(null);
      await onReload();
    } catch (err: unknown) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Failed to delete customer"
      );
    } finally {
      setDeletingKey(null);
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
          {customers.some((c) => c.blocked) && (
            <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700">
              {customers.filter((c) => c.blocked).length} blocked
            </span>
          )}
        </div>
        <div className="relative min-w-[220px] flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search customer name, email, phone, address..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
        <table className="min-w-full text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th className="p-3 text-left">Customer</th>
              <th className="p-3 text-left">Contact</th>
              <th className="p-3 text-left">Delivery Address</th>
              <th className="p-3 text-right">Orders</th>
              <th className="p-3 text-right">Total Spent</th>
              <th className="p-3 text-left">Udhar Khata Sync</th>
              <th className="p-3 text-right">Joined / Last Active</th>
              <th className="p-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={8} className="p-8 text-center text-slate-500">
                  Loading &amp; merging online customers with Khata...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-10 text-center text-slate-500">
                  <Users className="mx-auto mb-2 h-7 w-7 text-slate-300" />
                  {customers.length === 0
                    ? "Online customers will appear automatically when users create profile accounts or place orders."
                    : "No matching online customers."}
                </td>
              </tr>
            ) : (
              filtered.map((c) => {
                const activityIso = c.lastOrderAt || c.updatedAt || c.createdAt;
                const activityLabel = activityIso
                  ? new Date(activityIso).toLocaleDateString("en-IN")
                  : "—";
                return (
                  <tr
                    key={c.key}
                    className={`border-t border-slate-100 hover:bg-slate-50 ${
                      c.blocked ? "bg-rose-50/30" : ""
                    }`}
                  >
                    <td className="p-3">
                      <div className="flex items-center gap-2.5">
                        {c.photoUrl ? (
                          <img
                            src={c.photoUrl}
                            alt={c.name}
                            referrerPolicy="no-referrer"
                            className="h-8 w-8 rounded-full object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-50 text-indigo-700 shrink-0">
                            <User className="h-4 w-4" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-slate-900 truncate">
                              {c.name}
                            </span>
                            {c.blocked && (
                              <span className="inline-block rounded-full bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-rose-700">
                                Blocked
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1 mt-0.5">
                            {c.authProvider && (
                              <span className="inline-block rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                                {c.authProvider}
                              </span>
                            )}
                            {c.savedAddressesCount ? (
                              <span className="inline-block rounded-full bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                                {c.savedAddressesCount} addr
                              </span>
                            ) : null}
                            {c.appLanguage && c.appLanguage !== "en" && (
                              <span className="inline-block rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-700">
                                {c.appLanguage}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="p-3 text-slate-700">
                      <div className="space-y-0.5">
                        <span className="inline-flex items-center gap-1">
                          <Phone className="h-3 w-3 text-slate-400" />
                          {c.phone || "—"}
                        </span>
                        {c.email && (
                          <div className="flex items-center gap-1 text-[11px] text-slate-500">
                            <Mail className="h-3 w-3 text-slate-400 shrink-0" />
                            <span className="truncate max-w-[180px]">{c.email}</span>
                          </div>
                        )}
                      </div>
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
                      {activityLabel}
                    </td>
                    <td className="p-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setViewCustomerKey(c.key)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 transition"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>View</span>
                        </button>
                        <button
                          type="button"
                          disabled={deletingKey === c.key || blockingKey === c.key}
                          onClick={() => void handleDeleteCustomer(c)}
                          title="Delete customer permanently"
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 transition disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>{deletingKey === c.key ? "..." : "Delete"}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Customer Full Details Popup */}
      {selectedCustomer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="customer-detail-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setViewCustomerKey(null);
          }}
        >
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4">
              <div className="flex items-center gap-3 min-w-0">
                {selectedCustomer.photoUrl ? (
                  <img
                    src={selectedCustomer.photoUrl}
                    alt={selectedCustomer.name}
                    referrerPolicy="no-referrer"
                    className="h-12 w-12 rounded-full border border-slate-200 object-cover shrink-0"
                  />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-100 text-indigo-700 shrink-0">
                    <User className="h-6 w-6" />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3
                      id="customer-detail-title"
                      className="text-base font-extrabold text-slate-900 truncate"
                    >
                      {selectedCustomer.name}
                    </h3>
                    {selectedCustomer.blocked ? (
                      <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold uppercase text-rose-700">
                        Blocked
                      </span>
                    ) : (
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-700">
                        Active
                      </span>
                    )}
                    {selectedCustomer.authProvider && (
                      <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-700">
                        {selectedCustomer.authProvider}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500 break-all">
                    Key: <span className="font-mono">{selectedCustomer.key}</span>
                    {selectedCustomer.uid ? ` • UID: ${selectedCustomer.uid}` : ""}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewCustomerKey(null)}
                aria-label="Close customer details"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
              {/* Contact & Activity Summary */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Contact &amp; Account
                  </p>
                  <p className="flex items-center gap-1.5 text-slate-800">
                    <Phone className="h-3.5 w-3.5 text-slate-400" />
                    <span className="font-semibold">
                      {selectedCustomer.phone || "Not provided"}
                    </span>
                  </p>
                  <p className="flex items-center gap-1.5 text-slate-700 break-all">
                    <Mail className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span>{selectedCustomer.email || "Not provided"}</span>
                  </p>
                  <p className="text-slate-600">
                    Language:{" "}
                    <span className="font-semibold uppercase text-slate-800">
                      {selectedCustomer.appLanguage || "en"}
                    </span>
                  </p>
                  <p className="text-slate-600">
                    Joined:{" "}
                    <span className="font-medium text-slate-800">
                      {fmtDate(selectedCustomer.createdAt)}
                    </span>
                  </p>
                  <p className="text-slate-600">
                    Last Updated:{" "}
                    <span className="font-medium text-slate-800">
                      {fmtDate(selectedCustomer.updatedAt)}
                    </span>
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Orders &amp; Khata Summary
                  </p>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Total Orders</span>
                    <span className="font-bold text-slate-900">
                      {selectedCustomer.orderCount}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Total Spent</span>
                    <span className="font-bold text-emerald-700">
                      {fmtMoney(selectedCustomer.totalSpent)}
                    </span>
                  </div>
                  {typeof selectedCustomer.walletBalance === "number" && (
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600">Wallet Balance</span>
                      <span className="font-bold text-indigo-700">
                        {fmtMoney(selectedCustomer.walletBalance)}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Last Order</span>
                    <span className="font-medium text-slate-800">
                      {fmtDate(selectedCustomer.lastOrderAt)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-slate-600">Udhar Khata</span>
                    {selectedCustomer.khataCustomerId ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                        <CheckCircle2 className="h-3 w-3" />
                        Linked
                        {selectedCustomer.khataBalance &&
                        selectedCustomer.khataBalance > 0
                          ? ` • Due ${fmtMoney(selectedCustomer.khataBalance)}`
                          : ""}
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={syncingKey === selectedCustomer.key}
                        onClick={() => void handleSyncToKhata(selectedCustomer)}
                        className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                      >
                        <UserPlus className="h-3 w-3" />
                        {syncingKey === selectedCustomer.key
                          ? "Syncing..."
                          : "Sync to Khata"}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Delivery Addresses */}
              <div className="rounded-xl border border-slate-200 p-3.5 space-y-2.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Delivery Addresses
                </p>
                <div className="rounded-lg bg-slate-50 px-3 py-2 text-slate-700">
                  <span className="font-semibold text-slate-900">Primary: </span>
                  {selectedCustomer.address || "No primary address saved"}
                </div>

                {selectedCustomer.savedAddresses &&
                  selectedCustomer.savedAddresses.length > 0 && (
                    <div className="space-y-2">
                      {selectedCustomer.savedAddresses.map((addr, idx) => (
                        <div
                          key={addr.id || idx}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-900">
                              {addr.label || "Address"}{" "}
                              {addr.recipientName ? `• ${addr.recipientName}` : ""}
                            </span>
                            {addr.isDefault && (
                              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                                Default
                              </span>
                            )}
                          </div>
                          {addr.phone && (
                            <p className="text-[11px] text-slate-500">
                              Phone: {addr.phone}
                            </p>
                          )}
                          <p className="mt-0.5 text-slate-600">
                            {addr.formattedAddress || "—"}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
              </div>

              {/* Garment Sizes, Refund & Notification Preferences */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 p-3 space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Garment Sizes &amp; Fit
                  </p>
                  {selectedCustomer.garmentSizes &&
                  Object.values(selectedCustomer.garmentSizes).some(Boolean) ? (
                    <div className="space-y-0.5 text-slate-700">
                      {selectedCustomer.garmentSizes.topShirt ? (
                        <p>
                          Top/Shirt:{" "}
                          <span className="font-semibold">
                            {String(selectedCustomer.garmentSizes.topShirt)}
                          </span>
                        </p>
                      ) : null}
                      {selectedCustomer.garmentSizes.bottomTrouser ? (
                        <p>
                          Bottom/Trouser:{" "}
                          <span className="font-semibold">
                            {String(selectedCustomer.garmentSizes.bottomTrouser)}
                          </span>
                        </p>
                      ) : null}
                      {selectedCustomer.garmentSizes.footwear ? (
                        <p>
                          Footwear:{" "}
                          <span className="font-semibold">
                            {String(selectedCustomer.garmentSizes.footwear)}
                          </span>
                        </p>
                      ) : null}
                      {selectedCustomer.garmentSizes.notes ? (
                        <p>
                          Notes:{" "}
                          <span className="font-semibold">
                            {String(selectedCustomer.garmentSizes.notes)}
                          </span>
                        </p>
                      ) : null}
                    </div>
                  ) : (
                    <p className="text-slate-500">Not set</p>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 p-3 space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Refund &amp; Notifications
                  </p>
                  {selectedCustomer.refundPreference &&
                  (selectedCustomer.refundPreference.upiId ||
                    selectedCustomer.refundPreference.accountNumber) ? (
                    <div className="space-y-0.5 text-slate-700">
                      <p>
                        Method:{" "}
                        <span className="font-semibold">
                          {String(selectedCustomer.refundPreference.method || "UPI")}
                        </span>
                      </p>
                      {selectedCustomer.refundPreference.upiId ? (
                        <p>
                          UPI:{" "}
                          <span className="font-semibold">
                            {String(selectedCustomer.refundPreference.upiId)}
                          </span>
                        </p>
                      ) : null}
                      {selectedCustomer.refundPreference.accountNumber ? (
                        <p>
                          Bank A/C:{" "}
                          <span className="font-semibold">
                            {String(selectedCustomer.refundPreference.accountNumber)}
                          </span>
                          {selectedCustomer.refundPreference.ifsc
                            ? ` (${String(selectedCustomer.refundPreference.ifsc)})`
                            : ""}
                        </p>
                      ) : null}
                    </div>
                  ) : (
                    <p className="text-slate-500">Refund method not set</p>
                  )}
                  <p className="pt-1 text-slate-600">
                    Order Alerts:{" "}
                    <span className="font-semibold text-slate-800">
                      {selectedCustomer.notificationPrefs?.orderUpdates !== false
                        ? "On"
                        : "Off"}
                    </span>{" "}
                    • Promos:{" "}
                    <span className="font-semibold text-slate-800">
                      {selectedCustomer.notificationPrefs?.offersAndPromos !== false
                        ? "On"
                        : "Off"}
                    </span>
                  </p>
                </div>
              </div>

              {selectedCustomer.blocked && selectedCustomer.blockedAt && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-rose-800">
                  Blocked on {fmtDate(selectedCustomer.blockedAt)}
                </div>
              )}
            </div>

            {/* Modal Footer: Block / Delete / Close */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={
                    blockingKey === selectedCustomer.key ||
                    deletingKey === selectedCustomer.key
                  }
                  onClick={() => void handleToggleBlock(selectedCustomer)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition disabled:opacity-50 ${
                    selectedCustomer.blocked
                      ? "bg-emerald-600 text-white hover:bg-emerald-700"
                      : "border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                  }`}
                >
                  {selectedCustomer.blocked ? (
                    <ShieldCheck className="h-4 w-4" />
                  ) : (
                    <Ban className="h-4 w-4" />
                  )}
                  <span>
                    {blockingKey === selectedCustomer.key
                      ? "Updating..."
                      : selectedCustomer.blocked
                        ? "Unblock Customer"
                        : "Block Customer"}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={
                    deletingKey === selectedCustomer.key ||
                    blockingKey === selectedCustomer.key
                  }
                  onClick={() => void handleDeleteCustomer(selectedCustomer)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-700 transition disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>
                    {deletingKey === selectedCustomer.key
                      ? "Deleting..."
                      : "Delete Customer"}
                  </span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setViewCustomerKey(null)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
