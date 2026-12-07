"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Plus, Save, Trash2 } from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import CustomerAuthSettingsSection from "@/components/online/CustomerAuthSettingsSection";
import { saveOnlineSettingsToDb } from "@/lib/online-sync";
import {
  DEFAULT_PAYMENT_CHARGE_SETTINGS,
  type CouponConfig,
  type PaymentAndChargeSettings,
  type PinCodeDeliveryRule,
} from "@/lib/online-types";

export default function OnlineSettingsTab({
  initialSettings,
  storeConnected,
  onSaved,
}: {
  initialSettings: PaymentAndChargeSettings;
  storeConnected: boolean;
  onSaved: (next: PaymentAndChargeSettings) => void;
}) {
  const { showToast } = useToast();
  const [settings, setSettings] = useState<PaymentAndChargeSettings>(
    initialSettings || DEFAULT_PAYMENT_CHARGE_SETTINGS
  );
  const [saving, setSaving] = useState(false);

  const [newPin, setNewPin] = useState<PinCodeDeliveryRule>({
    pinCode: "",
    region: "",
    fee: 49,
    available: true,
    allowFreeDelivery: true,
    estimatedDays: "2-3 business days",
  });

  const [newCoupon, setNewCoupon] = useState<CouponConfig>({
    code: "",
    type: "FLAT",
    value: 50,
    maxDiscount: 150,
    minOrderAmount: 299,
    active: true,
    description: "",
  });

  useEffect(() => {
    setSettings(initialSettings);
  }, [initialSettings]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      let nextSettings: PaymentAndChargeSettings = {
        ...settings,
        updatedAt: new Date().toISOString(),
      };
      if (storeConnected) {
        const res = await fetch("/api/online/settings", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(settings),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error || "Failed to save settings");
        nextSettings = json.data;
      }
      await saveOnlineSettingsToDb(nextSettings);
      setSettings(nextSettings);
      onSaved(nextSettings);
      showToast("success", "Online settings saved to Firebase, Supabase & Store.");
    } catch (err: unknown) {
      showToast("error", err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  const addPinRule = () => {
    const pin = newPin.pinCode.trim();
    if (!pin) return;
    setSettings((prev) => ({
      ...prev,
      pinCodeRules: [
        ...prev.pinCodeRules.filter((r) => r.pinCode !== pin),
        { ...newPin, pinCode: pin },
      ],
    }));
    setNewPin({
      pinCode: "",
      region: "",
      fee: 49,
      available: true,
      allowFreeDelivery: true,
      estimatedDays: "2-3 business days",
    });
  };

  const addCoupon = () => {
    const code = newCoupon.code.trim().toUpperCase();
    if (!code) return;
    setSettings((prev) => ({
      ...prev,
      coupons: [
        ...prev.coupons.filter((c) => c.code.toUpperCase() !== code),
        { ...newCoupon, code },
      ],
    }));
    setNewCoupon({
      code: "",
      type: "FLAT",
      value: 50,
      maxDiscount: 150,
      minOrderAmount: 299,
      active: true,
      description: "",
    });
  };

  return (
    <form onSubmit={handleSave} className="space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900">
            Online Store Charges, COD &amp; Coupons
          </h2>
          <p className="text-slate-500">
            Configure Kherwal Bazaar Online delivery charges, advance COD %, PIN code rules, and coupon codes.
          </p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          {saving ? "Saving..." : "Save Store Settings"}
        </button>
      </div>

      {/* Customer Login & Authentication */}
      <CustomerAuthSettingsSection />

      {/* Delivery & Fees */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Delivery Settings</h3>
            <label className="flex items-center gap-2 font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={settings.deliveryEnabled}
                onChange={(e) =>
                  setSettings({ ...settings, deliveryEnabled: e.target.checked })
                }
              />
              Enable Delivery Charge
            </label>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-semibold text-slate-600">
                Standard Fee (₹)
              </label>
              <input
                type="number"
                min={0}
                value={settings.standardDeliveryFee}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    standardDeliveryFee: Number(e.target.value),
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-600">
                Free Above (₹)
              </label>
              <input
                type="number"
                min={0}
                value={settings.freeDeliveryThreshold}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    freeDeliveryThreshold: Number(e.target.value),
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-600">
                Estimated Delivery
              </label>
              <input
                type="text"
                value={settings.defaultEstimatedDelivery}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    defaultEstimatedDelivery: e.target.value,
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          {/* Platform & Packaging */}
          <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="flex items-center gap-2 font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={settings.platformFeeEnabled}
                  onChange={(e) =>
                    setSettings({ ...settings, platformFeeEnabled: e.target.checked })
                  }
                />
                Platform Fee (₹)
              </label>
              <input
                type="number"
                min={0}
                value={settings.platformFee}
                onChange={(e) =>
                  setSettings({ ...settings, platformFee: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div className="space-y-1.5">
              <label className="flex items-center gap-2 font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={settings.packagingFeeEnabled}
                  onChange={(e) =>
                    setSettings({ ...settings, packagingFeeEnabled: e.target.checked })
                  }
                />
                Packaging Fee (₹)
              </label>
              <input
                type="number"
                min={0}
                value={settings.packagingFee}
                onChange={(e) =>
                  setSettings({ ...settings, packagingFee: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>
        </section>

        {/* COD & Refund Policy */}
        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">COD &amp; Prepaid Rules</h3>
            <div className="flex items-center gap-3 font-semibold text-slate-700">
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={settings.codEnabled}
                  onChange={(e) =>
                    setSettings({ ...settings, codEnabled: e.target.checked })
                  }
                />
                COD
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={settings.prepaidEnabled}
                  onChange={(e) =>
                    setSettings({ ...settings, prepaidEnabled: e.target.checked })
                  }
                />
                Prepaid
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-semibold text-slate-600">
                COD Advance (%)
              </label>
              <input
                type="number"
                min={1}
                max={99}
                value={settings.codAdvancePercentage}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    codAdvancePercentage: Number(e.target.value),
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-600">
                Min Order for COD (₹)
              </label>
              <input
                type="number"
                min={0}
                value={settings.codMinOrderAmount}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    codMinOrderAmount: Number(e.target.value),
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-600">
                Max Order for COD (₹)
              </label>
              <input
                type="number"
                min={0}
                value={settings.codMaxOrderAmount}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    codMaxOrderAmount: Number(e.target.value),
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={settings.allowPartialCodCollection}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  allowPartialCodCollection: e.target.checked,
                })
              }
            />
            Allow partial COD collection at delivery
          </label>

          <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold text-slate-600">
                Full Refund Window (hrs)
              </label>
              <input
                type="number"
                min={0}
                value={settings.refundPolicy.fullRefundWindowHours}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    refundPolicy: {
                      ...settings.refundPolicy,
                      fullRefundWindowHours: Number(e.target.value),
                    },
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-600">
                Cancellation Fee (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={settings.refundPolicy.cancellationFeePercent}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    refundPolicy: {
                      ...settings.refundPolicy,
                      cancellationFeePercent: Number(e.target.value),
                    },
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>
        </section>
      </div>

      {/* PIN Code Rules & Coupons */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <h3 className="text-sm font-bold text-slate-900">PIN-Code Delivery Rules</h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            <input
              type="text"
              placeholder="PIN (757036)"
              value={newPin.pinCode}
              onChange={(e) => setNewPin({ ...newPin, pinCode: e.target.value })}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5"
            />
            <input
              type="text"
              placeholder="Region"
              value={newPin.region || ""}
              onChange={(e) => setNewPin({ ...newPin, region: e.target.value })}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 sm:col-span-2"
            />
            <input
              type="number"
              min={0}
              placeholder="Fee ₹"
              value={newPin.fee}
              onChange={(e) => setNewPin({ ...newPin, fee: Number(e.target.value) })}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5"
            />
            <button
              type="button"
              onClick={addPinRule}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 font-semibold text-white hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Add PIN
            </button>
          </div>
          <div className="space-y-1.5">
            {settings.pinCodeRules.map((rule) => (
              <div
                key={rule.pinCode}
                className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2"
              >
                <div>
                  <span className="font-bold text-slate-900">{rule.pinCode}</span>
                  {rule.region && (
                    <span className="ml-2 text-slate-600">{rule.region}</span>
                  )}
                  <span className="ml-2 font-semibold text-indigo-700">₹{rule.fee}</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setSettings((prev) => ({
                      ...prev,
                      pinCodeRules: prev.pinCodeRules.filter(
                        (r) => r.pinCode !== rule.pinCode
                      ),
                    }))
                  }
                  className="text-rose-600 hover:text-rose-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <h3 className="text-sm font-bold text-slate-900">Promo Coupons</h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            <input
              type="text"
              placeholder="CODE"
              value={newCoupon.code}
              onChange={(e) => setNewCoupon({ ...newCoupon, code: e.target.value })}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 uppercase"
            />
            <select
              value={newCoupon.type}
              onChange={(e) =>
                setNewCoupon({
                  ...newCoupon,
                  type: e.target.value === "PERCENT" ? "PERCENT" : "FLAT",
                })
              }
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
            >
              <option value="FLAT">FLAT (₹)</option>
              <option value="PERCENT">PERCENT (%)</option>
            </select>
            <input
              type="number"
              min={1}
              placeholder="Value"
              value={newCoupon.value}
              onChange={(e) =>
                setNewCoupon({ ...newCoupon, value: Number(e.target.value) })
              }
              className="rounded-lg border border-slate-300 px-2.5 py-1.5"
            />
            <input
              type="number"
              min={0}
              placeholder="Min ₹"
              value={newCoupon.minOrderAmount ?? 0}
              onChange={(e) =>
                setNewCoupon({
                  ...newCoupon,
                  minOrderAmount: Number(e.target.value),
                })
              }
              className="rounded-lg border border-slate-300 px-2.5 py-1.5"
            />
            <button
              type="button"
              onClick={addCoupon}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 font-semibold text-white hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>
          <div className="space-y-1.5">
            {settings.coupons.map((coupon) => (
              <div
                key={coupon.code}
                className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2"
              >
                <div>
                  <span className="font-bold text-slate-900">{coupon.code}</span>
                  <span className="ml-2 text-slate-600">
                    {coupon.type === "PERCENT"
                      ? `${coupon.value}% off`
                      : `₹${coupon.value} off`}
                    {coupon.minOrderAmount ? ` • Min ₹${coupon.minOrderAmount}` : ""}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setSettings((prev) => ({
                        ...prev,
                        coupons: prev.coupons.map((c) =>
                          c.code === coupon.code ? { ...c, active: !c.active } : c
                        ),
                      }))
                    }
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      coupon.active
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {coupon.active ? "ACTIVE" : "PAUSED"}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSettings((prev) => ({
                        ...prev,
                        coupons: prev.coupons.filter((c) => c.code !== coupon.code),
                      }))
                    }
                    className="text-rose-600 hover:text-rose-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </form>
  );
}
