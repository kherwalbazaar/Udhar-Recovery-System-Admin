import type { CustomerSummary } from "./store";
import {
  completeShopPendingBillRow,
  deleteShopPendingBillRow,
  fetchShopCompletedBillRows,
  fetchShopPendingBillRows,
  upsertShopPendingBillRow,
} from "./supabase-db";

export type PendingBillItem = {
  name: string;
  chipBg: string;
  purchase: number;
  barcode: string;
  mrp: number;
  sale: number;
  size: string;
  qty: number;
};

export type PendingBillStatus = "PENDING" | "COMPLETED";

export type PendingBill = {
  id: string;
  name: string;
  mobile: string;
  address: string;
  isSaved: boolean;
  items: PendingBillItem[];
  title?: string;
  customer: CustomerSummary | null;
  invoiceNo: string | null;
  paymentMode: string;
  cgstAmount: number;
  received: number;
  receivedTouched: boolean;
  updatedAt: number;
  status: PendingBillStatus;
  completedAt?: number;
};

export const PENDING_BILL_MAX_AGE_MS = 20 * 60 * 1000; // 20 minutes

export function isPendingBillExpired(bill: { updatedAt?: number }): boolean {
  if (!bill?.updatedAt) return true;
  return Date.now() - bill.updatedAt > PENDING_BILL_MAX_AGE_MS;
}

const localKey = (id: string) => `udhar_pending_bill_v1_${id}`;

function toItems(raw: unknown): PendingBillItem[] {
  if (Array.isArray(raw)) return raw.filter(Boolean) as PendingBillItem[];
  if (raw && typeof raw === "object") return Object.values(raw).filter(Boolean) as PendingBillItem[];
  return [];
}

export function normalizePendingBill(raw: Partial<PendingBill> & { id: string }): PendingBill {
  const customer = raw.customer || null;
  const isSaved = Boolean(
    raw.isSaved ??
      (customer && customer.name && customer.name.trim().toLowerCase() !== "kherwal bazaar")
  );
  const name = raw.name || (isSaved ? customer?.name || "" : "");
  const mobile = raw.mobile || (isSaved ? customer?.phone || "" : "");
  const address = raw.address || (isSaved ? customer?.address || "" : "");
  return {
    id: raw.id,
    name,
    mobile,
    address,
    isSaved,
    items: toItems(raw.items),
    title: raw.title || (isSaved && name ? name : "Bill 1"),
    customer,
    invoiceNo: raw.invoiceNo || null,
    paymentMode: raw.paymentMode || "Cash",
    cgstAmount: raw.cgstAmount || 0,
    received: raw.received || 0,
    receivedTouched: Boolean(raw.receivedTouched),
    updatedAt: raw.updatedAt || Date.now(),
    status: raw.status || "PENDING",
    completedAt: raw.completedAt,
  };
}

export function fetchLocalPendingBills(): PendingBill[] {
  if (typeof window === "undefined") return [];
  const bills: PendingBill[] = [];
  for (let index = 0; index < window.localStorage.length; index += 1) {
    const key = window.localStorage.key(index);
    if (!key?.startsWith("udhar_pending_bill_v1_")) continue;
    try {
      const bill = JSON.parse(window.localStorage.getItem(key) ?? "null") as (Partial<PendingBill> & { id: string }) | null;
      if (bill?.id) {
        if (isPendingBillExpired(bill)) {
          window.localStorage.removeItem(key);
        } else if (bill.status !== "COMPLETED") {
          bills.push(normalizePendingBill(bill));
        }
      }
    } catch {
      // Ignore a damaged local recovery copy; Supabase remains authoritative.
    }
  }
  return bills;
}

export function saveLocalPendingBill(bill: PendingBill): void {
  if (typeof window === "undefined") return;
  try { window.localStorage.setItem(localKey(bill.id), JSON.stringify(bill)); } catch { /* best effort recovery copy */ }
}

export function deleteLocalPendingBill(id: string): void {
  if (typeof window === "undefined") return;
  try { window.localStorage.removeItem(localKey(id)); } catch { /* best effort cleanup */ }
}

export function markLocalPendingBillCompleted(id: string): void {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(localKey(id));
    if (!raw) return;
    const bill = JSON.parse(raw) as PendingBill;
    window.localStorage.setItem(
      localKey(id),
      JSON.stringify({ ...bill, status: "COMPLETED", completedAt: Date.now() })
    );
  } catch {
    // Nothing to recover; the completedBills marker still hides it in the UI.
  }
}

export type PendingBillSnapshot = {
  bills: PendingBill[];
  completedIds: string[];
};

export async function fetchPendingBillSnapshot(): Promise<PendingBillSnapshot> {
  const [pendingRows, completedRows] = await Promise.all([
    fetchShopPendingBillRows(),
    fetchShopCompletedBillRows(),
  ]);

  const completedMap = new Set(
    completedRows
      .filter((r) => r.status === "COMPLETED")
      .map((r) => String(r.id ?? ""))
      .filter(Boolean)
  );
  const completedIds = Array.from(completedMap);

  const bills: PendingBill[] = [];
  for (const row of pendingRows) {
    const id = String(row.id ?? "");
    if (!id || completedMap.has(id)) continue;
    const mapped: Partial<PendingBill> & { id: string } = {
      id,
      name: String(row.name ?? ""),
      mobile: String(row.mobile ?? ""),
      address: String(row.address ?? ""),
      isSaved: Boolean(row.is_saved),
      items: toItems(row.items),
      title: row.title ? String(row.title) : undefined,
      customer: (row.customer as CustomerSummary | null) ?? null,
      invoiceNo: row.invoice_no ? String(row.invoice_no) : null,
      paymentMode: row.payment_mode ? String(row.payment_mode) : "Cash",
      cgstAmount: Number(row.cgst_amount ?? 0),
      received: Number(row.received ?? 0),
      receivedTouched: Boolean(row.received_touched),
      updatedAt: Number(row.updated_at ?? 0),
      status: (row.status as PendingBillStatus) ?? "PENDING",
      completedAt: row.completed_at != null ? Number(row.completed_at) : undefined,
    };
    if (isPendingBillExpired(mapped)) {
      void deletePendingBill(id).catch(() => {});
      deleteLocalPendingBill(id);
    } else if (mapped.status === "PENDING") {
      bills.push(normalizePendingBill(mapped));
    }
  }
  bills.sort((a, b) => b.updatedAt - a.updatedAt);
  return { bills, completedIds };
}

export async function fetchPendingBills(): Promise<PendingBill[]> {
  return (await fetchPendingBillSnapshot()).bills;
}

export async function savePendingBill(bill: PendingBill): Promise<void> {
  await upsertShopPendingBillRow({
    id: bill.id,
    name: bill.name ?? "",
    mobile: bill.mobile ?? "",
    address: bill.address ?? "",
    is_saved: Boolean(bill.isSaved),
    items: bill.items ?? [],
    title: bill.title ?? "Bill 1",
    customer: bill.customer ?? null,
    invoice_no: bill.invoiceNo ?? null,
    payment_mode: bill.paymentMode ?? "Cash",
    cgst_amount: Number(bill.cgstAmount ?? 0),
    received: Number(bill.received ?? 0),
    received_touched: Boolean(bill.receivedTouched),
    updated_at: Number(bill.updatedAt ?? Date.now()),
    status: bill.status ?? "PENDING",
    completed_at: bill.completedAt ?? null,
  });
}

export async function completePendingBill(id: string): Promise<void> {
  await completeShopPendingBillRow(id);
}

export async function deletePendingBill(id: string): Promise<void> {
  await deleteShopPendingBillRow(id);
}
