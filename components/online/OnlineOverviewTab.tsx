"use client";

import {
  ArrowRight,
  Banknote,
  FolderTree,
  IndianRupee,
  Package,
  Settings,
  ShoppingCart,
} from "lucide-react";
import type { OnlineOrderRecord, OnlineProduct } from "@/lib/online-types";

const fmtMoney = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

export default function OnlineOverviewTab({
  orders,
  products,
  stats,
  ordersLoading,
  productsLoading,
  onNavigate,
}: {
  orders: OnlineOrderRecord[];
  products: OnlineProduct[];
  stats: {
    productCount: number;
    categoryCount: number;
    orderCount: number;
    pendingOrderCount: number;
    totalRevenue: number;
    pendingCod: number;
  };
  ordersLoading: boolean;
  productsLoading: boolean;
  onNavigate: (tab: "orders" | "products" | "categories" | "settings") => void;
}) {
  const recentOrders = orders.slice(0, 5);
  const recentProducts = products.slice(0, 6);

  return (
    <div className="space-y-4">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate("orders")}
          className="rounded-xl border border-indigo-700 border-b-4 bg-indigo-500 p-3.5 text-left text-white shadow-sm transition hover:brightness-105"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-white/90">Online Orders</span>
            <ShoppingCart className="h-4 w-4 text-white/80" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold">
            {ordersLoading ? "—" : stats.orderCount}
          </p>
          <p className="mt-0.5 text-[11px] text-white/85">
            {stats.pendingOrderCount} active / in progress
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("products")}
          className="rounded-xl border border-emerald-700 border-b-4 bg-emerald-500 p-3.5 text-left text-white shadow-sm transition hover:brightness-105"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-white/90">Online Products</span>
            <Package className="h-4 w-4 text-white/80" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold">
            {productsLoading ? "—" : stats.productCount}
          </p>
          <p className="mt-0.5 text-[11px] text-white/85">
            Across {stats.categoryCount} categories
          </p>
        </button>

        <div className="rounded-xl border border-blue-700 border-b-4 bg-blue-500 p-3.5 text-white shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-white/90">Online Revenue</span>
            <IndianRupee className="h-4 w-4 text-white/80" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold">
            {ordersLoading ? "—" : fmtMoney(stats.totalRevenue)}
          </p>
          <p className="mt-0.5 text-[11px] text-white/85">Non-cancelled online orders</p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate("orders")}
          className="rounded-xl border border-amber-700 border-b-4 bg-amber-500 p-3.5 text-left text-white shadow-sm transition hover:brightness-105"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-white/90">Pending COD</span>
            <Banknote className="h-4 w-4 text-white/80" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold">
            {ordersLoading ? "—" : fmtMoney(stats.pendingCod)}
          </p>
          <p className="mt-0.5 text-[11px] text-white/85">
            Remaining to collect at delivery
          </p>
        </button>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate("orders")}
          className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-800 shadow-xs hover:border-indigo-300 hover:text-indigo-700"
        >
          <span className="flex items-center gap-2">
            <ShoppingCart className="h-4 w-4 text-indigo-600" />
            Manage Orders
          </span>
          <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
        </button>
        <button
          type="button"
          onClick={() => onNavigate("products")}
          className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-800 shadow-xs hover:border-emerald-300 hover:text-emerald-700"
        >
          <span className="flex items-center gap-2">
            <Package className="h-4 w-4 text-emerald-600" />
            Manage Products
          </span>
          <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
        </button>
        <button
          type="button"
          onClick={() => onNavigate("categories")}
          className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-800 shadow-xs hover:border-blue-300 hover:text-blue-700"
        >
          <span className="flex items-center gap-2">
            <FolderTree className="h-4 w-4 text-blue-600" />
            Browse Categories
          </span>
          <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
        </button>
        <button
          type="button"
          onClick={() => onNavigate("settings")}
          className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-800 shadow-xs hover:border-amber-300 hover:text-amber-700"
        >
          <span className="flex items-center gap-2">
            <Settings className="h-4 w-4 text-amber-600" />
            Delivery &amp; COD Rules
          </span>
          <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
        </button>
      </div>

      {/* Recent Orders & Products */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Recent Online Orders</h2>
            <button
              type="button"
              onClick={() => onNavigate("orders")}
              className="text-xs font-semibold text-indigo-600 hover:underline"
            >
              View all
            </button>
          </div>
          {recentOrders.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              No online orders placed yet.
            </p>
          ) : (
            <div className="space-y-2">
              {recentOrders.map((o) => (
                <div
                  key={o.orderId}
                  className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-900">
                      {o.orderId} • {o.customer.name}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {o.paymentMode} • {o.orderStatus.replace(/_/g, " ")}
                    </p>
                  </div>
                  <span className="font-bold text-slate-900">{fmtMoney(o.finalTotal)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Recent Catalog Products</h2>
            <button
              type="button"
              onClick={() => onNavigate("products")}
              className="text-xs font-semibold text-indigo-600 hover:underline"
            >
              View all
            </button>
          </div>
          {recentProducts.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              {productsLoading ? "Loading products..." : "No online products found."}
            </p>
          ) : (
            <div className="space-y-2">
              {recentProducts.map((p) => (
                <div
                  key={p.slug}
                  className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="h-9 w-9 shrink-0 overflow-hidden rounded-md border border-slate-200 bg-white">
                      {p.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={p.image}
                          alt={p.name}
                          className="h-full w-full object-cover"
                        />
                      ) : null}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">{p.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {p.category || "Uncategorized"}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 font-bold text-emerald-700">
                    ₹{p.sellingPrice || p.price}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
