"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import {
  fetchCustomerAuthSettings,
  saveCustomerAuthSettings,
  subscribeCustomerAuthSettingsRealtime,
  type CustomerAuthStorageSource,
} from "@/lib/online-auth-settings";
import {
  DEFAULT_CUSTOMER_AUTH_SETTINGS,
  type CustomerAuthSettings,
} from "@/lib/online-types";

type SaveFeedbackState = "idle" | "saving" | "saved" | "error";

function GoogleIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.5c-.24 1.25-.96 2.31-2.04 3.02l3.3 2.56c1.92-1.77 3.04-4.38 3.04-7.48 0-.72-.06-1.41-.19-2.07H12Z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.7 0 4.96-.9 6.62-2.42l-3.3-2.56c-.91.61-2.07.98-3.32.98-2.55 0-4.72-1.72-5.49-4.04H3.1v2.64A10 10 0 0 0 12 22Z"
      />
      <path
        fill="#4A90E2"
        d="M6.51 13.96A5.99 5.99 0 0 1 6.2 12c0-.68.12-1.34.31-1.96V7.4H3.1A10 10 0 0 0 2 12c0 1.61.39 3.13 1.1 4.6l3.41-2.64Z"
      />
      <path
        fill="#FBBC05"
        d="M12 6c1.47 0 2.79.51 3.83 1.5l2.87-2.87C16.95 2.99 14.7 2 12 2A10 10 0 0 0 3.1 7.4l3.41 2.64C7.28 7.72 9.45 6 12 6Z"
      />
    </svg>
  );
}

function AuthToggleCard({
  icon,
  title,
  description,
  checked,
  disabled,
  onToggle,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  checked: boolean;
  disabled: boolean;
  onToggle: (next: boolean) => void;
}) {
  return (
    <div
      onClick={() => {
        if (!disabled) onToggle(!checked);
      }}
      className={`flex items-center justify-between gap-4 rounded-xl border p-3.5 transition ${
        disabled
          ? "cursor-wait border-slate-200 bg-slate-50/70 opacity-80"
          : "cursor-pointer border-slate-200 bg-slate-50/70 hover:border-slate-300 hover:bg-slate-50"
      }`}
    >
      <div className="flex min-w-0 items-start gap-3">
        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-2xs">
          {icon}
        </div>
        <div className="min-w-0">
          <p className="text-xs font-bold text-slate-900 sm:text-sm">{title}</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
            {description}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2.5">
        <span
          className={`inline-flex min-w-[38px] items-center justify-center rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wide ${
            checked
              ? "bg-emerald-100 text-emerald-700"
              : "bg-slate-200 text-slate-600"
          }`}
        >
          {checked ? "ON" : "OFF"}
        </span>

        <button
          type="button"
          role="switch"
          aria-label={title}
          aria-checked={checked}
          disabled={disabled}
          onClick={(event) => {
            event.stopPropagation();
            if (!disabled) onToggle(!checked);
          }}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500/30 disabled:cursor-not-allowed ${
            checked ? "bg-indigo-600" : "bg-slate-300"
          }`}
        >
          <span
            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
              checked ? "translate-x-6" : "translate-x-1"
            }`}
          />
        </button>
      </div>
    </div>
  );
}

function getEffectiveAuthRule(settings: CustomerAuthSettings): {
  label: string;
  tone: "emerald" | "indigo" | "amber";
} {
  if (settings.phoneOtpEnabled && settings.googleSignInEnabled) {
    return {
      label:
        "Both enabled: Customers can choose either Phone Number (OTP) or Google Sign-In.",
      tone: "emerald",
    };
  }
  if (settings.phoneOtpEnabled && !settings.googleSignInEnabled) {
    return {
      label: "Only Phone Number Login (OTP) is active on the Customer Online Store.",
      tone: "indigo",
    };
  }
  if (!settings.phoneOtpEnabled && settings.googleSignInEnabled) {
    return {
      label: "Only Google Sign-In is active on the Customer Online Store.",
      tone: "indigo",
    };
  }
  return {
    label:
      "Both OFF: Customer login and new account registration are disabled on the Customer Online Store.",
    tone: "amber",
  };
}

export default function CustomerAuthSettingsSection() {
  const { showToast } = useToast();
  const [authSettings, setAuthSettings] = useState<CustomerAuthSettings>(
    DEFAULT_CUSTOMER_AUTH_SETTINGS
  );
  const [storageSource, setStorageSource] =
    useState<CustomerAuthStorageSource>("default");
  const [loading, setLoading] = useState(true);
  const [saveState, setSaveState] = useState<SaveFeedbackState>("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const lastLocalSaveAtRef = useRef<number>(0);
  const savedResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchCustomerAuthSettings();
      setAuthSettings(res.settings);
      setStorageSource(res.source);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Failed to load customer authentication settings"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  useEffect(() => {
    const unsubscribe = subscribeCustomerAuthSettingsRealtime((next, source) => {
      if (Date.now() - lastLocalSaveAtRef.current < 1500) return;
      setAuthSettings(next);
      setStorageSource(source);
    });
    return () => {
      unsubscribe();
      if (savedResetTimerRef.current) {
        clearTimeout(savedResetTimerRef.current);
      }
    };
  }, []);

  const handleToggleChange = async (
    field: "phoneOtpEnabled" | "googleSignInEnabled",
    nextValue: boolean
  ) => {
    if (loading || saveState === "saving") return;

    const previous = authSettings;
    const optimistic: CustomerAuthSettings = {
      ...authSettings,
      [field]: nextValue,
      updatedAt: new Date().toISOString(),
    };

    setAuthSettings(optimistic);
    setSaveState("saving");
    setErrorMsg(null);
    if (savedResetTimerRef.current) {
      clearTimeout(savedResetTimerRef.current);
      savedResetTimerRef.current = null;
    }

    try {
      lastLocalSaveAtRef.current = Date.now();
      const res = await saveCustomerAuthSettings({
        phoneOtpEnabled: optimistic.phoneOtpEnabled,
        googleSignInEnabled: optimistic.googleSignInEnabled,
      });
      setAuthSettings(res.settings);
      setStorageSource(res.source);
      setSaveState("saved");
      showToast(
        "success",
        "Customer Login & Authentication updated and synced to the online store."
      );
      savedResetTimerRef.current = setTimeout(() => {
        setSaveState("idle");
      }, 3000);
    } catch (err: unknown) {
      setAuthSettings(previous);
      const message =
        err instanceof Error
          ? err.message
          : "Failed to save customer login settings";
      setSaveState("error");
      setErrorMsg(message);
      showToast("error", message);
    }
  };

  const rule = getEffectiveAuthRule(authSettings);

  return (
    <section
      aria-labelledby="customer-auth-settings-heading"
      className="space-y-3 rounded-xl border border-slate-200 bg-white p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div>
            <h3
              id="customer-auth-settings-heading"
              className="text-sm font-bold text-slate-900"
            >
              Customer Login &amp; Authentication
            </h3>
            <p className="text-[11px] text-slate-500">
              Control which sign-in methods are active on Kherwal Bazaar Online. Changes sync instantly via Supabase Realtime.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {loading && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
              <Loader2 className="h-3 w-3 animate-spin" />
              Loading...
            </span>
          )}
          {!loading && saveState === "saving" && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700">
              <Loader2 className="h-3 w-3 animate-spin" />
              Saving...
            </span>
          )}
          {!loading && saveState === "saved" && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
              <CheckCircle2 className="h-3 w-3" />
              Saved
            </span>
          )}
          {!loading && saveState === "error" && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700">
              <AlertCircle className="h-3 w-3" />
              Save Failed
            </span>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadSettings()}
            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
          >
            <RefreshCw className="h-3 w-3" />
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 animate-pulse"
            >
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-lg bg-slate-200" />
                <div className="space-y-1.5">
                  <div className="h-3.5 w-36 rounded bg-slate-200" />
                  <div className="h-2.5 w-52 rounded bg-slate-200" />
                </div>
              </div>
              <div className="h-6 w-11 rounded-full bg-slate-200" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <AuthToggleCard
            icon={<Smartphone className="h-4 w-4 text-indigo-600" />}
            title="Phone Number Login (OTP)"
            description="Allow customers to sign in or register using their mobile number and OTP verification."
            checked={authSettings.phoneOtpEnabled}
            disabled={saveState === "saving"}
            onToggle={(next) => void handleToggleChange("phoneOtpEnabled", next)}
          />

          <AuthToggleCard
            icon={<GoogleIcon />}
            title="Google Sign-In"
            description="Allow customers to sign in or create an account with their Google account."
            checked={authSettings.googleSignInEnabled}
            disabled={saveState === "saving"}
            onToggle={(next) =>
              void handleToggleChange("googleSignInEnabled", next)
            }
          />
        </div>
      )}

      {!loading && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-[11px] font-medium ${
            rule.tone === "emerald"
              ? "border-emerald-200 bg-emerald-50/80 text-emerald-800"
              : rule.tone === "amber"
                ? "border-amber-200 bg-amber-50/90 text-amber-900"
                : "border-indigo-200 bg-indigo-50/80 text-indigo-800"
          }`}
        >
          <span>{rule.label}</span>
          {storageSource === "shop_settings_fallback" && (
            <span className="text-[10px] opacity-80">
              Using shared fallback table until online_auth_settings SQL is applied.
            </span>
          )}
        </div>
      )}
    </section>
  );
}
