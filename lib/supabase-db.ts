import { supabase, describeSupabaseError, isSupabaseConfigured } from "./supabase";

export type RawMap = Record<string, Record<string, unknown>> | null;

export const SHOP_TABLES_BY_PATH: Record<string, string[]> = {
  customers: ["shop_customers", "shop_customer_transactions"],
  products: ["shop_products"],
  productCategories: ["shop_product_categories"],
  sales: ["shop_sales"],
  suppliers: [
    "shop_suppliers",
    "shop_supplier_transactions",
    "shop_supplier_products",
  ],
  cashbook: ["shop_cashbook"],
  reminders: ["shop_reminders"],
  settings: ["shop_settings"],
};

export function generateShopId(prefix = "id"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function requireSupabase() {
  if (!supabase || !isSupabaseConfigured) {
    throw new Error(
      "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY."
    );
  }
  return supabase;
}

export async function fetchAllTableRows<T = Record<string, unknown>>(
  table: string,
  orderColumn?: string
): Promise<T[]> {
  const client = requireSupabase();
  const pageSize = 1000;
  const rows: T[] = [];
  let from = 0;

  while (true) {
    let query = client.from(table).select("*").range(from, from + pageSize - 1);
    if (orderColumn) {
      query = query.order(orderColumn, { ascending: true });
    }
    const { data, error } = await query;
    if (error) {
      throw new Error(describeSupabaseError(error, `Failed to load ${table}`));
    }
    const batch = (data ?? []) as T[];
    rows.push(...batch);
    if (batch.length < pageSize) break;
    from += pageSize;
  }

  return rows;
}

export async function fetchCustomersRawMap(): Promise<RawMap> {
  const [customers, txns] = await Promise.all([
    fetchAllTableRows<Record<string, unknown>>("shop_customers"),
    fetchAllTableRows<Record<string, unknown>>("shop_customer_transactions"),
  ]);

  if (customers.length === 0) return null;

  const txnByCustomer = new Map<string, Record<string, Record<string, unknown>>>();
  for (const t of txns) {
    const cid = String(t.customer_id ?? "");
    const tid = String(t.id ?? "");
    if (!cid || !tid) continue;
    let map = txnByCustomer.get(cid);
    if (!map) {
      map = {};
      txnByCustomer.set(cid, map);
    }
    map[tid] = {
      id: tid,
      itemName: String(t.item_name ?? ""),
      amount: Number(t.amount ?? 0),
      date: String(t.date ?? ""),
      type: t.type === "got" ? "got" : "gave",
      createdAt: Number(t.created_at ?? 0),
    };
  }

  const out: Record<string, Record<string, unknown>> = {};
  for (const c of customers) {
    const id = String(c.id ?? "");
    if (!id) continue;
    out[id] = {
      id,
      name: String(c.name ?? ""),
      phone: String(c.phone ?? ""),
      address: c.address != null ? String(c.address) : "",
      collectionType: c.collection_type != null ? String(c.collection_type) : "",
      frequency: c.frequency ?? null,
      numInstallments: c.num_installments ?? null,
      startDate: c.start_date != null ? String(c.start_date) : "",
      paymentMethod: c.payment_method != null ? String(c.payment_method) : "",
      penaltyOption: c.penalty_option != null ? String(c.penalty_option) : "",
      totalAmount: Number(c.total_amount ?? 0),
      ...(c.reminder_date ? { reminderDate: String(c.reminder_date) } : {}),
      items: Array.isArray(c.items) ? c.items : [],
      createdAt: Number(c.created_at ?? 0),
      transactions: txnByCustomer.get(id) ?? {},
    };
  }
  return out;
}

export async function fetchProductsRawMap(): Promise<RawMap> {
  const rows = await fetchAllTableRows<Record<string, unknown>>("shop_products");
  if (rows.length === 0) return null;
  const out: Record<string, Record<string, unknown>> = {};
  for (const r of rows) {
    const id = String(r.id ?? r.name ?? "").trim();
    if (!id) continue;
    out[id] = {
      name: String(r.name ?? id),
      ...(r.origin ? { origin: String(r.origin) } : {}),
      ...(r.barcode ? { barcode: String(r.barcode) } : {}),
      ...(r.qr_code ? { qrCode: String(r.qr_code) } : {}),
      ...(r.category ? { category: String(r.category) } : {}),
      ...(r.brand ? { brand: String(r.brand) } : {}),
      ...(r.unit ? { unit: String(r.unit) } : {}),
      ...(r.hsn ? { hsn: String(r.hsn) } : {}),
      mrp: Number(r.mrp ?? 0),
      ...(r.cost != null ? { cost: Number(r.cost) } : {}),
      ...(r.sale != null ? { sale: Number(r.sale) } : {}),
      ...(r.tax != null ? { tax: Number(r.tax) } : {}),
      ...(r.profit_margin != null ? { profitMargin: Number(r.profit_margin) } : {}),
      ...(r.discount != null ? { discount: Number(r.discount) } : {}),
      ...(r.stock != null ? { stock: Number(r.stock) } : {}),
      ...(r.reorder_level != null ? { reorderLevel: Number(r.reorder_level) } : {}),
      ...(r.stock_location ? { stockLocation: String(r.stock_location) } : {}),
      ...(r.description ? { description: String(r.description) } : {}),
      ...(r.supplier ? { supplier: String(r.supplier) } : {}),
      ...(r.rack ? { rack: String(r.rack) } : {}),
      ...(r.warranty ? { warranty: String(r.warranty) } : {}),
      active: r.active !== false,
      trackStock: r.track_stock !== false,
      createdAt: Number(r.created_at ?? 0),
    };
  }
  return out;
}

export async function fetchProductCategoriesRawMap(): Promise<RawMap> {
  const rows = await fetchAllTableRows<Record<string, unknown>>(
    "shop_product_categories"
  );
  if (rows.length === 0) return null;
  const out: Record<string, Record<string, unknown>> = {};
  for (const r of rows) {
    const id = String(r.id ?? "");
    if (!id) continue;
    out[id] = {
      name: String(r.name ?? ""),
      createdAt: Number(r.created_at ?? 0),
    };
  }
  return out;
}

export async function fetchSalesRawMap(): Promise<RawMap> {
  const rows = await fetchAllTableRows<Record<string, unknown>>("shop_sales");
  if (rows.length === 0) return null;
  const out: Record<string, Record<string, unknown>> = {};
  for (const r of rows) {
    const id = String(r.id ?? "");
    if (!id) continue;
    out[id] = {
      productName: String(r.product_name ?? ""),
      mrp: Number(r.mrp ?? 0),
      ...(r.sale_price != null ? { salePrice: Number(r.sale_price) } : {}),
      quantity: Number(r.quantity ?? 1),
      sale: Number(r.sale ?? 0),
      date: String(r.date ?? ""),
      createdAt: Number(r.created_at ?? 0),
      ...(r.note ? { note: String(r.note) } : {}),
      ...(r.payment_method ? { paymentMethod: String(r.payment_method) } : {}),
      ...(r.invoice_no ? { invoiceNo: String(r.invoice_no) } : {}),
      ...(r.customer_id ? { customerId: String(r.customer_id) } : {}),
      ...(r.customer_name ? { customerName: String(r.customer_name) } : {}),
      ...(r.sale_type ? { saleType: String(r.sale_type) } : {}),
      ...(r.source ? { source: String(r.source) } : {}),
      ...(r.order_id ? { orderId: String(r.order_id) } : {}),
    };
  }
  return out;
}

export async function fetchSuppliersRawMap(): Promise<RawMap> {
  const [suppliers, txns, prods] = await Promise.all([
    fetchAllTableRows<Record<string, unknown>>("shop_suppliers"),
    fetchAllTableRows<Record<string, unknown>>("shop_supplier_transactions"),
    fetchAllTableRows<Record<string, unknown>>("shop_supplier_products"),
  ]);
  if (suppliers.length === 0) return null;

  const txnBySup = new Map<string, Record<string, Record<string, unknown>>>();
  for (const t of txns) {
    const sid = String(t.supplier_id ?? "");
    const tid = String(t.id ?? "");
    if (!sid || !tid) continue;
    let map = txnBySup.get(sid);
    if (!map) {
      map = {};
      txnBySup.set(sid, map);
    }
    map[tid] = {
      id: tid,
      itemName: String(t.item_name ?? ""),
      amount: Number(t.amount ?? 0),
      date: String(t.date ?? ""),
      type: t.type === "payment" || t.type === "got" ? "payment" : "purchase",
      createdAt: Number(t.created_at ?? 0),
    };
  }

  const prodBySup = new Map<string, Record<string, Record<string, unknown>>>();
  for (const p of prods) {
    const sid = String(p.supplier_id ?? "");
    const pid = String(p.id ?? "");
    if (!sid || !pid) continue;
    let map = prodBySup.get(sid);
    if (!map) {
      map = {};
      prodBySup.set(sid, map);
    }
    map[pid] = {
      id: pid,
      name: String(p.name ?? ""),
      purchase: Number(p.purchase ?? 0),
      barcode: String(p.barcode ?? ""),
      mrp: Number(p.mrp ?? 0),
      sale: Number(p.sale ?? 0),
      size: String(p.size ?? ""),
      quantity: Number(p.quantity ?? 0),
      createdAt: Number(p.created_at ?? 0),
    };
  }

  const out: Record<string, Record<string, unknown>> = {};
  for (const s of suppliers) {
    const id = String(s.id ?? "");
    if (!id) continue;
    out[id] = {
      id,
      name: String(s.name ?? ""),
      phone: String(s.phone ?? ""),
      address: String(s.address ?? ""),
      collectionType: String(s.collection_type ?? "General"),
      totalAmount: Number(s.total_amount ?? 0),
      createdAt: Number(s.created_at ?? 0),
      transactions: txnBySup.get(id) ?? {},
      products: prodBySup.get(id) ?? {},
    };
  }
  return out;
}

export async function fetchCashbookRawMap(): Promise<RawMap> {
  const rows = await fetchAllTableRows<Record<string, unknown>>("shop_cashbook");
  if (rows.length === 0) return null;
  const out: Record<string, Record<string, unknown>> = {};
  for (const r of rows) {
    const id = String(r.id ?? "");
    if (!id) continue;
    out[id] = {
      amount: Number(r.amount ?? 0),
      category: String(r.category ?? ""),
      mode: String(r.mode ?? "cash"),
      remark: String(r.remark ?? ""),
      date: String(r.date ?? ""),
      type: r.type === "out" ? "out" : "in",
      ...(r.bill_id ? { billId: String(r.bill_id) } : {}),
      ...(r.source ? { source: String(r.source) } : {}),
      ...(r.order_id ? { orderId: String(r.order_id) } : {}),
      createdAt: Number(r.created_at ?? 0),
    };
  }
  return out;
}

export async function fetchRemindersRawMap(): Promise<RawMap> {
  const rows = await fetchAllTableRows<Record<string, unknown>>("shop_reminders");
  if (rows.length === 0) return null;
  const out: Record<string, Record<string, unknown>> = {};
  for (const r of rows) {
    const id = String(r.id ?? "");
    if (!id) continue;
    out[id] = {
      customerId: String(r.customer_id ?? ""),
      customerName: String(r.customer_name ?? ""),
      phone: String(r.phone ?? ""),
      dueAmount: Number(r.due_amount ?? 0),
      reminderDate: String(r.reminder_date ?? ""),
      status: String(r.status ?? "pending"),
      createdAt: Number(r.created_at ?? 0),
    };
  }
  return out;
}

export async function fetchSettingsRaw(): Promise<Record<string, unknown> | null> {
  const client = requireSupabase();
  const { data, error } = await client
    .from("shop_settings")
    .select("*")
    .eq("id", "default")
    .maybeSingle();
  if (error) {
    throw new Error(describeSupabaseError(error, "Failed to load settings"));
  }
  if (!data) return null;
  return {
    shop: data.shop ?? {},
    billing: data.billing ?? {},
    reminders: data.reminders ?? {},
    updatedAt: data.updated_at != null ? Number(data.updated_at) : null,
  };
}

export async function fetchShopPathRaw(pathKey: string): Promise<unknown> {
  switch (pathKey) {
    case "customers":
      return fetchCustomersRawMap();
    case "products":
      return fetchProductsRawMap();
    case "productCategories":
      return fetchProductCategoriesRawMap();
    case "sales":
      return fetchSalesRawMap();
    case "suppliers":
      return fetchSuppliersRawMap();
    case "cashbook":
      return fetchCashbookRawMap();
    case "reminders":
      return fetchRemindersRawMap();
    case "settings":
      return fetchSettingsRaw();
    default:
      throw new Error(`Unsupported Supabase path key: ${pathKey}`);
  }
}

export function subscribeSupabasePath(
  pathKey: string,
  onValue: (val: unknown) => void,
  onError?: (error: Error) => void
): () => void {
  if (!supabase || !isSupabaseConfigured) {
    onError?.(
      new Error(
        "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY."
      )
    );
    return () => {};
  }

  let active = true;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const pull = async () => {
    try {
      const val = await fetchShopPathRaw(pathKey);
      if (active) onValue(val);
    } catch (err) {
      if (active) {
        onError?.(err instanceof Error ? err : new Error("Supabase query failed"));
      }
    }
  };

  void pull();

  const schedulePull = () => {
    if (!active) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      void pull();
    }, 120);
  };

  const tables = SHOP_TABLES_BY_PATH[pathKey] ?? [];
  const channelName = `shop-${pathKey}-${Math.random().toString(36).slice(2, 8)}`;
  const channel = supabase.channel(channelName);
  for (const tbl of tables) {
    channel.on(
      "postgres_changes",
      { event: "*", schema: "public", table: tbl },
      () => schedulePull()
    );
  }
  channel.subscribe();

  const onManualRefresh = () => schedulePull();
  if (typeof window !== "undefined") {
    window.addEventListener("udhar:refresh", onManualRefresh);
    window.addEventListener("udhar:action-refresh", onManualRefresh);
  }

  return () => {
    active = false;
    if (timer) clearTimeout(timer);
    if (typeof window !== "undefined") {
      window.removeEventListener("udhar:refresh", onManualRefresh);
      window.removeEventListener("udhar:action-refresh", onManualRefresh);
    }
    void supabase?.removeChannel(channel);
  };
}

// ============================================================================
// Customers & Khata Transactions
// ============================================================================

export type UpsertCustomerInput = {
  id: string;
  name: string;
  phone: string;
  address?: string;
  collectionType?: string;
  frequency?: string | null;
  numInstallments?: number | null;
  startDate?: string;
  paymentMethod?: string;
  penaltyOption?: string;
  totalAmount?: number;
  reminderDate?: string | null;
  items?: unknown[];
  createdAt?: number;
};

export async function upsertShopCustomer(input: UpsertCustomerInput): Promise<void> {
  const client = requireSupabase();
  const payload: Record<string, unknown> = {
    id: input.id,
    name: input.name,
    phone: input.phone ?? "",
    address: input.address ?? "",
    collection_type: input.collectionType ?? "",
    frequency: input.frequency ?? null,
    num_installments: input.numInstallments ?? null,
    start_date: input.startDate ?? "",
    payment_method: input.paymentMethod ?? "",
    penalty_option: input.penaltyOption ?? "",
    total_amount: Number(input.totalAmount ?? 0),
    reminder_date: input.reminderDate ?? null,
    items: Array.isArray(input.items) ? input.items : [],
    created_at: Number(input.createdAt ?? Date.now()),
    updated_at: new Date().toISOString(),
  };
  const { error } = await client
    .from("shop_customers")
    .upsert(payload, { onConflict: "id" });
  if (error) {
    throw new Error(describeSupabaseError(error, "Failed to save customer"));
  }
}

export async function updateShopCustomerFields(
  id: string,
  fields: Partial<{
    name: string;
    phone: string;
    address: string;
    totalAmount: number;
    reminderDate: string | null;
  }>
): Promise<void> {
  const client = requireSupabase();
  const row: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (fields.name !== undefined) row.name = fields.name;
  if (fields.phone !== undefined) row.phone = fields.phone;
  if (fields.address !== undefined) row.address = fields.address;
  if (fields.totalAmount !== undefined) row.total_amount = fields.totalAmount;
  if (fields.reminderDate !== undefined) row.reminder_date = fields.reminderDate;

  const { error } = await client.from("shop_customers").update(row).eq("id", id);
  if (error) {
    throw new Error(describeSupabaseError(error, "Failed to update customer"));
  }
}

export async function ensureShopCustomerExists(
  id: string,
  defaults: { name: string; phone?: string; address?: string }
): Promise<void> {
  const client = requireSupabase();
  const { data, error } = await client
    .from("shop_customers")
    .select("id")
    .eq("id", id)
    .maybeSingle();
  if (error) {
    throw new Error(describeSupabaseError(error, "Failed to check customer"));
  }
  if (!data) {
    await upsertShopCustomer({
      id,
      name: defaults.name,
      phone: defaults.phone ?? "",
      address: defaults.address ?? "",
      totalAmount: 0,
      createdAt: Date.now(),
    });
  }
}

export async function deleteShopCustomer(id: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.from("shop_customers").delete().eq("id", id);
  if (error) {
    throw new Error(describeSupabaseError(error, "Failed to delete customer"));
  }
}

export type CustomerTxnInput = {
  id?: string;
  customerId: string;
  itemName: string;
  amount: number;
  date: string;
  type: "gave" | "got";
  createdAt?: number;
};

export async function insertShopCustomerTransactions(
  txns: CustomerTxnInput[]
): Promise<void> {
  if (txns.length === 0) return;
  const client = requireSupabase();
  const rows = txns.map((t) => ({
    id: t.id ?? generateShopId("ctxn"),
    customer_id: t.customerId,
    item_name: t.itemName,
    amount: Number(t.amount ?? 0),
    date: t.date,
    type: t.type,
    created_at: Number(t.createdAt ?? Date.now()),
  }));
  const { error } = await client
    .from("shop_customer_transactions")
    .upsert(rows, { onConflict: "id" });
  if (error) {
    throw new Error(
      describeSupabaseError(error, "Failed to save customer transaction")
    );
  }
}

export async function updateShopCustomerTransaction(
  id: string,
  fields: { itemName?: string; amount?: number; date?: string }
): Promise<void> {
  const client = requireSupabase();
  const row: Record<string, unknown> = {};
  if (fields.itemName !== undefined) row.item_name = fields.itemName;
  if (fields.amount !== undefined) row.amount = fields.amount;
  if (fields.date !== undefined) row.date = fields.date;
  const { error } = await client
    .from("shop_customer_transactions")
    .update(row)
    .eq("id", id);
  if (error) {
    throw new Error(
      describeSupabaseError(error, "Failed to update customer transaction")
    );
  }
}

export async function deleteShopCustomerTransaction(id: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client
    .from("shop_customer_transactions")
    .delete()
    .eq("id", id);
  if (error) {
    throw new Error(
      describeSupabaseError(error, "Failed to delete customer transaction")
    );
  }
}

export async function fetchShopCustomerTransactions(
  customerId: string
): Promise<
  Array<{
    id: string;
    itemName: string;
    amount: number;
    date: string;
    type: "gave" | "got";
    createdAt: number;
  }>
> {
  const client = requireSupabase();
  const { data, error } = await client
    .from("shop_customer_transactions")
    .select("*")
    .eq("customer_id", customerId);
  if (error) {
    throw new Error(
      describeSupabaseError(error, "Failed to load customer transactions")
    );
  }
  return (data ?? []).map((t: Record<string, unknown>) => ({
    id: String(t.id ?? ""),
    itemName: String(t.item_name ?? ""),
    amount: Number(t.amount ?? 0),
    date: String(t.date ?? ""),
    type: t.type === "got" ? "got" : "gave",
    createdAt: Number(t.created_at ?? 0),
  }));
}

export async function recalculateShopCustomerBalance(
  customerId: string
): Promise<number> {
  const client = requireSupabase();
  const [{ data: custRow, error: custErr }, txns] = await Promise.all([
    client.from("shop_customers").select("*").eq("id", customerId).maybeSingle(),
    fetchShopCustomerTransactions(customerId),
  ]);
  if (custErr) {
    throw new Error(describeSupabaseError(custErr, "Failed to load customer"));
  }
  if (!custRow) return 0;

  const itemsArr = Array.isArray(custRow.items)
    ? (custRow.items as Array<{ price?: number; qty?: number; createdAt?: number }>)
    : [];
  const baseCreatedAt = Number(custRow.created_at ?? Date.now());
  const itemEntries = itemsArr.map((item, idx) => ({
    amount: Number(item.price ?? 0) * Number(item.qty ?? 1),
    type: "gave" as const,
    createdAt: Number(item.createdAt ?? baseCreatedAt + idx),
  }));

  const combined = [...itemEntries, ...txns].sort(
    (a, b) => a.createdAt - b.createdAt
  );
  let due = 0;
  for (const entry of combined) {
    if (entry.type === "gave") due += entry.amount;
    else if (entry.type === "got") due -= entry.amount;
  }
  if (Number.isNaN(due)) due = 0;

  await updateShopCustomerFields(customerId, { totalAmount: due });
  return due;
}

// ============================================================================
// Products & Product Categories
// ============================================================================

export type ShopProductRowInput = {
  id?: string;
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
  active?: boolean;
  trackStock?: boolean;
  createdAt?: number;
};

function toShopProductDbRow(p: ShopProductRowInput, idOverride?: string) {
  return {
    id: idOverride ?? p.id ?? p.name,
    name: p.name,
    origin: p.origin ?? null,
    barcode: p.barcode ?? null,
    qr_code: p.qrCode ?? null,
    category: p.category ?? null,
    brand: p.brand ?? null,
    unit: p.unit ?? null,
    hsn: p.hsn ?? null,
    mrp: Number(p.mrp ?? 0),
    cost: p.cost ?? null,
    sale: p.sale ?? null,
    tax: p.tax ?? null,
    profit_margin: p.profitMargin ?? null,
    discount: p.discount ?? null,
    stock: p.stock ?? null,
    reorder_level: p.reorderLevel ?? null,
    stock_location: p.stockLocation ?? null,
    description: p.description ?? null,
    supplier: p.supplier ?? null,
    rack: p.rack ?? null,
    warranty: p.warranty ?? null,
    active: p.active ?? true,
    track_stock: p.trackStock ?? true,
    created_at: Number(p.createdAt ?? Date.now()),
    updated_at: new Date().toISOString(),
  };
}

export async function getShopProductById(
  id: string
): Promise<Record<string, unknown> | null> {
  const client = requireSupabase();
  const { data, error } = await client
    .from("shop_products")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) {
    throw new Error(describeSupabaseError(error, "Failed to check product"));
  }
  return (data as Record<string, unknown> | null) ?? null;
}

export async function upsertShopProduct(
  product: ShopProductRowInput,
  idOverride?: string
): Promise<void> {
  const client = requireSupabase();
  const { error } = await client
    .from("shop_products")
    .upsert(toShopProductDbRow(product, idOverride), { onConflict: "id" });
  if (error) {
    throw new Error(describeSupabaseError(error, "Failed to save product"));
  }
}

export async function upsertShopProductsBatch(
  products: ShopProductRowInput[]
): Promise<void> {
  if (products.length === 0) return;
  const client = requireSupabase();
  const rows = products.map((p) => toShopProductDbRow(p));
  const { error } = await client
    .from("shop_products")
    .upsert(rows, { onConflict: "id" });
  if (error) {
    throw new Error(describeSupabaseError(error, "Failed to import products"));
  }
}

export async function deleteShopProduct(id: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.from("shop_products").delete().eq("id", id);
  if (error) {
    throw new Error(describeSupabaseError(error, "Failed to delete product"));
  }
}

export async function insertShopProductCategory(name: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.from("shop_product_categories").upsert(
    {
      id: generateShopId("cat"),
      name,
      created_at: Date.now(),
    },
    { onConflict: "id" }
  );
  if (error) {
    throw new Error(describeSupabaseError(error, "Failed to save category"));
  }
}

// ============================================================================
// Sales
// ============================================================================

export type ShopSaleRowInput = {
  id?: string;
  productName: string;
  mrp: number;
  salePrice?: number;
  quantity?: number;
  sale: number;
  date: string;
  createdAt?: number;
  note?: string;
  paymentMethod?: string;
  invoiceNo?: string;
  customerId?: string;
  customerName?: string;
  saleType?: "cash" | "credit" | string;
  source?: string;
  orderId?: string;
};

export async function insertShopSales(sales: ShopSaleRowInput[]): Promise<void> {
  if (sales.length === 0) return;
  const client = requireSupabase();
  const rows = sales.map((s) => ({
    id: s.id ?? generateShopId("sale"),
    product_name: s.productName,
    mrp: Number(s.mrp ?? 0),
    sale_price: s.salePrice ?? null,
    quantity: Number(s.quantity ?? 1),
    sale: Number(s.sale ?? 0),
    date: s.date,
    created_at: Number(s.createdAt ?? Date.now()),
    note: s.note ?? null,
    payment_method: s.paymentMethod ?? null,
    invoice_no: s.invoiceNo ?? null,
    customer_id: s.customerId ?? null,
    customer_name: s.customerName ?? null,
    sale_type: s.saleType ?? null,
    source: s.source ?? null,
    order_id: s.orderId ?? null,
  }));
  const { error } = await client
    .from("shop_sales")
    .upsert(rows, { onConflict: "id" });
  if (error) {
    throw new Error(describeSupabaseError(error, "Failed to save sale"));
  }
}

export async function updateShopSale(
  id: string,
  fields: {
    productName?: string;
    mrp?: number;
    salePrice?: number;
    quantity?: number;
    sale?: number;
  }
): Promise<void> {
  const client = requireSupabase();
  const row: Record<string, unknown> = {};
  if (fields.productName !== undefined) row.product_name = fields.productName;
  if (fields.mrp !== undefined) row.mrp = fields.mrp;
  if (fields.salePrice !== undefined) row.sale_price = fields.salePrice;
  if (fields.quantity !== undefined) row.quantity = fields.quantity;
  if (fields.sale !== undefined) row.sale = fields.sale;
  const { error } = await client.from("shop_sales").update(row).eq("id", id);
  if (error) {
    throw new Error(describeSupabaseError(error, "Failed to update sale"));
  }
}

export async function deleteShopSale(id: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.from("shop_sales").delete().eq("id", id);
  if (error) {
    throw new Error(describeSupabaseError(error, "Failed to delete sale"));
  }
}

export async function deleteShopSalesByIds(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const client = requireSupabase();
  const { error } = await client.from("shop_sales").delete().in("id", ids);
  if (error) {
    throw new Error(describeSupabaseError(error, "Failed to delete sales"));
  }
}

// ============================================================================
// Suppliers, Supplier Transactions & Supplier Products
// ============================================================================

export async function createShopSupplier(input: {
  id?: string;
  name: string;
  phone: string;
  address: string;
  collectionType?: string;
  totalAmount?: number;
  createdAt?: number;
}): Promise<string> {
  const client = requireSupabase();
  const id = input.id ?? generateShopId("sup");
  const { error } = await client.from("shop_suppliers").upsert(
    {
      id,
      name: input.name,
      phone: input.phone ?? "",
      address: input.address ?? "",
      collection_type: input.collectionType ?? "General",
      total_amount: Number(input.totalAmount ?? 0),
      created_at: Number(input.createdAt ?? Date.now()),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" }
  );
  if (error) {
    throw new Error(describeSupabaseError(error, "Failed to add supplier"));
  }
  return id;
}

export async function updateShopSupplierTotal(
  id: string,
  totalAmount: number
): Promise<void> {
  const client = requireSupabase();
  const { error } = await client
    .from("shop_suppliers")
    .update({
      total_amount: totalAmount,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) {
    throw new Error(describeSupabaseError(error, "Failed to update supplier"));
  }
}

export async function insertShopSupplierTransaction(input: {
  id?: string;
  supplierId: string;
  itemName: string;
  amount: number;
  date: string;
  type: "purchase" | "payment";
  createdAt?: number;
}): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.from("shop_supplier_transactions").upsert(
    {
      id: input.id ?? generateShopId("stxn"),
      supplier_id: input.supplierId,
      item_name: input.itemName,
      amount: Number(input.amount ?? 0),
      date: input.date,
      type: input.type,
      created_at: Number(input.createdAt ?? Date.now()),
    },
    { onConflict: "id" }
  );
  if (error) {
    throw new Error(
      describeSupabaseError(error, "Failed to save supplier transaction")
    );
  }
}

export async function updateShopSupplierTransaction(
  id: string,
  fields: { itemName?: string; amount?: number }
): Promise<void> {
  const client = requireSupabase();
  const row: Record<string, unknown> = {};
  if (fields.itemName !== undefined) row.item_name = fields.itemName;
  if (fields.amount !== undefined) row.amount = fields.amount;
  const { error } = await client
    .from("shop_supplier_transactions")
    .update(row)
    .eq("id", id);
  if (error) {
    throw new Error(
      describeSupabaseError(error, "Failed to update supplier transaction")
    );
  }
}

export async function deleteShopSupplierTransaction(id: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client
    .from("shop_supplier_transactions")
    .delete()
    .eq("id", id);
  if (error) {
    throw new Error(
      describeSupabaseError(error, "Failed to delete supplier transaction")
    );
  }
}

export async function insertShopSupplierProduct(input: {
  id?: string;
  supplierId: string;
  name: string;
  purchase: number;
  barcode?: string;
  mrp: number;
  sale: number;
  size?: string;
  quantity: number;
  createdAt?: number;
}): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.from("shop_supplier_products").upsert(
    {
      id: input.id ?? generateShopId("sprod"),
      supplier_id: input.supplierId,
      name: input.name,
      purchase: Number(input.purchase ?? 0),
      barcode: input.barcode ?? "",
      mrp: Number(input.mrp ?? 0),
      sale: Number(input.sale ?? 0),
      size: input.size ?? "",
      quantity: Number(input.quantity ?? 0),
      created_at: Number(input.createdAt ?? Date.now()),
    },
    { onConflict: "id" }
  );
  if (error) {
    throw new Error(
      describeSupabaseError(error, "Failed to save supplier product")
    );
  }
}

// ============================================================================
// Cashbook & Reminders
// ============================================================================

export type ShopCashbookInput = {
  id?: string;
  amount: number;
  category: string;
  mode: string;
  remark: string;
  date: string;
  type: "in" | "out";
  billId?: string;
  source?: string;
  orderId?: string;
  createdAt?: number;
};

export async function insertShopCashbookEntries(
  entries: ShopCashbookInput[]
): Promise<void> {
  if (entries.length === 0) return;
  const client = requireSupabase();
  const rows = entries.map((e) => ({
    id: e.id ?? generateShopId("cash"),
    amount: Number(e.amount ?? 0),
    category: e.category ?? "",
    mode: e.mode ?? "cash",
    remark: e.remark ?? "",
    date: e.date,
    type: e.type,
    bill_id: e.billId ?? null,
    source: e.source ?? null,
    order_id: e.orderId ?? null,
    created_at: Number(e.createdAt ?? Date.now()),
  }));
  const { error } = await client
    .from("shop_cashbook")
    .upsert(rows, { onConflict: "id" });
  if (error) {
    throw new Error(
      describeSupabaseError(error, "Failed to save cashbook entry")
    );
  }
}

export async function deleteShopCashbookEntry(id: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.from("shop_cashbook").delete().eq("id", id);
  if (error) {
    throw new Error(
      describeSupabaseError(error, "Failed to delete cashbook entry")
    );
  }
}

export async function insertShopReminder(input: {
  id?: string;
  customerId: string;
  customerName: string;
  phone: string;
  dueAmount: number;
  reminderDate: string;
  status: string;
  createdAt?: number;
}): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.from("shop_reminders").upsert(
    {
      id: input.id ?? generateShopId("rem"),
      customer_id: input.customerId,
      customer_name: input.customerName,
      phone: input.phone ?? "",
      due_amount: Number(input.dueAmount ?? 0),
      reminder_date: input.reminderDate,
      status: input.status,
      created_at: Number(input.createdAt ?? Date.now()),
    },
    { onConflict: "id" }
  );
  if (error) {
    throw new Error(describeSupabaseError(error, "Failed to save reminder"));
  }
}

// ============================================================================
// Pending Bills & Completed Bills (Idempotency)
// ============================================================================

export async function fetchShopPendingBillRows(): Promise<
  Record<string, unknown>[]
> {
  return fetchAllTableRows<Record<string, unknown>>("shop_pending_bills");
}

export async function fetchShopCompletedBillRows(): Promise<
  Record<string, unknown>[]
> {
  return fetchAllTableRows<Record<string, unknown>>("shop_completed_bills");
}

export async function claimShopCompletedBill(id: string): Promise<boolean> {
  const client = requireSupabase();
  const { error } = await client.from("shop_completed_bills").insert({
    id,
    status: "PROCESSING",
    started_at: Date.now(),
  });
  if (!error) return true;
  if (error.code === "23505") return false;
  throw new Error(
    describeSupabaseError(error, "Failed to claim bill completion lock")
  );
}

export async function markShopCompletedBill(
  id: string,
  invoiceNo?: string | null
): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.from("shop_completed_bills").upsert(
    {
      id,
      status: "COMPLETED",
      completed_at: Date.now(),
      invoice_no: invoiceNo ?? null,
    },
    { onConflict: "id" }
  );
  if (error) {
    throw new Error(
      describeSupabaseError(error, "Failed to mark bill completed")
    );
  }
}

export async function removeShopCompletedBill(id: string): Promise<void> {
  const client = requireSupabase();
  await client.from("shop_completed_bills").delete().eq("id", id);
}

export async function hasShopCompletedBillMarker(id: string): Promise<boolean> {
  const client = requireSupabase();
  const { data, error } = await client
    .from("shop_completed_bills")
    .select("id")
    .eq("id", id)
    .maybeSingle();
  if (error) return false;
  return Boolean(data);
}

export async function upsertShopPendingBillRow(
  row: Record<string, unknown>
): Promise<void> {
  const client = requireSupabase();
  const { error } = await client
    .from("shop_pending_bills")
    .upsert(row, { onConflict: "id" });
  if (error) {
    throw new Error(
      describeSupabaseError(error, "Failed to save pending bill")
    );
  }
}

export async function completeShopPendingBillRow(id: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client
    .from("shop_pending_bills")
    .update({
      status: "COMPLETED",
      completed_at: Date.now(),
    })
    .eq("id", id);
  if (error) {
    throw new Error(
      describeSupabaseError(error, "Failed to complete pending bill")
    );
  }
}

export async function deleteShopPendingBillRow(id: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client
    .from("shop_pending_bills")
    .delete()
    .eq("id", id);
  if (error) {
    throw new Error(
      describeSupabaseError(error, "Failed to delete pending bill")
    );
  }
}

// ============================================================================
// Settings & Health
// ============================================================================

export async function upsertShopSettingsRow(payload: {
  shop: Record<string, unknown>;
  billing: Record<string, unknown>;
  reminders: Record<string, unknown>;
  updatedAt: number;
}): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.from("shop_settings").upsert(
    {
      id: "default",
      shop: payload.shop,
      billing: payload.billing,
      reminders: payload.reminders,
      updated_at: payload.updatedAt,
    },
    { onConflict: "id" }
  );
  if (error) {
    throw new Error(describeSupabaseError(error, "Failed to save settings"));
  }
}

export async function checkShopDatabaseConnected(): Promise<boolean> {
  if (!supabase || !isSupabaseConfigured) return false;
  try {
    const { error } = await supabase
      .from("shop_settings")
      .select("id")
      .limit(1);
    return !error;
  } catch {
    return false;
  }
}

export async function fetchShopDatabaseCounts(): Promise<{
  customers: number;
  products: number;
  sales: number;
  suppliers: number;
  cashbook: number;
  reminders: number;
}> {
  const client = requireSupabase();
  const countOf = async (table: string) => {
    const { count, error } = await client
      .from(table)
      .select("*", { count: "exact", head: true });
    if (error) throw new Error(describeSupabaseError(error));
    return count ?? 0;
  };
  const [customers, products, sales, suppliers, cashbook, reminders] =
    await Promise.all([
      countOf("shop_customers"),
      countOf("shop_products"),
      countOf("shop_sales"),
      countOf("shop_suppliers"),
      countOf("shop_cashbook"),
      countOf("shop_reminders"),
    ]);
  return { customers, products, sales, suppliers, cashbook, reminders };
}

export async function exportAllShopData(): Promise<Record<string, unknown>> {
  const [customers, products, productCategories, sales, suppliers, cashbook, reminders, settings] =
    await Promise.all([
      fetchCustomersRawMap(),
      fetchProductsRawMap(),
      fetchProductCategoriesRawMap(),
      fetchSalesRawMap(),
      fetchSuppliersRawMap(),
      fetchCashbookRawMap(),
      fetchRemindersRawMap(),
      fetchSettingsRaw(),
    ]);
  return {
    customers: customers ?? {},
    products: products ?? {},
    productCategories: productCategories ?? {},
    sales: sales ?? {},
    suppliers: suppliers ?? {},
    cashbook: cashbook ?? {},
    reminders: reminders ?? {},
    settings: settings ?? {},
  };
}
