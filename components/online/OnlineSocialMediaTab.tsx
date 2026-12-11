"use client";

import { useState, type FormEvent } from "react";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ExternalLink,
  Globe,
  Image as ImageIcon,
  Link2,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Share2,
  Smartphone,
  Trash2,
  Upload,
} from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import {
  DEFAULT_SOCIAL_LINKS,
  saveOnlineSocialLinks,
  type OnlineSocialStorageSource,
} from "@/lib/online-social-links";
import type {
  OnlineSocialLink,
  OnlineSocialPlatform,
  OnlineSocialVisibility,
} from "@/lib/online-types";

type PlatformPreset = {
  id: OnlineSocialPlatform;
  label: string;
  defaultName: string;
  defaultTooltip: string;
  defaultVisibility: OnlineSocialVisibility;
  placeholderUrl: string;
  bgClass: string;
};

const PLATFORM_PRESETS: PlatformPreset[] = [
  {
    id: "whatsapp",
    label: "WhatsApp",
    defaultName: "WhatsApp",
    defaultTooltip: "Chat with us on WhatsApp",
    defaultVisibility: "all",
    placeholderUrl: "https://wa.me/919583252256",
    bgClass: "bg-[#25D366] text-white",
  },
  {
    id: "instagram",
    label: "Instagram",
    defaultName: "Instagram",
    defaultTooltip: "Follow us on Instagram",
    defaultVisibility: "all",
    placeholderUrl: "https://instagram.com/yourhandle",
    bgClass: "bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF] text-white",
  },
  {
    id: "youtube",
    label: "YouTube",
    defaultName: "YouTube",
    defaultTooltip: "Visit our official YouTube channel",
    defaultVisibility: "all",
    placeholderUrl: "https://youtube.com/@yourchannel",
    bgClass: "bg-[#FF0000] text-white",
  },
  {
    id: "playstore",
    label: "Play Store",
    defaultName: "Google Play",
    defaultTooltip: "Get Kherwal Bazaar on Google Play",
    defaultVisibility: "all",
    placeholderUrl: "https://play.google.com/store/apps/details?id=...",
    bgClass: "bg-white text-slate-900 border border-slate-200",
  },
  {
    id: "website",
    label: "Website",
    defaultName: "Website",
    defaultTooltip: "Open Kherwal Bazaar Website",
    defaultVisibility: "all",
    placeholderUrl: "https://kherwalbazaar.in",
    bgClass: "bg-slate-800 text-white",
  },
  {
    id: "facebook",
    label: "Facebook",
    defaultName: "Facebook",
    defaultTooltip: "Follow us on Facebook",
    defaultVisibility: "all",
    placeholderUrl: "https://facebook.com/yourpage",
    bgClass: "bg-[#1877F2] text-white",
  },
  {
    id: "telegram",
    label: "Telegram",
    defaultName: "Telegram",
    defaultTooltip: "Join us on Telegram",
    defaultVisibility: "all",
    placeholderUrl: "https://t.me/yourchannel",
    bgClass: "bg-[#229ED9] text-white",
  },
  {
    id: "x",
    label: "X (Twitter)",
    defaultName: "X",
    defaultTooltip: "Follow us on X",
    defaultVisibility: "all",
    placeholderUrl: "https://x.com/yourhandle",
    bgClass: "bg-slate-950 text-white",
  },
  {
    id: "custom",
    label: "Custom",
    defaultName: "Custom Link",
    defaultTooltip: "Open link",
    defaultVisibility: "all",
    placeholderUrl: "https://example.com",
    bgClass: "bg-indigo-600 text-white",
  },
];

function PlatformBrandIcon({
  platform,
  iconType,
  iconUrl,
  className = "h-4 w-4",
}: {
  platform: OnlineSocialPlatform;
  iconType?: "preset" | "image";
  iconUrl?: string;
  className?: string;
}) {
  if (iconType === "image" && iconUrl) {
    return (
      <img
        src={iconUrl}
        alt=""
        className={`${className} rounded object-cover`}
      />
    );
  }

  switch (platform) {
    case "whatsapp":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
          <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.15 1.59 5.96L0 24l6.33-1.66a11.86 11.86 0 0 0 5.73 1.46h.01c6.56 0 11.9-5.34 11.9-11.9 0-3.18-1.24-6.17-3.45-8.42ZM12.07 21.79h-.01a9.86 9.86 0 0 1-5.03-1.38l-.36-.21-3.76.99 1-3.66-.24-.38a9.85 9.85 0 0 1-1.51-5.25c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.13 1.03 7 2.9a9.82 9.82 0 0 1 2.89 7c0 5.45-4.44 9.88-9.88 9.88Zm5.42-7.4c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.38-1.47-.88-.78-1.47-1.75-1.64-2.05-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35Z" />
        </svg>
      );
    case "instagram":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
          <path d="M7.75 2h8.5A5.75 5.75 0 0 1 22 7.75v8.5A5.75 5.75 0 0 1 16.25 22h-8.5A5.75 5.75 0 0 1 2 16.25v-8.5A5.75 5.75 0 0 1 7.75 2Zm0 1.8A3.95 3.95 0 0 0 3.8 7.75v8.5a3.95 3.95 0 0 0 3.95 3.95h8.5a3.95 3.95 0 0 0 3.95-3.95v-8.5a3.95 3.95 0 0 0-3.95-3.95h-8.5Zm9.65 1.45a1.15 1.15 0 1 1 0 2.3 1.15 1.15 0 0 1 0-2.3ZM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 1.8a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4Z" />
        </svg>
      );
    case "youtube":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
          <path d="M23.5 6.19a3.02 3.02 0 0 0-2.12-2.14C19.5 3.54 12 3.54 12 3.54s-7.5 0-9.38.51A3.02 3.02 0 0 0 .5 6.19 31.3 31.3 0 0 0 0 12a31.3 31.3 0 0 0 .5 5.81 3.02 3.02 0 0 0 2.12 2.14c1.88.51 9.38.51 9.38.51s7.5 0 9.38-.51a3.02 3.02 0 0 0 2.12-2.14A31.3 31.3 0 0 0 24 12a31.3 31.3 0 0 0-.5-5.81ZM9.55 15.57V8.43L15.82 12l-6.27 3.57Z" />
        </svg>
      );
    case "playstore":
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
          <path
            fill="#4285F4"
            d="M3.61 1.814 13.793 12 3.61 22.186a1.73 1.73 0 0 1-.466-1.193V3.007c0-.463.175-.884.466-1.193Z"
          />
          <path
            fill="#34A853"
            d="m17.303 8.49-3.51 3.51-10.183-10.186c.418-.39 1.04-.496 1.635-.158l12.058 6.834Z"
          />
          <path
            fill="#FBBC05"
            d="m21.028 10.602-3.725 2.112-3.51-3.51 3.51-3.51 3.725 2.111c1.057.6 1.057 2.198 0 2.797Z"
          />
          <path
            fill="#EA4335"
            d="M3.61 22.186 13.793 12l3.51 3.51-12.058 6.834c-.595.338-1.217.232-1.635-.158Z"
          />
        </svg>
      );
    case "facebook":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
          <path d="M22 12c0-5.52-4.48-10-10-10S2 6.48 2 12c0 4.84 3.44 8.87 8 9.8V15H8v-3h2V9.5C10 7.57 11.57 6 13.5 6H16v3h-2c-.55 0-1 .45-1 1v2h3v3h-3v6.95c5.05-.5 9-4.76 9-9.95Z" />
        </svg>
      );
    case "telegram":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
          <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2Zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69a.2.2 0 0 0-.05-.18c-.06-.05-.14-.03-.21-.02-.09.02-1.49.95-4.22 2.79-.4.27-.76.41-1.08.4-.36-.01-1.04-.2-1.55-.37-.63-.2-1.12-.31-1.08-.66.02-.18.27-.36.74-.55 2.92-1.27 4.86-2.11 5.83-2.51 2.78-1.16 3.35-1.36 3.73-1.36.08 0 .27.02.39.12.1.08.13.19.14.27-.01.06.01.24 0 .38Z" />
        </svg>
      );
    case "x":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231Zm-1.161 17.52h1.833L7.084 4.126H5.117Z" />
        </svg>
      );
    case "website":
      return <Globe className={className} />;
    default:
      return <Link2 className={className} />;
  }
}

export default function OnlineSocialMediaTab({
  links,
  loading,
  storageSource,
  onLinksChange,
  onReload,
}: {
  links: OnlineSocialLink[];
  loading: boolean;
  storageSource: OnlineSocialStorageSource;
  onLinksChange: (next: OnlineSocialLink[]) => void;
  onReload: () => void;
}) {
  const { showToast } = useToast();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [platform, setPlatform] = useState<OnlineSocialPlatform>("whatsapp");
  const [name, setName] = useState("WhatsApp");
  const [url, setUrl] = useState("");
  const [iconType, setIconType] = useState<"preset" | "image">("preset");
  const [iconUrl, setIconUrl] = useState("");
  const [tooltip, setTooltip] = useState("Chat with us on WhatsApp");
  const [visibility, setVisibility] = useState<OnlineSocialVisibility>("all");
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const selectedPreset =
    PLATFORM_PRESETS.find((p) => p.id === platform) || PLATFORM_PRESETS[0];

  const resetForm = () => {
    setEditingId(null);
    setPlatform("whatsapp");
    setName("WhatsApp");
    setUrl("");
    setIconType("preset");
    setIconUrl("");
    setTooltip("Chat with us on WhatsApp");
    setVisibility("all");
    setIsActive(true);
  };

  const applyPreset = (preset: PlatformPreset) => {
    setPlatform(preset.id);
    if (!editingId) {
      setName(preset.defaultName);
      setTooltip(preset.defaultTooltip);
      setVisibility(preset.defaultVisibility);
    }
  };

  const startEdit = (item: OnlineSocialLink) => {
    setEditingId(item.id);
    setPlatform(item.platform);
    setName(item.name);
    setUrl(item.url);
    setIconType(item.iconType);
    setIconUrl(item.iconUrl || "");
    setTooltip(item.tooltip || item.name);
    setVisibility(item.visibility);
    setIsActive(item.isActive);
  };

  const handleIconFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 150 * 1024) {
      showToast("error", "Please pick a small icon image under 150 KB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const res = typeof reader.result === "string" ? reader.result : "";
      if (res) {
        setIconType("image");
        setIconUrl(res);
      }
    };
    reader.readAsDataURL(file);
  };

  const persistNextLinks = async (next: OnlineSocialLink[], message: string) => {
    setSaving(true);
    try {
      const saved = await saveOnlineSocialLinks(next);
      onLinksChange(saved.links);
      showToast("success", message);
      return true;
    } catch (err: unknown) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Failed to save social media links."
      );
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const cleanName = name.trim();
    const cleanUrl = url.trim();
    const cleanTooltip = tooltip.trim() || cleanName;
    const cleanIconUrl = iconUrl.trim();

    if (!cleanName) {
      showToast("error", "Please enter a platform / display name.");
      return;
    }
    if (
      !cleanUrl ||
      (!/^https?:\/\//i.test(cleanUrl) && !cleanUrl.startsWith("/"))
    ) {
      showToast(
        "error",
        "Please enter a valid URL starting with https://, http://, or /"
      );
      return;
    }
    if (iconType === "image" && !cleanIconUrl) {
      showToast("error", "Please provide a custom icon URL or upload an icon image.");
      return;
    }

    const nowIso = new Date().toISOString();
    let nextLinks: OnlineSocialLink[];

    if (editingId) {
      nextLinks = links.map((item) =>
        item.id === editingId
          ? {
              ...item,
              platform,
              name: cleanName,
              url: cleanUrl,
              iconType,
              iconUrl: iconType === "image" ? cleanIconUrl : "",
              tooltip: cleanTooltip,
              visibility,
              isActive,
              updatedAt: nowIso,
            }
          : item
      );
    } else {
      const newItem: OnlineSocialLink = {
        id: `social-${platform}-${Date.now()}`,
        platform,
        name: cleanName,
        url: cleanUrl,
        iconType,
        iconUrl: iconType === "image" ? cleanIconUrl : "",
        tooltip: cleanTooltip,
        visibility,
        isActive,
        sortOrder: links.length,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      nextLinks = [...links, newItem];
    }

    const ok = await persistNextLinks(
      nextLinks,
      editingId
        ? `"${cleanName}" updated in Supabase.`
        : `"${cleanName}" added to storefront footer.`
    );
    if (ok) resetForm();
  };

  const handleToggleActive = async (id: string) => {
    const next = links.map((item) =>
      item.id === id
        ? { ...item, isActive: !item.isActive, updatedAt: new Date().toISOString() }
        : item
    );
    await persistNextLinks(next, "Social media visibility updated.");
  };

  const handleDelete = async (item: OnlineSocialLink) => {
    if (!confirm(`Delete "${item.name}" from footer social media links?`)) return;
    const next = links.filter((l) => l.id !== item.id);
    const ok = await persistNextLinks(next, `"${item.name}" removed.`);
    if (ok && editingId === item.id) resetForm();
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= links.length) return;
    const copy = [...links];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    await persistNextLinks(copy, "Social media order updated.");
  };

  const missingDefaultLinks = DEFAULT_SOCIAL_LINKS.filter(
    (def) => !links.some((existing) => existing.platform === def.platform)
  );

  const handleAddMissingDefaults = async () => {
    if (saving || missingDefaultLinks.length === 0) return;
    const next = [...links, ...missingDefaultLinks];
    await persistNextLinks(
      next,
      `Added ${missingDefaultLinks.length} default social link${missingDefaultLinks.length > 1 ? "s" : ""} (you can edit them anytime).`
    );
  };

  const websitePreviewLinks = links.filter(
    (l) => l.isActive && Boolean(l.url) && (l.visibility === "all" || l.visibility === "website")
  );
  const apkPreviewLinks = links.filter(
    (l) => l.isActive && Boolean(l.url) && (l.visibility === "all" || l.visibility === "apk")
  );

  return (
    <div className="space-y-4 text-xs">
      {/* Status & Sync Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3">
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
              storageSource === "online_social_links"
                ? "bg-emerald-50 text-emerald-700"
                : "bg-indigo-50 text-indigo-700"
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {storageSource === "online_social_links"
              ? "Supabase: online_social_links"
              : "Supabase: shared shop_settings sync"}
          </span>
          <span className="text-[11px] text-slate-500">
            Changes sync immediately to Kherwal Bazaar Online footer.
          </span>
        </div>

        <button
          type="button"
          onClick={onReload}
          disabled={loading || saving}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Reload
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Create / Edit Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-4 space-y-3.5 shadow-2xs"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-pink-50 text-[#db2777]">
                <Share2 className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {editingId ? "Edit Social Media Link" : "Create Social Media Link"}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Select platform, customize icon, and paste destination link.
                </p>
              </div>
            </div>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-[11px] font-semibold text-slate-500 hover:text-slate-900"
              >
                Cancel Edit
              </button>
            )}
          </div>

          {/* Platform Presets */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1.5">
              Platform Preset
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {PLATFORM_PRESETS.map((preset) => {
                const selected = platform === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${
                      selected
                        ? "border-indigo-600 bg-indigo-50 text-indigo-700 ring-1 ring-indigo-500/30"
                        : "border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md ${preset.bgClass}`}
                    >
                      <PlatformBrandIcon platform={preset.id} className="h-3 w-3" />
                    </span>
                    <span className="truncate">{preset.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Name & Tooltip */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="social-name"
                className="block text-[11px] font-semibold text-slate-700 mb-1"
              >
                Display Name <span className="text-red-500">*</span>
              </label>
              <input
                id="social-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. WhatsApp, Instagram"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white outline-none"
                required
              />
            </div>

            <div>
              <label
                htmlFor="social-tooltip"
                className="block text-[11px] font-semibold text-slate-700 mb-1"
              >
                Hover Tooltip
              </label>
              <input
                id="social-tooltip"
                type="text"
                value={tooltip}
                onChange={(e) => setTooltip(e.target.value)}
                placeholder="e.g. Follow us on Instagram"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white outline-none"
              />
            </div>
          </div>

          {/* Link URL */}
          <div>
            <label
              htmlFor="social-url"
              className="block text-[11px] font-semibold text-slate-700 mb-1"
            >
              Destination Link (URL) <span className="text-red-500">*</span>
            </label>
            <input
              id="social-url"
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder={selectedPreset.placeholderUrl}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white outline-none"
              required
            />
          </div>

          {/* Icon Source */}
          <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-700">
                Icon Style
              </span>
              <div className="flex items-center gap-1 rounded-lg bg-white p-0.5 border border-slate-200">
                <button
                  type="button"
                  onClick={() => setIconType("preset")}
                  className={`rounded-md px-2 py-1 text-[10px] font-semibold transition ${
                    iconType === "preset"
                      ? "bg-indigo-600 text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Brand Icon
                </button>
                <button
                  type="button"
                  onClick={() => setIconType("image")}
                  className={`rounded-md px-2 py-1 text-[10px] font-semibold transition ${
                    iconType === "image"
                      ? "bg-indigo-600 text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Custom Image
                </button>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-xs ${
                  iconType === "image"
                    ? "bg-white border border-slate-200"
                    : selectedPreset.bgClass
                }`}
              >
                <PlatformBrandIcon
                  platform={platform}
                  iconType={iconType}
                  iconUrl={iconUrl}
                  className="h-5 w-5"
                />
              </div>

              {iconType === "preset" ? (
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Uses the official{" "}
                  <span className="font-semibold text-slate-700">
                    {selectedPreset.label}
                  </span>{" "}
                  brand icon &amp; color.
                </p>
              ) : (
                <div className="flex-1 space-y-1.5">
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={iconUrl}
                      onChange={(e) => setIconUrl(e.target.value)}
                      placeholder="Paste icon image URL (https://...)"
                      aria-label="Custom icon image URL"
                      className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] text-slate-900 focus:border-indigo-500 outline-none"
                    />
                    <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100">
                      <Upload className="h-3 w-3" />
                      <span>Upload</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleIconFileUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Visibility & Active */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="social-visibility"
                className="block text-[11px] font-semibold text-slate-700 mb-1"
              >
                Display Platform
              </label>
              <select
                id="social-visibility"
                value={visibility}
                onChange={(e) =>
                  setVisibility(e.target.value as OnlineSocialVisibility)
                }
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white outline-none"
              >
                <option value="all">Website &amp; Android APK</option>
                <option value="website">Website Only (e.g. Play Store)</option>
                <option value="apk">Android APK Only (e.g. Website)</option>
              </select>
            </div>

            <div className="flex items-end pb-1">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span className="text-xs font-semibold text-slate-700">
                  Show in Storefront Footer
                </span>
              </label>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#db2777] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-pink-700 disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            <span>
              {saving
                ? "Saving..."
                : editingId
                  ? "Update Social Media Link"
                  : "Add Social Media Link"}
            </span>
          </button>
        </form>

        {/* Right: Configured List + Live Preview */}
        <div className="lg:col-span-7 space-y-4">
          {/* Live Footer Preview */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 shadow-2xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Live Footer Preview
              </h3>
              <span className="text-[11px] text-slate-500">
                Automatically adapts between Website &amp; Android APK
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-[#173B65] p-3 text-white space-y-2">
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-white/80">
                  <Globe className="h-3.5 w-3.5" />
                  <span>Opened in Website ({websitePreviewLinks.length})</span>
                </div>
                <div className="flex flex-wrap items-center gap-2 min-h-[40px]">
                  {websitePreviewLinks.length === 0 ? (
                    <span className="text-[11px] text-white/60">No active icons</span>
                  ) : (
                    websitePreviewLinks.map((item) => {
                      const p =
                        PLATFORM_PRESETS.find((x) => x.id === item.platform) ||
                        PLATFORM_PRESETS[8];
                      return (
                        <span
                          key={`web-${item.id}`}
                          title={`${item.tooltip} (${item.url})`}
                          className={`flex h-9 w-9 items-center justify-center rounded-xl shadow-xs ${
                            item.iconType === "image" ? "bg-white" : p.bgClass
                          }`}
                        >
                          <PlatformBrandIcon
                            platform={item.platform}
                            iconType={item.iconType}
                            iconUrl={item.iconUrl}
                            className="h-4 w-4"
                          />
                        </span>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="rounded-xl bg-[#173B65] p-3 text-white space-y-2">
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-white/80">
                  <Smartphone className="h-3.5 w-3.5" />
                  <span>Opened in Android APK ({apkPreviewLinks.length})</span>
                </div>
                <div className="flex flex-wrap items-center gap-2 min-h-[40px]">
                  {apkPreviewLinks.length === 0 ? (
                    <span className="text-[11px] text-white/60">No active icons</span>
                  ) : (
                    apkPreviewLinks.map((item) => {
                      const p =
                        PLATFORM_PRESETS.find((x) => x.id === item.platform) ||
                        PLATFORM_PRESETS[8];
                      return (
                        <span
                          key={`apk-${item.id}`}
                          title={`${item.tooltip} (${item.url})`}
                          className={`flex h-9 w-9 items-center justify-center rounded-xl shadow-xs ${
                            item.iconType === "image" ? "bg-white" : p.bgClass
                          }`}
                        >
                          <PlatformBrandIcon
                            platform={item.platform}
                            iconType={item.iconType}
                            iconUrl={item.iconUrl}
                            className="h-4 w-4"
                          />
                        </span>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Configured Links List */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                Configured Social Media Links ({links.length})
              </h3>
              {missingDefaultLinks.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleAddMissingDefaults()}
                  disabled={saving || loading}
                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                >
                  <Plus className="h-3 w-3" />
                  Add Default Links ({missingDefaultLinks.length})
                </button>
              )}
            </div>

            {loading ? (
              <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-[#db2777]" />
                <span>Loading social media links...</span>
              </div>
            ) : links.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center space-y-1">
                <ImageIcon className="mx-auto h-6 w-6 text-slate-400" />
                <p className="text-xs font-semibold text-slate-700">
                  No social media links configured yet
                </p>
                <p className="text-[11px] text-slate-500">
                  Use the form on the left to add WhatsApp, Instagram, YouTube, Play Store, or custom links.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {links.map((item, idx) => {
                  const preset =
                    PLATFORM_PRESETS.find((p) => p.id === item.platform) ||
                    PLATFORM_PRESETS[8];
                  return (
                    <div
                      key={item.id}
                      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 transition ${
                        item.isActive
                          ? "border-slate-200 bg-white"
                          : "border-slate-200 bg-slate-50/70 opacity-70"
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-2xs ${
                            item.iconType === "image" ? "bg-white border border-slate-200" : preset.bgClass
                          }`}
                        >
                          <PlatformBrandIcon
                            platform={item.platform}
                            iconType={item.iconType}
                            iconUrl={item.iconUrl}
                            className="h-5 w-5"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-slate-900">
                              {item.name}
                            </span>
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                              {item.visibility === "all"
                                ? "Website & APK"
                                : item.visibility === "website"
                                  ? "Website Only"
                                  : "Android APK Only"}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                item.isActive
                                  ? "bg-emerald-100 text-emerald-700"
                                  : "bg-slate-200 text-slate-600"
                              }`}
                            >
                              {item.isActive ? "Active" : "Hidden"}
                            </span>
                          </div>
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-0.5 inline-flex max-w-full items-center gap-1 text-[11px] text-indigo-600 hover:underline truncate"
                          >
                            <span className="truncate">{item.url}</span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleMove(idx, -1)}
                          disabled={idx === 0 || saving}
                          aria-label={`Move ${item.name} up`}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleMove(idx, 1)}
                          disabled={idx === links.length - 1 || saving}
                          aria-label={`Move ${item.name} down`}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleActive(item.id)}
                          disabled={saving}
                          className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                            item.isActive
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                          }`}
                        >
                          {item.isActive ? "ON" : "OFF"}
                        </button>
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          aria-label={`Edit ${item.name}`}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-indigo-600"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(item)}
                          aria-label={`Delete ${item.name}`}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
