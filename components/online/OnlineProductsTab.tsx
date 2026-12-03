"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ArrowDownToLine,
  Edit3,
  Image as ImageIcon,
  Package,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import {
  deleteOnlineProductFromFirebaseAndSupabase,
  saveOnlineProductToFirebaseAndSupabase,
  type MergedOnlineProduct,
  type ShopInventoryItem,
} from "@/lib/online-sync";
import {
  ONLINE_CATEGORIES,
  type OnlineCategory,
  type OnlineGalleryImage,
  type OnlineProduct,
} from "@/lib/online-types";

type ProductFormState = {
  productName: string;
  slug: string;
  price: string;
  sellingPrice: string;
  category: string;
  image: string;
  quantity: string;
};

const EMPTY_FORM: ProductFormState = {
  productName: "",
  slug: "",
  price: "",
  sellingPrice: "",
  category: "",
  image: "",
  quantity: "",
};

const makeSlug = (s: string) =>
  s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export default function OnlineProductsTab({
  products,
  categories,
  shopInventory,
  galleryImages,
  loading,
  categoryFilter,
  pendingNewProductImage,
  onClearPendingNewProductImage,
  onCategoryFilterChange,
  onProductsChange,
  onReload,
}: {
  products: MergedOnlineProduct[];
  categories?: OnlineCategory[];
  shopInventory: ShopInventoryItem[];
  galleryImages: OnlineGalleryImage[];
  loading: boolean;
  categoryFilter: string;
  pendingNewProductImage?: string | null;
  onClearPendingNewProductImage?: () => void;
  onCategoryFilterChange: (cat: string) => void;
  onProductsChange: (next: MergedOnlineProduct[]) => void;
  onReload: () => Promise<void>;
}) {
  const { showToast, confirmAction } = useToast();
  const [query, setQuery] = useState("");
  const [shopImportOpen, setShopImportOpen] = useState(false);
  const [shopQuery, setShopQuery] = useState("");

  const [addOpen, setAddOpen] = useState(false);
  const [addForm, setAddForm] = useState<ProductFormState>(EMPTY_FORM);
  const [addSaving, setAddSaving] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState<ProductFormState>(EMPTY_FORM);
  const [editSaving, setEditSaving] = useState(false);

  useEffect(() => {
    if (!pendingNewProductImage) return;
    setAddForm({
      ...EMPTY_FORM,
      category: categoryFilter !== "ALL" ? categoryFilter : "",
      image: pendingNewProductImage,
    });
    setAddOpen(true);
    onClearPendingNewProductImage?.();
  }, [pendingNewProductImage, categoryFilter, onClearPendingNewProductImage]);

  const galleryPickerItems = useMemo(() => {
    const items: Array<{ key: string; url: string; label: string }> = [];
    const seen = new Set<string>();
    for (const g of galleryImages) {
      const url = g.url.trim();
      if (!url || seen.has(url.toLowerCase())) continue;
      seen.add(url.toLowerCase());
      items.push({ key: g.id, url, label: g.label || "Saved" });
    }
    for (const p of products) {
      const url = (p.image || "").trim();
      if (!url || seen.has(url.toLowerCase())) continue;
      seen.add(url.toLowerCase());
      items.push({ key: p.slug, url, label: p.name });
    }
    return items;
  }, [galleryImages, products]);

  const categoryOptions = useMemo(() => {
    const names = new Set<string>(
      (categories && categories.length > 0 ? categories : ONLINE_CATEGORIES).map(
        (c) => c.name
      )
    );
    products.forEach((p) => {
      if (p.category) names.add(p.category);
    });
    return Array.from(names);
  }, [categories, products]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (
        categoryFilter !== "ALL" &&
        (p.category || "").toLowerCase().trim() !== categoryFilter.toLowerCase().trim()
      ) {
        return false;
      }
      if (!q) return true;
      return [p.name, p.slug, p.category].some((v) =>
        (v || "").toLowerCase().includes(q)
      );
    });
  }, [products, query, categoryFilter]);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!addForm.productName.trim() || !addForm.slug.trim() || !addForm.price) {
      showToast("error", "Product name, slug, and MRP price are required.");
      return;
    }

    setAddSaving(true);
    try {
      const selling = addForm.sellingPrice || addForm.price;
      const res = await fetch("/api/online/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          data: {
            productName: addForm.productName.trim(),
            name: addForm.productName.trim(),
            slug: addForm.slug.trim(),
            price: addForm.price,
            sellingPrice: selling,
            category: addForm.category,
            categorySlug: addForm.category,
            image: addForm.image.trim(),
            quantity: Number(addForm.quantity) || 0,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok || json.status === "error") {
        throw new Error(json?.error || json?.message || "Failed to add product");
      }

      const mrp = Number(addForm.price);
      const sp = Number(selling);
      const discountPercent = mrp > 0 && sp ? Math.round(((mrp - sp) / mrp) * 100) : 0;

      const createdProduct: OnlineProduct = {
        name: addForm.productName.trim(),
        slug: addForm.slug.trim(),
        price: mrp,
        sellingPrice: sp,
        discountPercent,
        category: addForm.category || undefined,
        image: addForm.image.trim(),
        quantity: Number(addForm.quantity) || 0,
      };
      await saveOnlineProductToFirebaseAndSupabase(createdProduct);

      onProductsChange([...products, { ...createdProduct, syncedToFirebase: true }]);
      setAddOpen(false);
      setAddForm(EMPTY_FORM);
      showToast("success", "Online product saved & synced to Google Sheet, Firebase & Supabase.");
    } catch (err: unknown) {
      showToast("error", err instanceof Error ? err.message : "Failed to add product");
    } finally {
      setAddSaving(false);
    }
  };

  const handleUpdate = async (e: FormEvent) => {
    e.preventDefault();
    setEditSaving(true);
    try {
      const selling = editForm.sellingPrice || editForm.price;
      const res = await fetch("/api/online/products", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          data: {
            productName: editForm.productName.trim(),
            name: editForm.productName.trim(),
            slug: editForm.slug,
            price: editForm.price,
            sellingPrice: selling,
            category: editForm.category,
            categorySlug: editForm.category,
            image: editForm.image.trim(),
            quantity: Number(editForm.quantity) || 0,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok || json.status === "error") {
        throw new Error(json?.error || json?.message || "Failed to update product");
      }

      const mrp = Number(editForm.price);
      const sp = Number(selling);
      const discountPercent = mrp > 0 && sp ? Math.round(((mrp - sp) / mrp) * 100) : 0;

      const updatedProduct: OnlineProduct = {
        name: editForm.productName.trim(),
        slug: editForm.slug,
        price: mrp,
        sellingPrice: sp,
        discountPercent,
        category: editForm.category || undefined,
        image: editForm.image.trim(),
        quantity: Number(editForm.quantity) || 0,
      };
      await saveOnlineProductToFirebaseAndSupabase(updatedProduct);

      onProductsChange(
        products.map((p) =>
          p.slug === editForm.slug
            ? {
                ...p,
                ...updatedProduct,
                syncedToFirebase: true,
              }
            : p
        )
      );
      setEditOpen(false);
      showToast("success", "Online product updated across Sheet, Firebase & Supabase.");
    } catch (err: unknown) {
      showToast("error", err instanceof Error ? err.message : "Failed to update product");
    } finally {
      setEditSaving(false);
    }
  };

  const handleDelete = async (product: OnlineProduct) => {
    const ok = await confirmAction({
      title: `Delete "${product.name}"?`,
      message: `This will remove "${product.name}" (${product.slug}) from the Kherwal Bazaar Online Google Sheet catalog.`,
      confirmLabel: "Delete Product",
      cancelLabel: "Keep it",
      tone: "danger",
    });
    if (!ok) return;

    try {
      const res = await fetch(
        `/api/online/products?slug=${encodeURIComponent(product.slug)}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok || json.status === "error") {
        throw new Error(json?.error || json?.message || "Failed to delete product");
      }
      await deleteOnlineProductFromFirebaseAndSupabase(product.slug);
      onProductsChange(products.filter((p) => p.slug !== product.slug));
      showToast("success", `"${product.name}" deleted from Sheet, Firebase & Supabase.`);
    } catch (err: unknown) {
      showToast("error", err instanceof Error ? err.message : "Failed to delete product");
    }
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search online product name, slug, category..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => onCategoryFilterChange(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value="ALL">All Categories ({products.length})</option>
            {categoryOptions.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void onReload()}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Sync All
          </button>
          {shopInventory.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setShopQuery("");
                setShopImportOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
            >
              <ArrowDownToLine className="h-3.5 w-3.5" />
              Import from Shop ({shopInventory.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setAddForm({
                ...EMPTY_FORM,
                category: categoryFilter !== "ALL" ? categoryFilter : "",
              });
              setAddOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Online Product
          </button>
        </div>
      </div>

      {/* Product Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th className="p-3 text-left w-10">#</th>
              <th className="p-3 text-left w-16">Image</th>
              <th className="p-3 text-left">Product / Slug</th>
              <th className="p-3 text-left">Category</th>
              <th className="p-3 text-right">MRP</th>
              <th className="p-3 text-right text-emerald-700">Selling Price</th>
              <th className="p-3 text-right">Qty</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={8} className="p-8 text-center text-slate-500">
                  Loading products from Kherwal Bazaar Online Google Sheet...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-10 text-center text-slate-500">
                  <Package className="mx-auto mb-2 h-7 w-7 text-slate-300" />
                  No online products matched.
                </td>
              </tr>
            ) : (
              filtered.map((p, idx) => (
                <tr
                  key={`${p.slug}-${idx}`}
                  className="border-t border-slate-100 hover:bg-slate-50/70"
                >
                  <td className="p-3 text-slate-400">{idx + 1}</td>
                  <td className="p-3">
                    <div className="h-11 w-11 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                      {p.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={p.image}
                          alt={p.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[10px] font-bold text-slate-400">
                          IMG
                        </div>
                      )}
                    </div>
                  </td>
                  <td className="p-3">
                    <p className="font-semibold text-slate-900">{p.name}</p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-[11px] text-slate-500">{p.slug}</p>
                      {p.shopName && (
                        <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                          Shop Stock: {p.shopStock ?? 0}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="p-3">
                    <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                      {p.category || "Uncategorized"}
                    </span>
                  </td>
                  <td className="p-3 text-right text-slate-400 line-through">
                    ₹{p.price}
                  </td>
                  <td className="p-3 text-right">
                    <span className="font-bold text-emerald-700">
                      ₹{p.sellingPrice || p.price}
                    </span>
                    {p.discountPercent && p.discountPercent > 0 ? (
                      <span className="ml-1.5 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                        {p.discountPercent}% off
                      </span>
                    ) : null}
                  </td>
                  <td className="p-3 text-right font-semibold text-slate-700">
                    {p.quantity ?? "—"}
                  </td>
                  <td className="p-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditForm({
                            productName: p.name,
                            slug: p.slug,
                            price: String(p.price),
                            sellingPrice: String(p.sellingPrice || p.price),
                            category: p.category || "",
                            image: p.image || "",
                            quantity: p.quantity !== undefined ? String(p.quantity) : "",
                          });
                          setEditOpen(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        <Edit3 className="h-3 w-3" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(p)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 font-semibold text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3 w-3" />
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Add Modal */}
      {addOpen && (
        <ProductModal
          title="Add Online Product"
          submitLabel={addSaving ? "Saving..." : "Save to Google Sheet"}
          form={addForm}
          saving={addSaving}
          slugEditable={true}
          categoryOptions={categoryOptions}
          galleryItems={galleryPickerItems}
          onChange={(next) => {
            setAddForm((prev) => ({
              ...next,
              slug:
                next.productName !== prev.productName
                  ? makeSlug(next.productName)
                  : next.slug,
            }));
          }}
          onClose={() => setAddOpen(false)}
          onSubmit={handleAdd}
        />
      )}

      {/* Edit Modal */}
      {editOpen && (
        <ProductModal
          title={`Edit Online Product: ${editForm.slug}`}
          submitLabel={editSaving ? "Updating..." : "Update Google Sheet"}
          form={editForm}
          saving={editSaving}
          slugEditable={false}
          categoryOptions={categoryOptions}
          galleryItems={galleryPickerItems}
          onChange={setEditForm}
          onClose={() => setEditOpen(false)}
          onSubmit={handleUpdate}
        />
      )}

      {/* Import from Shop Inventory Modal */}
      {shopImportOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setShopImportOpen(false);
          }}
        >
          <div className="w-full max-w-xl rounded-2xl bg-white p-5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Import from Shop Inventory (Firebase)
                </h3>
                <p className="text-xs text-slate-500">
                  Pick any product from your Udhar Shop catalog to publish online.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShopImportOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={shopQuery}
                onChange={(e) => setShopQuery(e.target.value)}
                placeholder="Search shop products..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200">
              {shopInventory
                .filter((item) => {
                  const q = shopQuery.trim().toLowerCase();
                  return (
                    !q ||
                    item.name.toLowerCase().includes(q) ||
                    (item.category || "").toLowerCase().includes(q)
                  );
                })
                .map((item) => (
                  <div
                    key={item.name}
                    className="flex items-center justify-between gap-3 px-3 py-2.5 text-xs hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-bold text-slate-900">{item.name}</p>
                      <p className="text-[11px] text-slate-500">
                        MRP ₹{item.mrp} • Sale ₹{item.sale} • Stock {item.stock}
                        {item.category ? ` • ${item.category}` : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAddForm({
                          productName: item.name,
                          slug: makeSlug(item.name),
                          price: String(item.mrp || item.sale || 0),
                          sellingPrice: String(item.sale || item.mrp || 0),
                          category: item.category || "",
                          image: "",
                          quantity: String(item.stock || 0),
                        });
                        setShopImportOpen(false);
                        setAddOpen(true);
                      }}
                      className="shrink-0 rounded-lg bg-indigo-600 px-3 py-1.5 font-semibold text-white hover:bg-indigo-700"
                    >
                      Use Product
                    </button>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ProductModal({
  title,
  submitLabel,
  form,
  saving,
  slugEditable,
  categoryOptions,
  galleryItems,
  onChange,
  onClose,
  onSubmit,
}: {
  title: string;
  submitLabel: string;
  form: ProductFormState;
  saving: boolean;
  slugEditable: boolean;
  categoryOptions: string[];
  galleryItems: Array<{ key: string; url: string; label: string }>;
  onChange: (next: ProductFormState) => void;
  onClose: () => void;
  onSubmit: (e: FormEvent) => void;
}) {
  const [showGallery, setShowGallery] = useState(false);
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="mb-1 block font-semibold text-slate-700">
                Product Name *
              </label>
              <input
                type="text"
                value={form.productName}
                onChange={(e) => onChange({ ...form, productName: e.target.value })}
                placeholder="e.g. Santhali Traditional Shirt"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                required
              />
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-700">Slug *</label>
              <input
                type="text"
                value={form.slug}
                disabled={!slugEditable}
                onChange={(e) => onChange({ ...form, slug: makeSlug(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 disabled:text-slate-500"
                required
              />
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-700">Category</label>
              <select
                value={form.category}
                onChange={(e) => onChange({ ...form, category: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              >
                <option value="">Select category</option>
                {categoryOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-700">MRP Price (₹) *</label>
              <input
                type="number"
                step="0.01"
                min={0}
                value={form.price}
                onChange={(e) => onChange({ ...form, price: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                required
              />
            </div>

            <div>
              <label className="mb-1 block font-semibold text-emerald-700">
                Selling Price (₹) *
              </label>
              <input
                type="number"
                step="0.01"
                min={0}
                value={form.sellingPrice}
                onChange={(e) => onChange({ ...form, sellingPrice: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                required
              />
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-700">Quantity</label>
              <input
                type="number"
                min={0}
                value={form.quantity}
                onChange={(e) => onChange({ ...form, quantity: e.target.value })}
                placeholder="0"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="font-semibold text-slate-700">Image URL</label>
                {galleryItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowGallery((prev) => !prev)}
                    className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline"
                  >
                    <ImageIcon className="h-3 w-3" />
                    {showGallery ? "Hide Gallery" : "Choose from Gallery"}
                  </button>
                )}
              </div>
              <input
                type="url"
                value={form.image}
                onChange={(e) => onChange({ ...form, image: e.target.value })}
                placeholder="https://..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          {showGallery && galleryItems.length > 0 && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-2.5 space-y-2">
              <p className="text-[11px] font-bold text-indigo-900">
                Click any image from Gallery to use it:
              </p>
              <div className="grid max-h-40 grid-cols-5 gap-2 overflow-y-auto pr-1">
                {galleryItems.map((img) => {
                  const selected =
                    form.image.trim().toLowerCase() === img.url.toLowerCase();
                  return (
                    <button
                      key={img.key}
                      type="button"
                      onClick={() => {
                        onChange({ ...form, image: img.url });
                        setShowGallery(false);
                      }}
                      title={img.label}
                      className={`group overflow-hidden rounded-lg border-2 bg-white text-left transition ${
                        selected
                          ? "border-indigo-600 ring-2 ring-indigo-300"
                          : "border-slate-200 hover:border-indigo-400"
                      }`}
                    >
                      <div className="aspect-square w-full bg-slate-100">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={img.url}
                          alt={img.label}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <p className="truncate px-1 py-0.5 text-[9px] font-medium text-slate-700">
                        {img.label}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {form.image.trim() && (
            <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={form.image.trim()}
                alt="Preview"
                className="h-12 w-12 rounded-md object-cover border border-slate-200"
              />
              <span className="text-[11px] text-slate-500">Image Preview</span>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
