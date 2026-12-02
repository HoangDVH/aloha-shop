"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button, Card, Empty, Input, InputNumber, Modal, Select, Switch, Tabs, Tag } from "antd";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  ImageOff,
  Loader2,
  Pencil,
  Plus,
  Save,
  Search,
  Settings2,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { adminFetch } from "@/components/admin/api/adminFetch";

type ShowcaseShippingMode = "auto" | "free" | "subsidy" | "fixed";

type ShowcasePackageOption = {
  id: string;
  label: string;
  productMa: string;
  quantity: number;
  packagePrice: number;
  shippingMode: ShowcaseShippingMode;
  shippingFee: number;
  badgeText: string;
  giftNote: string;
  isDefault: boolean;
};

type ShowcaseItem = {
  productMa: string;
  enabled: boolean;
  sortOrder: number;
  customTitle: string;
  customSubtitle: string;
  badgeText: string;
  verticalMediaUrl: string;
  ctaLabel: string;
  allowRetail: boolean;
  retailLabel: string;
  retailShippingMode: ShowcaseShippingMode;
  retailShippingFee: number;
  packages: ShowcasePackageOption[];
};

type ShowcaseConfig = {
  pageTitle: string;
  promoBannerText: string;
  promoEnabled: boolean;
  hideOutOfStock: boolean;
  enablePromotions: boolean;
  enableShippingFee: boolean;
  freeShipOverride: boolean;
  defaultPromotionCode: string;
  items: ShowcaseItem[];
};

type ActivePromotionSummary = {
  id: string;
  name: string;
  title: string;
  type: "auto" | "code";
  benefitType: "goods" | "shipping";
  discountType: "percentage" | "fixed";
  discountValue: number;
  maxDiscountVnd?: number;
  minOrderThreshold?: number;
  scope: "all" | "category" | "product";
  productMas?: string[];
  categoryIds?: string[];
  guestEligible: boolean;
  guestIneligibleReason?: string;
};

type CatalogProduct = {
  ma: string;
  ten: string;
  gia?: number;
  giaWeb?: number;
  giaBan?: number;
  giaChung?: number;
  basePrice?: number;
  price?: number;
  ton?: number;
  anh?: string;
  images?: string[];
};

type ProductInfo = {
  ma: string;
  ten: string;
  anh: string;
  price: number;
  ton: number;
};

const EMPTY_CONFIG: ShowcaseConfig = {
  pageTitle: "Ưu đãi nổi bật",
  promoBannerText: "Ưu đãi giao nhanh toàn quốc — Đặt hàng chỉ 1 chạm",
  promoEnabled: true,
  hideOutOfStock: false,
  enablePromotions: true,
  enableShippingFee: true,
  freeShipOverride: false,
  defaultPromotionCode: "",
  items: [],
};

function normalizeShowcaseConfig(raw: ShowcaseConfig): ShowcaseConfig {
  return {
    pageTitle: raw.pageTitle || "Ưu đãi nổi bật",
    promoBannerText: raw.promoBannerText || "",
    promoEnabled: raw.promoEnabled !== false,
    hideOutOfStock: Boolean(raw.hideOutOfStock),
    enablePromotions: raw.enablePromotions !== false,
    enableShippingFee: raw.enableShippingFee !== false,
    freeShipOverride: Boolean(raw.freeShipOverride),
    defaultPromotionCode: raw.defaultPromotionCode || "",
    items: Array.isArray(raw.items)
      ? raw.items.map((it) => ({
          ...it,
          allowRetail: it.allowRetail !== false,
          retailLabel: it.retailLabel || "",
          retailShippingMode:
            it.retailShippingMode === "free" ||
            it.retailShippingMode === "subsidy" ||
            it.retailShippingMode === "fixed"
              ? it.retailShippingMode
              : "auto",
          retailShippingFee: Math.max(0, Number(it.retailShippingFee || 0)),
          packages: Array.isArray(it.packages)
            ? it.packages.map((p) => ({
                id: p.id,
                label: p.label || "",
                productMa: p.productMa?.trim() || it.productMa,
                quantity: Number(p.quantity || 1),
                packagePrice: Number(p.packagePrice || 0),
                shippingMode: p.shippingMode || "free",
                shippingFee: Number(p.shippingFee || 0),
                badgeText: p.badgeText || "",
                giftNote: p.giftNote || "",
                isDefault: Boolean(p.isDefault),
              }))
            : [],
        }))
      : [],
  };
}

function isVideoMediaUrl(url?: string): boolean {
  return /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(String(url || "").trim());
}

function resolveAdminThumb(verticalMediaUrl?: string, productImg?: string): string | undefined {
  const custom = String(verticalMediaUrl || "").trim();
  if (custom && !isVideoMediaUrl(custom)) return custom;
  return productImg || undefined;
}

function normalizeProduct(p: CatalogProduct): ProductInfo {
  const img =
    (typeof p.anh === "string" && p.anh.trim()) ||
    (Array.isArray(p.images) && p.images[0] ? String(p.images[0]).trim() : "");
  const candidates = [p.giaWeb, p.gia, p.price, p.giaBan, p.giaChung, p.basePrice];
  let price = 0;
  for (const raw of candidates) {
    const n = Number(raw);
    if (Number.isFinite(n) && n > 0) {
      price = n;
      break;
    }
  }
  return {
    ma: String(p.ma || "").trim(),
    ten: String(p.ten || p.ma || "").trim(),
    anh: img,
    price,
    ton: Number(p.ton ?? 0) || 0,
  };
}

function ProductThumb({ src, alt, size = 48 }: { src?: string; alt: string; size?: number }) {
  const [broken, setBroken] = useState(false);
  const valid = Boolean(src && !broken);
  return (
    <div
      style={{ width: size, height: size }}
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-gray-200 bg-gray-100 text-gray-400"
    >
      {valid ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={alt}
          onError={() => setBroken(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <ImageOff className="h-4 w-4" />
      )}
    </div>
  );
}

function PackageProductPicker({
  value,
  fallbackMa,
  productMap,
  onSelect,
}: {
  value: string;
  fallbackMa: string;
  productMap: Record<string, ProductInfo>;
  onSelect: (prod: ProductInfo) => void;
}) {
  const effectiveMa = (value || "").trim() || fallbackMa;
  const currentInfo = productMap[effectiveMa];
  const [query, setQuery] = useState(effectiveMa);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<ProductInfo[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setQuery(effectiveMa);
  }, [effectiveMa]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery(effectiveMa);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [effectiveMa]);

  useEffect(() => {
    if (!open) return;
    const term = query.trim();
    if (!term) {
      setResults([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(() => {
      const params = new URLSearchParams({
        page: "1",
        limit: "10",
        visible: "1",
        q: term,
      });
      adminFetch<{ items?: CatalogProduct[] }>(`/api/shop/admin/products?${params}`)
        .then((res) => {
          if (cancelled) return;
          setResults(Array.isArray(res?.items) ? res.items.map(normalizeProduct) : []);
        })
        .catch(() => {
          if (!cancelled) setResults([]);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, open]);

  return (
    <div ref={containerRef} className="relative">
      <div className="flex items-center gap-2">
        <ProductThumb src={currentInfo?.anh} alt={currentInfo?.ten || effectiveMa} size={32} />
        <Input
          value={query}
          onFocus={() => {
            setOpen(true);
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder="Tìm mã hoặc tên SP..."
          suffix={
            loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2D5A27]" />
            ) : (
              <Search className="h-3.5 w-3.5 text-gray-400" />
            )
          }
        />
      </div>
      {currentInfo && (
        <div className="mt-1 truncate text-[11px] text-gray-500">
          {currentInfo.ten} •{" "}
          <strong className="text-rose-600">{currentInfo.price.toLocaleString("vi-VN")}đ</strong>
        </div>
      )}

      {open && query.trim() && (
        <div className="absolute left-0 right-0 top-[38px] z-40 max-h-60 overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-xl">
          {loading && results.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-4 text-xs text-gray-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2D5A27]" />
              Đang tìm mã sản phẩm...
            </div>
          ) : results.length === 0 ? (
            <div className="py-4 text-center text-xs text-gray-500">
              Không tìm thấy sản phẩm khớp “{query.trim()}”
            </div>
          ) : (
            <ul className="divide-y divide-gray-100">
              {results.map((prod) => (
                <li key={prod.ma}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelect(prod);
                      setQuery(prod.ma);
                      setOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 px-2.5 py-2 text-left transition hover:bg-emerald-50/60"
                  >
                    <ProductThumb src={prod.anh} alt={prod.ten} size={36} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-semibold text-gray-900">{prod.ten}</div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-gray-500">
                        <span className="font-mono text-gray-700">{prod.ma}</span>
                        <span>•</span>
                        <span className="font-semibold text-rose-600">
                          {prod.price.toLocaleString("vi-VN")}đ
                        </span>
                        <span>•</span>
                        <span>Tồn: {prod.ton}</span>
                      </div>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export function ShowcaseAdminPanel() {
  const [config, setConfig] = useState<ShowcaseConfig>(EMPTY_CONFIG);
  const [savedSnapshot, setSavedSnapshot] = useState<string>(JSON.stringify(EMPTY_CONFIG));
  const [activePromotions, setActivePromotions] = useState<ActivePromotionSummary[]>([]);
  const [productMap, setProductMap] = useState<Record<string, ProductInfo>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Autocomplete search dropdown state
  const [searchQ, setSearchQ] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<ProductInfo[]>([]);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  // Edit drawer state
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [showPromoDetails, setShowPromoDetails] = useState(false);

  const dirty = useMemo(() => JSON.stringify(config) !== savedSnapshot, [config, savedSnapshot]);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminFetch<{
        ok: boolean;
        config: ShowcaseConfig;
        activePromotions?: ActivePromotionSummary[];
        productDetails?: Record<string, ProductInfo>;
      }>("/api/shop/admin/showcase");
      if (res?.config) {
        const next = normalizeShowcaseConfig(res.config);
        setConfig(next);
        setSavedSnapshot(JSON.stringify(next));
      }
      setActivePromotions(Array.isArray(res?.activePromotions) ? res.activePromotions : []);
      if (res?.productDetails && typeof res.productDetails === "object") {
        setProductMap((prev) => ({ ...prev, ...res.productDetails }));
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không tải được cấu hình");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  // Debounced autocomplete product search (visible=1 to filter out 0đ internal supplies)
  useEffect(() => {
    const term = searchQ.trim();
    if (!term) {
      setSearchResults([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(() => {
      const params = new URLSearchParams({
        page: "1",
        limit: "12",
        visible: "1",
        q: term,
      });
      adminFetch<{ items?: CatalogProduct[] }>(`/api/shop/admin/products?${params}`)
        .then((res) => {
          if (cancelled) return;
          const list = Array.isArray(res?.items) ? res.items.map(normalizeProduct) : [];
          setSearchResults(list);
          setProductMap((prev) => {
            const next = { ...prev };
            for (const p of list) next[p.ma] = p;
            return next;
          });
          setDropdownOpen(true);
        })
        .catch(() => {
          if (!cancelled) setSearchResults([]);
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQ]);

  // Close dropdown on outside click or Escape
  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDropdownOpen(false);
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const addProduct = (prod: ProductInfo) => {
    if (config.items.some((i) => i.productMa === prod.ma)) {
      toast.info(`Sản phẩm ${prod.ma} đã có trong danh sách`);
      return;
    }
    setConfig((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          productMa: prod.ma,
          enabled: true,
          sortOrder: prev.items.length,
          customTitle: "",
          customSubtitle: "",
          badgeText: "",
          verticalMediaUrl: "",
          ctaLabel: "Mua ngay để được ưu đãi",
          allowRetail: true,
          retailLabel: "",
          retailShippingMode: "auto",
          retailShippingFee: 0,
          packages: [],
        },
      ],
    }));
    setSearchQ("");
    setSearchResults([]);
    setDropdownOpen(false);
    toast.success(`Đã thêm ${prod.ten}`);
  };

  const moveItem = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= config.items.length) return;
    setConfig((prev) => {
      const next = [...prev.items];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return {
        ...prev,
        items: next.map((item, i) => ({ ...item, sortOrder: i })),
      };
    });
  };

  const updateItem = (idx: number, patch: Partial<ShowcaseItem>) => {
    setConfig((prev) => ({
      ...prev,
      items: prev.items.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    }));
  };

  const removeItem = (idx: number) => {
    if (editingIndex === idx) setEditingIndex(null);
    else if (editingIndex !== null && editingIndex > idx) setEditingIndex(editingIndex - 1);
    setConfig((prev) => ({
      ...prev,
      items: prev.items
        .filter((_, i) => i !== idx)
        .map((item, i) => ({ ...item, sortOrder: i })),
    }));
  };

  const addPackage = (itemIdx: number) => {
    const item = config.items[itemIdx];
    if (!item) return;
    if ((item.packages || []).length >= 10) {
      toast.info("Tối đa 10 gói chọn mua cho mỗi sản phẩm");
      return;
    }
    const info = productMap[item.productMa];
    const unitPrice = info?.price || 0;
    const nextIdx = (item.packages || []).length + 1;
    const newPkg: ShowcasePackageOption = {
      id: `pkg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label: `Mua ${nextIdx} sản phẩm • Freeship`,
      productMa: item.productMa,
      quantity: nextIdx,
      packagePrice: unitPrice * nextIdx,
      shippingMode: "free",
      shippingFee: 0,
      badgeText: "",
      giftNote: "",
      isDefault: (item.packages || []).length === 0,
    };
    updateItem(itemIdx, { packages: [...(item.packages || []), newPkg] });
  };

  const updatePackage = (
    itemIdx: number,
    pkgId: string,
    patch: Partial<ShowcasePackageOption>
  ) => {
    const item = config.items[itemIdx];
    if (!item) return;
    updateItem(itemIdx, {
      packages: (item.packages || []).map((p) => {
        if (patch.isDefault === true) {
          return p.id === pkgId ? { ...p, ...patch, isDefault: true } : { ...p, isDefault: false };
        }
        return p.id === pkgId ? { ...p, ...patch } : p;
      }),
    });
  };

  const removePackage = (itemIdx: number, pkgId: string) => {
    const item = config.items[itemIdx];
    if (!item) return;
    const filtered = (item.packages || []).filter((p) => p.id !== pkgId);
    if (filtered.length > 0 && !filtered.some((p) => p.isDefault)) {
      filtered[0] = { ...filtered[0], isDefault: true };
    }
    updateItem(itemIdx, { packages: filtered });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await adminFetch<{
        ok: boolean;
        config: ShowcaseConfig;
        productDetails?: Record<string, ProductInfo>;
        autoAddedMas?: string[];
      }>("/api/shop/admin/showcase", {
        method: "PUT",
        body: JSON.stringify(config),
      });
      if (res?.productDetails && typeof res.productDetails === "object") {
        setProductMap((prev) => ({ ...prev, ...res.productDetails }));
      }
      if (res?.config) {
        const next = normalizeShowcaseConfig(res.config);
        setConfig(next);
        setSavedSnapshot(JSON.stringify(next));
      }
      if (Array.isArray(res?.autoAddedMas) && res.autoAddedMas.length > 0) {
        toast.success(
          `Đã lưu cấu hình & tự tạo link riêng cho: ${res.autoAddedMas.join(", ")}`
        );
      } else {
        toast.success("Đã lưu cấu hình trang 1 sản phẩm");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Lưu cấu hình thất bại");
    } finally {
      setSaving(false);
    }
  };

  const guestPromoCount = activePromotions.filter((p) => p.guestEligible).length;
  const editingItem = editingIndex !== null ? config.items[editingIndex] ?? null : null;
  const editingInfo = editingItem ? productMap[editingItem.productMa] : undefined;

  if (loading) {
    return (
      <div className="flex min-h-[320px] items-center justify-center rounded-xl bg-white">
        <Loader2 className="h-6 w-6 animate-spin text-[#2D5A27]" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Compact Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e8eaed] bg-white px-4 py-3">
        <div>
          <h2 className="text-base font-semibold text-gray-900">
            Trang 1 sản phẩm (/xem-nhanh)
          </h2>
          <p className="text-xs text-gray-500">
            Quản lý sản phẩm hiển thị, lấy link chia sẻ và cấu hình ưu đãi.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <a
            href="/xem-nhanh"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-solid border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            <ExternalLink className="h-4 w-4" />
            Xem trang
          </a>
          <Button
            type={dirty ? "primary" : "default"}
            icon={<Save className="h-4 w-4" />}
            loading={saving}
            onClick={handleSave}
            style={dirty ? { backgroundColor: "#2D5A27", borderColor: "#2D5A27" } : undefined}
          >
            {dirty ? "Lưu thay đổi *" : "Đã lưu"}
          </Button>
        </div>
      </div>

      {/* 2 Clean Tabs */}
      <div className="rounded-xl border border-[#e8eaed] bg-white px-4 pb-4 pt-1">
        <Tabs
          defaultActiveKey="products"
          items={[
            {
              key: "products",
              label: (
                <span className="inline-flex items-center gap-1.5">
                  <ShoppingBag className="h-4 w-4" />
                  Sản phẩm ({config.items.length})
                </span>
              ),
              children: (
                <div className="space-y-4">
                  {/* Single Autocomplete Search Dropdown */}
                  <div ref={searchBoxRef} className="relative">
                    <Input
                      size="large"
                      allowClear
                      value={searchQ}
                      onChange={(e) => setSearchQ(e.target.value)}
                      onFocus={() => {
                        if (searchQ.trim() && searchResults.length > 0) setDropdownOpen(true);
                      }}
                      placeholder="Gõ tên hoặc mã sản phẩm để tìm & thêm nhanh (vd: LYTSCV, CBPTPQ)..."
                      prefix={<Search className="h-4 w-4 text-gray-400" />}
                      suffix={
                        searching ? <Loader2 className="h-4 w-4 animate-spin text-[#2D5A27]" /> : null
                      }
                    />

                    {dropdownOpen && searchQ.trim() && (
                      <div className="absolute left-0 right-0 top-full z-30 mt-1.5 max-h-80 overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-xl">
                        {searching && searchResults.length === 0 ? (
                          <div className="flex items-center justify-center gap-2 py-6 text-xs text-gray-500">
                            <Loader2 className="h-4 w-4 animate-spin text-[#2D5A27]" />
                            Đang tìm sản phẩm...
                          </div>
                        ) : searchResults.length === 0 ? (
                          <div className="py-6 text-center text-xs text-gray-500">
                            Không tìm thấy sản phẩm đang bán khớp với “{searchQ.trim()}”
                          </div>
                        ) : (
                          <ul className="divide-y divide-gray-100">
                            {searchResults.map((prod) => {
                              const added = config.items.some((i) => i.productMa === prod.ma);
                              return (
                                <li key={prod.ma}>
                                  <button
                                    type="button"
                                    disabled={added}
                                    onClick={() => addProduct(prod)}
                                    className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition hover:bg-emerald-50/50 disabled:cursor-default disabled:opacity-60"
                                  >
                                    <ProductThumb src={prod.anh} alt={prod.ten} size={44} />
                                    <div className="min-w-0 flex-1">
                                      <div className="truncate text-sm font-medium text-gray-900">
                                        {prod.ten}
                                      </div>
                                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-gray-500">
                                        <span className="font-mono text-gray-700">{prod.ma}</span>
                                        <span>•</span>
                                        <span className="font-semibold text-rose-600">
                                          {prod.price.toLocaleString("vi-VN")}đ
                                        </span>
                                        <span>•</span>
                                        <span>Tồn: {prod.ton}</span>
                                        {prod.ton <= 0 && <Tag color="red">Hết hàng</Tag>}
                                      </div>
                                    </div>
                                    <span
                                      className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                                        added
                                          ? "bg-gray-100 text-gray-500"
                                          : "bg-[#2D5A27] text-white"
                                      }`}
                                    >
                                      {added ? (
                                        "Đã thêm"
                                      ) : (
                                        <>
                                          <Plus className="h-3.5 w-3.5" />
                                          Thêm
                                        </>
                                      )}
                                    </span>
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Compact Product Rows */}
                  {config.items.length === 0 ? (
                    <Empty
                      image={Empty.PRESENTED_IMAGE_SIMPLE}
                      description="Chưa có sản phẩm nào. Hãy gõ mã hoặc tên sản phẩm vào ô tìm kiếm phía trên."
                    />
                  ) : (
                    <div className="divide-y divide-gray-200 rounded-xl border border-gray-200 bg-white">
                      {config.items.map((item, idx) => {
                        const info = productMap[item.productMa];
                        const hasVideo = isVideoMediaUrl(item.verticalMediaUrl);
                        const thumb = resolveAdminThumb(item.verticalMediaUrl, info?.anh);
                        const displayName = item.customTitle?.trim() || info?.ten || item.productMa;
                        return (
                          <div
                            key={item.productMa}
                            className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5 transition hover:bg-gray-50/70"
                          >
                            <div className="flex min-w-0 flex-1 items-center gap-3">
                              <div className="flex flex-col items-center gap-0.5 text-gray-400">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => moveItem(idx, -1)}
                                  aria-label="Đưa lên"
                                  className="rounded p-0.5 hover:bg-gray-200 hover:text-gray-700 disabled:opacity-30"
                                >
                                  <ArrowUp className="h-3.5 w-3.5" />
                                </button>
                                <span className="text-[11px] font-semibold text-gray-500">
                                  #{idx + 1}
                                </span>
                                <button
                                  type="button"
                                  disabled={idx === config.items.length - 1}
                                  onClick={() => moveItem(idx, 1)}
                                  aria-label="Đưa xuống"
                                  className="rounded p-0.5 hover:bg-gray-200 hover:text-gray-700 disabled:opacity-30"
                                >
                                  <ArrowDown className="h-3.5 w-3.5" />
                                </button>
                              </div>

                              <ProductThumb src={thumb} alt={displayName} size={48} />

                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="truncate text-sm font-semibold text-gray-900">
                                    {displayName}
                                  </span>
                                  {item.badgeText && <Tag color="green">{item.badgeText}</Tag>}
                                  {hasVideo && <Tag color="purple">Video</Tag>}
                                  {(item.packages?.length || 0) > 0 && (
                                    <Tag color="blue">{item.packages.length} gói chọn</Tag>
                                  )}
                                  {!item.enabled && <Tag>Đang ẩn</Tag>}
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-gray-500">
                                  <span className="font-mono">{item.productMa}</span>
                                  {info && (
                                    <>
                                      <span>•</span>
                                      <span className="font-semibold text-rose-600">
                                        {info.price.toLocaleString("vi-VN")}đ
                                      </span>
                                      {info.ton <= 0 && <Tag color="red">Hết hàng</Tag>}
                                    </>
                                  )}
                                  <span>•</span>
                                  <a
                                    href={`/xem-nhanh/${encodeURIComponent(item.productMa)}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline"
                                  >
                                    /xem-nhanh/{item.productMa}
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                </div>
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-2">
                              <Button
                                size="small"
                                icon={<Copy className="h-3.5 w-3.5" />}
                                onClick={() => {
                                  const url = `${window.location.origin}/xem-nhanh/${encodeURIComponent(item.productMa)}`;
                                  void navigator.clipboard.writeText(url);
                                  toast.success(`Đã copy link: /xem-nhanh/${item.productMa}`);
                                }}
                              >
                                Copy link
                              </Button>
                              <Switch
                                size="small"
                                checked={item.enabled}
                                onChange={(v) => updateItem(idx, { enabled: v })}
                              />
                              <Button
                                size="small"
                                icon={<Pencil className="h-3.5 w-3.5" />}
                                onClick={() => setEditingIndex(idx)}
                              >
                                Sửa
                              </Button>
                              <Button
                                size="small"
                                danger
                                icon={<Trash2 className="h-3.5 w-3.5" />}
                                onClick={() => removeItem(idx)}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ),
            },
            {
              key: "settings",
              label: (
                <span className="inline-flex items-center gap-1.5">
                  <Settings2 className="h-4 w-4" />
                  Cài đặt &amp; Khuyến mãi
                </span>
              ),
              children: (
                <div className="space-y-4">
                  <Card title="Hiển thị trang" size="small">
                    <div className="grid gap-4 md:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-gray-600">
                          Tiêu đề trang
                        </label>
                        <Input
                          value={config.pageTitle}
                          onChange={(e) => setConfig((p) => ({ ...p, pageTitle: e.target.value }))}
                          placeholder="Ưu đãi nổi bật"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-gray-600">
                          Thanh thông báo ưu đãi trên cùng
                        </label>
                        <Input
                          value={config.promoBannerText}
                          onChange={(e) =>
                            setConfig((p) => ({ ...p, promoBannerText: e.target.value }))
                          }
                          placeholder="Ví dụ: Miễn phí ship đơn từ 200K..."
                        />
                      </div>
                      <div className="flex items-center gap-3">
                        <Switch
                          checked={config.promoEnabled}
                          onChange={(v) => setConfig((p) => ({ ...p, promoEnabled: v }))}
                        />
                        <span className="text-sm text-gray-700">Hiển thị thanh thông báo ưu đãi</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <Switch
                          checked={config.hideOutOfStock}
                          onChange={(v) => setConfig((p) => ({ ...p, hideOutOfStock: v }))}
                        />
                        <span className="text-sm text-gray-700">
                          Tự động ẩn sản phẩm hết tồn kho
                        </span>
                      </div>
                    </div>
                  </Card>

                  <Card
                    title="Khuyến mãi & Phí vận chuyển (dùng chung hệ thống trang chính)"
                    size="small"
                    extra={
                      <a
                        href="/admin/uu-dai"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#2D5A27] hover:underline"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Quản lý khuyến mãi (/admin/uu-dai)
                      </a>
                    }
                  >
                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="flex items-center gap-3">
                        <Switch
                          checked={config.enablePromotions}
                          onChange={(v) => setConfig((p) => ({ ...p, enablePromotions: v }))}
                        />
                        <div>
                          <div className="text-sm font-medium text-gray-800">
                            Áp dụng khuyến mãi từ hệ thống Ưu đãi
                          </div>
                          <div className="text-xs text-gray-500">
                            Tự áp chương trình tự động &amp; cho nhập mã giảm giá trên modal đặt nhanh.
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <Switch
                          checked={config.enableShippingFee}
                          onChange={(v) => setConfig((p) => ({ ...p, enableShippingFee: v }))}
                        />
                        <div>
                          <div className="text-sm font-medium text-gray-800">
                            Tự động tính phí ship theo địa chỉ
                          </div>
                          <div className="text-xs text-gray-500">
                            Dùng chung bảng cước GHN/GHTK/SPX &amp; ngưỡng miễn ship của trang chính.
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <Switch
                          checked={config.freeShipOverride}
                          onChange={(v) => setConfig((p) => ({ ...p, freeShipOverride: v }))}
                        />
                        <div>
                          <div className="text-sm font-medium text-gray-800">
                            Miễn phí ship riêng cho trang /xem-nhanh
                          </div>
                          <div className="text-xs text-gray-500">
                            Bật nếu muốn mọi đơn trên /xem-nhanh đều phí ship 0đ (không ảnh hưởng trang chính).
                          </div>
                        </div>
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-medium text-gray-600">
                          Mã giảm giá tự điền sẵn (tùy chọn)
                        </label>
                        <Input
                          value={config.defaultPromotionCode}
                          onChange={(e) =>
                            setConfig((p) => ({
                              ...p,
                              defaultPromotionCode: e.target.value.toUpperCase(),
                            }))
                          }
                          placeholder="VD: ALOHA10 (bỏ trống để khách tự nhập hoặc áp tự động)"
                        />
                      </div>
                    </div>

                    {/* Compact collapsed promotion summary */}
                    <div className="mt-4 rounded-lg border border-gray-200 bg-gray-50/70 px-3 py-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-gray-700">
                          Đang áp dụng{" "}
                          <strong className="text-[#2D5A27]">
                            {guestPromoCount}/{activePromotions.length}
                          </strong>{" "}
                          chương trình khuyến mãi cho khách đặt nhanh.
                        </span>
                        {activePromotions.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setShowPromoDetails((s) => !s)}
                            className="inline-flex items-center gap-1 font-medium text-[#2D5A27] hover:underline"
                          >
                            {showPromoDetails ? (
                              <>
                                Thu gọn <ChevronUp className="h-3.5 w-3.5" />
                              </>
                            ) : (
                              <>
                                Xem chi tiết <ChevronDown className="h-3.5 w-3.5" />
                              </>
                            )}
                          </button>
                        )}
                      </div>

                      {showPromoDetails && activePromotions.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-2 border-t border-gray-200 pt-2.5">
                          {activePromotions.map((promo) => {
                            const valueText =
                              promo.discountType === "percentage"
                                ? `-${promo.discountValue}%`
                                : `-${promo.discountValue.toLocaleString("vi-VN")}đ`;
                            return (
                              <div
                                key={promo.id}
                                className={`rounded-lg border px-2.5 py-1.5 text-xs ${
                                  promo.guestEligible
                                    ? "border-emerald-200 bg-emerald-50/70 text-emerald-950"
                                    : "border-gray-200 bg-white text-gray-500"
                                }`}
                              >
                                <div className="flex items-center gap-1.5 font-medium">
                                  <Tag color={promo.benefitType === "shipping" ? "blue" : "green"}>
                                    {promo.benefitType === "shipping" ? "Ship" : "Giảm giá"}{" "}
                                    {valueText}
                                  </Tag>
                                  <span>{promo.title}</span>
                                  <Tag>{promo.type === "auto" ? "Tự động" : "Nhập mã"}</Tag>
                                </div>
                                {!promo.guestEligible && promo.guestIneligibleReason && (
                                  <div className="mt-0.5 text-[11px] text-amber-700">
                                    Không áp cho khách vãng lai: {promo.guestIneligibleReason}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </Card>
                </div>
              ),
            },
          ]}
        />
      </div>

      {/* Edit Product Modal (centered, wide 2-tab layout) */}
      <Modal
        title={null}
        open={editingIndex !== null && editingItem !== null}
        onCancel={() => setEditingIndex(null)}
        footer={null}
        centered
        width={880}
        destroyOnHidden
      >
        {editingIndex !== null && editingItem && (
          <div className="space-y-4">
            {/* Full-width Product Header (no clipping for long names) */}
            <div className="flex items-start gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3 pr-8">
              <ProductThumb
                src={resolveAdminThumb(editingItem.verticalMediaUrl, editingInfo?.anh)}
                alt={editingInfo?.ten || editingItem.productMa}
                size={52}
              />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold leading-snug text-gray-900">
                  {editingInfo?.ten || editingItem.productMa}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-500">
                  <span>
                    Mã gốc: <strong className="font-mono text-gray-800">{editingItem.productMa}</strong>
                  </span>
                  {editingInfo && (
                    <>
                      <span>•</span>
                      <span>
                        Giá lẻ:{" "}
                        <strong className="text-rose-600">
                          {editingInfo.price.toLocaleString("vi-VN")}đ
                        </strong>
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <Tabs
              defaultActiveKey="packages"
              items={[
                {
                  key: "packages",
                  label: `Gói chọn mua (${(editingItem.packages || []).length})`,
                  children: (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/50 px-3 py-2.5">
                        <div className="text-xs text-gray-700">
                          Cài các gói chọn trong popup đặt hàng (khách chọn <strong>1 gói</strong>, tự tắt áp thêm voucher). Bỏ trống nếu bán theo số lượng mặc định.
                        </div>
                        <Button
                          size="small"
                          type="primary"
                          icon={<Plus className="h-3.5 w-3.5" />}
                          onClick={() => addPackage(editingIndex)}
                          style={{ backgroundColor: "#2D5A27", borderColor: "#2D5A27" }}
                        >
                          Thêm gói
                        </Button>
                      </div>

                      <div className="max-h-[54vh] space-y-3 overflow-y-auto pr-1">
                        {/* Tùy chọn Mua lẻ (sản phẩm gốc) */}
                        <div className="space-y-3 rounded-xl border border-amber-200/80 bg-amber-50/40 p-3.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <div className="text-xs font-bold text-gray-900">
                                Tùy chọn Mua lẻ (sản phẩm gốc •{" "}
                                {editingInfo
                                  ? `${editingInfo.price.toLocaleString("vi-VN")}đ`
                                  : editingItem.productMa}
                                )
                              </div>
                              <div className="text-[11px] text-gray-500">
                                {(editingItem.packages || []).length === 0
                                  ? "Cần ít nhất 1 gói để ẩn Mua lẻ. Có thể chỉnh tên & phí ship riêng cho Mua lẻ."
                                  : editingItem.allowRetail !== false
                                    ? "Khách tự tăng/giảm số lượng & được áp thêm voucher."
                                    : "Đã ẩn dòng Mua lẻ — khách chỉ chọn các gói bên dưới."}
                              </div>
                            </div>
                            <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-gray-700">
                              <Switch
                                size="small"
                                checked={
                                  editingItem.allowRetail !== false ||
                                  (editingItem.packages || []).length === 0
                                }
                                disabled={
                                  (editingItem.packages || []).length === 0 &&
                                  editingItem.allowRetail !== false
                                }
                                onChange={(v) => updateItem(editingIndex, { allowRetail: v })}
                              />
                              Cho phép mua lẻ
                            </label>
                          </div>

                          {(editingItem.allowRetail !== false ||
                            (editingItem.packages || []).length === 0) && (() => {
                            const hasRetailShipAmount =
                              editingItem.retailShippingMode === "fixed" ||
                              editingItem.retailShippingMode === "subsidy";
                            return (
                            <div className="grid grid-cols-12 gap-3 border-t border-amber-200/60 pt-2.5">
                              <div
                                className={
                                  hasRetailShipAmount
                                    ? "col-span-12 sm:col-span-5"
                                    : "col-span-12 sm:col-span-7"
                                }
                              >
                                <label className="mb-1 block text-xs font-medium text-gray-700">
                                  Tên hiển thị (tùy chọn)
                                </label>
                                <Input
                                  value={editingItem.retailLabel}
                                  onChange={(e) =>
                                    updateItem(editingIndex, { retailLabel: e.target.value })
                                  }
                                  placeholder={`Để trống sẽ hiện: Mua lẻ • ${editingInfo?.ten || editingItem.productMa}`}
                                />
                              </div>

                              <div
                                className={
                                  hasRetailShipAmount
                                    ? "col-span-6 sm:col-span-4"
                                    : "col-span-12 sm:col-span-5"
                                }
                              >
                                <label className="mb-1 block text-xs font-medium text-gray-700">
                                  Phí ship mua lẻ
                                </label>
                                <Select
                                  style={{ width: "100%" }}
                                  value={editingItem.retailShippingMode || "auto"}
                                  onChange={(val) =>
                                    updateItem(editingIndex, {
                                      retailShippingMode: val,
                                      retailShippingFee:
                                        val === "fixed" || val === "subsidy"
                                          ? editingItem.retailShippingFee || 25000
                                          : 0,
                                    })
                                  }
                                  options={[
                                    { value: "auto", label: "Theo cài đặt chung (địa chỉ)" },
                                    { value: "free", label: "Freeship (0đ)" },
                                    { value: "subsidy", label: "Hỗ trợ ship (trừ vào cước)" },
                                    { value: "fixed", label: "Đồng giá ship (khách trả cố định)" },
                                  ]}
                                />
                              </div>

                              {hasRetailShipAmount && (
                                <div className="col-span-6 sm:col-span-3">
                                  <label className="mb-1 block text-xs font-medium text-gray-700">
                                    {editingItem.retailShippingMode === "subsidy"
                                      ? "Hỗ trợ tối đa (VND)"
                                      : "Phí ship khách trả (VND)"}
                                  </label>
                                  <InputNumber
                                    min={0}
                                    step={1000}
                                    style={{ width: "100%" }}
                                    value={editingItem.retailShippingFee}
                                    formatter={(val) =>
                                      `${val ?? ""}`.replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                                    }
                                    onChange={(v) =>
                                      updateItem(editingIndex, {
                                        retailShippingFee: Math.max(0, Number(v || 0)),
                                      })
                                    }
                                  />
                                </div>
                              )}
                            </div>
                            );
                          })()}
                        </div>

                        {(editingItem.packages || []).length === 0 ? (
                          <div className="rounded-xl border border-dashed border-gray-300 bg-gray-50/60 px-4 py-8 text-center text-xs text-gray-500">
                            Chưa cài gói nào — popup sẽ hiển thị nút tăng/giảm số lượng &amp; mã giảm giá như bình thường.
                          </div>
                        ) : (
                          editingItem.packages.map((pkg, pIdx) => {
                            const pkgSkuMa = (pkg.productMa || "").trim() || editingItem.productMa;
                            const skuWebPrice = productMap[pkgSkuMa]?.price || 0;
                            const webTotal = skuWebPrice * Math.max(1, pkg.quantity);
                            return (
                            <div
                              key={pkg.id}
                              className="space-y-3 rounded-xl border border-gray-200 bg-white p-3.5 shadow-2xs"
                            >
                              <div className="flex items-center justify-between gap-2 border-b border-gray-100 pb-2">
                                <span className="text-xs font-bold text-[#2D5A27]">
                                  Gói #{pIdx + 1}
                                </span>
                                <div className="flex items-center gap-3">
                                  <label className="flex cursor-pointer items-center gap-1.5 text-xs text-gray-600">
                                    <Switch
                                      size="small"
                                      checked={pkg.isDefault}
                                      onChange={(v) =>
                                        updatePackage(editingIndex, pkg.id, { isDefault: v })
                                      }
                                    />
                                    Chọn sẵn mặc định
                                  </label>
                                  <Button
                                    size="small"
                                    danger
                                    icon={<Trash2 className="h-3.5 w-3.5" />}
                                    onClick={() => removePackage(editingIndex, pkg.id)}
                                  >
                                    Xóa
                                  </Button>
                                </div>
                              </div>

                              <div>
                                <label className="mb-1 block text-xs font-medium text-gray-700">
                                  Tên hiển thị của ô *
                                </label>
                                <Input.TextArea
                                  autoSize={{ minRows: 1, maxRows: 3 }}
                                  value={pkg.label}
                                  onChange={(e) =>
                                    updatePackage(editingIndex, pkg.id, { label: e.target.value })
                                  }
                                  placeholder="VD: Mua 2 cây Kim Tiền + 30k ship"
                                />
                              </div>

                              <div className="grid grid-cols-12 gap-3">
                                <div className="col-span-12 sm:col-span-6">
                                  <label className="mb-1 block text-xs font-medium text-gray-700">
                                    Mã SP trừ kho (tìm chọn từ kho)
                                  </label>
                                  <PackageProductPicker
                                    value={pkg.productMa}
                                    fallbackMa={editingItem.productMa}
                                    productMap={productMap}
                                    onSelect={(prod) => {
                                      setProductMap((prev) => ({ ...prev, [prod.ma]: prod }));
                                      const currentMa = (pkg.productMa || "").trim() || editingItem.productMa;
                                      const switchedSku = prod.ma !== currentMa;
                                      updatePackage(editingIndex, pkg.id, {
                                        productMa: prod.ma,
                                        ...(switchedSku
                                          ? { packagePrice: prod.price * Math.max(1, pkg.quantity) }
                                          : {}),
                                      });
                                    }}
                                  />
                                </div>

                                <div className="col-span-6 sm:col-span-2">
                                  <label className="mb-1 block text-xs font-medium text-gray-700">
                                    SL trừ kho
                                  </label>
                                  <InputNumber
                                    min={1}
                                    max={100}
                                    style={{ width: "100%" }}
                                    value={pkg.quantity}
                                    onChange={(v) => {
                                      const nextQty = Math.max(1, Number(v || 1));
                                      updatePackage(editingIndex, pkg.id, {
                                        quantity: nextQty,
                                        ...(skuWebPrice > 0
                                          ? { packagePrice: skuWebPrice * nextQty }
                                          : {}),
                                      });
                                    }}
                                  />
                                </div>

                                <div className="col-span-6 sm:col-span-4">
                                  <label className="mb-1 block text-xs font-medium text-gray-700">
                                    Giá gói (VND)
                                  </label>
                                  <InputNumber
                                    min={0}
                                    step={1000}
                                    style={{ width: "100%" }}
                                    value={pkg.packagePrice}
                                    formatter={(val) =>
                                      `${val ?? ""}`.replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                                    }
                                    onChange={(v) =>
                                      updatePackage(editingIndex, pkg.id, {
                                        packagePrice: Math.max(0, Number(v || 0)),
                                      })
                                    }
                                  />
                                  {skuWebPrice > 0 && (
                                    <div className="mt-1 flex items-center justify-between gap-1 text-[11px] text-gray-500">
                                      <span>
                                        Giá web × {pkg.quantity} ={" "}
                                        {webTotal.toLocaleString("vi-VN")}đ
                                      </span>
                                      {pkg.packagePrice !== webTotal && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            updatePackage(editingIndex, pkg.id, {
                                              packagePrice: webTotal,
                                            })
                                          }
                                          className="font-semibold text-[#2D5A27] hover:underline"
                                        >
                                          Đặt lại giá web
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </div>

                              {(() => {
                                const hasPkgShipAmount =
                                  pkg.shippingMode === "fixed" || pkg.shippingMode === "subsidy";
                                return (
                                <>
                                <div className="grid grid-cols-12 gap-3">
                                  <div
                                    className={
                                      hasPkgShipAmount
                                        ? "col-span-6 sm:col-span-4"
                                        : "col-span-12 sm:col-span-4"
                                    }
                                  >
                                    <label className="mb-1 block text-xs font-medium text-gray-700">
                                      Phí ship của gói
                                    </label>
                                    <Select
                                      style={{ width: "100%" }}
                                      value={pkg.shippingMode}
                                      onChange={(val) =>
                                        updatePackage(editingIndex, pkg.id, {
                                          shippingMode: val,
                                          shippingFee:
                                            val === "fixed" || val === "subsidy"
                                              ? pkg.shippingFee || 25000
                                              : 0,
                                        })
                                      }
                                      options={[
                                        { value: "free", label: "Freeship (0đ)" },
                                        { value: "subsidy", label: "Hỗ trợ ship (trừ vào cước)" },
                                        { value: "fixed", label: "Đồng giá ship (khách trả cố định)" },
                                        { value: "auto", label: "Tính theo địa chỉ" },
                                      ]}
                                    />
                                  </div>

                                  {hasPkgShipAmount && (
                                    <div className="col-span-6 sm:col-span-3">
                                      <label className="mb-1 block text-xs font-medium text-gray-700">
                                        {pkg.shippingMode === "subsidy"
                                          ? "Hỗ trợ tối đa (VND)"
                                          : "Phí ship khách trả (VND)"}
                                      </label>
                                      <InputNumber
                                        min={0}
                                        step={1000}
                                        style={{ width: "100%" }}
                                        value={pkg.shippingFee}
                                        formatter={(val) =>
                                          `${val ?? ""}`.replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                                        }
                                        onChange={(v) =>
                                          updatePackage(editingIndex, pkg.id, {
                                            shippingFee: Math.max(0, Number(v || 0)),
                                          })
                                        }
                                      />
                                    </div>
                                  )}

                                  <div
                                    className={
                                      hasPkgShipAmount
                                        ? "col-span-12 sm:col-span-5"
                                        : "col-span-12 sm:col-span-4"
                                    }
                                  >
                                    <label className="mb-1 block text-xs font-medium text-gray-700">
                                      Quà tặng kèm / Ghi chú kho
                                    </label>
                                    <Input
                                      value={pkg.giftNote}
                                      onChange={(e) =>
                                        updatePackage(editingIndex, pkg.id, {
                                          giftNote: e.target.value,
                                        })
                                      }
                                      placeholder="VD: Tặng phân bón"
                                    />
                                  </div>

                                  {!hasPkgShipAmount && (
                                    <div className="col-span-12 sm:col-span-4">
                                      <label className="mb-1 block text-xs font-medium text-gray-700">
                                        Nhãn nổi bật (tùy chọn)
                                      </label>
                                      <Input
                                        value={pkg.badgeText}
                                        onChange={(e) =>
                                          updatePackage(editingIndex, pkg.id, {
                                            badgeText: e.target.value,
                                          })
                                        }
                                        placeholder="VD: Phổ biến nhất"
                                      />
                                    </div>
                                  )}
                                </div>

                                {hasPkgShipAmount && (
                                  <div>
                                    <label className="mb-1 block text-xs font-medium text-gray-700">
                                      Nhãn nổi bật (tùy chọn)
                                    </label>
                                    <Input
                                      value={pkg.badgeText}
                                      onChange={(e) =>
                                        updatePackage(editingIndex, pkg.id, {
                                          badgeText: e.target.value,
                                        })
                                      }
                                      placeholder="VD: Phổ biến nhất"
                                    />
                                  </div>
                                )}
                                </>
                                );
                              })()}
                            </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  ),
                },
                {
                  key: "display",
                  label: "Thông tin hiển thị",
                  children: (
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-xs font-medium text-gray-700">
                          Tiêu đề tùy chỉnh (bỏ trống = tên gốc)
                        </label>
                        <Input.TextArea
                          autoSize={{ minRows: 1, maxRows: 3 }}
                          value={editingItem.customTitle}
                          onChange={(e) =>
                            updateItem(editingIndex, { customTitle: e.target.value })
                          }
                          placeholder="VD: Combo Phát Tài Phú Quý giá ưu đãi"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-medium text-gray-700">
                          Nhãn nổi bật
                        </label>
                        <Input
                          value={editingItem.badgeText}
                          onChange={(e) => updateItem(editingIndex, { badgeText: e.target.value })}
                          placeholder="VD: Bán chạy, -30%"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-medium text-gray-700">
                          Chữ nút mua hàng
                        </label>
                        <Input
                          value={editingItem.ctaLabel}
                          onChange={(e) => updateItem(editingIndex, { ctaLabel: e.target.value })}
                          placeholder="Mua ngay để được ưu đãi"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-xs font-medium text-gray-700">
                          Mô tả ngắn ưu đãi
                        </label>
                        <Input.TextArea
                          autoSize={{ minRows: 2, maxRows: 4 }}
                          value={editingItem.customSubtitle}
                          onChange={(e) =>
                            updateItem(editingIndex, { customSubtitle: e.target.value })
                          }
                          placeholder="Mô tả ngắn hiển thị dưới ảnh sản phẩm"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-xs font-medium text-gray-700">
                          URL ảnh dọc hoặc video .mp4 riêng (tùy chọn)
                        </label>
                        <Input
                          value={editingItem.verticalMediaUrl}
                          onChange={(e) =>
                            updateItem(editingIndex, { verticalMediaUrl: e.target.value })
                          }
                          placeholder="https://... (.jpg, .png, .mp4)"
                        />
                      </div>
                    </div>
                  ),
                },
              ]}
            />

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-200 pt-3">
              <span className="text-xs text-gray-500">
                Nhớ bấm <strong>Lưu thay đổi</strong> để áp dụng lên trang /xem-nhanh.
              </span>
              <div className="flex items-center gap-2">
                <Button onClick={() => setEditingIndex(null)}>Đóng</Button>
                <Button
                  type="primary"
                  icon={<Save className="h-4 w-4" />}
                  loading={saving}
                  onClick={async () => {
                    await handleSave();
                    setEditingIndex(null);
                  }}
                  style={{ backgroundColor: "#2D5A27", borderColor: "#2D5A27" }}
                >
                  Lưu &amp; Đóng
                </Button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
