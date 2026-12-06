"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import {
  BellRing,
  Check,
  Database,
  Download,
  IndianRupee,
  Info,
  KeyRound,
  Loader2,
  LogOut,
  QrCode,
  Receipt,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Store,
  Trash2,
  UploadCloud,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import OptionalSupabaseAdminSignIn from "@/components/OptionalSupabaseAdminSignIn";
import PageBackButton from "@/components/PageBackButton";
import { useToast } from "@/components/ToastProvider";
import {
  ADMIN_EMAIL,
  changeAdminPasswordInDatabase,
  forgetRememberedCredentials,
  readRememberedCredentials,
  readSession,
  signOut,
  type AdminSession,
  type RememberedCredentials,
} from "@/lib/auth";
import { clearCache, triggerBackgroundRefresh } from "@/lib/cache";
import { migrateFirebaseDataToSupabase } from "@/lib/firebase-to-supabase";
import { exportAllShopData, fetchShopDatabaseCounts } from "@/lib/supabase-db";
import {
  createDefaultSettings,
  DEFAULT_REMINDER_TEMPLATE,
  ensureSettingsSeeded,
  formatReminderPreview,
  resetSettings,
  saveSettings,
  subscribeDatabaseConnected,
  subscribeSettings,
  type AppSettings,
  type DefaultPaymentMode,
} from "@/lib/settings";

type SettingsSection = "all" | "shop" | "billing" | "reminders" | "account" | "database";

type DbCounts = {
  customers: number;
  products: number;
  sales: number;
  suppliers: number;
  cashbook: number;
  reminders: number;
};

const SECTION_TABS: { id: SettingsSection; label: string; icon: React.ElementType }[] = [
  { id: "all", label: "All Settings", icon: Info },
  { id: "shop", label: "Shop Profile", icon: Store },
  { id: "billing", label: "Billing & UPI", icon: IndianRupee },
  { id: "reminders", label: "Udhar & Reminders", icon: BellRing },
  { id: "account", label: "Account & Security", icon: ShieldCheck },
  { id: "database", label: "Database & Backup", icon: Database },
];

const PAYMENT_MODES: DefaultPaymentMode[] = ["Cash", "UPI", "Credit"];
const TEMPLATE_TOKENS = ["{customer}", "{amount}", "{shop}", "{phone}"] as const;

function formatDateTime(ts: number | null | undefined): string {
  if (!ts) return "Not saved yet";
  return new Date(ts).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div
      onClick={() => onChange(!checked)}
      className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 transition hover:border-slate-300 hover:bg-slate-50"
    >
      <div className="min-w-0">
        <p className="text-sm font-semibold text-slate-800">{label}</p>
        <p className="mt-0.5 text-xs leading-5 text-slate-500">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-label={label}
        aria-checked={checked}
        onClick={(event) => {
          event.stopPropagation();
          onChange(!checked);
        }}
        className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
          checked ? "bg-blue-600" : "bg-slate-300"
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
            checked ? "translate-x-6" : "translate-x-1"
          }`}
        />
      </button>
    </div>
  );
}

export default function SettingsPage() {
  const router = useRouter();
  const { showToast, confirmAction } = useToast();

  const [activeSection, setActiveSection] = useState<SettingsSection>("all");
  const [savedSettings, setSavedSettings] = useState<AppSettings>(() => createDefaultSettings());
  const [draft, setDraft] = useState<AppSettings>(() => createDefaultSettings());
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [upiQrPreview, setUpiQrPreview] = useState<string | null>(null);
  const [sessionInfo, setSessionInfo] = useState<AdminSession | null>(null);
  const [rememberedCreds, setRememberedCreds] = useState<RememberedCredentials | null>(null);
  const [supabaseAuthorized, setSupabaseAuthorized] = useState(false);

  const [dbCounts, setDbCounts] = useState<DbCounts | null>(null);
  const [countsLoading, setCountsLoading] = useState(true);
  const [exportingBackup, setExportingBackup] = useState(false);
  const [migratingFirebase, setMigratingFirebase] = useState(false);
  const [dbConnected, setDbConnected] = useState<boolean | null>(null);
  const [currentPasswordInput, setCurrentPasswordInput] = useState("");
  const [newPasswordInput, setNewPasswordInput] = useState("");
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [todayCode, setTodayCode] = useState("20261130");
  const isDirtyRef = useRef(false);

  useEffect(() => {
    setSessionInfo(readSession());
    setRememberedCreds(readRememberedCredentials());
    const now = new Date();
    setTodayCode(
      `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(
        now.getDate()
      ).padStart(2, "0")}`
    );
  }, []);

  useEffect(() => {
    const unsubConn = subscribeDatabaseConnected((connected) => {
      setDbConnected(connected);
    });
    return () => unsubConn();
  }, []);

  useEffect(() => {
    void ensureSettingsSeeded().catch(() => {
      // ignore if offline; subscribeSettings keeps cached/default values
    });
    const unsub = subscribeSettings(
      (next) => {
        setSavedSettings(next);
        if (!isDirtyRef.current) {
          setDraft(next);
        }
        setLoading(false);
        setLoadError(null);
      },
      (err) => {
        setLoadError(err.message);
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  const loadDatabaseCounts = useCallback(async () => {
    setCountsLoading(true);
    try {
      const counts = await fetchShopDatabaseCounts();
      setDbCounts(counts);
    } catch {
      setDbCounts(null);
    } finally {
      setCountsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDatabaseCounts();
  }, [loadDatabaseCounts]);

  useEffect(() => {
    let active = true;
    const upiId = draft.billing.upiId.trim();
    if (!upiId) {
      setUpiQrPreview(null);
      return () => {
        active = false;
      };
    }

    const params = new URLSearchParams({
      pa: upiId,
      pn: draft.billing.upiName.trim() || draft.shop.shopName.trim() || "KHERWAL BAZAAR",
      am: "100.00",
      cu: "INR",
      tn: `${draft.billing.invoicePrefix || "KB"}-${todayCode}-001`,
    });

    QRCode.toDataURL(`upi://pay?${params.toString()}`, {
      errorCorrectionLevel: "M",
      margin: 1,
      width: 240,
    })
      .then((url) => {
        if (active) setUpiQrPreview(url);
      })
      .catch(() => {
        if (active) setUpiQrPreview(null);
      });

    return () => {
      active = false;
    };
  }, [
    draft.billing.upiId,
    draft.billing.upiName,
    draft.billing.invoicePrefix,
    draft.shop.shopName,
    todayCode,
  ]);

  const isDirty = useMemo(
    () =>
      JSON.stringify({
        shop: draft.shop,
        billing: draft.billing,
        reminders: draft.reminders,
      }) !==
      JSON.stringify({
        shop: savedSettings.shop,
        billing: savedSettings.billing,
        reminders: savedSettings.reminders,
      }),
    [draft, savedSettings]
  );

  useEffect(() => {
    isDirtyRef.current = isDirty;
  }, [isDirty]);

  const reminderPreview = useMemo(() => formatReminderPreview(draft), [draft]);

  const handleSave = async () => {
    if (!draft.shop.shopName.trim()) {
      showToast("warning", "Shop name cannot be empty.");
      return;
    }
    setSaving(true);
    try {
      const saved = await saveSettings(draft);
      setSavedSettings(saved);
      setDraft(saved);
      showToast("success", "Settings saved to database.");
    } catch (error) {
      showToast(
        "error",
        error instanceof Error ? error.message : "Failed to save settings."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = async () => {
    const confirmed = await confirmAction({
      title: "Reset settings to defaults?",
      message:
        "This will restore default shop profile, billing, and reminder values and save them to the database.",
      confirmLabel: "Reset & Save",
      cancelLabel: "Keep current",
      tone: "danger",
    });
    if (!confirmed) return;
    setSaving(true);
    try {
      const defaults = await resetSettings();
      setSavedSettings(defaults);
      setDraft(defaults);
      showToast("success", "Default settings restored in database.");
    } catch (error) {
      showToast(
        "error",
        error instanceof Error ? error.message : "Failed to reset settings."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleForgetRemembered = () => {
    forgetRememberedCredentials();
    setRememberedCreds(null);
    showToast("success", "Saved login credentials removed from this device.");
  };

  const handleChangeAdminPassword = async () => {
    const currentPassword = currentPasswordInput.trim();
    const newPassword = newPasswordInput.trim();
    if (!currentPassword || newPassword.length < 6) {
      showToast("warning", "Enter current password and a new password (at least 6 characters).");
      return;
    }
    setUpdatingPassword(true);
    try {
      const email = sessionInfo?.email || ADMIN_EMAIL;
      const result = await changeAdminPasswordInDatabase({
        email,
        currentPassword,
        newPassword,
      });
      if (!result.ok) {
        showToast("error", result.error);
        return;
      }
      setCurrentPasswordInput("");
      setNewPasswordInput("");
      setRememberedCreds(readRememberedCredentials());
      showToast("success", "Admin password updated in Supabase database.");
    } finally {
      setUpdatingPassword(false);
    }
  };

  const handleSignOut = async () => {
    const confirmed = await confirmAction({
      title: "Sign out of admin?",
      message: "You will be returned to the login screen on this device.",
      confirmLabel: "Sign out",
      cancelLabel: "Stay signed in",
      tone: "danger",
    });
    if (!confirmed) return;
    signOut();
    router.replace("/login");
  };

  const handleClearCache = async () => {
    const confirmed = await confirmAction({
      title: "Clear local cache?",
      message:
        "Cached products, customers, sales, and reports on this browser will be cleared and reloaded from Supabase.",
      confirmLabel: "Clear cache",
      cancelLabel: "Cancel",
      tone: "danger",
    });
    if (!confirmed) return;
    clearCache();
    triggerBackgroundRefresh();
    void loadDatabaseCounts();
    showToast("success", "Local cache cleared and fresh sync triggered.");
  };

  const handleMigrateFromFirebase = async () => {
    const confirmed = await confirmAction({
      title: "Import all Firebase data into Supabase?",
      message:
        "This will copy existing customers, transactions, products, sales, suppliers, cashbook, reminders, pending bills, and settings from Firebase into the Kherwal Bazaar Online Supabase database.",
      confirmLabel: "Migrate Now",
      cancelLabel: "Cancel",
    });
    if (!confirmed) return;
    setMigratingFirebase(true);
    try {
      const report = await migrateFirebaseDataToSupabase();
      clearCache();
      triggerBackgroundRefresh();
      await loadDatabaseCounts();
      showToast(
        "success",
        `Migrated ${report.customers} customers, ${report.products} products, ${report.sales} sales, ${report.suppliers} suppliers, and ${report.cashbook} cashbook entries to Supabase.`
      );
    } catch (error) {
      showToast(
        "error",
        error instanceof Error ? error.message : "Failed to migrate Firebase data to Supabase."
      );
    } finally {
      setMigratingFirebase(false);
    }
  };

  const handleExportBackup = async () => {
    setExportingBackup(true);
    try {
      const data = await exportAllShopData();

      const backupPayload = {
        exportedAt: new Date().toISOString(),
        app: "Udhar Recovery System Admin",
        shop: draft.shop.shopName,
        data: {
          ...data,
          settings:
            data.settings && Object.keys(data.settings as Record<string, unknown>).length > 0
              ? data.settings
              : draft,
        },
      };

      const blob = new Blob([JSON.stringify(backupPayload, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      const now = new Date();
      const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
        now.getDate()
      ).padStart(2, "0")}`;
      anchor.href = url;
      anchor.download = `udhar-backup-${dateStr}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      showToast("success", "Full JSON backup downloaded.");
    } catch (error) {
      showToast(
        "error",
        error instanceof Error ? error.message : "Could not export database backup."
      );
    } finally {
      setExportingBackup(false);
    }
  };

  const show = (section: Exclude<SettingsSection, "all">) =>
    activeSection === "all" || activeSection === section;

  const sampleInvoice = `${
    draft.billing.invoicePrefix.trim().toUpperCase().replace(/[^A-Z0-9-]/g, "") || "KB"
  }-${todayCode}-001`;

  return (
    <AppShell title="Settings" active="Settings">
      <div className="mx-auto max-w-6xl space-y-5 pb-6">
        {/* Top Header */}
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <PageBackButton />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold text-slate-900">System Settings</h1>
                {isDirty ? (
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                    Unsaved changes
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                    <Check className="h-3 w-3" />
                    Synced
                  </span>
                )}
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    dbConnected === true
                      ? "bg-sky-50 text-sky-700"
                      : dbConnected === false
                        ? "bg-rose-50 text-rose-700"
                        : "bg-slate-100 text-slate-600"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      dbConnected === true
                        ? "bg-emerald-500"
                        : dbConnected === false
                          ? "bg-rose-500"
                          : "bg-slate-400"
                    }`}
                  />
                  {dbConnected === true
                    ? "Firebase RTDB Online"
                    : dbConnected === false
                      ? "Offline (Cached)"
                      : "Connecting DB..."}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Configure shop details, GST &amp; UPI billing, WhatsApp reminders, admin security,
                and database backups.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleResetDefaults()}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Defaults</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving || !isDirty}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              <span>{saving ? "Saving..." : "Save Changes"}</span>
            </button>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap gap-2">
          {SECTION_TABS.map(({ id, label, icon: Icon }) => {
            const active = activeSection === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveSection(id)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                  active
                    ? "border-blue-600 bg-blue-600 text-white shadow-sm"
                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {loading && (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-8 text-xs font-medium text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
            <span>Loading settings...</span>
          </div>
        )}

        {loadError && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-medium text-rose-700">
            Could not load remote settings ({loadError}). Showing local defaults.
          </div>
        )}

        {/* 1. Shop & Business Profile */}
        {show("shop") && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                <Store className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">Shop &amp; Business Profile</h2>
                <p className="text-xs text-slate-500">
                  Displayed on dashboard headers, printed thermal bills, and customer ledger PDFs.
                </p>
              </div>
            </div>

            <div className="mt-4 grid gap-5 lg:grid-cols-3">
              <div className="grid gap-4 sm:grid-cols-2 lg:col-span-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Shop / Business Name
                  </label>
                  <input
                    type="text"
                    value={draft.shop.shopName}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        shop: { ...prev.shop, shopName: e.target.value },
                      }))
                    }
                    placeholder="KHERWAL BAZAAR"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Tagline / Subtitle
                  </label>
                  <input
                    type="text"
                    value={draft.shop.tagline}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        shop: { ...prev.shop, tagline: e.target.value },
                      }))
                    }
                    placeholder="Udhar Recovery System"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Shop Phone / WhatsApp
                  </label>
                  <input
                    type="tel"
                    value={draft.shop.phone}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        shop: { ...prev.shop, phone: e.target.value },
                      }))
                    }
                    placeholder="9583252256"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    GSTIN (Optional)
                  </label>
                  <input
                    type="text"
                    value={draft.shop.gstin}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        shop: { ...prev.shop, gstin: e.target.value.toUpperCase() },
                      }))
                    }
                    placeholder="21AAAAA0000A1Z5"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm uppercase text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Shop Address
                  </label>
                  <input
                    type="text"
                    value={draft.shop.address}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        shop: { ...prev.shop, address: e.target.value },
                      }))
                    }
                    placeholder="Bahanada, Khunta, Mayurbhanj, Odisha"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Receipt Footer Message
                  </label>
                  <input
                    type="text"
                    value={draft.shop.receiptFooter}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        shop: { ...prev.shop, receiptFooter: e.target.value },
                      }))
                    }
                    placeholder="Thank you for shopping with us!"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
                  />
                </div>
              </div>

              {/* Live Receipt Card Preview */}
              <div className="flex flex-col justify-between rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 font-mono text-xs text-slate-700">
                <div>
                  <div className="mb-2 flex items-center gap-1.5 font-sans text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    <Receipt className="h-3.5 w-3.5" />
                    <span>Receipt Header Preview</span>
                  </div>
                  <div className="rounded-lg bg-white p-3.5 shadow-sm">
                    <p className="text-center text-sm font-bold text-slate-900">
                      {draft.shop.shopName || "KHERWAL BAZAAR"}
                    </p>
                    <p className="text-center text-[11px] text-slate-500">
                      {draft.shop.tagline || "Udhar Recovery System"}
                    </p>
                    {draft.shop.address && (
                      <p className="mt-1 text-center text-[10px] text-slate-500">
                        {draft.shop.address}
                      </p>
                    )}
                    {draft.shop.phone && (
                      <p className="text-center text-[10px] text-slate-600">
                        Ph: {draft.shop.phone}
                      </p>
                    )}
                    {draft.shop.gstin && (
                      <p className="text-center text-[10px] text-slate-600">
                        GSTIN: {draft.shop.gstin}
                      </p>
                    )}
                    <div className="my-2.5 border-t border-dashed border-slate-300" />
                    <div className="flex justify-between text-[11px]">
                      <span>Bill: {sampleInvoice}</span>
                      <span>INR 100.00</span>
                    </div>
                    <div className="my-2.5 border-t border-dashed border-slate-300" />
                    <p className="text-center text-[10px] text-slate-500">
                      {draft.shop.receiptFooter || "Thank you for shopping with us!"}
                    </p>
                  </div>
                </div>
                <p className="mt-3 font-sans text-[11px] text-slate-500">
                  Currency: <strong className="text-slate-700">INR (₹)</strong> · Locale:{" "}
                  <strong className="text-slate-700">en-IN</strong>
                </p>
              </div>
            </div>
          </section>
        )}

        {/* 2. Billing, Tax & UPI */}
        {show("billing") && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <IndianRupee className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Billing, Tax &amp; UPI Payment
                </h2>
                <p className="text-xs text-slate-500">
                  UPI QR receiver details, invoice numbering format, and GST preferences.
                </p>
              </div>
            </div>

            <div className="mt-4 grid gap-5 lg:grid-cols-3">
              <div className="grid gap-4 sm:grid-cols-2 lg:col-span-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Merchant UPI ID
                  </label>
                  <input
                    type="text"
                    value={draft.billing.upiId}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        billing: { ...prev.billing, upiId: e.target.value },
                      }))
                    }
                    placeholder="9583252256-3@axl"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    UPI Display Name
                  </label>
                  <input
                    type="text"
                    value={draft.billing.upiName}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        billing: { ...prev.billing, upiName: e.target.value },
                      }))
                    }
                    placeholder="KHERWAL BAZAAR"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Invoice Number Prefix
                  </label>
                  <input
                    type="text"
                    maxLength={8}
                    value={draft.billing.invoicePrefix}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        billing: {
                          ...prev.billing,
                          invoicePrefix: e.target.value.toUpperCase(),
                        },
                      }))
                    }
                    placeholder="KB"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm uppercase text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
                  />
                  <p className="mt-1 text-[11px] text-slate-400">
                    Preview: <span className="font-semibold text-slate-600">{sampleInvoice}</span>
                  </p>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Default GST Rate (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={28}
                    step={0.5}
                    value={draft.billing.gstRate}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        billing: {
                          ...prev.billing,
                          gstRate: Math.min(28, Math.max(0, Number(e.target.value) || 0)),
                        },
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Default Payment Mode
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {PAYMENT_MODES.map((mode) => {
                      const active = draft.billing.defaultPaymentMode === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              billing: { ...prev.billing, defaultPaymentMode: mode },
                            }))
                          }
                          className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                            active
                              ? "border-blue-600 bg-blue-50 text-blue-700"
                              : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                          }`}
                        >
                          {mode}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <ToggleRow
                    label="Auto-round net payable amount"
                    description="Rounds final bill total up to the nearest ₹1 for quick cash settlement."
                    checked={draft.billing.roundPayable}
                    onChange={(checked) =>
                      setDraft((prev) => ({
                        ...prev,
                        billing: { ...prev.billing, roundPayable: checked },
                      }))
                    }
                  />
                </div>
              </div>

              {/* Live UPI QR Preview */}
              <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-4 text-center">
                <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <QrCode className="h-3.5 w-3.5 text-emerald-600" />
                  <span>UPI QR Preview (₹100)</span>
                </div>
                {upiQrPreview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={upiQrPreview}
                    alt="UPI payment QR preview"
                    className="h-36 w-36 rounded-xl border border-slate-200 bg-white p-2 shadow-sm"
                  />
                ) : (
                  <div className="flex h-36 w-36 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-3 text-[11px] text-slate-400">
                    Enter a valid UPI ID to preview QR
                  </div>
                )}
                <p className="mt-2.5 truncate text-xs font-semibold text-slate-800">
                  {draft.billing.upiName || draft.shop.shopName || "KHERWAL BAZAAR"}
                </p>
                <p className="truncate text-[11px] text-slate-500">
                  {draft.billing.upiId || "No UPI ID configured"}
                </p>
              </div>
            </div>
          </section>
        )}

        {/* 3. Udhar & Reminders */}
        {show("reminders") && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <BellRing className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Udhar &amp; Recovery Reminders
                </h2>
                <p className="text-xs text-slate-500">
                  Control default credit follow-up timing and WhatsApp reminder message formatting.
                </p>
              </div>
            </div>

            <div className="mt-4 grid gap-5 lg:grid-cols-3">
              <div className="space-y-4 lg:col-span-2">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Default Credit Due Window (Days)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={365}
                      value={draft.reminders.defaultDueDays}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          reminders: {
                            ...prev.reminders,
                            defaultDueDays: Math.min(
                              365,
                              Math.max(1, Number(e.target.value) || 1)
                            ),
                          },
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
                    />
                  </div>
                  <div className="flex items-end">
                    <div className="flex flex-wrap gap-1.5">
                      {[7, 15, 30, 45].map((days) => (
                        <button
                          key={days}
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              reminders: { ...prev.reminders, defaultDueDays: days },
                            }))
                          }
                          className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                            draft.reminders.defaultDueDays === days
                              ? "border-amber-500 bg-amber-50 text-amber-700"
                              : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                          }`}
                        >
                          {days}d
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <ToggleRow
                    label="Include UPI link in reminders"
                    description="Appends a direct upi://pay link with pending balance."
                    checked={draft.reminders.includeUpiLink}
                    onChange={(checked) =>
                      setDraft((prev) => ({
                        ...prev,
                        reminders: { ...prev.reminders, includeUpiLink: checked },
                      }))
                    }
                  />
                  <ToggleRow
                    label="Auto-send receipt on sale"
                    description="Uses server WhatsApp adapter when registered; otherwise falls back to manual share."
                    checked={draft.reminders.autoSendReceipt}
                    onChange={(checked) =>
                      setDraft((prev) => ({
                        ...prev,
                        reminders: { ...prev.reminders, autoSendReceipt: checked },
                      }))
                    }
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-slate-700">
                      WhatsApp Reminder Message Template
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          reminders: {
                            ...prev.reminders,
                            messageTemplate: DEFAULT_REMINDER_TEMPLATE,
                          },
                        }))
                      }
                      className="text-[11px] font-semibold text-blue-600 hover:underline"
                    >
                      Restore default text
                    </button>
                  </div>
                  <textarea
                    rows={4}
                    value={draft.reminders.messageTemplate}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        reminders: { ...prev.reminders, messageTemplate: e.target.value },
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs leading-5 text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
                  />
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-slate-400">Insert variable:</span>
                    {TEMPLATE_TOKENS.map((token) => (
                      <button
                        key={token}
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            reminders: {
                              ...prev.reminders,
                              messageTemplate: `${prev.reminders.messageTemplate} ${token}`.trim(),
                            },
                          }))
                        }
                        className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-700 hover:bg-slate-200"
                      >
                        {token}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Live WhatsApp Message Preview */}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                  WhatsApp Preview
                </p>
                <div className="mt-2 whitespace-pre-wrap break-words rounded-xl border border-emerald-100 bg-white p-3 text-xs leading-5 text-slate-700 shadow-sm">
                  {reminderPreview}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* 4. Account & Security */}
        {show("account") && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">Account &amp; Security</h2>
                <p className="text-xs text-slate-500">
                  Active admin session, remembered device credentials, and optional Supabase sync.
                </p>
              </div>
            </div>

            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Admin Identity
                    </p>
                    <p className="mt-0.5 text-sm font-bold text-slate-900">
                      {sessionInfo?.email || ADMIN_EMAIL}
                    </p>
                    <p className="text-xs text-slate-500">
                      Role: Super Admin ({sessionInfo?.source === "supabase" ? "Supabase Database" : "Device Session"})
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-50 px-3 py-2 text-xs font-bold text-rose-600 transition hover:bg-rose-100"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Logout</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3 border-t border-slate-200 pt-3 text-xs">
                  <div>
                    <p className="text-slate-400">Session Type</p>
                    <p className="font-semibold text-slate-700">
                      {sessionInfo?.remember ? "Remembered (30 days)" : "Current Browser Session"}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">Signed In At</p>
                    <p className="font-semibold text-slate-700">
                      {sessionInfo ? formatDateTime(sessionInfo.loginAt) : "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">Session Expires</p>
                    <p className="font-semibold text-slate-700">
                      {sessionInfo?.expiresAt ? formatDateTime(sessionInfo.expiresAt) : "On browser close"}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">Saved Credentials</p>
                    <p className="font-semibold text-slate-700">
                      {rememberedCreds ? rememberedCreds.identifier : "Not saved"}
                    </p>
                  </div>
                </div>

                {rememberedCreds && (
                  <div className="border-t border-slate-200 pt-3">
                    <button
                      type="button"
                      onClick={handleForgetRemembered}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      <span>Forget Saved Login Credentials</span>
                    </button>
                  </div>
                )}

                <div className="space-y-2 border-t border-slate-200 pt-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Change Database Admin Password
                  </p>
                  <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                    <input
                      type="password"
                      value={currentPasswordInput}
                      onChange={(e) => setCurrentPasswordInput(e.target.value)}
                      placeholder="Current password"
                      aria-label="Current admin password"
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                    />
                    <input
                      type="password"
                      value={newPasswordInput}
                      onChange={(e) => setNewPasswordInput(e.target.value)}
                      placeholder="New password (min 6 chars)"
                      aria-label="New admin password"
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={updatingPassword}
                      onClick={() => void handleChangeAdminPassword()}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-60"
                    >
                      {updatingPassword ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <KeyRound className="h-3.5 w-3.5" />
                      )}
                      <span>Update</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Supabase Amount Sync
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      Optional secondary sync for bill totals.
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      supabaseAuthorized
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {supabaseAuthorized ? "Connected" : "Optional"}
                  </span>
                </div>
                <OptionalSupabaseAdminSignIn onAuthorizationChange={setSupabaseAuthorized} />
              </div>
            </div>
          </section>
        )}

        {/* 5. Database, Cache & Backup */}
        {show("database") && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                  <Database className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Database, Cache &amp; Backup
                  </h2>
                  <p className="text-xs text-slate-500">
                    Live Kherwal Bazaar Online Supabase database record summary, browser cache controls, and JSON
                    export.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleMigrateFromFirebase()}
                  disabled={migratingFirebase}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-60"
                >
                  {migratingFirebase ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <UploadCloud className="h-3.5 w-3.5" />
                  )}
                  <span>{migratingFirebase ? "Migrating..." : "Import Firebase → Supabase"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerBackgroundRefresh();
                    void loadDatabaseCounts();
                    showToast("info", "Refreshing database counts...");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${countsLoading ? "animate-spin" : ""}`} />
                  <span>Refresh Sync</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleClearCache()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Clear Local Cache</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleExportBackup()}
                  disabled={exportingBackup}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
                >
                  {exportingBackup ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  <span>{exportingBackup ? "Exporting..." : "Export JSON Backup"}</span>
                </button>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {[
                { label: "Customers", value: dbCounts?.customers },
                { label: "Products", value: dbCounts?.products },
                { label: "Sales Rows", value: dbCounts?.sales },
                { label: "Suppliers", value: dbCounts?.suppliers },
                { label: "Cash Book", value: dbCounts?.cashbook },
                { label: "Reminders", value: dbCounts?.reminders },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl border border-slate-200 bg-slate-50/80 p-3"
                >
                  <p className="text-[11px] font-medium text-slate-500">{stat.label}</p>
                  <p className="mt-1 text-lg font-extrabold text-slate-800">
                    {countsLoading ? "…" : stat.value ?? "—"}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-4 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600 sm:grid-cols-4">
              <div>
                <p className="text-[11px] text-slate-400">Application</p>
                <p className="font-semibold text-slate-800">UDHAAR - Recovery System</p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">Version</p>
                <p className="font-semibold text-slate-800">v1.0.0</p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">Supabase Database</p>
                <p className="font-semibold text-slate-800">Kherwal Bazaar Online (fwzdgblpujqddqdlhpdr)</p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">Last Settings Update</p>
                <p className="font-semibold text-slate-800">
                  {formatDateTime(savedSettings.updatedAt)}
                </p>
              </div>
            </div>
          </section>
        )}
      </div>
    </AppShell>
  );
}
