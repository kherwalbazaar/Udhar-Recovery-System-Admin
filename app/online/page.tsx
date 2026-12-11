"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ArrowLeft,
  CreditCard,
  FolderTree,
  Globe,
  Image as ImageIcon,
  LayoutDashboard,
  Menu,
  Package,
  RefreshCw,
  Settings,
  Share2,
  ShoppingCart,
  Ticket,
  Users,
  X,
} from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import {
  mergeOnlineCustomersWithKhata,
  subscribeAdminOnlineRealtime,
  syncOnlineCategories,
  syncOnlineCommerce,
  syncOnlineGallery,
  syncOnlineProductsWithShop,
  type MergedOnlineCustomer,
  type MergedOnlineProduct,
  type ShopInventoryItem,
  type SyncStatusSummary,
} from "@/lib/online-sync";
import OnlineOverviewTab from "@/components/online/OnlineOverviewTab";
import OnlineOrdersTab from "@/components/online/OnlineOrdersTab";
import OnlineProductsTab from "@/components/online/OnlineProductsTab";
import OnlineCategoriesTab from "@/components/online/OnlineCategoriesTab";
import OnlineGalleryTab from "@/components/online/OnlineGalleryTab";
import OnlineCustomersTab from "@/components/online/OnlineCustomersTab";
import OnlineCouponsTab from "@/components/online/OnlineCouponsTab";
import OnlinePaymentsTab from "@/components/online/OnlinePaymentsTab";
import OnlineSettingsTab from "@/components/online/OnlineSettingsTab";
import OnlineSocialMediaTab from "@/components/online/OnlineSocialMediaTab";
import {
  DEFAULT_SOCIAL_LINKS,
  fetchOnlineSocialLinks,
  subscribeOnlineSocialLinksRealtime,
  type OnlineSocialStorageSource,
} from "@/lib/online-social-links";
import {
  DEFAULT_PAYMENT_CHARGE_SETTINGS,
  ONLINE_CATEGORIES,
  type OnlineCategory,
  type OnlineGalleryImage,
  type OnlineOrderRecord,
  type OnlineSocialLink,
  type PaymentAndChargeSettings,
  type PaymentTransactionRecord,
  type RefundRecord,
} from "@/lib/online-types";

type ActiveSection =
  | "overview"
  | "orders"
  | "products"
  | "categories"
  | "gallery"
  | "customers"
  | "coupons"
  | "payments"
  | "social"
  | "settings";

type SidebarMenuItem = {
  id: ActiveSection;
  label: string;
  icon: typeof LayoutDashboard;
  badge?: number;
};

function OnlineSidebarPanel({
  items,
  activeSection,
  showMobileClose,
  onCloseMobile,
  onSelect,
}: {
  items: SidebarMenuItem[];
  activeSection: ActiveSection;
  showMobileClose: boolean;
  onCloseMobile: () => void;
  onSelect: (id: ActiveSection) => void;
}) {
  const buttonRefs = useRef<Partial<Record<ActiveSection, HTMLButtonElement | null>>>({});
  const [pill, setPill] = useState<{ top: number; height: number; ready: boolean }>({
    top: 0,
    height: 40,
    ready: false,
  });
  const [animate, setAnimate] = useState(false);

  useLayoutEffect(() => {
    const activeBtn = buttonRefs.current[activeSection];
    if (!activeBtn) return;
    setPill((prev) => {
      if (prev.ready) setAnimate(true);
      return {
        top: activeBtn.offsetTop,
        height: activeBtn.offsetHeight,
        ready: true,
      };
    });
  }, [activeSection]);

  useEffect(() => {
    const handleResize = () => {
      const activeBtn = buttonRefs.current[activeSection];
      if (!activeBtn) return;
      setPill({
        top: activeBtn.offsetTop,
        height: activeBtn.offsetHeight,
        ready: true,
      });
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [activeSection]);

  return (
    <div className="flex h-full flex-col bg-[#db2777] text-pink-100">
      <div className="flex items-center justify-between border-b border-white/20 px-4 py-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/20 text-white shadow-sm">
            <Globe className="h-4 w-4" />
          </div>
          <div className="leading-tight">
            <p className="text-xs font-extrabold tracking-wide text-white">
              Kherwal Bazaar
            </p>
            <p className="text-[10px] font-medium text-pink-100/90">Online Store Admin</p>
          </div>
        </div>
        {showMobileClose && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-1 text-pink-100 hover:bg-white/15 hover:text-white"
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <nav
        aria-label="Online Store Sidebar"
        className="relative flex-1 overflow-y-auto overflow-x-hidden py-5 space-y-1"
      >
        {pill.ready && (
          <span
            aria-hidden="true"
            className={`online-active-pill pointer-events-none left-2.5 right-0 top-0 z-0 rounded-l-full ${
              animate
                ? "transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                : ""
            }`}
            style={{
              height: `${pill.height}px`,
              transform: `translate3d(0, ${pill.top}px, 0)`,
            }}
          />
        )}

        {items.map(({ id, label, icon: Icon, badge }) => {
          const active = activeSection === id;
          return (
            <button
              key={id}
              ref={(el) => {
                buttonRefs.current[id] = el;
              }}
              type="button"
              data-nav
              data-active={active ? "true" : undefined}
              onClick={() => onSelect(id)}
              className={`nav-item relative z-10 ml-2.5 flex h-10 w-[calc(100%-10px)] items-center gap-2.5 rounded-l-full px-3 text-xs transition-colors duration-500 ${
                active
                  ? `${!pill.ready ? "bg-white" : ""} font-bold text-[#db2777]`
                  : "font-semibold text-pink-50 hover:text-white"
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 transition-colors duration-500 ${
                  active ? "text-[#db2777]" : ""
                }`}
                strokeWidth={1.8}
              />
              <span className="truncate">{label}</span>
              {badge !== undefined && (
                <span
                  className={`ml-auto mr-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none transition-colors duration-500 ${
                    active
                      ? "bg-[#db2777]/15 text-[#db2777]"
                      : "bg-white/20 text-white"
                  }`}
                >
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-white/20 p-3">
        <Link
          href="/"
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/25 bg-white/10 px-3 py-2 text-xs font-semibold text-white transition hover:bg-white/20"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Dashboard</span>
        </Link>
      </div>
    </div>
  );
}

export default function OnlineAdminPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const [activeSection, setActiveSection] = useState<ActiveSection>("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [orders, setOrders] = useState<OnlineOrderRecord[]>([]);
  const [transactions, setTransactions] = useState<PaymentTransactionRecord[]>([]);
  const [refunds, setRefunds] = useState<RefundRecord[]>([]);
  const [settings, setSettings] = useState<PaymentAndChargeSettings>(
    DEFAULT_PAYMENT_CHARGE_SETTINGS
  );
  const [storeConnected, setStoreConnected] = useState(true);
  const [syncStatus, setSyncStatus] = useState<SyncStatusSummary>({
    firebaseConnected: false,
    supabaseConnected: false,
    localStoreConnected: true,
    lastSyncedAt: "",
  });
  const [ordersLoading, setOrdersLoading] = useState(true);

  const [products, setProducts] = useState<MergedOnlineProduct[]>([]);
  const [shopInventory, setShopInventory] = useState<ShopInventoryItem[]>([]);
  const [categories, setCategories] = useState<OnlineCategory[]>(ONLINE_CATEGORIES);
  const [productsLoading, setProductsLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");

  const [customers, setCustomers] = useState<MergedOnlineCustomer[]>([]);
  const ordersRef = useRef<OnlineOrderRecord[]>([]);
  const lastSelfCommerceSyncRef = useRef<number>(0);
  const lastSelfCatalogSyncRef = useRef<number>(0);
  const lastSelfGallerySyncRef = useRef<number>(0);

  const [galleryImages, setGalleryImages] = useState<OnlineGalleryImage[]>([]);
  const [galleryLoading, setGalleryLoading] = useState(true);
  const [pendingNewProductImage, setPendingNewProductImage] = useState<string | null>(
    null
  );
  const [socialLinks, setSocialLinks] = useState<OnlineSocialLink[]>(
    DEFAULT_SOCIAL_LINKS
  );
  const [socialLoading, setSocialLoading] = useState(true);
  const [socialStorageSource, setSocialStorageSource] =
    useState<OnlineSocialStorageSource>("online_social_links");

  const loadCommerce = useCallback(async () => {
    setOrdersLoading(true);
    try {
      const res = await fetch("/api/online/orders", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Failed to load orders");

      const synced = await syncOnlineCommerce({
        orders: Array.isArray(json.orders) ? json.orders : [],
        transactions: Array.isArray(json.transactions) ? json.transactions : [],
        refunds: Array.isArray(json.refunds) ? json.refunds : [],
        settings: json.settings || DEFAULT_PAYMENT_CHARGE_SETTINGS,
        connected: Boolean(json.connected),
      });

      setOrders(synced.orders);
      ordersRef.current = synced.orders;
      setTransactions(synced.transactions);
      setRefunds(synced.refunds);
      setSettings(synced.settings);
      setStoreConnected(Boolean(json.connected));
      setSyncStatus(synced.status);

      const mergedCust = await mergeOnlineCustomersWithKhata(synced.orders);
      setCustomers(mergedCust);
      lastSelfCommerceSyncRef.current = Date.now();
    } catch (err: unknown) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Failed to load online commerce store"
      );
    } finally {
      setOrdersLoading(false);
    }
  }, [showToast]);

  const loadProducts = useCallback(async () => {
    setProductsLoading(true);
    try {
      const res = await fetch("/api/online/products", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Failed to load products");
      const rawProducts = Array.isArray(json.products) ? json.products : [];
      const merged = await syncOnlineProductsWithShop(rawProducts);
      setProducts(merged.products);
      setShopInventory(merged.shopInventory);
      const syncedCats = await syncOnlineCategories(merged.products);
      setCategories(syncedCats);
      lastSelfCatalogSyncRef.current = Date.now();
    } catch (err: unknown) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Failed to load online products"
      );
    } finally {
      setProductsLoading(false);
    }
  }, [showToast]);

  const loadGallery = useCallback(async () => {
    setGalleryLoading(true);
    try {
      const res = await fetch("/api/online/gallery", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Failed to load gallery");
      const localImgs = Array.isArray(json.images) ? json.images : [];
      const mergedImgs = await syncOnlineGallery(localImgs);
      setGalleryImages(mergedImgs);
      lastSelfGallerySyncRef.current = Date.now();
    } catch (err: unknown) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Failed to load gallery images"
      );
    } finally {
      setGalleryLoading(false);
    }
  }, [showToast]);

  const loadSocialLinks = useCallback(async () => {
    setSocialLoading(true);
    try {
      const res = await fetchOnlineSocialLinks();
      setSocialLinks(res.links);
      setSocialStorageSource(res.source);
    } catch (err: unknown) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Failed to load social media links"
      );
    } finally {
      setSocialLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadCommerce();
    void loadProducts();
    void loadGallery();
    void loadSocialLinks();
  }, [loadCommerce, loadProducts, loadGallery, loadSocialLinks]);

  // Supabase Realtime subscriptions across orders, customers, catalog, gallery, social links
  useEffect(() => {
    let commerceTimer: ReturnType<typeof setTimeout> | null = null;
    let customersTimer: ReturnType<typeof setTimeout> | null = null;
    let catalogTimer: ReturnType<typeof setTimeout> | null = null;
    let galleryTimer: ReturnType<typeof setTimeout> | null = null;

    const unsubSocial = subscribeOnlineSocialLinksRealtime(() => {
      void loadSocialLinks();
    });

    const unsubSb = subscribeAdminOnlineRealtime({
      onCommerceChange: () => {
        if (Date.now() - lastSelfCommerceSyncRef.current < 2500) return;
        if (commerceTimer) clearTimeout(commerceTimer);
        commerceTimer = setTimeout(() => {
          void loadCommerce();
        }, 450);
      },
      onCustomersChange: () => {
        if (customersTimer) clearTimeout(customersTimer);
        customersTimer = setTimeout(() => {
          void mergeOnlineCustomersWithKhata(ordersRef.current).then((merged) => {
            setCustomers(merged);
          });
        }, 250);
      },
      onCatalogChange: () => {
        if (Date.now() - lastSelfCatalogSyncRef.current < 2500) return;
        if (catalogTimer) clearTimeout(catalogTimer);
        catalogTimer = setTimeout(() => {
          void loadProducts();
        }, 450);
      },
      onGalleryChange: () => {
        if (Date.now() - lastSelfGallerySyncRef.current < 2500) return;
        if (galleryTimer) clearTimeout(galleryTimer);
        galleryTimer = setTimeout(() => {
          void loadGallery();
        }, 450);
      },
      onCouponsChange: () => {
        if (Date.now() - lastSelfCommerceSyncRef.current < 2500) return;
        if (commerceTimer) clearTimeout(commerceTimer);
        commerceTimer = setTimeout(() => {
          void loadCommerce();
        }, 450);
      },
    });

    return () => {
      unsubSb();
      unsubSocial();
      if (commerceTimer) clearTimeout(commerceTimer);
      if (customersTimer) clearTimeout(customersTimer);
      if (catalogTimer) clearTimeout(catalogTimer);
      if (galleryTimer) clearTimeout(galleryTimer);
    };
  }, [loadCommerce, loadProducts, loadGallery, loadSocialLinks]);

  const stats = useMemo(() => {
    const activeOrders = orders.filter((o) => o.orderStatus !== "CANCELLED");
    const pendingOrders = orders.filter(
      (o) => o.orderStatus !== "DELIVERED" && o.orderStatus !== "CANCELLED"
    );
    const totalRevenue = activeOrders.reduce((sum, o) => sum + (o.finalTotal || 0), 0);
    const pendingCod = activeOrders.reduce(
      (sum, o) => sum + (o.remainingCodAmount || 0),
      0
    );

    const imageUrls = new Set<string>();
    galleryImages.forEach((g) => {
      if (g.url.trim()) imageUrls.add(g.url.trim().toLowerCase());
    });
    products.forEach((p) => {
      if (p.image?.trim()) imageUrls.add(p.image.trim().toLowerCase());
    });

    return {
      productCount: products.length,
      categoryCount: categories.length,
      galleryCount: imageUrls.size,
      customerCount: customers.length,
      couponCount: settings.coupons.length,
      orderCount: orders.length,
      pendingOrderCount: pendingOrders.length,
      totalRevenue,
      pendingCod,
    };
  }, [orders, products, galleryImages, categories, customers.length, settings.coupons.length]);

  const handleRefreshAll = () => {
    void loadCommerce();
    void loadProducts();
    void loadGallery();
    void loadSocialLinks();
  };

  const handleBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
      return;
    }
    router.push("/");
  };

  const selectSection = (section: ActiveSection) => {
    setActiveSection(section);
    setSidebarOpen(false);
  };

  const sectionTitles: Record<ActiveSection, { title: string; subtitle: string }> = {
    overview: {
      title: "Overview",
      subtitle: "Live snapshot of online orders, catalog products, and COD collections.",
    },
    orders: {
      title: "Online Orders",
      subtitle: "Track customer orders, update delivery status, collect COD, and issue refunds.",
    },
    products: {
      title:
        categoryFilter === "ALL"
          ? "Online Products"
          : `Online Products — ${categoryFilter}`,
      subtitle: "Add, edit, and delete products synced with Kherwal Bazaar Online Google Sheet.",
    },
    categories: {
      title: "Store Categories",
      subtitle: "Browse product categories and jump into category items.",
    },
    gallery: {
      title: "Image Gallery",
      subtitle: "View all product images, paste & save image links, and pick them when adding products.",
    },
    customers: {
      title: "Online Customers",
      subtitle: "Registered profile accounts and ordering customers from Kherwal Bazaar Online.",
    },
    coupons: {
      title: "Coupon Management",
      subtitle:
        "Create, schedule, automate, and track customer coupon redemptions synced with Kherwal Bazaar Online.",
    },
    payments: {
      title: "Payments",
      subtitle: "Online prepaid, COD advance, delivery collection, and refund audit log.",
    },
    social: {
      title: "Social Media",
      subtitle:
        "Create and manage WhatsApp, Instagram, YouTube, Play Store, and custom footer icons & links.",
    },
    settings: {
      title: "Online Store Settings",
      subtitle:
        "Configure customer login & authentication, shipping fees, COD rules, PIN-code rates, and coupons.",
    },
  };

  const primaryMenu: SidebarMenuItem[] = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    { id: "orders", label: "Orders", icon: ShoppingCart, badge: stats.orderCount },
    { id: "products", label: "Products", icon: Package, badge: stats.productCount },
    { id: "categories", label: "Categories", icon: FolderTree, badge: stats.categoryCount },
    { id: "gallery", label: "Gallery", icon: ImageIcon, badge: stats.galleryCount },
    { id: "customers", label: "Customers", icon: Users, badge: stats.customerCount },
    {
      id: "coupons",
      label: "Coupon Management",
      icon: Ticket,
      badge: stats.couponCount,
    },
    {
      id: "payments",
      label: "Payments",
      icon: CreditCard,
      badge: transactions.length + refunds.length,
    },
    {
      id: "social",
      label: "Social Media",
      icon: Share2,
      badge: socialLinks.filter((l) => l.isActive).length,
    },
    { id: "settings", label: "Settings", icon: Settings },
  ];

  const currentHeading = sectionTitles[activeSection];

  return (
    <>
      {/* Dedicated Online Header (replaces main Udhar header) */}
      <header className="shrink-0 border-b border-white/20 bg-[#db2777] text-white">
        <div className="flex h-14 items-center justify-between gap-3 px-3 md:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={handleBack}
              aria-label="Go back"
              title="Back to Dashboard"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/25 bg-white/15 text-white transition hover:bg-white/25"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/25 bg-white/15 text-white transition hover:bg-white/25 md:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/20 shadow-sm">
              <Globe className="h-4 w-4 text-white" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-xs font-extrabold tracking-wide uppercase sm:text-sm">
                Kherwal Bazaar Online
              </h1>
              <p className="truncate text-[10px] text-pink-100">
                Online Products, Orders &amp; Store Admin
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span
              className={`hidden lg:inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                syncStatus.supabaseConnected
                  ? "border-emerald-300/40 bg-emerald-500/20 text-emerald-50"
                  : "border-amber-300/40 bg-amber-500/20 text-amber-50"
              }`}
              title={
                syncStatus.supabaseNote ||
                "Supabase sync status (run supabase/online_admin_schema.sql if tables are missing)"
              }
            >
              {syncStatus.supabaseConnected ? "Supabase Synced" : "Supabase Partial"}
            </span>
            <span
              className={`hidden sm:inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                storeConnected || syncStatus.supabaseConnected
                  ? "border-emerald-300/40 bg-emerald-500/20 text-emerald-50"
                  : "border-amber-300/40 bg-amber-500/20 text-amber-50"
              }`}
              title={
                storeConnected
                  ? "Linked to local Kherwal Bazaar Online store + Supabase database"
                  : syncStatus.supabaseConnected
                    ? "Synced via Kherwal Bazaar Online Supabase database"
                    : "Local store file missing and Supabase disconnected"
              }
            >
              {storeConnected
                ? "Store Linked"
                : syncStatus.supabaseConnected
                  ? "Supabase Store Synced"
                  : "Store Missing"}
            </span>
            <button
              type="button"
              onClick={handleRefreshAll}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/15 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-white/25"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  ordersLoading || productsLoading || galleryLoading ? "animate-spin" : ""
                }`}
              />
              <span className="hidden sm:inline">Sync &amp; Merge</span>
            </button>
          </div>
        </div>
      </header>

      <div className="relative flex flex-1 min-h-0 overflow-hidden bg-white">
        {/* Desktop Sidebar (Icon + Name + Qty) */}
        <aside className="hidden md:block md:w-52 md:shrink-0">
          <OnlineSidebarPanel
            items={primaryMenu}
            activeSection={activeSection}
            showMobileClose={false}
            onCloseMobile={() => setSidebarOpen(false)}
            onSelect={(id) => {
              if (id === "products") setCategoryFilter("ALL");
              selectSection(id);
            }}
          />
        </aside>

        {/* Mobile Drawer Sidebar */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 z-50 flex bg-slate-950/60 backdrop-blur-xs md:hidden"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setSidebarOpen(false);
            }}
          >
            <aside className="h-full w-52 shadow-2xl">
              <OnlineSidebarPanel
                items={primaryMenu}
                activeSection={activeSection}
                showMobileClose={true}
                onCloseMobile={() => setSidebarOpen(false)}
                onSelect={(id) => {
                  if (id === "products") setCategoryFilter("ALL");
                  selectSection(id);
                }}
              />
            </aside>
          </div>
        )}

        {/* Main Content */}
        <main className="min-w-0 flex-1 overflow-y-auto bg-white p-4 md:p-6 space-y-4">
          {activeSection !== "gallery" && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  {currentHeading.title}
                </h2>
                <p className="text-xs text-slate-500">{currentHeading.subtitle}</p>
              </div>
            </div>
          )}

          {activeSection === "overview" && (
            <OnlineOverviewTab
              orders={orders}
              products={products}
              stats={stats}
              ordersLoading={ordersLoading}
              productsLoading={productsLoading}
              onNavigate={(tab) => {
                if (tab === "products") setCategoryFilter("ALL");
                setActiveSection(tab);
              }}
            />
          )}

          {activeSection === "orders" && (
            <OnlineOrdersTab
              orders={orders}
              transactions={transactions}
              refunds={refunds}
              loading={ordersLoading}
              storeConnected={storeConnected}
              cloudConnected={
                syncStatus.firebaseConnected || syncStatus.supabaseConnected
              }
              onReload={loadCommerce}
            />
          )}

          {activeSection === "products" && (
            <OnlineProductsTab
              products={products}
              categories={categories}
              shopInventory={shopInventory}
              galleryImages={galleryImages}
              loading={productsLoading}
              categoryFilter={categoryFilter}
              pendingNewProductImage={pendingNewProductImage}
              onClearPendingNewProductImage={() => setPendingNewProductImage(null)}
              onCategoryFilterChange={setCategoryFilter}
              onProductsChange={setProducts}
              onReload={loadProducts}
            />
          )}

          {activeSection === "categories" && (
            <OnlineCategoriesTab
              categories={categories}
              products={products}
              onCategoriesChange={setCategories}
              onSelectCategory={(catName) => {
                setCategoryFilter(catName);
                setActiveSection("products");
              }}
            />
          )}

          {activeSection === "gallery" && (
            <OnlineGalleryTab
              products={products}
              galleryImages={galleryImages}
              loading={galleryLoading || productsLoading}
              onGalleryChange={setGalleryImages}
              onUseForNewProduct={(url) => {
                setCategoryFilter("ALL");
                setPendingNewProductImage(url);
                setActiveSection("products");
              }}
            />
          )}

          {activeSection === "customers" && (
            <OnlineCustomersTab
              customers={customers}
              loading={ordersLoading}
              onReload={loadCommerce}
              onCustomerDeleted={(deletedKey) =>
                setCustomers((prev) => prev.filter((c) => c.key !== deletedKey))
              }
            />
          )}

          {activeSection === "coupons" && (
            <OnlineCouponsTab
              initialCoupons={settings.coupons}
              loading={ordersLoading}
              onCouponsUpdated={(nextCoupons) => {
                lastSelfCommerceSyncRef.current = Date.now();
                setSettings((prev) => ({
                  ...prev,
                  coupons: nextCoupons,
                  updatedAt: new Date().toISOString(),
                }));
              }}
            />
          )}

          {activeSection === "payments" && (
            <OnlinePaymentsTab
              transactions={transactions}
              refunds={refunds}
              loading={ordersLoading}
            />
          )}

          {activeSection === "social" && (
            <OnlineSocialMediaTab
              links={socialLinks}
              loading={socialLoading}
              storageSource={socialStorageSource}
              onLinksChange={setSocialLinks}
              onReload={() => void loadSocialLinks()}
            />
          )}

          {activeSection === "settings" && (
            <OnlineSettingsTab
              initialSettings={settings}
              storeConnected={storeConnected}
              onSaved={(next) => {
                setSettings(next);
                void loadCommerce();
              }}
              onOpenCoupons={() => selectSection("coupons")}
            />
          )}
        </main>
      </div>
    </>
  );
}
