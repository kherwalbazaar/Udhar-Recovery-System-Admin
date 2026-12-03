"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { onValue, push, ref, set, update } from "firebase/database";
import {
  Package,
  ScanLine,
  Clock,
  Check,
  AlertCircle,
  X,
  Search,
  Boxes,
  Plus,
  Download,
  Upload,
  Tag,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import { useToast } from "@/components/ToastProvider";
import ProductImage from "@/components/ProductImage";
import PageBackButton from "@/components/PageBackButton";
import {
  saveProduct,
  updateProduct,
  deleteProduct,
  fetchRecentProducts,
  fetchAllProducts,
  fetchCatalogProducts,
  type ProductRecord,
  type RecentProduct,
  type ProductWithSales,
} from "@/lib/products";
import { db } from "@/lib/firebase";
import { triggerActionRefresh } from "@/lib/cache";
import { readCachedSettings } from "@/lib/settings";
import QRCode from "qrcode";
import JsBarcode from "jsbarcode";

const fmt = (n: number) =>
  n.toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });

const inputClass =
  "w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-1 focus:ring-blue-500";

const labelClass = "block text-[11px] font-medium text-slate-700 mb-1";
const DEFAULT_CATEGORIES = [
  "ESSA", "GALAXY", "KOLKATA", "Stroberry", "SK Dreams", "Rupa Footline",
  "UR Image", "LUX", "Lungi", "Saree", "Half Pants", "Ganji",
];

type EditableColumn = "name" | "purchase" | "barcode" | "mrp" | "sale" | "size" | "stock";
type ProductSort = "name" | "oldest" | "newest" | "price-low" | "price-high" | "stock-low" | "stock-high";

const editableColumns: Record<EditableColumn, { label: string; numeric: boolean }> = {
  name: { label: "Product name", numeric: false },
  purchase: { label: "Purchase price", numeric: true },
  barcode: { label: "Barcode", numeric: false },
  mrp: { label: "MRP", numeric: true },
  sale: { label: "Sale price", numeric: true },
  size: { label: "Size", numeric: false },
  stock: { label: "Quantity", numeric: true },
};

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char === '"' && quoted && text[i + 1] === '"') {
      cell += '"';
      i += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === "," && !quoted) {
      row.push(cell.trim());
      cell = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && text[i + 1] === "\n") i += 1;
      row.push(cell.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }
  row.push(cell.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

function printProductBarcodeTag(product: ProductWithSales) {
  const barcode = product.barcode?.trim();
  if (!barcode) return;
  const shopName = readCachedSettings().shop.shopName || "KHERWAL BAZAAR";
  const barcodeSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  JsBarcode(barcodeSvg, barcode, {
    format: "CODE128",
    displayValue: false,
    width: 1.5,
    height: 48,
    margin: 0,
    lineColor: "#000000",
    background: "#ffffff",
  });
  const printWindow = window.open("", "_blank", "width=420,height=320");
  if (!printWindow) return;
  const escapeHtml = (value: string) =>
    value.replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[char] ?? char);
  printWindow.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(shopName)} Product Tag</title><style>
    @page{size:60mm 35mm;margin:2mm}
    *{box-sizing:border-box}
    body{width:56mm;margin:0 auto;color:#000;background:#fff;font:10px Arial,Helvetica,sans-serif;text-align:center}
    .brand{margin:0 0 1mm;font-size:12px;font-weight:800;letter-spacing:.5px}
    .name{overflow:hidden;max-height:7mm;font-size:10px;font-weight:700;line-height:1.2}
    .mrp{margin-top:.5mm;font-size:11px;font-weight:700;white-space:nowrap}
    .barcode{height:14mm;margin:1mm auto 0}
    .barcode svg{display:block;width:100%;height:100%}
    .code{display:flex;justify-content:space-between;margin-top:.5mm;font:9px monospace}
    @media screen{body{margin:20px auto;border:1px dashed #aaa;padding:2mm}}
  </style></head><body><div class="brand">${escapeHtml(shopName)}</div><div class="name">${escapeHtml(product.name)}</div><div class="mrp">MRP: ₹${Number(product.mrp || 0).toFixed(2)}</div><div class="barcode">${barcodeSvg.outerHTML}</div><div class="code">${[...barcode].map((digit) => `<span>${escapeHtml(digit)}</span>`).join("")}</div><script>window.onload=()=>window.print()</script></body></html>`);
  printWindow.document.close();
}

export default function ProductPage() {
  const { showToast, confirmAction } = useToast();
  const [name, setName] = useState("");
  const [barcode, setBarcode] = useState("");
  const [mrp, setMrp] = useState(0);
  const [cost, setCost] = useState(0);
  const [costDiscount, setCostDiscount] = useState("");
  const [sale, setSale] = useState(0);
  const [size, setSize] = useState("");
  const [category, setCategory] = useState("");
  const [tax, setTax] = useState(0);
  const [discount, setDiscount] = useState(0);
  const [stock, setStock] = useState(0);
  const [showImage, setShowImage] = useState(false);
  const [showQty, setShowQty] = useState(false);
  const [showTax, setShowTax] = useState(false);
  const [showDiscount, setShowDiscount] = useState(false);
  const [showBarcode, setShowBarcode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recent, setRecent] = useState<RecentProduct[]>([]);
  const [editingName, setEditingName] = useState<string | null>(null);
  const [allProducts, setAllProducts] = useState<ProductRecord[]>([]);

  const [productList, setProductList] = useState<ProductWithSales[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [listQuery, setListQuery] = useState("");
  const [productSort, setProductSort] = useState<ProductSort>("name");
  const [showForm, setShowForm] = useState(false);
  const [isAddingRow, setIsAddingRow] = useState(false);
  const [newRow, setNewRow] = useState({ name: "", purchase: "", barcode: "", mrp: "", sale: "", size: "", stock: "" });
  const [newRowError, setNewRowError] = useState<string | null>(null);
  const [savingNewRow, setSavingNewRow] = useState(false);
  const [editingCell, setEditingCell] = useState<{ name: string; field: EditableColumn } | null>(null);
  const [cellDraft, setCellDraft] = useState("");
  const [cellError, setCellError] = useState<{ key: string; message: string } | null>(null);
  const skipCellSaveRef = useRef(false);
  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);
  const [newCategoryOpen, setNewCategoryOpen] = useState(false);
  const [newCategory, setNewCategory] = useState("");
  const [importing, setImporting] = useState(false);
  const [generatingQrFor, setGeneratingQrFor] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [returnToSales, setReturnToSales] = useState(false);
  const newRowNameInputRef = useRef<HTMLInputElement>(null);
  const newRowPurchaseInputRef = useRef<HTMLInputElement>(null);
  const newRowBarcodeInputRef = useRef<HTMLInputElement>(null);
  const newRowMrpInputRef = useRef<HTMLInputElement>(null);
  const newRowSaleInputRef = useRef<HTMLInputElement>(null);
  const newRowSizeInputRef = useRef<HTMLInputElement>(null);
  const newRowStockInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const initialBarcode = params.get("barcode");
    const fromParam = params.get("from");
    const isFromSales = fromParam === "sales" || !!initialBarcode;

    if (isFromSales) {
      setReturnToSales(true);
      try {
        sessionStorage.setItem("product_return_to_sales", "true");
      } catch {}
    } else {
      try {
        if (sessionStorage.getItem("product_return_to_sales") === "true") {
          setReturnToSales(true);
        }
      } catch {}
    }

    if (!initialBarcode) return;

    // Pre-fill barcode in both the full form and the inline row
    setBarcode(initialBarcode);
    setShowBarcode(true);

    // Keep on "All Product" section with pre-filled barcode and focus next data fill (Product Name)
    setShowForm(false);
    setNewRow({
      name: "",
      purchase: "",
      barcode: initialBarcode,
      mrp: "",
      sale: "",
      size: "",
      stock: "",
    });
    setNewRowError(null);
    setIsAddingRow(true);
    requestAnimationFrame(() => {
      newRowNameInputRef.current?.focus();
    });
  }, []);

  useEffect(() => {
    const unsubscribe = onValue(ref(db, "productCategories"), (snapshot) => {
      const values = snapshot.val() as Record<string, { name?: string } | string> | null;
      const saved = values
        ? Object.values(values).map((entry) =>
            typeof entry === "string" ? entry : String(entry?.name ?? "")
          )
        : [];
      setCategories(Array.from(new Set([...DEFAULT_CATEGORIES, ...saved].filter(Boolean))));
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    let active = true;
    let refreshGeneration = 0;
    fetchRecentProducts()
      .then((products) => {
        if (active) setRecent(products);
      })
      .catch(() => {});

    const refreshProducts = () => {
      const generation = ++refreshGeneration;
      fetchAllProducts()
        .then((products) => {
          if (active && generation === refreshGeneration) setAllProducts(products);
        })
        .catch((loadError: Error) => {
          if (active && generation === refreshGeneration) {
            showToast("error", loadError.message);
          }
        });
      fetchCatalogProducts()
        .then((products) => {
          if (active && generation === refreshGeneration) {
            setProductList(products);
            setListError(null);
          }
        })
        .catch((loadError: Error) => {
          if (active && generation === refreshGeneration) setListError(loadError.message);
        })
        .finally(() => {
          if (active && generation === refreshGeneration) setListLoading(false);
        });
    };

    refreshProducts();
    window.addEventListener("udhar:refresh", refreshProducts);
    return () => {
      active = false;
      window.removeEventListener("udhar:refresh", refreshProducts);
    };
  }, [showToast]);

  const handleExport = () => {
    const headers = ["Product", "Purchase", "Barcode", "MRP", "Sale", "Size", "Category", "Stock"];
    const quote = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
    const rows = productList.map((product) => {
      const catalog = allProducts.find((item) => item.name === product.name);
      return [product.name, product.cost ?? "", product.barcode ?? "", product.mrp,
        product.sale ?? "", catalog?.unit ?? product.unit ?? "", catalog?.category ?? product.category ?? "",
        catalog?.stock ?? product.stock ?? ""];
    });
    const csv = [headers, ...rows].map((row) => row.map(quote).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `products-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("success", `Exported ${rows.length} products.`);
  };

  const handleImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setImporting(true);
    try {
      const rows = parseCsv(await file.text());
      if (rows.length < 2) throw new Error("The CSV needs a header row and at least one product.");
      const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");
      const headers = rows[0].map(normalize);
      const field = (row: string[], names: string[]) => {
        const index = headers.findIndex((header) => names.includes(header));
        return index < 0 ? "" : row[index] ?? "";
      };
      const updates: Record<string, ProductRecord> = {};
      let skipped = 0;
      for (const [index, row] of rows.slice(1).entries()) {
        const productName = field(row, ["product", "productname", "name"]).trim();
        if (!productName || /[.#$\[\]\/]/.test(productName)) {
          skipped += 1;
          continue;
        }
        const numeric = (aliases: string[]) => {
          const value = Number(field(row, aliases).replace(/,/g, ""));
          return Number.isFinite(value) && value >= 0 ? value : undefined;
        };
        const record: ProductRecord = {
          name: productName,
          origin: "catalog",
          barcode: field(row, ["barcode", "sku"]).trim() || undefined,
          qrCode: allProducts.find((item) => item.name.toLowerCase() === productName.toLowerCase())?.qrCode,
          category: field(row, ["category"]).trim() || undefined,
          unit: field(row, ["size", "unit"]).trim() || undefined,
          mrp: numeric(["mrp"]) ?? 0,
          cost: numeric(["purchase", "cost", "purchaseprice"]),
          sale: numeric(["sale", "saleprice"]),
          stock: numeric(["stock", "quantity", "qty"]),
          active: true,
          trackStock: true,
          createdAt: Date.now() + index,
        };
        updates[`products/${productName}`] = Object.fromEntries(
          Object.entries(record).filter(([, value]) => value !== undefined)
        ) as ProductRecord;
      }
      if (!Object.keys(updates).length) throw new Error("No valid products found in the CSV.");
      await update(ref(db), updates);
      const importedCount = Object.keys(updates).length;
      showToast(skipped ? "warning" : "success", `Imported ${importedCount} products${skipped ? `; skipped ${skipped} invalid rows` : ""}.`);
      triggerActionRefresh();
      // Re-read the merged catalog quietly so the table matches the import
      // without reloading the page or flashing a loading state.
      fetchCatalogProducts()
        .then((data) => setProductList(data))
        .catch(() => {});
      fetchAllProducts()
        .then(setAllProducts)
        .catch(() => {});
    } catch (importError) {
      showToast("error", importError instanceof Error ? importError.message : "Could not import this CSV file.");
    } finally {
      setImporting(false);
    }
  };

  const handleAddCategory = async () => {
    const categoryName = newCategory.trim();
    if (!categoryName) return;
    if (categories.some((item) => item.toLowerCase() === categoryName.toLowerCase())) {
      showToast("warning", "That category already exists.");
      return;
    }
    try {
      const categoryRef = push(ref(db, "productCategories"));
      await set(categoryRef, { name: categoryName });
      setCategories((current) => [...current, categoryName]);
      setCategory(categoryName);
      setNewCategory("");
      setNewCategoryOpen(false);
      showToast("success", `Added category “${categoryName}”.`);
    } catch {
      showToast("error", "Could not save the category.");
    }
  };

  const handleGenerateQR = async (product: ProductWithSales) => {
    if (!product.inCatalog) {
      showToast("warning", "Add this product to the catalog before generating its barcode.");
      return;
    }
    setGeneratingQrFor(product.name);
    let generatedBarcode: string | null = null;
    try {
      const barcode = product.barcode?.trim() || `KB${Date.now().toString().slice(-8)}${Math.floor(100 + Math.random() * 900)}`;
      generatedBarcode = barcode;
      // Optimistically show the generated barcode in the All Products row
      // while the QR image is created and the product record is saved.
      setProductList((current) => current.map((item) => item.name === product.name ? { ...item, barcode } : item));
      const qrCode = await QRCode.toDataURL(barcode, { errorCorrectionLevel: "M", margin: 2, width: 256 });
      setProductList((current) => current.map((item) => item.name === product.name ? { ...item, barcode, qrCode } : item));
      const existing = allProducts.find((item) => item.name === product.name);
      const record: ProductRecord = {
        ...existing,
        name: product.name,
        origin: "catalog",
        barcode,
        qrCode,
        category: existing?.category ?? product.category,
        unit: existing?.unit ?? product.unit,
        mrp: product.mrp,
        cost: existing?.cost,
        sale: product.sale ?? existing?.sale,
        stock: existing?.stock ?? product.stock,
        active: existing?.active ?? true,
        trackStock: existing?.trackStock ?? true,
        createdAt: existing?.createdAt ?? Date.now(),
      };
      // This row represents a product that may already exist in Firebase even
      // when the cached list incorrectly marks it as uncatalogued.
      await updateProduct(product.name, record);
      setProductList((current) => current.map((item) => item.name === product.name ? { ...item, barcode, qrCode, inCatalog: true } : item));
      setAllProducts((current) => [...current.filter((item) => item.name !== product.name), record]);
      showToast("success", `Generated and saved a QR code for ${product.name}.`);
    } catch (generationError) {
      if (generatedBarcode && !product.barcode?.trim()) {
        setProductList((current) => current.map((item) => item.name === product.name ? { ...item, barcode: product.barcode, qrCode: product.qrCode } : item));
      }
      showToast("error", generationError instanceof Error ? generationError.message : "Could not generate the barcode.");
    } finally {
      setGeneratingQrFor(null);
    }
  };

  const handlePrintProductBarcode = (product: ProductWithSales) => {
    const barcode = product.barcode?.trim() || allProducts.find((item) => item.name === product.name)?.barcode?.trim();
    if (!barcode) return;
    try {
      printProductBarcodeTag({ ...product, barcode });
    } catch (printError) {
      showToast("error", printError instanceof Error ? printError.message : "Could not create the product barcode tag.");
    }
  };

  const saveNewProductRow = async () => {
    const productName = newRow.name.trim();
    if (!productName) return setNewRowError("Product name is required.");
    if (/[.#$\[\]\/]/.test(productName)) return setNewRowError("Product name cannot contain . # $ / or brackets.");
    if (allProducts.some((product) => product.name.toLowerCase() === productName.toLowerCase())) {
      return setNewRowError("A product with this name already exists.");
    }
    const mrpValue = Number(newRow.mrp);
    const saleValue = Number(newRow.sale);
    const purchaseValue = newRow.purchase === "" ? undefined : Number(newRow.purchase);
    const stockValue = newRow.stock.trim() === "" ? undefined : Number(newRow.stock);
    if (!Number.isFinite(mrpValue) || mrpValue <= 0) return setNewRowError("Enter a valid MRP greater than zero.");
    if (!Number.isFinite(saleValue) || saleValue <= 0) return setNewRowError("Enter a valid sale price greater than zero.");
    if (purchaseValue !== undefined && (!Number.isFinite(purchaseValue) || purchaseValue < 0)) {
      return setNewRowError("Enter a valid purchase price.");
    }
    if (stockValue !== undefined && (!Number.isInteger(stockValue) || stockValue < 0)) {
      return setNewRowError("Enter a whole quantity of zero or more.");
    }

    setSavingNewRow(true);
    setNewRowError(null);
    try {
      const record: ProductRecord = {
        name: productName,
        origin: "catalog",
        barcode: newRow.barcode.trim() || undefined,
        mrp: mrpValue,
        sale: saleValue,
        cost: purchaseValue,
        unit: newRow.size.trim() || undefined,
        stock: stockValue,
        active: true,
        trackStock: true,
        createdAt: Date.now(),
      };
      await saveProduct(record);
      showToast("success", `${productName} added successfully!`);
      setIsAddingRow(false);
      setNewRow({ name: "", purchase: "", barcode: "", mrp: "", sale: "", size: "", stock: "" });
      setProductList((current) => [
        ...current.filter((item) => item.name !== productName),
        {
          name: productName,
          barcode: record.barcode,
          qrCode: record.qrCode,
          category: record.category,
          unit: record.unit,
          mrp: mrpValue,
          cost: purchaseValue,
          sale: saleValue,
          stock: record.stock,
          totalQty: 0,
          inCatalog: true,
        },
      ].sort((a, b) => a.name.localeCompare(b.name)));
      setAllProducts((current) => [
        ...current.filter((item) => item.name !== productName),
        record,
      ]);

      if (returnToSales || newRow.barcode.trim()) {
        try {
          sessionStorage.removeItem("product_return_to_sales");
        } catch {}
        setTimeout(() => {
          router.push(
            `/sales?addedBarcode=${encodeURIComponent(record.barcode ?? "")}&addedProduct=${encodeURIComponent(productName)}`
          );
        }, 200);
      }
    } catch (saveError) {
      setNewRowError(saveError instanceof Error ? saveError.message : "Could not save this product.");
    } finally {
      setSavingNewRow(false);
    }
  };

  const productRecordFor = (name: string) =>
    allProducts.find((item) => item.name === name);

  const cellValueFor = (product: ProductWithSales, field: EditableColumn): string => {
    const record = productRecordFor(product.name);
    switch (field) {
      case "name":
        return product.name;
      case "purchase":
        return product.cost != null ? String(product.cost) : record?.cost != null ? String(record.cost) : "";
      case "barcode":
        return product.barcode ?? record?.barcode ?? "";
      case "mrp":
        return product.mrp ? String(product.mrp) : "";
      case "sale":
        return product.sale != null ? String(product.sale) : record?.sale != null ? String(record.sale) : "";
      case "size":
        return record?.unit ?? product.unit ?? "";
      case "stock":
        return product.stock != null ? String(product.stock) : record?.stock != null ? String(record.stock) : "";
      default:
        return "";
    }
  };

  const beginCellEdit = (product: ProductWithSales, field: EditableColumn) => {
    skipCellSaveRef.current = false;
    setCellError(null);
    setEditingCell({ name: product.name, field });
    setCellDraft(cellValueFor(product, field));
  };

  const cancelCellEdit = () => {
    skipCellSaveRef.current = true;
    setEditingCell(null);
    setCellError(null);
  };

  const commitCellEdit = async () => {
    if (skipCellSaveRef.current) {
      skipCellSaveRef.current = false;
      return;
    }

    const cell = editingCell;
    if (!cell) return;
    const { name, field } = cell;
    setEditingCell(null);
    setCellError(null);

    const product = productList.find((item) => item.name === name);
    const existing = productRecordFor(name);
    if (!product || !existing) return;

    const draft = cellDraft.trim();
    if (draft === cellValueFor(product, field).trim()) return;

    const cellKey = `${name}|${field}`;
    const fail = (message: string) => {
      setCellError({ key: cellKey, message });
      showToast("error", message);
    };

    const next: ProductRecord = { ...existing, name, origin: "catalog" };

    switch (field) {
      case "name": {
        if (!draft) return fail("Product name is required.");
        if (/[.#$\[\]\/]/.test(draft)) return fail("Product name cannot contain . # $ / or brackets.");
        if (
          draft.toLowerCase() !== name.toLowerCase() &&
          allProducts.some((item) => item.name.toLowerCase() === draft.toLowerCase())
        ) {
          return fail("A product with this name already exists.");
        }
        next.name = draft;
        break;
      }
      case "purchase": {
        if (draft === "") {
          delete next.cost;
          break;
        }
        const value = Number(draft);
        if (!Number.isFinite(value) || value < 0) return fail("Enter a valid purchase price.");
        next.cost = value;
        break;
      }
      case "mrp": {
        const value = Number(draft);
        if (!Number.isFinite(value) || value <= 0) return fail("Enter a valid MRP greater than zero.");
        next.mrp = value;
        break;
      }
      case "sale": {
        if (draft === "") {
          delete next.sale;
          break;
        }
        const value = Number(draft);
        if (!Number.isFinite(value) || value < 0) return fail("Enter a valid sale price.");
        next.sale = value;
        break;
      }
      case "stock": {
        if (draft === "") {
          delete next.stock;
          break;
        }
        const value = Number(draft);
        if (!Number.isInteger(value) || value < 0) return fail("Enter a whole quantity of zero or more.");
        next.stock = value;
        break;
      }
      case "barcode": {
        if (draft) next.barcode = draft;
        else delete next.barcode;
        break;
      }
      case "size": {
        if (draft) next.unit = draft;
        else delete next.unit;
        break;
      }
      default:
        break;
    }

    // Apply the change straight away so the table never reloads, then persist
    // in the background and only report the result through a toast.
    const previousProductList = productList;
    const previousAllProducts = allProducts;
    setProductList((current) =>
      current.map((item) =>
        item.name === name
          ? {
              ...item,
              name: next.name,
              barcode: next.barcode,
              mrp: next.mrp,
              sale: next.sale,
              cost: next.cost,
              unit: next.unit,
              stock: next.stock,
            }
          : item
      )
    );
    setAllProducts((current) => [...current.filter((item) => item.name !== name), next]);

    try {
      await updateProduct(name, next);
      showToast("success", `${next.name} saved.`);
    } catch (saveError) {
      setProductList(previousProductList);
      setAllProducts(previousAllProducts);
      fail(saveError instanceof Error ? saveError.message : "Could not save this change.");
    }
  };

  const filteredProductList = useMemo(() => {
    const q = listQuery.trim().toLowerCase();
    const matching = !q ? productList : productList.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.barcode ?? "").toLowerCase().includes(q)
    );
    return [...matching].sort((a, b) => {
      let difference = 0;
      if (productSort === "oldest" || productSort === "newest") {
        const aDate = productRecordFor(a.name)?.createdAt ?? 0;
        const bDate = productRecordFor(b.name)?.createdAt ?? 0;
        difference = productSort === "oldest" ? aDate - bDate : bDate - aDate;
      } else if (productSort === "price-low" || productSort === "price-high") {
        const aPrice = a.sale ?? productRecordFor(a.name)?.sale ?? 0;
        const bPrice = b.sale ?? productRecordFor(b.name)?.sale ?? 0;
        difference = productSort === "price-low" ? aPrice - bPrice : bPrice - aPrice;
      } else if (productSort === "stock-low" || productSort === "stock-high") {
        const aStock = a.stock ?? productRecordFor(a.name)?.stock ?? 0;
        const bStock = b.stock ?? productRecordFor(b.name)?.stock ?? 0;
        difference = productSort === "stock-low" ? aStock - bStock : bStock - aStock;
      }
      return difference || a.name.localeCompare(b.name);
    });
  }, [productList, listQuery, productSort, allProducts]);

  const addProductSource = (() => {
    const recentAsProducts: ProductRecord[] = recent.map((r) => ({
      name: r.name,
      barcode: r.sku || undefined,
      mrp: r.mrp,
      cost: r.cost,
      sale: r.sale,
      category: undefined,
      active: true,
      trackStock: true,
      createdAt: 0,
      tax: undefined,
      discount: undefined,
      stock: undefined,
    }));
    const map = new Map<string, ProductRecord>();
    for (const p of [...allProducts, ...recentAsProducts]) {
      const k = p.name.trim().toLowerCase();
      if (!map.has(k)) map.set(k, p);
    }
    return Array.from(map.values());
  })();

  const addProductMatches = (() => {
    const q = name.trim().toLowerCase().replace(/\s+/g, " ");
    if (!q) return addProductSource;
    const qWords = q.split(" ").filter(Boolean);
    const isSingleConcatenatedInitials = qWords.length === 1 && q.length <= 5;
    return addProductSource.filter((p) => {
      const words = p.name.toLowerCase().split(/\s+/).filter(Boolean);
      const initials = words.map((w) => w[0]).join("");
      if (words.some((w) => w.startsWith(q))) return true;
      if (qWords.length > 1) {
        if (qWords.length > words.length) return false;
        return qWords.every((qw, i) => words[i].startsWith(qw));
      }
      if (isSingleConcatenatedInitials) {
        if (initials.startsWith(q)) return true;
        if (initials.includes(q)) {
          return words.some((w) => w.startsWith(q));
        }
      }
      return false;
    });
  })();

  const renderHighlightedName = (productName: string) => {
    const q = name.trim().toLowerCase().replace(/\s+/g, " ");
    if (!q) return <>{productName}</>;
    const qWords = q.split(" ").filter(Boolean);
    const words = productName.split(/\s+/);
    const lowerWords = words.map((w) => w.toLowerCase());
    const initials = lowerWords.map((w) => w[0]).join("");
    const hl = (word: string, len: number) => {
      if (len <= 0 || len > word.length) return <>{word}</>;
      return (
        <>
          <span className="bg-yellow-200 font-bold text-blue-700">{word.slice(0, len)}</span>
          {word.slice(len)}
        </>
      );
    };
    if (qWords.length > 1) {
      return (
        <>
          {words.map((w, i) => (
            <span key={i}>
              {i > 0 ? " " : ""}
              {i < qWords.length && lowerWords[i].startsWith(qWords[i]) ? hl(w, qWords[i].length) : w}
            </span>
          ))}
        </>
      );
    }
    if (qWords.length === 1 && q.length > 1 && initials.startsWith(q) && q.length === words.length) {
      return (
        <>
          {words.map((w, i) => (
            <span key={i}>
              {i > 0 ? " " : ""}
              {i < q.length ? hl(w, 1) : w}
            </span>
          ))}
        </>
      );
    }
    const qw = qWords[0];
    let highlighted = false;
    return (
      <>
        {words.map((w, i) => {
          const lw = lowerWords[i];
          if (!highlighted && lw.startsWith(qw)) {
            highlighted = true;
            return (
              <span key={i}>
                {i > 0 ? " " : ""}
                {hl(w, qw.length)}
              </span>
            );
          }
          return (
            <span key={i}>
              {i > 0 ? " " : ""}
              {w}
            </span>
          );
        })}
      </>
    );
  };

  const selectProductToForm = (p: ProductWithSales | RecentProduct | ProductRecord) => {
    const isWithSales = (x: any): x is ProductWithSales => "totalQty" in x;
    const isRecent = (x: any): x is RecentProduct => "sku" in x;
    let rec: ProductRecord | null = null;
    setIsAddingRow(false);
    if (isWithSales(p)) {
      rec = allProducts.find((a) => a.name === p.name) || null;
      setEditingName(p.name);
      setName(p.name);
      setBarcode(p.barcode ?? rec?.barcode ?? "");
      setMrp(p.mrp);
      setCost(p.cost ?? rec?.cost ?? 0);
      setSale(p.sale ?? rec?.sale ?? 0);
      setSize(rec?.unit ?? p.unit ?? "");
      setCategory(rec?.category ?? "");
      setTax(rec?.tax ?? 0);
      setDiscount(rec?.discount ?? 0);
      setStock(rec?.stock ?? 0);
      if (p.barcode || rec?.barcode) setShowBarcode(true);
      if (rec?.tax) setShowTax(true);
      if (rec?.discount) setShowDiscount(true);
      if (rec?.stock) setShowQty(true);
    } else if (isRecent(p)) {
      setEditingName(p.name);
      setName(p.name);
      setBarcode(p.sku);
      if (p.sku) setShowBarcode(true);
      setMrp(p.mrp);
      setCost(p.cost ?? 0);
      setSale(p.sale ?? 0);
      setCategory("");
      setSize("");
    } else {
      setEditingName(p.name);
      setName(p.name);
      setBarcode(p.barcode ?? "");
      setMrp(p.mrp);
      setCost(p.cost ?? 0);
      setSale(p.sale ?? 0);
      setSize(p.unit ?? "");
      setCategory((p.category as string) ?? "");
      setTax((p.tax as number) ?? 0);
      setDiscount((p.discount as number) ?? 0);
      setStock((p.stock as number) ?? 0);
      if (p.barcode) setShowBarcode(true);
      if (p.tax) setShowTax(true);
      if (p.discount) setShowDiscount(true);
      if (p.stock) setShowQty(true);
    }
    setError(null);
    setSaved(false);
    setShowForm(true);
  };

  const editProduct = (p: RecentProduct) => {
    selectProductToForm(p);
  };

  const handleDeleteList = async (p: ProductWithSales) => {
    if (!await confirmAction({ title: "Delete this product?", message: `“${p.name}” will be removed from the product catalog.`, confirmLabel: "Delete product", cancelLabel: "Keep product", tone: "danger" })) return;
    try {
      await deleteProduct(p.name);
      setProductList((prev) => prev.filter((x) => x.name !== p.name));
      setAllProducts((prev) => prev.filter((x) => x.name !== p.name));
      setRecent((prev) => prev.filter((x) => x.name !== p.name));
      if (editingName === p.name) {
        resetForm();
        setShowForm(false);
      }
      showToast("success", `${p.name} deleted.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to delete product.");
    }
  };

  const resetForm = () => {
    setEditingName(null);
    setName("");
    setBarcode("");
    setMrp(0);
    setCost(0);
    setCostDiscount("");
    setSale(0);
    setSize("");
    setCategory("");
    setTax(0);
    setDiscount(0);
    setStock(0);
    setError(null);
    setSaved(false);
  };

  const doSave = async (clearAfter: boolean) => {
    if (!name.trim()) {
      setError("Product Name is required.");
      return;
    }
    if (mrp <= 0) {
      setError("MRP must be greater than 0.");
      return;
    }
    if (!category) {
      setError("Category is required.");
      return;
    }
    if (cost <= 0) {
      setError("Cost Price is required.");
      return;
    }
    if (sale <= 0) {
      setError("Sale Price is required.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const generatedBarcode =
        barcode.trim() ||
        `KB${Date.now().toString().slice(-6)}${Math.floor(1000 + Math.random() * 9000)}`;
      const record: ProductRecord = {
        name: name.trim(),
        origin: "catalog",
        barcode: generatedBarcode,
        qrCode: allProducts.find((item) => item.name === editingName)?.qrCode,
        category: category || undefined,
        mrp: Number(mrp),
        cost: Number(cost) || undefined,
        sale: Number(sale) > 0 ? Number(sale) : undefined,
        unit: size.trim() || undefined,
        tax: Number(tax) || undefined,
        discount: Number(discount) || undefined,
        stock: Number(stock) || undefined,
        active: true,
        trackStock: true,
        createdAt:
          editingName === name.trim()
            ? recent.find((p) => p.name === editingName)?.createdAt ?? Date.now()
            : Date.now(),
      };
      if (editingName && editingName !== name.trim()) {
        await updateProduct(editingName, record);
        setEditingName(null);
      } else if (editingName) {
        await updateProduct(editingName, record);
        setEditingName(null);
      } else {
        await saveProduct(record);
      }
      setSaved(true);
      setRecent((prev) => [
        {
          name: record.name,
          sku: record.barcode ?? "",
          mrp: record.mrp,
          cost: record.cost,
          sale: record.sale,
          createdAt: record.createdAt,
        },
        ...prev.filter((p) => p.name !== editingName),
      ]);
      if (clearAfter) {
        resetForm();
        setShowForm(false);
      }
      // Update the list in place instead of reloading the page below the form.
      setProductList((current) => {
        const previousName = editingName ?? record.name;
        const existingRow = current.find((item) => item.name === previousName);
        const nextRow: ProductWithSales = {
          ...(existingRow ?? { name: record.name, totalQty: 0, inCatalog: true, mrp: record.mrp }),
          name: record.name,
          barcode: record.barcode,
          qrCode: record.qrCode,
          category: record.category,
          unit: record.unit,
          mrp: record.mrp,
          cost: record.cost,
          sale: record.sale,
          stock: record.stock,
          inCatalog: true,
        };
        const others = current.filter((item) => item.name !== previousName && item.name !== record.name);
        return [...others, nextRow].sort((a, b) => a.name.localeCompare(b.name));
      });
      setAllProducts((current) => [
        ...current.filter((item) => item.name !== editingName && item.name !== record.name),
        record,
      ]);
      setTimeout(() => setSaved(false), 3000);

      // Redirect to Sales page if returnToSales is true or after adding a new product
      if (returnToSales || !editingName) {
        try {
          sessionStorage.removeItem("product_return_to_sales");
        } catch {}
        showToast("success", `${record.name} saved! Redirecting to Sales...`);
        setTimeout(() => {
          router.push(
            `/sales?addedBarcode=${encodeURIComponent(record.barcode ?? "")}&addedProduct=${encodeURIComponent(record.name)}`
          );
        }, 200);
        return;
      }
      showToast("success", `${record.name} saved.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save product.");
    } finally {
      setSubmitting(false);
    }
  };

  const editableCell = (
    product: ProductWithSales,
    field: EditableColumn,
    content: ReactNode,
    className = ""
  ) => {
    const isEditing = editingCell?.name === product.name && editingCell.field === field;
    const cellKey = `${product.name}|${field}`;
    const config = editableColumns[field];
    const error = cellError?.key === cellKey ? cellError.message : null;

    return (
      <td
        className={`border border-slate-200 p-0 align-top ${className}`}
        onDoubleClick={(event) => {
          event.stopPropagation();
          beginCellEdit(product, field);
        }}
        title={isEditing ? undefined : "Double-click to edit"}
      >
        {isEditing ? (
          <input
            autoFocus
            aria-label={config.label}
            type={config.numeric ? "number" : "text"}
            min={config.numeric ? "0" : undefined}
            step={config.numeric ? (field === "stock" ? "1" : "0.01") : undefined}
            value={cellDraft}
            onChange={(event) => setCellDraft(event.target.value)}
            onFocus={(event) => event.currentTarget.select()}
            onBlur={() => void commitCellEdit()}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                event.currentTarget.blur();
              } else if (event.key === "Escape") {
                event.preventDefault();
                cancelCellEdit();
                event.currentTarget.blur();
              }
            }}
            className={`w-full min-w-0 bg-yellow-100 px-1 py-2 text-[10px] outline-none ring-1 ring-inset ring-blue-500 sm:px-2 sm:text-xs ${
              config.numeric ? "text-right" : ""
            }`}
          />
        ) : (
          <span className="block min-w-0 truncate px-1 py-2 sm:px-2" title={typeof content === "string" ? content : undefined}>{content}</span>
        )}
        {error && (
          <span className="block max-w-56 px-2 pb-1 text-[10px] font-semibold leading-tight text-red-600">
            {error}
          </span>
        )}
      </td>    );
  };
  const missingDataCell = <span title="No data available" aria-label="No data available" className="font-bold text-amber-600">⚠</span>;
  return (
    <AppShell title="" active="Product">
      {showForm && <button type="button" onClick={() => { resetForm(); setShowForm(false); }} className="mb-3 flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"><Boxes className="h-4 w-4" /> All Products</button>}

      {showForm && (
        <div id="product-form" className="">
          <div className="space-y-4">
            <div className={`rounded-xl p-4 border space-y-4 ${editingName ? "bg-pink-50 border-pink-200" : "bg-white border-slate-200"}`}>
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <div className="flex items-center space-x-2 text-blue-600 font-bold text-xs">
                  <Package className="w-4 h-4" />
                  <span>{editingName ? `Edit Product: ${editingName}` : "Product Information"}</span>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-600">
                  <label className="flex items-center space-x-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showImage}
                      onChange={(e) => setShowImage(e.target.checked)}
                      className="rounded text-blue-600 focus:ring-blue-500 w-3 h-3"
                    />
                    <span>Image</span>
                  </label>
                  <label className="flex items-center space-x-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showQty}
                      onChange={(e) => setShowQty(e.target.checked)}
                      className="rounded text-blue-600 focus:ring-blue-500 w-3 h-3"
                    />
                    <span>Qty / Stock</span>
                  </label>
                  <label className="flex items-center space-x-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showTax}
                      onChange={(e) => setShowTax(e.target.checked)}
                      className="rounded text-blue-600 focus:ring-blue-500 w-3 h-3"
                    />
                    <span>Tax</span>
                  </label>
                  <label className="flex items-center space-x-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showDiscount}
                      onChange={(e) => setShowDiscount(e.target.checked)}
                      className="rounded text-blue-600 focus:ring-blue-500 w-3 h-3"
                    />
                    <span>Discount</span>
                  </label>
                  <label className="flex items-center space-x-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showBarcode}
                      onChange={(e) => setShowBarcode(e.target.checked)}
                      className="rounded text-blue-600 focus:ring-blue-500 w-3 h-3"
                    />
                    <span>Barcode</span>
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-3">
                <div className="relative col-span-2">
                  <label className={labelClass}>
                    Product Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    ref={nameInputRef}
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Enter product name"
                    className={inputClass}
                    autoComplete="off"
                  />
                  {name.trim().length > 0 && addProductMatches.length > 0 && (
                    <div className="absolute z-30 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden">
                      <div>
                        <table className="w-full text-left border-collapse">
                          <thead className="bg-white">
                            <tr className="text-[10px] text-slate-400 border-b border-slate-100">
                              <th className="py-1.5 px-2 font-normal">Product Name</th>
                              <th className="py-1.5 px-2 font-normal text-right">MRP</th>
                              <th className="py-1.5 px-2 font-normal text-right">Sale</th>
                            </tr>
                          </thead>
                          <tbody className="text-xs divide-y divide-slate-100">
                            {addProductMatches.map((p) => (
                              <tr
                                key={p.name}
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => {
                                  setEditingName(p.name);
                                  setName(p.name);
                                  setBarcode(p.barcode ?? "");
                                  setMrp(p.mrp);
                                  setCost(p.cost ?? 0);
                                  setSale(p.sale ?? 0);
                                  setCategory((p.category as string) ?? "");
                                  setTax((p.tax as number) ?? 0);
                                  setDiscount((p.discount as number) ?? 0);
                                  setStock((p.stock as number) ?? 0);
                                  setError(null);
                                  setSaved(false);
                                  if (p.barcode) setShowBarcode(true);
                                  if (p.tax) setShowTax(true);
                                  if (p.discount) setShowDiscount(true);
                                  if (p.stock) setShowQty(true);
                                }}
                                className="cursor-pointer hover:bg-blue-50"
                              >
                                <td className="py-1.5 px-2 font-medium text-slate-800 truncate max-w-[120px]">{renderHighlightedName(p.name)}</td>
                                <td className="py-1.5 px-2 text-right text-slate-500">₹{fmt(p.mrp)}</td>
                                <td className="py-1.5 px-2 text-right font-semibold text-slate-700">₹{p.sale != null ? fmt(p.sale) : "—"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label className={labelClass}>
                    MRP (₹) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    value={mrp || ""}
                    onChange={(e) => setMrp(Number(e.target.value))}
                    className={inputClass}
                    placeholder="Enter MRP"
                  />
                </div>

                <div>
                  <label className={labelClass}>Cost Price (₹) <span className="text-red-500">*</span></label>
                  <div className="flex space-x-1">
                    <input
                      type="number"
                      value={cost || ""}
                      onChange={(e) => setCost(Number(e.target.value))}
                      className="w-full text-xs bg-slate-50 border border-slate-200 rounded-l-lg px-3 py-2 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      placeholder="Auto-fill by discount"
                    />
                    <select
                      value={costDiscount}
                      onChange={(e) => {
                        const pct = Number(e.target.value);
                        setCostDiscount(e.target.value);
                        if (e.target.value !== "" && mrp > 0) {
                          setCost(Math.round((mrp * (100 - pct)) / 100));
                        }
                      }}
                      className="bg-blue-600 hover:bg-blue-700 text-white rounded-r-lg px-2 py-2 text-xs shrink-0 focus:outline-none"
                    >
                      <option value="" className="bg-white text-slate-800">%</option>
                      <option value="30" className="bg-white text-slate-800">30%</option>
                      <option value="40" className="bg-white text-slate-800">40%</option>
                      <option value="50" className="bg-white text-slate-800">50%</option>
                      <option value="60" className="bg-white text-slate-800">60%</option>
                      <option value="70" className="bg-white text-slate-800">70%</option>
                      <option value="80" className="bg-white text-slate-800">80%</option>
                    </select>
                  </div>
                </div>
              </div>

              {showBarcode && (
                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-2">
                    <label className={labelClass}>Barcode / SKU <span className="text-slate-400 font-normal">(Optional)</span></label>
                    <div className="flex space-x-1">
                      <input
                        type="text"
                        value={barcode}
                        onChange={(e) => setBarcode(e.target.value)}
                        placeholder="Scan or enter barcode"
                        className="w-full text-xs bg-slate-50 border border-slate-200 rounded-l-lg px-3 py-2 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                      <button
                        type="button"
                        className="bg-blue-600 hover:bg-blue-700 text-white px-2.5 rounded-r-lg text-xs flex items-center space-x-1 shrink-0"
                      >
                        <ScanLine className="w-3.5 h-3.5" />
                        <span>Scan</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className={labelClass}>Sale Price (₹) <span className="text-red-500">*</span></label>
                  <input
                    type="number"
                    value={sale || ""}
                    onChange={(e) => setSale(Number(e.target.value))}
                    className={inputClass}
                    placeholder="Enter sale price"
                  />
                </div>
                <div>
                  <label className={labelClass}>Category <span className="text-red-500">*</span></label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className={inputClass}
                  >
                    <option value="">Select category</option>
                    {categories.map((item) => <option key={item}>{item}</option>)}
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Size</label>
                  <input
                    type="text"
                    value={size}
                    onChange={(e) => setSize(e.target.value)}
                    className={inputClass}
                    placeholder="e.g. M, L, 32"
                  />
                </div>
              </div>

              {showImage && (
                <div className="flex items-center space-x-3 bg-blue-50/30 border border-dashed border-blue-200 rounded-xl p-3">
                  <ProductImage className="w-12 h-12 p-2" />
                  <div className="text-[11px] text-slate-500">
                    <p className="font-semibold text-slate-600">Product Image</p>
                    <p>Upload an image for this product.</p>
                  </div>
                  <button
                    type="button"
                    className="ml-auto text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold px-3 py-1.5 rounded-lg"
                  >
                    Choose Image
                  </button>
                </div>
              )}

              {showQty && (
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className={labelClass}>Initial Stock (Qty)</label>
                    <input
                      type="number"
                      value={stock || ""}
                      onChange={(e) => setStock(Number(e.target.value))}
                      className={inputClass}
                      placeholder="Enter stock"
                    />
                  </div>
                </div>
              )}

              {showTax && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelClass}>Tax (%)</label>
                    <div className="relative">
                      <input
                        type="number"
                        value={tax || ""}
                        onChange={(e) => setTax(Number(e.target.value))}
                        className={inputClass}
                        placeholder="Enter tax %"
                      />
                      <span className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 text-xs pointer-events-none">
                        %
                      </span>
                    </div>
                  </div>
                  <div>
                    <label className={labelClass}>Discount (%)</label>
                    <div className="relative">
                      <input
                        type="number"
                        value={discount || ""}
                        onChange={(e) => setDiscount(Number(e.target.value))}
                        className={inputClass}
                        placeholder="Enter discount %"
                      />
                      <span className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 text-xs pointer-events-none">
                        %
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setShowForm(false);
                  if (returnToSales) {
                    try {
                      sessionStorage.removeItem("product_return_to_sales");
                    } catch {}
                    router.push("/sales");
                  }
                }}
                className={`px-4 py-2 text-xs font-semibold rounded-lg border shadow-sm flex items-center space-x-1 ${
                  editingName
                    ? "bg-white border-pink-300 text-pink-700 hover:bg-pink-100"
                    : "bg-slate-100 border-slate-200 hover:bg-slate-200 text-slate-600"
                }`}
              >
                {editingName && <X className="w-3.5 h-3.5" />}
                <span>{editingName ? "Cancel Edit" : returnToSales ? "Cancel & Return to Sale" : "Cancel"}</span>
              </button>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => doSave(true)}
                  disabled={submitting}
                  className={`px-4 py-2 text-white text-xs font-semibold rounded-lg shadow-sm flex items-center space-x-1.5 disabled:opacity-50 ${
                    editingName
                      ? "bg-pink-700 hover:bg-pink-800"
                      : "bg-blue-600 hover:bg-blue-700"
                  }`}
                >
                  {submitting ? (
                    <span>{editingName ? "Updating..." : "Saving..."}</span>
                  ) : editingName ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Update Product</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>{returnToSales ? "Save & Return to Sale" : "Save Product"}</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {error && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-2 text-xs font-semibold text-red-600 flex items-center space-x-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            {saved && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-2 text-xs font-semibold text-emerald-600 flex items-center space-x-1.5">
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>Product saved to Firebase successfully.</span>
              </div>
            )}
          </div>
        </div>
      )}

      {!showForm && <div className="-mx-4 -mt-4 -mb-4 flex min-h-[calc(100vh-4rem)] min-w-0 max-w-full flex-col overflow-hidden border border-slate-300 bg-white p-3 shadow-sm">
        <div className="mb-2 flex min-w-max flex-nowrap items-center justify-between gap-3 overflow-x-auto border-b border-slate-300 pb-2">
          <div className="flex flex-none items-center gap-3">
            <div className="flex items-center gap-1.5 text-base font-bold text-slate-800">
              <PageBackButton />
              <Boxes className="h-5 w-5 text-emerald-700" />
              <span>All Products ({productList.length})</span>
            </div>
            <div className="relative w-56 flex-none">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-400"><Search className="w-3.5 h-3.5" /></span>
              <input type="text" value={listQuery} onChange={(e) => setListQuery(e.target.value)} placeholder="Search by name or barcode" className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg pl-9 pr-3 py-2 focus:outline-none focus:ring-1 focus:ring-blue-500" />
            </div>
            <label className="flex flex-none items-center gap-2 whitespace-nowrap text-xs font-semibold text-slate-600">
              Sort
              <select
                value={productSort}
                onChange={(event) => setProductSort(event.target.value as ProductSort)}
                aria-label="Sort products"
                className="h-9 rounded-lg border border-slate-300 bg-slate-50 px-2 text-xs font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
              >
                <option value="name">Name (A–Z)</option>
                <option value="oldest">Oldest first</option>
                <option value="newest">Newest first</option>
                <option value="price-low">Price: Low to High</option>
                <option value="price-high">Price: High to Low</option>
                <option value="stock-low">Stock: Low to High</option>
                <option value="stock-high">Stock: High to Low</option>
              </select>
            </label>
          </div>
          <div className="flex flex-none items-center justify-end gap-2">
            <button type="button" onClick={() => {
              if (isAddingRow) { setIsAddingRow(false); setNewRowError(null); }
              else {
      setNewRow({ name: "", purchase: "", barcode: "", mrp: "", sale: "", size: "", stock: "" });
                setNewRowError(null);
                setIsAddingRow(true);
                requestAnimationFrame(() => newRowNameInputRef.current?.focus());
              }
            }} className="flex items-center gap-1.5 rounded-md border border-emerald-700 border-b-4 bg-emerald-600 px-3 py-2 text-xs font-semibold text-white shadow-md transition hover:bg-emerald-700 active:translate-y-0.5 active:border-b-2 active:shadow-sm"><Plus className="h-4 w-4" />{isAddingRow ? "Cancel Add" : "Add Product"}</button>
            <button type="button" onClick={handleExport} className="flex items-center gap-1.5 rounded-md border border-blue-700 border-b-4 bg-blue-600 px-3 py-2 text-xs font-semibold text-white shadow-md transition hover:bg-blue-700 active:translate-y-0.5 active:border-b-2 active:shadow-sm"><Download className="h-4 w-4" /> Export</button>
            <button type="button" onClick={() => importInputRef.current?.click()} disabled={importing} className="flex items-center gap-1.5 rounded-md border border-pink-700 border-b-4 bg-pink-600 px-3 py-2 text-xs font-semibold text-white shadow-md transition hover:bg-pink-700 active:translate-y-0.5 active:border-b-2 active:shadow-sm disabled:opacity-50"><Upload className="h-4 w-4" />{importing ? "Importing..." : "Import"}</button>
            <input ref={importInputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={handleImport} />
            <button type="button" onClick={() => { setNewCategory(""); setNewCategoryOpen(true); }} className="flex items-center gap-1.5 rounded-md border border-violet-700 border-b-4 bg-violet-600 px-3 py-2 text-xs font-semibold text-white shadow-md transition hover:bg-violet-700 active:translate-y-0.5 active:border-b-2 active:shadow-sm"><Tag className="h-4 w-4" /><Plus className="h-3 w-3" /> New Category</button>
          </div>
        </div>

        <div className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto border border-slate-300">
          <table className="w-full min-w-0 table-fixed border-collapse text-left">
            <colgroup>
              <col className="w-[18%]" />
              <col className="w-[10%]" />
              <col className="w-[13%]" />
              <col className="w-[8%]" />
              <col className="w-[8%]" />
              <col className="w-[7%]" />
              <col className="w-[6%]" />
              <col className="w-[10%]" />
              <col className="w-[8%]" />
              <col className="w-[12%]" />
            </colgroup>
            <thead className="sticky top-0 z-10 bg-slate-100">
              <tr className="text-[9px] text-slate-700 sm:text-[11px]">
                <th className="sticky left-0 z-20 border border-slate-300 bg-slate-100 px-1 py-2 font-semibold sm:px-2">Product</th>
                <th className="border border-slate-300 px-1 py-2 text-right font-semibold sm:px-2">Purchase (₹)</th>
                <th className="border border-slate-300 px-1 py-2 font-semibold sm:px-2">Barcode</th>
                <th className="border border-slate-300 px-1 py-2 text-right font-semibold sm:px-2">MRP (₹)</th>
                <th className="border border-slate-300 px-1 py-2 text-right font-semibold sm:px-2">Sale (₹)</th>
                <th className="border border-slate-300 px-1 py-2 font-semibold sm:px-2">Size</th>
                <th className="border border-slate-300 px-1 py-2 text-right font-semibold sm:px-2">Qty</th>
                <th className="border border-slate-300 px-1 py-2 text-center font-semibold sm:px-2">Update</th>
                <th className="border border-slate-300 px-1 py-2 text-center font-semibold sm:px-2">Delete</th>
                <th className="border border-slate-300 px-1 py-2 text-center font-semibold sm:px-2">Barcode</th>
              </tr>
            </thead>
            <tbody className="text-xs">
              {listLoading && !isAddingRow && (
                <tr>
                  <td colSpan={10} className="py-6 text-center text-slate-400">
                    Loading products...
                  </td>
                </tr>
              )}
              {!listLoading && listError && !isAddingRow && (
                <tr>
                  <td colSpan={10} className="py-6 text-center text-red-500">
                    {listError}
                  </td>
                </tr>
              )}
              {!listLoading && !listError && filteredProductList.length === 0 && !isAddingRow && (
                <tr>
                  <td colSpan={10} className="py-6 text-center text-slate-400">
                    No products found.
                  </td>
                </tr>
              )}
              {isAddingRow && (
                <>
                  <tr className="h-11 bg-amber-50">
                    <td className="sticky left-0 border border-slate-300 bg-amber-50 p-0">
                      <input
                        ref={newRowNameInputRef}
                        autoFocus
                        aria-label="Product name"
                        value={newRow.name}
                        onChange={(event) => setNewRow((row) => ({ ...row, name: event.target.value }))}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            newRowPurchaseInputRef.current?.focus();
                          }
                        }}
                        placeholder="Product name"
                        className="w-full min-w-0 bg-transparent px-1 py-2 text-[10px] outline-none focus:bg-white focus:ring-1 focus:ring-inset focus:ring-blue-500 sm:px-2 sm:text-xs"
                      />
                    </td>
                    <td className="border border-slate-300 p-0">
                      <input
                        ref={newRowPurchaseInputRef}
                        aria-label="Purchase price"
                        type="number"
                        min="0"
                        value={newRow.purchase}
                        onChange={(event) => setNewRow((row) => ({ ...row, purchase: event.target.value }))}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            if (newRow.barcode.trim()) {
                              newRowMrpInputRef.current?.focus();
                            } else {
                              newRowBarcodeInputRef.current?.focus();
                            }
                          }
                        }}
                        placeholder="Purchase"
                        className="w-full min-w-0 bg-transparent px-1 py-2 text-right text-[10px] outline-none focus:bg-white focus:ring-1 focus:ring-inset focus:ring-blue-500 sm:px-2 sm:text-xs"
                      />
                    </td>
                    <td className="border border-slate-300 p-0">
                      <input
                        ref={newRowBarcodeInputRef}
                        aria-label="Barcode"
                        value={newRow.barcode}
                        onChange={(event) => setNewRow((row) => ({ ...row, barcode: event.target.value }))}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            newRowMrpInputRef.current?.focus();
                          }
                        }}
                        placeholder="Barcode (optional)"
                        className="w-full min-w-0 bg-transparent px-1 py-2 text-[10px] outline-none focus:bg-white focus:ring-1 focus:ring-inset focus:ring-blue-500 sm:px-2 sm:text-xs"
                      />
                    </td>
                    <td className="border border-slate-300 p-0">
                      <input
                        ref={newRowMrpInputRef}
                        aria-label="MRP"
                        type="number"
                        min="0"
                        step="0.01"
                        value={newRow.mrp}
                        onChange={(event) => setNewRow((row) => ({ ...row, mrp: event.target.value }))}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            newRowSaleInputRef.current?.focus();
                          }
                        }}
                        placeholder="MRP"
                        className="w-full min-w-0 bg-transparent px-1 py-2 text-right text-[10px] outline-none focus:bg-white focus:ring-1 focus:ring-inset focus:ring-blue-500 sm:px-2 sm:text-xs"
                      />
                    </td>
                    <td className="border border-slate-300 p-0">
                      <input
                        ref={newRowSaleInputRef}
                        aria-label="Sale price"
                        type="number"
                        min="0"
                        step="0.01"
                        value={newRow.sale}
                        onChange={(event) => setNewRow((row) => ({ ...row, sale: event.target.value }))}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            newRowSizeInputRef.current?.focus();
                          }
                        }}
                        placeholder="Sale"
                        className="w-full min-w-0 bg-transparent px-1 py-2 text-right text-[10px] outline-none focus:bg-white focus:ring-1 focus:ring-inset focus:ring-blue-500 sm:px-2 sm:text-xs"
                      />
                    </td>
                    <td className="border border-slate-300 p-0">
                      <input
                        ref={newRowSizeInputRef}
                        aria-label="Size"
                        value={newRow.size}
                        onChange={(event) => setNewRow((row) => ({ ...row, size: event.target.value }))}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            newRowStockInputRef.current?.focus();
                          }
                        }}
                        placeholder="Size"
                        className="w-full min-w-0 bg-transparent px-1 py-2 text-[10px] outline-none focus:bg-white focus:ring-1 focus:ring-inset focus:ring-blue-500 sm:px-2 sm:text-xs"
                      />
                    </td>
                    <td className="border border-slate-300 p-0">
                      <input
                        ref={newRowStockInputRef}
                        aria-label="Quantity"
                        type="number"
                        min="0"
                        step="1"
                        value={newRow.stock}
                        onChange={(event) => setNewRow((row) => ({ ...row, stock: event.target.value }))}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            void saveNewProductRow();
                          }
                        }}
                        placeholder="Qty"
                        className="w-full min-w-0 bg-transparent px-1 py-2 text-right text-[10px] outline-none focus:bg-white focus:ring-1 focus:ring-inset focus:ring-blue-500 sm:px-2 sm:text-xs"
                      />
                    </td>
                    <td className="border border-slate-300 p-1">
                      <button type="button" onClick={() => void saveNewProductRow()} disabled={savingNewRow} className="w-full border border-blue-700 bg-blue-600 px-2 py-1.5 text-[10px] font-semibold text-white hover:bg-blue-700 disabled:opacity-50">{savingNewRow ? "Saving..." : "Save"}</button>
                    </td>
                    <td className="border border-slate-300 p-1">
                      <button type="button" onClick={() => { setIsAddingRow(false); setNewRowError(null); }} className="w-full border border-slate-300 bg-white px-2 py-1.5 text-[10px] font-semibold text-slate-600 hover:bg-slate-50">Cancel</button>
                    </td>
                    <td className="border border-slate-300 px-2 text-center text-slate-300">—</td>
                  </tr>
                  {newRowError && <tr><td colSpan={10} className="border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{newRowError}</td></tr>}
                </>
              )}
              {!listLoading &&
                !listError &&
                filteredProductList.map((p) => {
                  const record = productRecordFor(p.name);
                  const purchase = p.cost ?? record?.cost;
                  const salePrice = p.sale ?? record?.sale;
                  const barcode = (p.barcode ?? record?.barcode ?? "").trim();
                  const size = record?.unit?.trim() || p.unit?.trim() || "";

                  return (
                    <tr key={p.name} className="h-10 even:bg-slate-50 hover:bg-emerald-50">
                      {editableCell(
                        p,
                        "name",
                        p.name,
                        "sticky left-0 bg-inherit font-medium text-slate-800"
                      )}
                      {editableCell(
                        p,
                        "purchase",
                        purchase != null ? fmt(purchase) : missingDataCell,
                        "text-right tabular-nums text-slate-700"
                      )}
                      {editableCell(
                        p,
                        "barcode",
                        barcode || missingDataCell,
                        "text-slate-600"
                      )}
                      {editableCell(
                        p,
                        "mrp",
                        p.mrp > 0 ? fmt(p.mrp) : missingDataCell,
                        "text-right tabular-nums text-slate-700"
                      )}
                      {editableCell(
                        p,
                        "sale",
                        salePrice != null ? fmt(salePrice) : missingDataCell,
                        "text-right tabular-nums text-slate-700"
                      )}
                      {editableCell(
                        p,
                        "size",
                        size || missingDataCell,
                        "text-slate-600"
                      )}
                      {editableCell(
                        p,
                        "stock",
                        p.stock != null ? fmt(p.stock) : record?.stock != null ? fmt(record.stock) : missingDataCell,
                        "text-right tabular-nums text-slate-700"
                      )}
                      <td className="border border-slate-200 px-0.5 py-1 sm:px-1">
                        <button type="button" onClick={() => selectProductToForm(p)} className="w-full whitespace-normal border border-slate-300 bg-white px-0.5 py-1.5 text-[8px] font-semibold leading-tight text-blue-700 hover:bg-blue-50 sm:px-2 sm:text-[10px]">Update</button>
                      </td>
                      <td className="border border-slate-200 px-0.5 py-1 sm:px-1">
                        {p.inCatalog ? (
                          <button type="button" onClick={() => handleDeleteList(p)} className="w-full whitespace-normal border border-slate-300 bg-white px-0.5 py-1.5 text-[8px] font-semibold leading-tight text-red-600 hover:bg-red-50 sm:px-2 sm:text-[10px]">Delete</button>
                        ) : (
                          <button type="button" disabled className="w-full whitespace-normal border border-slate-200 bg-slate-50 px-0.5 py-1.5 text-[8px] font-semibold leading-tight text-slate-300 sm:px-2 sm:text-[10px]">Delete</button>
                        )}
                      </td>
                      <td className="border border-slate-200 px-0.5 py-1 sm:px-1">
                        {barcode ? (
                          <button type="button" onClick={() => handlePrintProductBarcode(p)} className="w-full whitespace-normal border border-slate-300 bg-white px-0.5 py-1.5 text-[8px] font-semibold leading-tight text-slate-700 hover:bg-slate-50 sm:px-2 sm:text-[10px]" title={`Print barcode tag for ${p.name}`}>Print</button>
                        ) : (
                          <button type="button" onClick={() => void handleGenerateQR(p)} disabled={generatingQrFor === p.name} className="w-full whitespace-normal border border-slate-300 bg-white px-0.5 py-1.5 text-[8px] font-semibold leading-tight text-emerald-700 hover:bg-emerald-50 disabled:opacity-50 sm:px-2 sm:text-[10px]" title={`Generate and save a QR code for ${p.name}`}>{generatingQrFor === p.name ? "Generating..." : "Generate"}</button>
                        )}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </div>}
      {newCategoryOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setNewCategoryOpen(false);
        }}>
          <section role="dialog" aria-modal="true" aria-labelledby="new-category-title" className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-5 shadow-xl">
            <h2 id="new-category-title" className="text-base font-bold text-slate-800">New Category</h2>
            <p className="mt-1 text-xs text-slate-500">Add a category to the product catalog.</p>
            <input autoFocus value={newCategory} onChange={(event) => setNewCategory(event.target.value)} onKeyDown={(event) => {
              if (event.key === "Enter") void handleAddCategory();
            }} placeholder="Category name" className={`${inputClass} mt-4`} />
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setNewCategoryOpen(false)} className="rounded-md border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50">Cancel</button>
              <button type="button" onClick={() => void handleAddCategory()} disabled={!newCategory.trim()} className="rounded-md bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50">Save Category</button>
            </div>
          </section>
        </div>
      )}
    </AppShell>
  );
}
