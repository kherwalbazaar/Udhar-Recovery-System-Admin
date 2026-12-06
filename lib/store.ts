import { supabase } from "./supabase";
import {
  claimShopCompletedBill,
  ensureShopCustomerExists,
  fetchSuppliersRawMap,
  generateShopId,
  insertShopCashbookEntries,
  insertShopCustomerTransactions,
  insertShopSales,
  markShopCompletedBill,
  removeShopCompletedBill,
  updateShopCustomerFields,
  upsertShopCustomer,
} from "./supabase-db";
import {
  getWithCache,
  CACHE_KEYS,
  readCache,
  triggerActionRefresh,
  triggerBackgroundRefresh,
  writeCache,
} from "./cache";

export const RUNNING_CUSTOMER_ID = "running-customer";
export const RUNNING_CUSTOMER_NAME = "Running Customer";

export type Product = {
  name: string;
  barcode?: string;
  purchase?: number;
  mrp: number;
  sale: number;
  size?: string;
  inCatalog?: boolean;
  createdAt?: number;
};

export type CustomerSummary = {
  id: string;
  name: string;
  phone: string;
  address?: string;
  totalAmount: number;
};

function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export async function fetchProducts(): Promise<Product[]> {
  const [snap, salesSnap, suppliersRaw] = await Promise.all([
    getWithCache(CACHE_KEYS.PRODUCTS),
    getWithCache(CACHE_KEYS.SALES),
    fetchSuppliersRawMap(),
  ]);
  type RawProduct = {
    name?: string;
    origin?: "catalog" | "sales";
    barcode?: string;
    cost?: number | string;
    mrp?: number;
    sale?: number;
    unit?: string;
    createdAt?: number;
  };
  const raw = snap.val() as Record<string, RawProduct> | null;

  const byName = new Map<string, Product>();
  const salesOriginProducts: RawProduct[] = [];
  const addRootProduct = (p: RawProduct, inCatalog: boolean) => {
    const name = String(p.name ?? "").trim();
    const normalizedName = name.toLocaleLowerCase();
    if (!name || byName.has(normalizedName)) return;
    const mrp = Number(p.mrp ?? 0);
    const sale = Number(p.sale ?? 0);
    byName.set(normalizedName, {
      name,
      barcode: p.barcode ? String(p.barcode) : undefined,
      purchase: p.cost != null ? Number(p.cost) : undefined,
      mrp,
      sale: sale > 0 ? sale : mrp,
      size: p.unit ? String(p.unit) : undefined,
      inCatalog,
      createdAt: Number(p.createdAt ?? 0),
    });
  };
  if (raw) {
    for (const p of Object.values(raw)) {
      if (p.origin === "sales") salesOriginProducts.push(p);
      else addRootProduct(p, true);
    }
  }

  for (const supplier of Object.values(suppliersRaw ?? {})) {
    const supProducts = (supplier.products ?? {}) as Record<
      string,
      {
        name?: string;
        barcode?: string;
        purchase?: number | string;
        mrp?: number | string;
        sale?: number | string;
        size?: string;
        createdAt?: number | string;
      }
    >;
    for (const supplierProduct of Object.values(supProducts)) {
      const name = String(supplierProduct.name ?? "").trim();
      const normalizedName = name.toLocaleLowerCase();
      if (!name || byName.has(normalizedName)) continue;

      const mrp = Number(supplierProduct.mrp ?? 0);
      const sale = Number(supplierProduct.sale ?? 0);
      byName.set(normalizedName, {
        name,
        barcode: supplierProduct.barcode
          ? String(supplierProduct.barcode)
          : undefined,
        purchase:
          supplierProduct.purchase != null
            ? Number(supplierProduct.purchase)
            : undefined,
        mrp,
        sale: sale > 0 ? sale : mrp,
        size: supplierProduct.size ? String(supplierProduct.size) : undefined,
        inCatalog: false,
        createdAt: Number(supplierProduct.createdAt ?? 0),
      });
    }
  }

  for (const p of salesOriginProducts) addRootProduct(p, false);

  const salesRaw = salesSnap.val() as
    | Record<
        string,
        {
          productName?: string;
          mrp?: number;
          sale?: number;
          salePrice?: number;
          createdAt?: number;
        }
      >
    | null;
  if (salesRaw) {
    for (const r of Object.values(salesRaw)) {
      const name = String(r.productName ?? "").trim();
      if (!name) continue;
      const normalizedName = name.toLocaleLowerCase();
      const existing = byName.get(normalizedName);
      if (existing) {
        if (!existing.createdAt) {
          existing.createdAt = Number(r.createdAt ?? 0);
        }
        continue;
      }
      const mrp = Number(r.mrp ?? 0);
      const salePrice = Number(r.salePrice ?? r.sale ?? 0);
      byName.set(normalizedName, {
        name,
        mrp,
        sale: salePrice > 0 ? salePrice : mrp,
        inCatalog: false,
        createdAt: Number(r.createdAt ?? 0),
      });
    }
  }

  return Array.from(byName.values())
    .filter((p) => p.name)
    .sort(
      (a, b) =>
        (b.createdAt ?? 0) - (a.createdAt ?? 0) ||
        a.name.localeCompare(b.name)
    );
}

export async function fetchCustomers(): Promise<CustomerSummary[]> {
  const snap = await getWithCache(CACHE_KEYS.CUSTOMERS);
  const raw = snap.val() as
    | Record<
        string,
        {
          name?: string;
          phone?: string;
          address?: string;
          totalAmount?: number;
        }
      >
    | null;
  if (!raw) return [];

  return Object.entries(raw).map(([id, c]) => ({
    id,
    name: String(c.name ?? ""),
    phone: String(c.phone ?? ""),
    address: c.address ? String(c.address) : undefined,
    totalAmount: Number(c.totalAmount ?? 0),
  }));
}

export async function createCustomer(input: {
  name: string;
  phone: string;
  address: string;
}): Promise<CustomerSummary> {
  const name = input.name.trim();
  const phone = input.phone.trim();
  const address = input.address.trim();
  if (!name || !phone) {
    throw new Error("Name and mobile number are required.");
  }

  const id = generateShopId("cust");
  const customer: CustomerSummary = {
    id,
    name,
    phone,
    address,
    totalAmount: 0,
  };

  await upsertShopCustomer({
    ...customer,
    createdAt: Date.now(),
  });

  const cached = readCache<unknown>(CACHE_KEYS.CUSTOMERS);
  if (Array.isArray(cached)) {
    const customerMap = Object.fromEntries(
      cached
        .filter(
          (item): item is CustomerSummary =>
            Boolean(item) &&
            typeof item === "object" &&
            typeof (item as CustomerSummary).id === "string"
        )
        .map((item) => [item.id, item])
    );
    customerMap[customer.id] = customer;
    writeCache(CACHE_KEYS.CUSTOMERS, customerMap);
  } else if (cached && typeof cached === "object") {
    const customerMap = { ...(cached as Record<string, unknown>) };
    customerMap[customer.id] = customer;
    writeCache(CACHE_KEYS.CUSTOMERS, customerMap);
  }
  triggerBackgroundRefresh();
  return customer;
}

export async function submitSale(params: {
  items: { name: string; mrp: number; sale: number; qty: number }[];
  saleType: "cash" | "credit";
  customer?: CustomerSummary | null;
  received?: number;
  note?: string;
  paymentMethod?: string;
  invoiceNo?: string;
  idempotencyKey?: string;
}): Promise<void> {
  const { items, saleType, customer, received, note, paymentMethod, invoiceNo, idempotencyKey } =
    params;
  if (items.length === 0) return;

  if (idempotencyKey) {
    const claimed = await claimShopCompletedBill(idempotencyKey);
    if (!claimed) {
      throw new Error("This bill is already being completed or has already been recorded.");
    }
  }

  const date = toDateKey(new Date());
  const createdAt = Date.now();

  try {
    const saleRows = items.map((item, idx) => {
      const quantity = Math.max(1, item.qty || 1);
      return {
        id: idempotencyKey ? `${idempotencyKey}_${idx}` : generateShopId("sale"),
        productName: item.name,
        mrp: item.mrp,
        salePrice: item.sale,
        quantity,
        sale: item.sale * quantity,
        date,
        createdAt,
        note,
        paymentMethod,
        invoiceNo,
        customerId: customer?.id,
        customerName: customer?.name,
        saleType,
      };
    });

    await insertShopSales(saleRows);

    if (customer?.id === RUNNING_CUSTOMER_ID) {
      await ensureShopCustomerExists(RUNNING_CUSTOMER_ID, {
        name: RUNNING_CUSTOMER_NAME,
        phone: "",
        address: "",
      });
    }

    if (saleType === "credit" && customer) {
      await ensureShopCustomerExists(customer.id, {
        name: customer.name,
        phone: customer.phone ?? "",
        address: customer.address ?? "",
      });

      let creditTotal = 0;
      const txns: Array<{
        customerId: string;
        itemName: string;
        amount: number;
        date: string;
        type: "gave" | "got";
        createdAt: number;
      }> = [];

      for (const item of items) {
        const amount = item.sale * item.qty;
        creditTotal += amount;
        txns.push({
          customerId: customer.id,
          itemName: item.name,
          amount,
          date,
          type: "gave",
          createdAt,
        });
      }

      let balanceDelta = creditTotal;
      const receivedAmount = Number(received) || 0;
      if (receivedAmount > 0) {
        txns.push({
          customerId: customer.id,
          itemName: "Settle",
          amount: receivedAmount,
          date,
          type: "got",
          createdAt,
        });
        balanceDelta -= receivedAmount;
      }

      await insertShopCustomerTransactions(txns);

      if (customer.id !== RUNNING_CUSTOMER_ID) {
        await updateShopCustomerFields(customer.id, {
          totalAmount: (customer.totalAmount ?? 0) + balanceDelta,
        });
      }
    }

    const receivedAmount = Math.max(0, Number(received) || 0);
    if (receivedAmount > 0) {
      const normalizedPaymentMode = String(paymentMethod ?? "cash").toLowerCase();
      await insertShopCashbookEntries([
        {
          id: idempotencyKey ? `${idempotencyKey}_receipt` : generateShopId("cash"),
          amount: receivedAmount,
          category: "Sales",
          mode: normalizedPaymentMode === "card" ? "online" : normalizedPaymentMode,
          remark: invoiceNo ? `Sale ${invoiceNo}` : "Sale received",
          date,
          type: "in",
          createdAt,
          billId: idempotencyKey,
        },
      ]);
    }

    if (idempotencyKey) {
      await markShopCompletedBill(idempotencyKey, invoiceNo ?? null);
    }

    const billTotal = items.reduce(
      (sum, item) => sum + Number(item.sale || 0) * Math.max(1, item.qty || 1),
      0
    );
    if (supabase && billTotal > 0) {
      Promise.resolve(supabase.from("amount_value").insert({ amount: billTotal }))
        .catch(() => {});
    }
  } catch (error) {
    if (idempotencyKey) {
      await removeShopCompletedBill(idempotencyKey).catch(() => {});
    }
    throw error;
  }

  if (typeof window !== "undefined") triggerActionRefresh();
}
