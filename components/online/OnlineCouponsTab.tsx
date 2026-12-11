"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCopy,
  Clock,
  Copy,
  Eye,
  MoreVertical,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  Search,
  Sparkles,
  Ticket,
  Trash2,
  TrendingUp,
  Users,
  Wand2,
  X,
  XCircle,
} from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import { getAdminAuthHeaders } from "@/lib/auth";
import {
  getCouponAutomatedStatus,
  type CouponAutomatedStatus,
  type CouponConfig,
  type CouponRedemptionRecord,
} from "@/lib/online-types";

type StatusFilter = "ALL" | CouponAutomatedStatus;

type CouponFormState = {
  id?: string;
  code: string;
  type: "PERCENT" | "FLAT";
  value: string;
  minOrderAmount: string;
  maxDiscount: string;
  startDate: string;
  expiresAt: string;
  usageLimit: string;
  perCustomerLimit: string;
  description: string;
  active: boolean;
};

const PAGE_SIZE = 10;

const EMPTY_FORM: CouponFormState = {
  code: "",
  type: "PERCENT",
  value: "10",
  minOrderAmount: "499",
  maxDiscount: "100",
  startDate: "",
  expiresAt: "",
  usageLimit: "",
  perCustomerLimit: "1",
  description: "",
  active: true,
};

function generateRandomCouponCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 6; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `KBZ${suffix}`;
}

function formatCouponDate(value?: string | null): string {
  const raw = String(value || "").trim();
  if (!raw) return "";
  let parsed: Date;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y, m, d] = raw.split("-").map(Number);
    parsed = new Date(y, (m || 1) - 1, d || 1);
  } else {
    parsed = new Date(raw);
  }
  if (!Number.isFinite(parsed.getTime())) return raw;
  return parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getStatusBadgeMeta(status: CouponAutomatedStatus) {
  switch (status) {
    case "ACTIVE":
      return {
        label: "Active",
        pillClass: "border-emerald-200 bg-emerald-50 text-emerald-700",
        Icon: CheckCircle2,
      };
    case "SCHEDULED":
      return {
        label: "Scheduled",
        pillClass: "border-indigo-200 bg-indigo-50 text-indigo-700",
        Icon: Clock,
      };
    case "EXPIRED":
      return {
        label: "Expired",
        pillClass: "border-rose-200 bg-rose-50 text-rose-700",
        Icon: XCircle,
      };
    case "USAGE_LIMIT_REACHED":
      return {
        label: "Usage Limit Reached",
        pillClass: "border-amber-200 bg-amber-50 text-amber-800",
        Icon: AlertTriangle,
      };
    case "INACTIVE":
    default:
      return {
        label: "Inactive",
        pillClass: "border-slate-200 bg-slate-100 text-slate-600",
        Icon: PauseCircle,
      };
  }
}

function couponToForm(coupon: CouponConfig): CouponFormState {
  return {
    id: coupon.id,
    code: coupon.code,
    type: coupon.type === "FLAT" ? "FLAT" : "PERCENT",
    value: String(coupon.value ?? ""),
    minOrderAmount: String(coupon.minOrderAmount ?? 0),
    maxDiscount:
      coupon.type === "PERCENT" && coupon.maxDiscount != null && coupon.maxDiscount > 0
        ? String(coupon.maxDiscount)
        : "",
    startDate: coupon.startDate ? coupon.startDate.slice(0, 10) : "",
    expiresAt: coupon.expiresAt ? coupon.expiresAt.slice(0, 10) : "",
    usageLimit:
      coupon.usageLimit != null && coupon.usageLimit > 0
        ? String(coupon.usageLimit)
        : "",
    perCustomerLimit: String(coupon.perCustomerLimit ?? 1),
    description: coupon.description || "",
    active: Boolean(coupon.active),
  };
}

export default function OnlineCouponsTab({
  initialCoupons,
  loading: parentLoading,
  onCouponsUpdated,
}: {
  initialCoupons: CouponConfig[];
  loading: boolean;
  onCouponsUpdated: (next: CouponConfig[]) => void;
}) {
  const { showToast, confirmAction } = useToast();
  const [coupons, setCoupons] = useState<CouponConfig[]>(initialCoupons || []);
  const [loading, setLoading] = useState(false);
  const [migrationReady, setMigrationReady] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<CouponConfig | null>(null);
  const [form, setForm] = useState<CouponFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [togglingCode, setTogglingCode] = useState<string | null>(null);

  const [usageModalCoupon, setUsageModalCoupon] = useState<CouponConfig | null>(null);
  const [usageLoading, setUsageLoading] = useState(false);
  const [usageRecords, setUsageRecords] = useState<CouponRedemptionRecord[]>([]);

  const [openMenu, setOpenMenu] = useState<{
    coupon: CouponConfig;
    left: number;
    top?: number;
    bottom?: number;
  } | null>(null);

  useEffect(() => {
    if (!openMenu) return;
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target?.closest("[data-coupon-menu]") ||
        target?.closest("[data-coupon-menu-trigger]")
      ) {
        return;
      }
      setOpenMenu(null);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenMenu(null);
    };
    const handleViewportChange = () => setOpenMenu(null);

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", handleViewportChange, true);
    window.addEventListener("resize", handleViewportChange);
    const renderStatusControl = (
    coupon: CouponConfig,
    status: CouponAutomatedStatus,
    compact = false
  ) => {
    const meta = getStatusBadgeMeta(status);
    const StatusIcon = meta.Icon;
    return (
      <div className="flex items-center gap-2">
        <button
          type="button"
          role="switch"
          aria-checked={coupon.active}
          aria-label={`${
            coupon.active ? "Deactivate" : "Activate"
          } coupon ${coupon.code}`}
          disabled={togglingCode === coupon.code}
          onClick={() => void handleToggleActive(coupon)}
          title={
            coupon.active
              ? "Active — click to deactivate"
              : "Inactive — click to activate"
          }
          className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-[#db2777]/30 disabled:cursor-not-allowed disabled:opacity-50 ${
            coupon.active ? "bg-emerald-500" : "bg-slate-300"
          }`}
        >
          <span
            className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
              coupon.active ? "translate-x-4" : "translate-x-0"
            }`}
          />
        </button>
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-bold ${
            compact ? "text-[10px]" : "text-[11px]"
          } ${meta.pillClass}`}
        >
          <StatusIcon className="h-3 w-3" />
          {meta.label}
        </span>
      </div>
    );
  };

  const renderActionMenuTrigger = (coupon: CouponConfig, compact = false) => {
    const isMenuOpen =
      openMenu != null &&
      (openMenu.coupon.id || openMenu.coupon.code) ===
        (coupon.id || coupon.code);
    return (
      <button
        type="button"
        data-coupon-menu-trigger
        aria-haspopup="menu"
        aria-expanded={isMenuOpen}
        aria-label={`Actions for coupon ${coupon.code}`}
        onClick={(e) => toggleActionMenu(coupon, e.currentTarget)}
        className={`inline-flex items-center justify-center rounded-lg border transition ${
          compact ? "h-7 w-7" : "h-8 w-8"
        } ${
          isMenuOpen
            ? "border-[#db2777] bg-pink-50 text-[#db2777]"
            : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900"
        }`}
      >
        <MoreVertical className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} />
      </button>
    );
  };

  return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", handleViewportChange, true);
      window.removeEventListener("resize", handleViewportChange);
    };
  }, [openMenu]);

  useEffect(() => {
    setCoupons(initialCoupons || []);
  }, [initialCoupons]);

  const loadCoupons = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await fetch("/api/online/coupons", {
          headers: getAdminAuthHeaders(),
          cache: "no-store",
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error || "Failed to load coupons");
        if (Array.isArray(json.coupons)) {
          setCoupons(json.coupons);
          onCouponsUpdated(json.coupons);
        }
        if (typeof json.migrationReady === "boolean") {
          setMigrationReady(json.migrationReady);
        }
      } catch (err) {
        if (!silent) {
          showToast(
            "error",
            err instanceof Error ? err.message : "Failed to load coupons"
          );
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [onCouponsUpdated, showToast]
  );

  useEffect(() => {
    void loadCoupons(true);
  }, [loadCoupons]);

  const enriched = useMemo(() => {
    const now = new Date();
    return coupons.map((c) => ({
      coupon: c,
      status: getCouponAutomatedStatus(c, now),
    }));
  }, [coupons]);

  const summary = useMemo(() => {
    let active = 0;
    let scheduled = 0;
    let expired = 0;
    let inactive = 0;
    let limitReached = 0;
    let totalRedemptions = 0;

    for (const item of enriched) {
      totalRedemptions += Math.max(0, Number(item.coupon.usedCount || 0));
      switch (item.status) {
        case "ACTIVE":
          active += 1;
          break;
        case "SCHEDULED":
          scheduled += 1;
          break;
        case "EXPIRED":
          expired += 1;
          break;
        case "USAGE_LIMIT_REACHED":
          limitReached += 1;
          break;
        case "INACTIVE":
          inactive += 1;
          break;
      }
    }

    return {
      total: enriched.length,
      active,
      scheduled,
      expired,
      inactive,
      limitReached,
      totalRedemptions,
    };
  }, [enriched]);

  const filtered = useMemo(() => {
    const q = search.trim().toUpperCase();
    return enriched.filter(({ coupon, status }) => {
      if (statusFilter !== "ALL" && status !== statusFilter) return false;
      if (q) {
        const hay = `${coupon.code} ${coupon.description || ""}`.toUpperCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [enriched, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter]);

  const openCreateModal = () => {
    setEditingCoupon(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  };

  const openEditModal = (coupon: CouponConfig) => {
    setEditingCoupon(coupon);
    setForm(couponToForm(coupon));
    setFormOpen(true);
  };

  const openDuplicateModal = (coupon: CouponConfig) => {
    setEditingCoupon(null);
    setForm({
      ...couponToForm(coupon),
      id: undefined,
      code: `${coupon.code}COPY`,
    });
    setFormOpen(true);
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      showToast("success", `Coupon code "${code}" copied to clipboard.`);
    } catch {
      showToast("error", "Could not copy coupon code.");
    }
  };

  const toggleActionMenu = (
    coupon: CouponConfig,
    buttonEl: HTMLButtonElement
  ) => {
    const key = coupon.id || coupon.code;
    if (openMenu && (openMenu.coupon.id || openMenu.coupon.code) === key) {
      setOpenMenu(null);
      return;
    }
    const rect = buttonEl.getBoundingClientRect();
    const menuWidth = 216;
    const left = Math.max(
      12,
      Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 12)
    );
    const spaceBelow = window.innerHeight - rect.bottom;
    if (spaceBelow >= 270) {
      setOpenMenu({ coupon, left, top: rect.bottom + 6 });
    } else {
      setOpenMenu({
        coupon,
        left,
        bottom: Math.max(12, window.innerHeight - rect.top + 6),
      });
    }
  };

  const handleSaveCoupon = async (e: FormEvent) => {
    e.preventDefault();
    const cleanCode = form.code.trim().toUpperCase().replace(/\s+/g, "");
    if (!cleanCode) {
      showToast("error", "Please enter or generate a coupon code.");
      return;
    }

    const numericValue = Number(form.value);
    if (!Number.isFinite(numericValue) || numericValue <= 0) {
      showToast("error", "Discount value must be greater than 0.");
      return;
    }
    if (form.type === "PERCENT" && numericValue > 100) {
      showToast("error", "Percentage discount cannot exceed 100%.");
      return;
    }
    if (
      form.startDate &&
      form.expiresAt &&
      form.startDate > form.expiresAt
    ) {
      showToast("error", "Expiry date cannot be earlier than the start date.");
      return;
    }

    setSaving(true);
    try {
      const payload: CouponConfig = {
        id: form.id,
        code: cleanCode,
        type: form.type,
        value: numericValue,
        minOrderAmount: Math.max(0, Number(form.minOrderAmount || 0)),
        maxDiscount:
          form.type === "PERCENT" &&
          form.maxDiscount.trim() !== "" &&
          Number(form.maxDiscount) > 0
            ? Number(form.maxDiscount)
            : null,
        startDate: form.startDate.trim() || null,
        expiresAt: form.expiresAt.trim() || null,
        usageLimit:
          form.usageLimit.trim() !== "" && Number(form.usageLimit) >= 1
            ? Math.floor(Number(form.usageLimit))
            : null,
        perCustomerLimit: Math.max(
          1,
          Math.floor(Number(form.perCustomerLimit || 1))
        ),
        description: form.description.trim(),
        active: form.active,
      };

      const res = await fetch("/api/online/coupons", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getAdminAuthHeaders(),
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || "Failed to save coupon");
      }

      if (Array.isArray(json.coupons)) {
        setCoupons(json.coupons);
        onCouponsUpdated(json.coupons);
      } else {
        await loadCoupons(true);
      }
      if (typeof json.migrationReady === "boolean") {
        setMigrationReady(json.migrationReady);
      }

      setFormOpen(false);
      setEditingCoupon(null);
      showToast(
        "success",
        editingCoupon
          ? `Coupon "${cleanCode}" updated.`
          : `Coupon "${cleanCode}" created.`
      );
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Failed to save coupon"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (coupon: CouponConfig) => {
    const nextActive = !coupon.active;
    setTogglingCode(coupon.code);
    try {
      const res = await fetch("/api/online/coupons", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...getAdminAuthHeaders(),
        },
        body: JSON.stringify({
          id: coupon.id || coupon.code,
          code: coupon.code,
          active: nextActive,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || "Failed to update coupon status");
      }
      if (Array.isArray(json.coupons)) {
        setCoupons(json.coupons);
        onCouponsUpdated(json.coupons);
      } else {
        await loadCoupons(true);
      }
      showToast(
        "success",
        nextActive
          ? `Coupon "${coupon.code}" activated.`
          : `Coupon "${coupon.code}" deactivated.`
      );
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Failed to toggle coupon"
      );
    } finally {
      setTogglingCode(null);
    }
  };

  const handleDeleteCoupon = async (coupon: CouponConfig) => {
    const ok = await confirmAction({
      title: `Delete coupon ${coupon.code}?`,
      message:
        Number(coupon.usedCount || 0) > 0
          ? `This coupon has ${coupon.usedCount} recorded redemption(s). Deleting it removes it from Admin and customer availability immediately.`
          : "This will permanently delete the coupon from Supabase and customer coupon lists.",
      confirmLabel: "Delete Coupon",
      tone: "danger",
    });
    if (!ok) return;

    try {
      const target = coupon.id || coupon.code;
      const res = await fetch(
        `/api/online/coupons?id=${encodeURIComponent(target)}&code=${encodeURIComponent(coupon.code)}`,
        {
          method: "DELETE",
          headers: getAdminAuthHeaders(),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || "Failed to delete coupon");
      }
      if (Array.isArray(json.coupons)) {
        setCoupons(json.coupons);
        onCouponsUpdated(json.coupons);
      } else {
        await loadCoupons(true);
      }
      showToast("success", `Coupon "${coupon.code}" deleted.`);
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Failed to delete coupon"
      );
    }
  };

  const openUsageModal = async (coupon: CouponConfig) => {
    setUsageModalCoupon(coupon);
    setUsageLoading(true);
    setUsageRecords([]);
    try {
      const qs = new URLSearchParams({
        action: "usage",
        code: coupon.code,
      });
      if (coupon.id) qs.set("couponId", coupon.id);
      const res = await fetch(`/api/online/coupons?${qs.toString()}`, {
        headers: getAdminAuthHeaders(),
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || "Failed to load coupon usage");
      }
      setUsageRecords(Array.isArray(json.usage) ? json.usage : []);
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Could not load redemption history"
      );
    } finally {
      setUsageLoading(false);
    }
  };

  const filterOptions: Array<{ id: StatusFilter; label: string; count: number }> = [
    { id: "ALL", label: "All", count: summary.total },
    { id: "ACTIVE", label: "Active", count: summary.active },
    { id: "SCHEDULED", label: "Scheduled", count: summary.scheduled },
    { id: "EXPIRED", label: "Expired", count: summary.expired },
    { id: "INACTIVE", label: "Inactive", count: summary.inactive },
    {
      id: "USAGE_LIMIT_REACHED",
      label: "Usage Limit Reached",
      count: summary.limitReached,
    },
  ];

  const renderStatusControl = (
    coupon: CouponConfig,
    status: CouponAutomatedStatus,
    compact = false
  ) => {
    const meta = getStatusBadgeMeta(status);
    const StatusIcon = meta.Icon;
    return (
      <div className="flex items-center gap-2">
        <button
          type="button"
          role="switch"
          aria-checked={coupon.active}
          aria-label={`${
            coupon.active ? "Deactivate" : "Activate"
          } coupon ${coupon.code}`}
          disabled={togglingCode === coupon.code}
          onClick={() => void handleToggleActive(coupon)}
          title={
            coupon.active
              ? "Active — click to deactivate"
              : "Inactive — click to activate"
          }
          className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-[#db2777]/30 disabled:cursor-not-allowed disabled:opacity-50 ${
            coupon.active ? "bg-emerald-500" : "bg-slate-300"
          }`}
        >
          <span
            className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
              coupon.active ? "translate-x-4" : "translate-x-0"
            }`}
          />
        </button>
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-bold ${
            compact ? "text-[10px]" : "text-[11px]"
          } ${meta.pillClass}`}
        >
          <StatusIcon className="h-3 w-3" />
          {meta.label}
        </span>
      </div>
    );
  };

  const renderActionMenuTrigger = (coupon: CouponConfig, compact = false) => {
    const isMenuOpen =
      openMenu != null &&
      (openMenu.coupon.id || openMenu.coupon.code) ===
        (coupon.id || coupon.code);
    return (
      <button
        type="button"
        data-coupon-menu-trigger
        aria-haspopup="menu"
        aria-expanded={isMenuOpen}
        aria-label={`Actions for coupon ${coupon.code}`}
        onClick={(e) => toggleActionMenu(coupon, e.currentTarget)}
        className={`inline-flex items-center justify-center rounded-lg border transition ${
          compact ? "h-7 w-7" : "h-8 w-8"
        } ${
          isMenuOpen
            ? "border-[#db2777] bg-pink-50 text-[#db2777]"
            : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900"
        }`}
      >
        <MoreVertical className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} />
      </button>
    );
  };

  return (
    <div className="space-y-4">
      {!migrationReady && (
        <div className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <p className="font-bold">Supabase Coupon SQL Migration Recommended</p>
              <p className="text-[11px] text-amber-800">
                Run <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">supabase/migrations/20261210000002_coupon_management.sql</code> in Supabase SQL Editor to enable dedicated <code className="font-mono">online_coupons</code> &amp; atomic <code className="font-mono">online_coupon_redemptions</code> locking. Settings fallback is currently active.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 1. Dashboard Summary Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Total Coupons
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-pink-50 text-[#db2777]">
              <Ticket className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900">
            {summary.total}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {summary.scheduled > 0
              ? `${summary.scheduled} scheduled`
              : "All configured offers"}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Active Coupons
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <Sparkles className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-emerald-700">
            {summary.active}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Live in customer Shop
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Expired Coupons
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
              <Calendar className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-rose-700">
            {summary.expired}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {summary.inactive > 0
              ? `${summary.inactive} inactive manually`
              : "Past validity end date"}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Used / Redemptions
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-indigo-700">
            {summary.totalRedemptions}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Confirmed order redemptions
          </p>
        </div>
      </div>

      {/* Toolbar: Search + Create Button + Status Filters */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3 shadow-xs">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search coupon code or description..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs font-medium text-slate-900 outline-none focus:border-[#db2777] focus:bg-white"
            />
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#db2777] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#be185d] active:scale-[0.99]"
          >
            <Plus className="h-4 w-4" />
            + Create Coupon
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {filterOptions.map((opt) => {
            const selected = statusFilter === opt.id;
            const renderStatusControl = (
    coupon: CouponConfig,
    status: CouponAutomatedStatus,
    compact = false
  ) => {
    const meta = getStatusBadgeMeta(status);
    const StatusIcon = meta.Icon;
    return (
      <div className="flex items-center gap-2">
        <button
          type="button"
          role="switch"
          aria-checked={coupon.active}
          aria-label={`${
            coupon.active ? "Deactivate" : "Activate"
          } coupon ${coupon.code}`}
          disabled={togglingCode === coupon.code}
          onClick={() => void handleToggleActive(coupon)}
          title={
            coupon.active
              ? "Active — click to deactivate"
              : "Inactive — click to activate"
          }
          className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-[#db2777]/30 disabled:cursor-not-allowed disabled:opacity-50 ${
            coupon.active ? "bg-emerald-500" : "bg-slate-300"
          }`}
        >
          <span
            className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
              coupon.active ? "translate-x-4" : "translate-x-0"
            }`}
          />
        </button>
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-bold ${
            compact ? "text-[10px]" : "text-[11px]"
          } ${meta.pillClass}`}
        >
          <StatusIcon className="h-3 w-3" />
          {meta.label}
        </span>
      </div>
    );
  };

  const renderActionMenuTrigger = (coupon: CouponConfig, compact = false) => {
    const isMenuOpen =
      openMenu != null &&
      (openMenu.coupon.id || openMenu.coupon.code) ===
        (coupon.id || coupon.code);
    return (
      <button
        type="button"
        data-coupon-menu-trigger
        aria-haspopup="menu"
        aria-expanded={isMenuOpen}
        aria-label={`Actions for coupon ${coupon.code}`}
        onClick={(e) => toggleActionMenu(coupon, e.currentTarget)}
        className={`inline-flex items-center justify-center rounded-lg border transition ${
          compact ? "h-7 w-7" : "h-8 w-8"
        } ${
          isMenuOpen
            ? "border-[#db2777] bg-pink-50 text-[#db2777]"
            : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900"
        }`}
      >
        <MoreVertical className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} />
      </button>
    );
  };

  return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                  selected
                    ? "border-[#db2777] bg-[#db2777] text-white"
                    : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                }`}
              >
                <span>{opt.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                    selected
                      ? "bg-white/20 text-white"
                      : "bg-white text-slate-700"
                  }`}
                >
                  {opt.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Coupon Table (Desktop / Tablet) & Responsive Cards (Mobile) */}
      {(loading || parentLoading) && coupons.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
          Loading coupons...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Ticket className="mx-auto h-9 w-9 text-slate-300" />
          <p className="mt-2 text-sm font-bold text-slate-800">
            {coupons.length === 0
              ? "No coupons created yet"
              : "No coupons match your filter"}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {coupons.length === 0
              ? "Click + Create Coupon to publish your first promo code for customers."
              : "Try clearing the search query or switching status filter."}
          </p>
          {coupons.length === 0 && (
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#db2777] px-4 py-2 text-xs font-bold text-white hover:bg-[#be185d]"
            >
              <Plus className="h-3.5 w-3.5" />
              Create First Coupon
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs md:block">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-xs">
                <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-600">
                  <tr>
                    <th className="px-4 py-3 text-left">Coupon Code</th>
                    <th className="px-3 py-3 text-left">Discount Offer</th>
                    <th className="px-3 py-3 text-left">Min Order</th>
                    <th className="px-3 py-3 text-left">Max Discount</th>
                    <th className="px-3 py-3 text-left">Start Date</th>
                    <th className="px-3 py-3 text-left">Expiry Date</th>
                    <th className="px-3 py-3 text-left">Total Used</th>
                    <th className="px-3 py-3 text-left">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginated.map(({ coupon, status }) => {
                    const usedCount = Math.max(0, Number(coupon.usedCount || 0));
                    const usagePct =
                      coupon.usageLimit && coupon.usageLimit > 0
                        ? Math.min(
                            100,
                            Math.round((usedCount / coupon.usageLimit) * 100)
                          )
                        : null;

                    const renderStatusControl = (
    coupon: CouponConfig,
    status: CouponAutomatedStatus,
    compact = false
  ) => {
    const meta = getStatusBadgeMeta(status);
    const StatusIcon = meta.Icon;
    return (
      <div className="flex items-center gap-2">
        <button
          type="button"
          role="switch"
          aria-checked={coupon.active}
          aria-label={`${
            coupon.active ? "Deactivate" : "Activate"
          } coupon ${coupon.code}`}
          disabled={togglingCode === coupon.code}
          onClick={() => void handleToggleActive(coupon)}
          title={
            coupon.active
              ? "Active — click to deactivate"
              : "Inactive — click to activate"
          }
          className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-[#db2777]/30 disabled:cursor-not-allowed disabled:opacity-50 ${
            coupon.active ? "bg-emerald-500" : "bg-slate-300"
          }`}
        >
          <span
            className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
              coupon.active ? "translate-x-4" : "translate-x-0"
            }`}
          />
        </button>
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-bold ${
            compact ? "text-[10px]" : "text-[11px]"
          } ${meta.pillClass}`}
        >
          <StatusIcon className="h-3 w-3" />
          {meta.label}
        </span>
      </div>
    );
  };

  const renderActionMenuTrigger = (coupon: CouponConfig, compact = false) => {
    const isMenuOpen =
      openMenu != null &&
      (openMenu.coupon.id || openMenu.coupon.code) ===
        (coupon.id || coupon.code);
    return (
      <button
        type="button"
        data-coupon-menu-trigger
        aria-haspopup="menu"
        aria-expanded={isMenuOpen}
        aria-label={`Actions for coupon ${coupon.code}`}
        onClick={(e) => toggleActionMenu(coupon, e.currentTarget)}
        className={`inline-flex items-center justify-center rounded-lg border transition ${
          compact ? "h-7 w-7" : "h-8 w-8"
        } ${
          isMenuOpen
            ? "border-[#db2777] bg-pink-50 text-[#db2777]"
            : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900"
        }`}
      >
        <MoreVertical className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} />
      </button>
    );
  };

  return (
                      <tr
                        key={coupon.id || coupon.code}
                        className="transition hover:bg-slate-50/70"
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span className="rounded-md border border-dashed border-pink-300 bg-pink-50 px-2 py-1 font-mono text-xs font-extrabold tracking-wider text-[#be185d]">
                              {coupon.code}
                            </span>
                          </div>
                          {coupon.description && (
                            <p className="mt-1 max-w-[220px] truncate text-[11px] text-slate-500">
                              {coupon.description}
                            </p>
                          )}
                          <p className="mt-0.5 text-[10px] font-medium text-slate-400">
                            Limit {coupon.perCustomerLimit || 1} / customer
                          </p>
                        </td>

                        <td className="px-3 py-3 font-bold text-slate-900">
                          {coupon.type === "PERCENT"
                            ? `${coupon.value}% OFF`
                            : `₹${coupon.value.toLocaleString()} OFF`}
                        </td>

                        <td className="px-3 py-3 text-slate-700">
                          {Number(coupon.minOrderAmount || 0) > 0
                            ? `₹${Number(coupon.minOrderAmount).toLocaleString()}`
                            : "None"}
                        </td>

                        <td className="px-3 py-3 text-slate-700">
                          {coupon.type === "PERCENT" &&
                          coupon.maxDiscount != null &&
                          coupon.maxDiscount > 0
                            ? `₹${coupon.maxDiscount.toLocaleString()}`
                            : "—"}
                        </td>

                        <td className="px-3 py-3 text-slate-600">
                          {coupon.startDate
                            ? formatCouponDate(coupon.startDate)
                            : "Immediate"}
                        </td>

                        <td className="px-3 py-3 text-slate-600">
                          {coupon.expiresAt
                            ? formatCouponDate(coupon.expiresAt)
                            : "No Expiry"}
                        </td>

                        <td className="px-3 py-3">
                          <div className="font-bold text-slate-900">
                            {usedCount}
                            <span className="font-normal text-slate-400">
                              {" "}
                              / {coupon.usageLimit ? coupon.usageLimit : "∞"}
                            </span>
                          </div>
                          {usagePct !== null && (
                            <div className="mt-1 h-1.5 w-20 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className={`h-full rounded-full ${
                                  usagePct >= 100
                                    ? "bg-amber-500"
                                    : "bg-[#db2777]"
                                }`}
                                style={{ width: `${usagePct}%` }}
                              />
                            </div>
                          )}
                        </td>

                        <td className="px-3 py-3">
                          {renderStatusControl(coupon, status)}
                        </td>

                        <td className="px-4 py-3 text-right">
                          <div className="flex justify-end">
                            {renderActionMenuTrigger(coupon)}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Responsive Cards */}
          <div className="space-y-3 md:hidden">
            {paginated.map(({ coupon, status }) => {
              const usedCount = Math.max(0, Number(coupon.usedCount || 0));

              const renderStatusControl = (
    coupon: CouponConfig,
    status: CouponAutomatedStatus,
    compact = false
  ) => {
    const meta = getStatusBadgeMeta(status);
    const StatusIcon = meta.Icon;
    return (
      <div className="flex items-center gap-2">
        <button
          type="button"
          role="switch"
          aria-checked={coupon.active}
          aria-label={`${
            coupon.active ? "Deactivate" : "Activate"
          } coupon ${coupon.code}`}
          disabled={togglingCode === coupon.code}
          onClick={() => void handleToggleActive(coupon)}
          title={
            coupon.active
              ? "Active — click to deactivate"
              : "Inactive — click to activate"
          }
          className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-[#db2777]/30 disabled:cursor-not-allowed disabled:opacity-50 ${
            coupon.active ? "bg-emerald-500" : "bg-slate-300"
          }`}
        >
          <span
            className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
              coupon.active ? "translate-x-4" : "translate-x-0"
            }`}
          />
        </button>
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-bold ${
            compact ? "text-[10px]" : "text-[11px]"
          } ${meta.pillClass}`}
        >
          <StatusIcon className="h-3 w-3" />
          {meta.label}
        </span>
      </div>
    );
  };

  const renderActionMenuTrigger = (coupon: CouponConfig, compact = false) => {
    const isMenuOpen =
      openMenu != null &&
      (openMenu.coupon.id || openMenu.coupon.code) ===
        (coupon.id || coupon.code);
    return (
      <button
        type="button"
        data-coupon-menu-trigger
        aria-haspopup="menu"
        aria-expanded={isMenuOpen}
        aria-label={`Actions for coupon ${coupon.code}`}
        onClick={(e) => toggleActionMenu(coupon, e.currentTarget)}
        className={`inline-flex items-center justify-center rounded-lg border transition ${
          compact ? "h-7 w-7" : "h-8 w-8"
        } ${
          isMenuOpen
            ? "border-[#db2777] bg-pink-50 text-[#db2777]"
            : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900"
        }`}
      >
        <MoreVertical className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} />
      </button>
    );
  };

  return (
                <div
                  key={coupon.id || coupon.code}
                  className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-block rounded-md border border-dashed border-pink-300 bg-pink-50 px-2.5 py-1 font-mono text-xs font-extrabold tracking-wider text-[#be185d]">
                        {coupon.code}
                      </span>
                      <p className="mt-1.5 text-sm font-extrabold text-slate-900">
                        {coupon.type === "PERCENT"
                          ? `${coupon.value}% OFF`
                          : `₹${coupon.value.toLocaleString()} OFF`}
                      </p>
                      {coupon.description && (
                        <p className="text-[11px] text-slate-500">
                          {coupon.description}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {renderStatusControl(coupon, status, true)}
                      {renderActionMenuTrigger(coupon, true)}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-2.5 text-[11px]">
                    <div>
                      <span className="text-slate-400">Min Order:</span>{" "}
                      <strong className="text-slate-800">
                        {Number(coupon.minOrderAmount || 0) > 0
                          ? `₹${coupon.minOrderAmount}`
                          : "None"}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400">Max Disc:</span>{" "}
                      <strong className="text-slate-800">
                        {coupon.type === "PERCENT" &&
                        coupon.maxDiscount != null &&
                        coupon.maxDiscount > 0
                          ? `₹${coupon.maxDiscount}`
                          : "—"}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400">Start:</span>{" "}
                      <strong className="text-slate-800">
                        {coupon.startDate
                          ? formatCouponDate(coupon.startDate)
                          : "Immediate"}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400">Expiry:</span>{" "}
                      <strong className="text-slate-800">
                        {coupon.expiresAt
                          ? formatCouponDate(coupon.expiresAt)
                          : "No Expiry"}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400">Used:</span>{" "}
                      <strong className="text-slate-800">
                        {usedCount} / {coupon.usageLimit || "∞"}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400">Per Customer:</span>{" "}
                      <strong className="text-slate-800">
                        {coupon.perCustomerLimit || 1}
                      </strong>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs">
              <span className="text-slate-500">
                Showing {(safePage - 1) * PAGE_SIZE + 1}–
                {Math.min(safePage * PAGE_SIZE, filtered.length)} of{" "}
                {filtered.length} coupons
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </button>
                <span className="px-2 font-bold text-slate-800">
                  {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* 3-Dot Action Dropdown Menu */}
      {openMenu && (
        <div
          data-coupon-menu
          role="menu"
          aria-label={`Actions for ${openMenu.coupon.code}`}
          style={{
            left: openMenu.left,
            ...(openMenu.top != null ? { top: openMenu.top } : {}),
            ...(openMenu.bottom != null ? { bottom: openMenu.bottom } : {}),
          }}
          className="fixed z-50 w-54 rounded-xl border border-slate-200 bg-white p-1.5 text-xs shadow-xl ring-1 ring-black/5"
        >
          <div className="mb-1 flex items-center justify-between border-b border-slate-100 px-2.5 py-1.5">
            <span className="font-mono text-[11px] font-extrabold text-[#be185d]">
              {openMenu.coupon.code}
            </span>
            <span className="text-[10px] font-semibold text-slate-400">
              {openMenu.coupon.active ? "Active" : "Inactive"}
            </span>
          </div>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const c = openMenu.coupon;
              setOpenMenu(null);
              void openUsageModal(c);
            }}
            className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left font-semibold text-slate-700 transition hover:bg-indigo-50 hover:text-indigo-700"
          >
            <span className="flex items-center gap-2">
              <Eye className="h-3.5 w-3.5 text-indigo-600" />
              View Usage History
            </span>
            <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
              {Math.max(0, Number(openMenu.coupon.usedCount || 0))}
            </span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const c = openMenu.coupon;
              setOpenMenu(null);
              openEditModal(c);
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
          >
            <Pencil className="h-3.5 w-3.5 text-slate-500" />
            Edit Coupon
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const c = openMenu.coupon;
              setOpenMenu(null);
              openDuplicateModal(c);
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
          >
            <Copy className="h-3.5 w-3.5 text-slate-500" />
            Duplicate Coupon
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const code = openMenu.coupon.code;
              setOpenMenu(null);
              void handleCopyCode(code);
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
          >
            <ClipboardCopy className="h-3.5 w-3.5 text-slate-500" />
            Copy Coupon Code
          </button>

          <button
            type="button"
            role="menuitem"
            disabled={togglingCode === openMenu.coupon.code}
            onClick={() => {
              const c = openMenu.coupon;
              setOpenMenu(null);
              void handleToggleActive(c);
            }}
            className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left font-semibold transition disabled:opacity-50 ${
              openMenu.coupon.active
                ? "text-amber-700 hover:bg-amber-50"
                : "text-emerald-700 hover:bg-emerald-50"
            }`}
          >
            {openMenu.coupon.active ? (
              <>
                <PauseCircle className="h-3.5 w-3.5" />
                Deactivate Coupon
              </>
            ) : (
              <>
                <PlayCircle className="h-3.5 w-3.5" />
                Activate Coupon
              </>
            )}
          </button>

          <div className="my-1 border-t border-slate-100" />

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const c = openMenu.coupon;
              setOpenMenu(null);
              void handleDeleteCoupon(c);
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left font-semibold text-rose-600 transition hover:bg-rose-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete Coupon
          </button>
        </div>
      )}

      {/* Create / Edit Coupon Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-3.5">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  {editingCoupon
                    ? `Edit Coupon (${editingCoupon.code})`
                    : "Create New Coupon"}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Changes sync immediately to Shop → My Coupon Code and checkout validation.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCoupon} className="space-y-4 p-5 text-xs">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {/* Coupon Code + Auto-Generate */}
                <div className="sm:col-span-2">
                  <label className="mb-1 block font-bold text-slate-700">
                    Coupon Code *
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      value={form.code}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          code: e.target.value.toUpperCase().replace(/\s+/g, ""),
                        })
                      }
                      placeholder="e.g., SAVE10"
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm font-extrabold uppercase tracking-wider text-slate-900 outline-none focus:border-[#db2777]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setForm({ ...form, code: generateRandomCouponCode() })
                      }
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-pink-200 bg-pink-50 px-3 py-2 font-bold text-[#be185d] transition hover:bg-pink-100"
                    >
                      <Wand2 className="h-3.5 w-3.5" />
                      Auto-Generate
                    </button>
                  </div>
                </div>

                {/* Discount Type */}
                <div>
                  <label className="mb-1 block font-bold text-slate-700">
                    Discount Type *
                  </label>
                  <select
                    value={form.type}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        type: e.target.value === "FLAT" ? "FLAT" : "PERCENT",
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-medium text-slate-900 outline-none focus:border-[#db2777]"
                  >
                    <option value="PERCENT">Percentage (%)</option>
                    <option value="FLAT">Fixed Amount (₹)</option>
                  </select>
                </div>

                {/* Discount Value */}
                <div>
                  <label className="mb-1 block font-bold text-slate-700">
                    Discount Value *{" "}
                    <span className="font-normal text-slate-400">
                      ({form.type === "PERCENT" ? "1 - 100%" : "₹ Amount"})
                    </span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={form.type === "PERCENT" ? 100 : undefined}
                    required
                    value={form.value}
                    onChange={(e) => setForm({ ...form, value: e.target.value })}
                    placeholder={form.type === "PERCENT" ? "10" : "50"}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-semibold text-slate-900 outline-none focus:border-[#db2777]"
                  />
                </div>

                {/* Minimum Order Amount */}
                <div>
                  <label className="mb-1 block font-bold text-slate-700">
                    Minimum Order Amount (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.minOrderAmount}
                    onChange={(e) =>
                      setForm({ ...form, minOrderAmount: e.target.value })
                    }
                    placeholder="499"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-medium text-slate-900 outline-none focus:border-[#db2777]"
                  />
                </div>

                {/* Maximum Discount Amount */}
                <div>
                  <label className="mb-1 block font-bold text-slate-700">
                    Maximum Discount Amount (₹){" "}
                    <span className="font-normal text-slate-400">
                      {form.type === "PERCENT" ? "(optional cap)" : "(N/A for Fixed)"}
                    </span>
                  </label>
                  <input
                    type="number"
                    min={0}
                    disabled={form.type !== "PERCENT"}
                    value={form.type === "PERCENT" ? form.maxDiscount : ""}
                    onChange={(e) =>
                      setForm({ ...form, maxDiscount: e.target.value })
                    }
                    placeholder={form.type === "PERCENT" ? "e.g., 100" : "Fixed discount"}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-medium text-slate-900 outline-none focus:border-[#db2777] disabled:bg-slate-100 disabled:text-slate-400"
                  />
                </div>

                {/* Start Date */}
                <div>
                  <label className="mb-1 block font-bold text-slate-700">
                    Start Date{" "}
                    <span className="font-normal text-slate-400">(optional)</span>
                  </label>
                  <input
                    type="date"
                    value={form.startDate}
                    onChange={(e) =>
                      setForm({ ...form, startDate: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 outline-none focus:border-[#db2777]"
                  />
                </div>

                {/* Expiry Date */}
                <div>
                  <label className="mb-1 block font-bold text-slate-700">
                    Expiry Date{" "}
                    <span className="font-normal text-slate-400">(optional)</span>
                  </label>
                  <input
                    type="date"
                    value={form.expiresAt}
                    onChange={(e) =>
                      setForm({ ...form, expiresAt: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 outline-none focus:border-[#db2777]"
                  />
                </div>

                {/* Usage Limit */}
                <div>
                  <label className="mb-1 block font-bold text-slate-700">
                    Usage Limit{" "}
                    <span className="font-normal text-slate-400">
                      (Total redemptions, blank = ∞)
                    </span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={form.usageLimit}
                    onChange={(e) =>
                      setForm({ ...form, usageLimit: e.target.value })
                    }
                    placeholder="Unlimited"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-medium text-slate-900 outline-none focus:border-[#db2777]"
                  />
                </div>

                {/* Per Customer Usage Limit */}
                <div>
                  <label className="mb-1 block font-bold text-slate-700">
                    Per Customer Usage Limit *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={form.perCustomerLimit}
                    onChange={(e) =>
                      setForm({ ...form, perCustomerLimit: e.target.value })
                    }
                    placeholder="1"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-medium text-slate-900 outline-none focus:border-[#db2777]"
                  />
                </div>

                {/* Description */}
                <div className="sm:col-span-2">
                  <label className="mb-1 block font-bold text-slate-700">
                    Coupon Description
                  </label>
                  <textarea
                    rows={2}
                    value={form.description}
                    onChange={(e) =>
                      setForm({ ...form, description: e.target.value })
                    }
                    placeholder="e.g., Flat 10% off up to ₹100 on orders above ₹499."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 outline-none focus:border-[#db2777]"
                  />
                </div>

                {/* Coupon Status */}
                <div className="sm:col-span-2">
                  <label className="mb-1 block font-bold text-slate-700">
                    Coupon Status
                  </label>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, active: true })}
                      className={`flex-1 rounded-lg border px-3 py-2 font-bold transition ${
                        form.active
                          ? "border-emerald-600 bg-emerald-50 text-emerald-700"
                          : "border-slate-200 bg-white text-slate-500"
                      }`}
                    >
                      Active
                    </button>
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, active: false })}
                      className={`flex-1 rounded-lg border px-3 py-2 font-bold transition ${
                        !form.active
                          ? "border-slate-700 bg-slate-100 text-slate-800"
                          : "border-slate-200 bg-white text-slate-500"
                      }`}
                    >
                      Inactive
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#db2777] px-5 py-2 font-bold text-white shadow-sm hover:bg-[#be185d] disabled:opacity-50"
                >
                  {saving
                    ? "Saving..."
                    : editingCoupon
                    ? "Update Coupon"
                    : "Save Coupon"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Usage History Modal */}
      {usageModalCoupon && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4">
          <div className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-3.5">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <Users className="h-4 w-4 text-[#db2777]" />
                  Redemption History — {usageModalCoupon.code}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Customers who redeemed this coupon on placed/confirmed orders.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUsageModalCoupon(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5">
              {usageLoading ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  Loading usage history...
                </div>
              ) : usageRecords.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 py-10 text-center">
                  <Users className="mx-auto h-8 w-8 text-slate-300" />
                  <p className="mt-2 text-xs font-bold text-slate-700">
                    No redemptions recorded yet
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Copying a coupon code does not count as usage; only successful orders appear here.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {usageRecords.map((rec) => (
                    <div
                      key={rec.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900">
                            {rec.customerName || "Customer"}
                          </span>
                          <span className="rounded bg-indigo-50 px-2 py-0.5 font-mono text-[11px] font-bold text-indigo-700">
                            #{rec.orderId}
                          </span>
                          {rec.status === "CANCELLED" && (
                            <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                              Released / Cancelled
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {[rec.customerPhone, rec.customerEmail]
                            .filter(Boolean)
                            .join(" · ") || rec.customerKey}
                        </p>
                        <p className="mt-0.5 text-[10px] text-slate-400">
                          {new Date(rec.redeemedAt).toLocaleString("en-IN")}
                          {rec.orderStatus ? ` · Order: ${rec.orderStatus}` : ""}
                        </p>
                      </div>

                      <div className="text-right">
                        <p className="font-extrabold text-emerald-700">
                          -₹{Number(rec.discountAmount || 0).toLocaleString()} saved
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Order Total: ₹{Number(rec.orderTotal || 0).toLocaleString()}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
