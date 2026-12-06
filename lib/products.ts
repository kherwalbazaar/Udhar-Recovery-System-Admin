import {
  deleteShopProduct,
  fetchProductsRawMap,
  fetchSalesRawMap,
  fetchSuppliersRawMap,
  getShopProductById,
  upsertShopProduct,
} from "./supabase-db";
import {
  getWithCache,
  CACHE_KEYS,
  readCache,
  triggerActionRefresh,
  writeCache,
} from "./cache";

export type ProductRecord = {
  name: string;
  origin?: "catalog" | "sales";
  barcode?: string;
  qrCode?: string;
  category?: string;
  brand?: string;
  unit?: string;
  hsn?: string;
  mrp: number;
  cost?: number;
  sale?: number;
  tax?: number;
  profitMargin?: number;
  discount?: number;
  stock?: number;
  reorderLevel?: number;
  stockLocation?: string;
  description?: string;
  supplier?: string;
  rack?: string;
  warranty?: string;
  active: boolean;
  trackStock: boolean;
  createdAt: number;
};

export type RecentProduct = {
  name: string;
  sku: string;
  mrp: number;
  cost?: number;
  sale?: number;
  createdAt: number;
};

function sanitizeRecord(p: ProductRecord): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(p)) {
    if (v !== undefined) clean[k] = v;
  }
  return clean;
}

export async function saveProduct(
  p: ProductRecord,
  checkDuplicate = true
): Promise<void> {
  if (checkDuplicate) {
    const existing = await getShopProductById(p.name);
    if (existing) {
      throw new Error(`Product "${p.name}" already exists.`);
    }
  }
  await upsertShopProduct(p, p.name);
  if (typeof window !== "undefined") triggerActionRefresh();
}

export async function fetchAllProducts(): Promise<ProductRecord[]> {
  const snap = await getWithCache(CACHE_KEYS.PRODUCTS);
  const raw = snap.val() as
    | Record<string, Record<string, unknown>>
    | null;
  if (!raw) return [];
  return Object.values(raw)
    .map((r): ProductRecord => ({
      name: String(r.name ?? ""),
      origin: r.origin === "catalog" || r.origin === "sales" ? r.origin : undefined,
      barcode: r.barcode ? String(r.barcode) : undefined,
      qrCode: r.qrCode ? String(r.qrCode) : undefined,
      category: r.category ? String(r.category) : undefined,
      unit: r.unit ? String(r.unit) : undefined,
      mrp: Number(r.mrp ?? 0),
      cost: r.cost != null ? Number(r.cost) : undefined,
      sale: r.sale != null ? Number(r.sale) : undefined,
      tax: r.tax != null ? Number(r.tax) : undefined,
      discount: r.discount != null ? Number(r.discount) : undefined,
      stock: r.stock != null ? Number(r.stock) : undefined,
      active: Boolean(r.active ?? true),
      trackStock: Boolean(r.trackStock ?? true),
      createdAt: Number(r.createdAt ?? 0),
    }))
    .filter((p) => p.name && p.origin !== "sales")
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function fetchCatalogProducts(): Promise<ProductWithSales[]> {
  const [raw, salesRaw, suppliersRaw] = await Promise.all([
    fetchProductsRawMap(),
    fetchSalesRawMap(),
    fetchSuppliersRawMap(),
  ]);

  const soldProductNames = new Set(
    Object.values(salesRaw ?? {})
      .map((sale) => String(sale.productName ?? "").trim().toLocaleLowerCase())
      .filter(Boolean)
  );

  const products: ProductWithSales[] = Object.values(raw ?? {})
    .filter((product) => {
      const name = String(product.name ?? "").trim();
      if (!name) return false;
      if (product.origin === "catalog") return true;
      if (product.origin === "sales") return false;

      if (!soldProductNames.has(name.toLocaleLowerCase())) return true;

      const mrp = Number(product.mrp ?? 0);
      const cost = Number(product.cost);
      const isLegacyFallbackCost =
        product.cost != null &&
        mrp > 0 &&
        Number.isFinite(cost) &&
        Math.abs(cost - mrp / 2) < 0.01;
      const hasCatalogDetails =
        (product.cost != null && !isLegacyFallbackCost) ||
        product.unit != null ||
        product.stock != null;
      const isLegacyQrStub =
        Boolean(product.qrCode) &&
        product.category == null &&
        !hasCatalogDetails;
      const isLegacySalesQuickAdd =
        Boolean(product.category) &&
        !product.qrCode &&
        !hasCatalogDetails;

      return !isLegacyQrStub && !isLegacySalesQuickAdd;
    })
    .map((product) => ({
      name: String(product.name ?? "").trim(),
      origin: "catalog",
      barcode: product.barcode ? String(product.barcode) : undefined,
      qrCode: product.qrCode ? String(product.qrCode) : undefined,
      category: product.category ? String(product.category) : undefined,
      unit: product.unit ? String(product.unit) : undefined,
      mrp: Number(product.mrp ?? 0),
      cost: product.cost != null ? Number(product.cost) : undefined,
      sale: product.sale != null ? Number(product.sale) : undefined,
      stock: product.stock != null ? Number(product.stock) : undefined,
      totalQty: 0,
      inCatalog: true,
    }));

  const productNames = new Set(
    products.map((product) => product.name.toLocaleLowerCase())
  );
  for (const supplier of Object.values(suppliersRaw ?? {})) {
    const supProducts = (supplier.products ?? {}) as Record<string, Record<string, unknown>>;
    for (const product of Object.values(supProducts)) {
      const name = String(product.name ?? "").trim();
      const normalizedName = name.toLocaleLowerCase();
      if (!name || productNames.has(normalizedName)) continue;

      productNames.add(normalizedName);
      products.push({
        name,
        barcode: product.barcode ? String(product.barcode) : undefined,
        mrp: Number(product.mrp ?? 0),
        cost: Number(product.purchase ?? 0),
        sale: Number(product.sale ?? 0),
        unit: product.size ? String(product.size) : undefined,
        totalQty: 0,
        inCatalog: false,
      });
    }
  }

  return products.sort((a, b) => a.name.localeCompare(b.name));
}

export type ProductWithSales = {
  name: string;
  barcode?: string;
  qrCode?: string;
  category?: string;
  unit?: string;
  mrp: number;
  cost?: number;
  sale?: number;
  stock?: number;
  totalQty: number;
  inCatalog: boolean;
};

export async function updateProduct(
  oldName: string,
  p: ProductRecord
): Promise<void> {
  const sanitized = sanitizeRecord(p);
  if (oldName === p.name) {
    const existing = await getShopProductById(p.name);
    const merged: ProductRecord = {
      ...(existing
        ? {
            name: String(existing.name ?? p.name),
            origin:
              existing.origin === "catalog" || existing.origin === "sales"
                ? existing.origin
                : undefined,
            barcode: existing.barcode ? String(existing.barcode) : undefined,
            qrCode: existing.qr_code ? String(existing.qr_code) : undefined,
            category: existing.category ? String(existing.category) : undefined,
            brand: existing.brand ? String(existing.brand) : undefined,
            unit: existing.unit ? String(existing.unit) : undefined,
            hsn: existing.hsn ? String(existing.hsn) : undefined,
            mrp: Number(existing.mrp ?? 0),
            cost: existing.cost != null ? Number(existing.cost) : undefined,
            sale: existing.sale != null ? Number(existing.sale) : undefined,
            tax: existing.tax != null ? Number(existing.tax) : undefined,
            profitMargin:
              existing.profit_margin != null
                ? Number(existing.profit_margin)
                : undefined,
            discount:
              existing.discount != null ? Number(existing.discount) : undefined,
            stock: existing.stock != null ? Number(existing.stock) : undefined,
            reorderLevel:
              existing.reorder_level != null
                ? Number(existing.reorder_level)
                : undefined,
            stockLocation: existing.stock_location
              ? String(existing.stock_location)
              : undefined,
            description: existing.description
              ? String(existing.description)
              : undefined,
            supplier: existing.supplier ? String(existing.supplier) : undefined,
            rack: existing.rack ? String(existing.rack) : undefined,
            warranty: existing.warranty ? String(existing.warranty) : undefined,
            active: existing.active !== false,
            trackStock: existing.track_stock !== false,
            createdAt: Number(existing.created_at ?? p.createdAt),
          }
        : {}),
      ...p,
    };
    await upsertShopProduct(merged, p.name);
  } else {
    await upsertShopProduct(p, p.name);
    await deleteShopProduct(oldName);
  }

  const cached = readCache<unknown>(CACHE_KEYS.PRODUCTS);
  if (cached && typeof cached === "object" && !Array.isArray(cached)) {
    const productMap = { ...(cached as Record<string, Record<string, unknown>>) };
    if (oldName !== p.name) delete productMap[oldName];
    productMap[p.name] = {
      ...(productMap[p.name] ?? {}),
      ...sanitized,
    };
    writeCache(CACHE_KEYS.PRODUCTS, productMap);
  }
  if (typeof window !== "undefined") triggerActionRefresh();
}

export async function deleteProduct(name: string): Promise<void> {
  await deleteShopProduct(name);
  if (typeof window !== "undefined") triggerActionRefresh();
}

export async function fetchRecentProducts(): Promise<RecentProduct[]> {
  const snap = await getWithCache(CACHE_KEYS.PRODUCTS);
  const raw = snap.val() as
    | Record<string, Record<string, unknown>>
    | null;
  if (!raw) return [];
  return Object.values(raw)
    .map((r) => ({
      name: String(r.name ?? ""),
      sku: String(r.barcode ?? r.sku ?? ""),
      mrp: Number(r.mrp ?? 0),
      cost: r.cost != null ? Number(r.cost) : undefined,
      sale: r.sale != null ? Number(r.sale) : undefined,
      createdAt: Number(r.createdAt ?? 0),
    }))
    .filter((p) => p.name)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 3);
}
