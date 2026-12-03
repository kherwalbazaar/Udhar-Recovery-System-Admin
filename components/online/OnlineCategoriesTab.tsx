"use client";

import { useMemo, useState, type FormEvent } from "react";
import { ArrowRight, FolderTree, Plus, Trash2, X } from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import {
  deleteOnlineCategoryFromDb,
  saveOnlineCategoryToDb,
} from "@/lib/online-sync";
import type { OnlineCategory, OnlineProduct } from "@/lib/online-types";

const makeCategoryId = (name: string) =>
  name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export default function OnlineCategoriesTab({
  categories,
  products,
  onCategoriesChange,
  onSelectCategory,
}: {
  categories: OnlineCategory[];
  products: OnlineProduct[];
  onCategoriesChange: (next: OnlineCategory[]) => void;
  onSelectCategory: (categoryName: string) => void;
}) {
  const { showToast, confirmAction } = useToast();
  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [image, setImage] = useState("");
  const [saving, setSaving] = useState(false);

  const categoryStats = useMemo(() => {
    const counts = new Map<string, number>();
    products.forEach((p) => {
      const key = (p.category || "").trim().toLowerCase();
      if (!key) return;
      counts.set(key, (counts.get(key) || 0) + 1);
    });

    return categories.map((cat) => ({
      ...cat,
      count:
        counts.get(cat.name.toLowerCase()) ||
        counts.get(cat.id.toLowerCase()) ||
        0,
    }));
  }, [categories, products]);

  const handleAddCategory = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const id = makeCategoryId(cleanName);
    if (!cleanName || !id) {
      showToast("error", "Category name is required.");
      return;
    }
    if (categories.some((c) => c.id.toLowerCase() === id)) {
      showToast("error", `Category "${cleanName}" already exists.`);
      return;
    }

    setSaving(true);
    try {
      const newCat: OnlineCategory = {
        id,
        name: cleanName,
        subtitle: subtitle.trim() || "Online Store",
        color: "bg-indigo-500",
        image: image.trim(),
      };
      await saveOnlineCategoryToDb(newCat);
      onCategoriesChange([...categories, newCat]);
      setName("");
      setSubtitle("");
      setImage("");
      setAddOpen(false);
      showToast("success", `Category "${cleanName}" saved to Firebase & Supabase.`);
    } catch (err: unknown) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Failed to save category"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCategory = async (cat: OnlineCategory) => {
    const ok = await confirmAction({
      title: `Delete category "${cat.name}"?`,
      message: "This removes the category from Firebase and Supabase.",
      confirmLabel: "Delete",
      cancelLabel: "Keep it",
      tone: "danger",
    });
    if (!ok) return;

    try {
      await deleteOnlineCategoryFromDb(cat.id);
      onCategoriesChange(categories.filter((c) => c.id !== cat.id));
      showToast("success", `Category "${cat.name}" deleted.`);
    } catch (err: unknown) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Failed to delete category"
      );
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
        <div className="flex items-center gap-2">
          <FolderTree className="h-4 w-4 text-indigo-600" />
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Online Store Categories ({categoryStats.length})
            </h2>
            <p className="text-xs text-slate-500">
              Synced with Firebase &amp; Supabase. Click any category to view its products.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          Add Category
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {categoryStats.map((cat) => (
          <div
            key={cat.id}
            className="group flex items-center gap-3.5 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm transition hover:border-indigo-300 hover:shadow-md"
          >
            <button
              type="button"
              onClick={() => onSelectCategory(cat.name)}
              className="flex min-w-0 flex-1 items-center gap-3.5 text-left"
            >
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                {cat.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={cat.image}
                    alt={cat.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div
                    className={`flex h-full w-full items-center justify-center text-base font-bold text-white ${cat.color}`}
                  >
                    {cat.name.charAt(0).toUpperCase()}
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="truncate text-sm font-bold text-slate-900">
                    {cat.name}
                  </h3>
                  <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700">
                    {cat.count} {cat.count === 1 ? "item" : "items"}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">{cat.subtitle}</p>
                <div className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 transition-transform group-hover:translate-x-0.5">
                  <span>View products</span>
                  <ArrowRight className="h-3 w-3" />
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => void handleDeleteCategory(cat)}
              aria-label={`Delete ${cat.name}`}
              title="Delete category"
              className="self-start rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>

      {addOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setAddOpen(false);
          }}
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Add Category</h3>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAddCategory} className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Category Name *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Footwear"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  required
                  autoFocus
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Subtitle
                </label>
                <input
                  type="text"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="e.g. Sandals & Shoes"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Image URL
                </label>
                <input
                  type="url"
                  value={image}
                  onChange={(e) => setImage(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save Category"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
