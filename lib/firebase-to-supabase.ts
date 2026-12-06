import { supabase, describeSupabaseError, isSupabaseConfigured } from "./supabase";

const FIREBASE_RTDB_URL = "https://aia-store-40131-default-rtdb.firebaseio.com";

export type FirebaseMigrationReport = {
  customers: number;
  customerTransactions: number;
  products: number;
  productCategories: number;
  sales: number;
  suppliers: number;
  supplierTransactions: number;
  supplierProducts: number;
  cashbook: number;
  reminders: number;
  pendingBills: number;
  completedBills: number;
  settings: number;
};

async function upsertChunks(
  table: string,
  rows: Record<string, unknown>[],
  onConflict = "id",
  chunkSize = 200
) {
  if (!supabase || rows.length === 0) return;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const { error } = await supabase
      .from(table)
      .upsert(chunk, { onConflict });
    if (error) {
      throw new Error(describeSupabaseError(error, `Failed writing ${table}`));
    }
  }
}

export async function migrateFirebaseDataToSupabase(): Promise<FirebaseMigrationReport> {
  if (!supabase || !isSupabaseConfigured) {
    throw new Error("Supabase is not configured.");
  }

  const res = await fetch(`${FIREBASE_RTDB_URL}/.json`, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Could not fetch Firebase RTDB (HTTP ${res.status}).`);
  }
  const root = (await res.json()) as Record<string, unknown> | null;
  if (!root || typeof root !== "object") {
    throw new Error("Firebase RTDB returned no data.");
  }

  const customerRows: Record<string, unknown>[] = [];
  const customerTxnRows: Record<string, unknown>[] = [];
  const rawCustomers = (root.customers ?? {}) as Record<string, Record<string, unknown>>;
  for (const [id, c] of Object.entries(rawCustomers)) {
    if (!c || typeof c !== "object" || id === "_persist") continue;
    customerRows.push({
      id,
      name: String(c.name ?? "Unknown"),
      phone: String(c.phone ?? ""),
      address: c.address != null ? String(c.address) : "",
      collection_type: c.collectionType != null ? String(c.collectionType) : "",
      frequency: c.frequency ?? null,
      num_installments:
        c.numInstallments != null ? Number(c.numInstallments) : null,
      start_date: c.startDate != null ? String(c.startDate) : "",
      payment_method: c.paymentMethod != null ? String(c.paymentMethod) : "",
      penalty_option: c.penaltyOption != null ? String(c.penaltyOption) : "",
      total_amount: Number(c.totalAmount ?? 0),
      reminder_date: c.reminderDate ? String(c.reminderDate) : null,
      items: Array.isArray(c.items) ? c.items : [],
      created_at: Number(c.createdAt ?? 0),
      updated_at: new Date().toISOString(),
    });
    const txns = (c.transactions ?? {}) as Record<string, Record<string, unknown>>;
    for (const [tid, t] of Object.entries(txns)) {
      if (!t || typeof t !== "object") continue;
      customerTxnRows.push({
        id: tid,
        customer_id: id,
        item_name: String(t.itemName ?? ""),
        amount: Number(t.amount ?? 0),
        date: String(t.date ?? ""),
        type: t.type === "got" ? "got" : "gave",
        created_at: Number(t.createdAt ?? 0),
      });
    }
  }

  const productRows: Record<string, unknown>[] = [];
  const rawProducts = (root.products ?? {}) as Record<string, Record<string, unknown>>;
  for (const [id, p] of Object.entries(rawProducts)) {
    if (!p || typeof p !== "object" || id === "_persist") continue;
    productRows.push({
      id,
      name: String(p.name ?? id),
      origin: p.origin ? String(p.origin) : null,
      barcode: p.barcode ? String(p.barcode) : null,
      qr_code: p.qrCode ? String(p.qrCode) : null,
      category: p.category ? String(p.category) : null,
      brand: p.brand ? String(p.brand) : null,
      unit: p.unit ? String(p.unit) : null,
      hsn: p.hsn ? String(p.hsn) : null,
      mrp: Number(p.mrp ?? 0),
      cost: p.cost != null ? Number(p.cost) : null,
      sale: p.sale != null ? Number(p.sale) : null,
      tax: p.tax != null ? Number(p.tax) : null,
      profit_margin: p.profitMargin != null ? Number(p.profitMargin) : null,
      discount: p.discount != null ? Number(p.discount) : null,
      stock: p.stock != null ? Number(p.stock) : null,
      reorder_level: p.reorderLevel != null ? Number(p.reorderLevel) : null,
      stock_location: p.stockLocation ? String(p.stockLocation) : null,
      description: p.description ? String(p.description) : null,
      supplier: p.supplier ? String(p.supplier) : null,
      rack: p.rack ? String(p.rack) : null,
      warranty: p.warranty ? String(p.warranty) : null,
      active: p.active !== false,
      track_stock: p.trackStock !== false,
      created_at: Number(p.createdAt ?? 0),
      updated_at: new Date().toISOString(),
    });
  }

  const catRows: Record<string, unknown>[] = [];
  const rawCats = (root.productCategories ?? {}) as Record<string, unknown>;
  for (const [id, v] of Object.entries(rawCats)) {
    if (!v || id === "_persist") continue;
    const name =
      typeof v === "string"
        ? v
        : String((v as Record<string, unknown>).name ?? "");
    if (!name.trim()) continue;
    catRows.push({
      id,
      name: name.trim(),
      created_at: Number((v as Record<string, unknown>).createdAt ?? 0),
    });
  }

  const saleRows: Record<string, unknown>[] = [];
  const rawSales = (root.sales ?? {}) as Record<string, Record<string, unknown>>;
  for (const [id, s] of Object.entries(rawSales)) {
    if (!s || typeof s !== "object" || id === "_persist") continue;
    saleRows.push({
      id,
      product_name: String(s.productName ?? ""),
      mrp: Number(s.mrp ?? 0),
      sale_price: s.salePrice != null ? Number(s.salePrice) : null,
      quantity: Number(s.quantity ?? 1),
      sale: Number(s.sale ?? 0),
      date: String(s.date ?? ""),
      created_at: Number(s.createdAt ?? 0),
      note: s.note ? String(s.note) : null,
      payment_method: s.paymentMethod ? String(s.paymentMethod) : null,
      invoice_no: s.invoiceNo ? String(s.invoiceNo) : null,
      customer_id: s.customerId ? String(s.customerId) : null,
      customer_name: s.customerName ? String(s.customerName) : null,
      sale_type: s.saleType ? String(s.saleType) : null,
      source: s.source ? String(s.source) : null,
      order_id: s.orderId ? String(s.orderId) : null,
    });
  }

  const supplierRows: Record<string, unknown>[] = [];
  const supplierTxnRows: Record<string, unknown>[] = [];
  const supplierProdRows: Record<string, unknown>[] = [];
  const rawSuppliers = (root.suppliers ?? {}) as Record<string, Record<string, unknown>>;
  for (const [id, s] of Object.entries(rawSuppliers)) {
    if (!s || typeof s !== "object" || id === "_persist") continue;
    supplierRows.push({
      id,
      name: String(s.name ?? "Unknown"),
      phone: String(s.phone ?? ""),
      address: String(s.address ?? ""),
      collection_type: String(s.collectionType ?? "General"),
      total_amount: Number(s.totalAmount ?? 0),
      created_at: Number(s.createdAt ?? 0),
      updated_at: new Date().toISOString(),
    });
    const txns = (s.transactions ?? {}) as Record<string, Record<string, unknown>>;
    for (const [tid, t] of Object.entries(txns)) {
      if (!t || typeof t !== "object") continue;
      const isPayment = t.type === "payment" || t.type === "got";
      supplierTxnRows.push({
        id: tid,
        supplier_id: id,
        item_name: String(t.itemName ?? ""),
        amount: Number(t.amount ?? 0),
        date: String(t.date ?? ""),
        type: isPayment ? "payment" : "purchase",
        created_at: Number(t.createdAt ?? 0),
      });
    }
    const prods = (s.products ?? {}) as Record<string, Record<string, unknown>>;
    for (const [pid, p] of Object.entries(prods)) {
      if (!p || typeof p !== "object") continue;
      supplierProdRows.push({
        id: pid,
        supplier_id: id,
        name: String(p.name ?? ""),
        purchase: Number(p.purchase ?? 0),
        barcode: String(p.barcode ?? ""),
        mrp: Number(p.mrp ?? 0),
        sale: Number(p.sale ?? 0),
        size: String(p.size ?? ""),
        quantity: Number(p.quantity ?? 0),
        created_at: Number(p.createdAt ?? 0),
      });
    }
  }

  const cashbookRows: Record<string, unknown>[] = [];
  const rawCash = (root.cashbook ?? {}) as Record<string, Record<string, unknown>>;
  for (const [id, c] of Object.entries(rawCash)) {
    if (!c || typeof c !== "object" || id === "_persist") continue;
    cashbookRows.push({
      id,
      amount: Number(c.amount ?? 0),
      category: String(c.category ?? ""),
      mode: String(c.mode ?? "cash"),
      remark: String(c.remark ?? ""),
      date: String(c.date ?? ""),
      type: c.type === "out" ? "out" : "in",
      bill_id: c.billId ? String(c.billId) : null,
      source: c.source ? String(c.source) : null,
      order_id: c.orderId ? String(c.orderId) : null,
      created_at: Number(c.createdAt ?? 0),
    });
  }

  const reminderRows: Record<string, unknown>[] = [];
  const rawReminders = (root.reminders ?? {}) as Record<string, Record<string, unknown>>;
  for (const [id, r] of Object.entries(rawReminders)) {
    if (!r || typeof r !== "object" || id === "_persist") continue;
    reminderRows.push({
      id,
      customer_id: String(r.customerId ?? ""),
      customer_name: String(r.customerName ?? ""),
      phone: String(r.phone ?? ""),
      due_amount: Number(r.dueAmount ?? 0),
      reminder_date: String(r.reminderDate ?? ""),
      status: String(r.status ?? "pending"),
      created_at: Number(r.createdAt ?? 0),
    });
  }

  const pendingBillRows: Record<string, unknown>[] = [];
  const rawPending = (root.pendingBills ?? {}) as Record<string, Record<string, unknown>>;
  for (const [id, b] of Object.entries(rawPending)) {
    if (!b || typeof b !== "object" || id === "_persist") continue;
    pendingBillRows.push({
      id,
      name: String(b.name ?? ""),
      mobile: String(b.mobile ?? ""),
      address: String(b.address ?? ""),
      is_saved: Boolean(b.isSaved),
      items: Array.isArray(b.items)
        ? b.items
        : b.items && typeof b.items === "object"
          ? Object.values(b.items)
          : [],
      title: String(b.title ?? "Bill 1"),
      customer: b.customer ?? null,
      invoice_no: b.invoiceNo ? String(b.invoiceNo) : null,
      payment_mode: String(b.paymentMode ?? "Cash"),
      cgst_amount: Number(b.cgstAmount ?? 0),
      received: Number(b.received ?? 0),
      received_touched: Boolean(b.receivedTouched),
      updated_at: Number(b.updatedAt ?? 0),
      status: String(b.status ?? "PENDING"),
      completed_at: b.completedAt != null ? Number(b.completedAt) : null,
    });
  }

  const completedBillRows: Record<string, unknown>[] = [];
  const rawCompleted = (root.completedBills ?? {}) as Record<string, Record<string, unknown>>;
  for (const [id, b] of Object.entries(rawCompleted)) {
    if (!b || typeof b !== "object" || id === "_persist") continue;
    completedBillRows.push({
      id,
      status: String(b.status ?? "COMPLETED"),
      invoice_no: b.invoiceNo ? String(b.invoiceNo) : null,
      started_at: b.startedAt != null ? Number(b.startedAt) : null,
      completed_at: b.completedAt != null ? Number(b.completedAt) : null,
    });
  }

  const settingsRaw = root.settings as Record<string, unknown> | undefined;
  let settingsMigrated = 0;

  await upsertChunks("shop_customers", customerRows);
  await upsertChunks("shop_customer_transactions", customerTxnRows);
  await upsertChunks("shop_products", productRows);
  await upsertChunks("shop_product_categories", catRows);
  await upsertChunks("shop_sales", saleRows);
  await upsertChunks("shop_suppliers", supplierRows);
  await upsertChunks("shop_supplier_transactions", supplierTxnRows);
  await upsertChunks("shop_supplier_products", supplierProdRows);
  await upsertChunks("shop_cashbook", cashbookRows);
  await upsertChunks("shop_reminders", reminderRows);
  await upsertChunks("shop_pending_bills", pendingBillRows);
  await upsertChunks("shop_completed_bills", completedBillRows);

  if (settingsRaw && typeof settingsRaw === "object") {
    await upsertChunks("shop_settings", [
      {
        id: "default",
        shop: settingsRaw.shop ?? {},
        billing: settingsRaw.billing ?? {},
        reminders: settingsRaw.reminders ?? {},
        updated_at:
          settingsRaw.updatedAt != null ? Number(settingsRaw.updatedAt) : Date.now(),
      },
    ]);
    settingsMigrated = 1;
  }

  return {
    customers: customerRows.length,
    customerTransactions: customerTxnRows.length,
    products: productRows.length,
    productCategories: catRows.length,
    sales: saleRows.length,
    suppliers: supplierRows.length,
    supplierTransactions: supplierTxnRows.length,
    supplierProducts: supplierProdRows.length,
    cashbook: cashbookRows.length,
    reminders: reminderRows.length,
    pendingBills: pendingBillRows.length,
    completedBills: completedBillRows.length,
    settings: settingsMigrated,
  };
}
