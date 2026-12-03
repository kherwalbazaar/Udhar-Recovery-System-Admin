"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  Copy,
  Image as ImageIcon,
  Link2,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import {
  deleteOnlineGalleryFromFirebaseAndSupabase,
  saveOnlineGalleryToFirebaseAndSupabase,
} from "@/lib/online-sync";
import type { OnlineGalleryImage, OnlineProduct } from "@/lib/online-types";

type DisplayImage = {
  key: string;
  id?: string;
  url: string;
  title: string;
  source: "saved" | "product";
  subtitle: string;
};

export default function OnlineGalleryTab({
  products,
  galleryImages,
  loading,
  onGalleryChange,
  onUseForNewProduct,
}: {
  products: OnlineProduct[];
  galleryImages: OnlineGalleryImage[];
  loading: boolean;
  onGalleryChange: (next: OnlineGalleryImage[]) => void;
  onUseForNewProduct: (url: string) => void;
}) {
  const { showToast, confirmAction } = useToast();
  const [addOpen, setAddOpen] = useState(false);
  const [urlInput, setUrlInput] = useState("");
  const [labelInput, setLabelInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "saved" | "product">("all");

  const combinedImages = useMemo<DisplayImage[]>(() => {
    const items: DisplayImage[] = [];
    const seen = new Set<string>();

    for (const g of galleryImages) {
      const clean = g.url.trim();
      if (!clean) continue;
      seen.add(clean.toLowerCase());
      items.push({
        key: `saved-${g.id}`,
        id: g.id,
        url: clean,
        title: g.label || "Saved Image",
        source: "saved",
        subtitle: "Saved Gallery Link",
      });
    }

    for (const p of products) {
      const clean = (p.image || "").trim();
      if (!clean || seen.has(clean.toLowerCase())) continue;
      seen.add(clean.toLowerCase());
      items.push({
        key: `prod-${p.slug}`,
        url: clean,
        title: p.name,
        source: "product",
        subtitle: p.category ? `Product • ${p.category}` : "Product Image",
      });
    }

    return items;
  }, [galleryImages, products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return combinedImages.filter((item) => {
      if (filter !== "all" && item.source !== filter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.url.toLowerCase().includes(q)
      );
    });
  }, [combinedImages, filter, search]);

  const handleSaveLink = async (e: FormEvent) => {
    e.preventDefault();
    const url = urlInput.trim();
    if (!url) {
      showToast("error", "Please paste an image URL first.");
      return;
    }

    setSaving(true);
    try {
      let savedImg: OnlineGalleryImage | null = null;
      try {
        const res = await fetch("/api/online/gallery", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url, label: labelInput.trim() }),
        });
        const json = await res.json();
        if (res.ok && json?.image) {
          savedImg = json.image as OnlineGalleryImage;
        }
      } catch {
        // Fallback directly to Firebase + Supabase below
      }

      if (!savedImg) {
        savedImg = {
          id: `IMG-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          url,
          label: labelInput.trim() || undefined,
          createdAt: new Date().toISOString(),
        };
      }

      await saveOnlineGalleryToFirebaseAndSupabase(savedImg);
      const already = galleryImages.some((g) => g.id === savedImg.id);
      if (!already) {
        onGalleryChange([savedImg, ...galleryImages]);
      }
      setUrlInput("");
      setLabelInput("");
      setAddOpen(false);
      showToast("success", "Image link saved & synced to Firebase + Supabase.");
    } catch (err: unknown) {
      showToast("error", err instanceof Error ? err.message : "Failed to save image");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSaved = async (item: DisplayImage) => {
    if (!item.id) return;
    const ok = await confirmAction({
      title: `Remove "${item.title}" from Image Gallery?`,
      message: "This removes the saved image link from your Gallery list.",
      confirmLabel: "Remove",
      cancelLabel: "Keep it",
      tone: "danger",
    });
    if (!ok) return;

    try {
      const res = await fetch(
        `/api/online/gallery?id=${encodeURIComponent(item.id)}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json?.error || "Failed to delete image");
      }
      await deleteOnlineGalleryFromFirebaseAndSupabase(item.id);
      onGalleryChange(galleryImages.filter((g) => g.id !== item.id));
      showToast("success", "Image removed from Gallery, Firebase & Supabase.");
    } catch (err: unknown) {
      showToast("error", err instanceof Error ? err.message : "Failed to delete image");
    }
  };

  const handleCopy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      showToast("success", "Image link copied.");
    } catch {
      showToast("info", url);
    }
  };

  return (
    <div className="space-y-4">
      {/* Image Gallery Header with Add Image Link option inside */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
        <div>
          <h2 className="text-base font-extrabold text-slate-900">Image Gallery</h2>
          <p className="text-xs text-slate-500">
            View all product images, paste &amp; save image links, and pick them when adding products.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          Add Product Image
        </button>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "all" as const, label: `All Images (${combinedImages.length})` },
            {
              id: "saved" as const,
              label: `Saved Links (${
                combinedImages.filter((i) => i.source === "saved").length
              })`,
            },
            {
              id: "product" as const,
              label: `Product Images (${
                combinedImages.filter((i) => i.source === "product").length
              })`,
            },
          ].map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setFilter(btn.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                filter === btn.id
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>

        <div className="relative min-w-[220px] flex-1 max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search images..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      </div>

      {/* Gallery Grid */}
      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
          Loading gallery images...
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-10 text-center">
          <ImageIcon className="mb-2 h-8 w-8 text-slate-300" />
          <p className="text-sm font-semibold text-slate-700">No images found</p>
          <p className="mt-1 text-xs text-slate-500">
            Click &ldquo;+ Add Product Image&rdquo; above to paste and save a product image link.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {filtered.map((item) => (
            <div
              key={item.key}
              className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs transition hover:shadow-md"
            >
              <div className="relative aspect-square w-full bg-slate-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.url}
                  alt={item.title}
                  className="h-full w-full object-cover"
                />
                <span
                  className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-[10px] font-bold shadow-xs ${
                    item.source === "saved"
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-900/80 text-white"
                  }`}
                >
                  {item.source === "saved" ? "Saved" : "Product"}
                </span>
              </div>

              <div className="flex flex-1 flex-col justify-between p-2.5 space-y-2">
                <div>
                  <p className="truncate text-xs font-bold text-slate-900">
                    {item.title}
                  </p>
                  <p className="truncate text-[10px] text-slate-500">{item.subtitle}</p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onUseForNewProduct(item.url)}
                    className="flex-1 rounded-lg bg-indigo-600 px-2 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-700"
                    title="Create a new product with this image"
                  >
                    Use in Product
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopy(item.url)}
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                    title="Copy image URL"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  {item.source === "saved" && item.id && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteSaved(item)}
                      className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                      title="Delete saved link"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add Image Link Modal inside Image Gallery */}
      {addOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setAddOpen(false);
          }}
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Link2 className="h-4 w-4 text-indigo-600" />
                <h3 className="text-base font-bold text-slate-900">
                  Add Product Image
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveLink} className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Image Link *
                </label>
                <input
                  type="url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="Paste image link here (https://...)"
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  required
                  autoFocus
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Label (optional)
                </label>
                <input
                  type="text"
                  value={labelInput}
                  onChange={(e) => setLabelInput(e.target.value)}
                  placeholder="Label (optional, e.g. Red Shirt)"
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {urlInput.trim() && (
                <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-white">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={urlInput.trim()}
                      alt="Preview"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-800">
                      {labelInput.trim() || "Live Preview"}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">
                      {urlInput.trim()}
                    </p>
                  </div>
                </div>
              )}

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
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {saving ? "Saving..." : "Save Image"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
