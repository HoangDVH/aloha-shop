"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Gift,
  Loader2,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Truck,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  fetchGhnDistricts,
  fetchGhnProvinces,
  fetchGhnWards,
  type GhnDistrict,
  type GhnProvince,
  type GhnWard,
} from "@/lib/ghnLocations";
import { VN_PROVINCES } from "@/lib/vnLocations";
import {
  formatShowcaseShipLabel,
  type PublicShowcaseItem,
  type ShowcasePackageOption,
  type ShowcaseShippingMode,
} from "./types";

type QuickRegisterDrawerProps = {
  item: PublicShowcaseItem | null;
  initialPackageId?: string;
  enablePromotions?: boolean;
  enableShippingFee?: boolean;
  freeShipOverride?: boolean;
  defaultPromotionCode?: string;
  onClose: () => void;
};

type ShowcaseQuoteCandidate = {
  promotionId: string;
  title: string;
  type: "auto" | "code";
  discountType: "percentage" | "fixed";
  discountValue: number;
  maxDiscountVnd?: number;
  minOrderThreshold?: number;
  eligible: boolean;
  calculatedDiscount: number;
  ineligibleReason?: string;
};

type ShowcaseQuote = {
  unitPrice: number;
  subtotal: number;
  flashSavings: number;
  goodsDiscount: number;
  shippingFee: number | null;
  shippingDiscount: number;
  shippingFeeCharged: number;
  freeShipApplied: boolean;
  freeShipMinVnd: number;
  shippingEstimateStatus: "estimated" | "needs_confirmation" | "unavailable" | "missing_address";
  shippingCarrier: string | null;
  shippingCarrierName: string | null;
  shippingEta: string | null;
  shippingPromotionHint: string | null;
  total: number;
  appliedPromotion: {
    promotionId: string;
    title: string;
    code?: string;
    discountAmount: number;
  } | null;
  shippingPromotion: {
    promotionId: string;
    title: string;
    discountAmount: number;
  } | null;
  candidates: ShowcaseQuoteCandidate[];
  codeError: string | null;
  selectedPackage?: {
    id: string;
    label: string;
    productMa: string;
    quantity: number;
    packagePrice: number;
    shippingMode: "free" | "fixed" | "auto";
    shippingFee: number;
    giftNote: string;
  } | null;
};

const SINGLE_OPTION_ID = "__single__";

type LightboxState = {
  title: string;
  priceText: string;
  images: string[];
  index: number;
  packageId?: string;
};

function isVideoUrl(url?: string): boolean {
  return /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(String(url || "").trim());
}

function collectLightboxImages(list?: string[], fallback?: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (raw?: string) => {
    const s = String(raw || "").trim();
    if (s && !isVideoUrl(s) && !seen.has(s)) {
      seen.add(s);
      out.push(s);
    }
  };
  if (Array.isArray(list)) {
    for (const src of list) push(src);
  }
  push(fallback);
  return out;
}

function makeRequestId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `req_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function QuickRegisterDrawer({
  item,
  initialPackageId = "",
  enablePromotions = true,
  enableShippingFee = true,
  freeShipOverride = false,
  defaultPromotionCode = "",
  onClose,
}: QuickRegisterDrawerProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [requestId, setRequestId] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [selectedPackageId, setSelectedPackageId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [province, setProvince] = useState("");
  const [district, setDistrict] = useState("");
  const [ward, setWard] = useState("");
  const [shippingAddress, setShippingAddress] = useState("");
  const [customerNote, setCustomerNote] = useState("");

  const [showNoteInput, setShowNoteInput] = useState(false);
  const [showPromoInput, setShowPromoInput] = useState(false);
  const [showPriceDetails, setShowPriceDetails] = useState(true);

  const [promoInput, setPromoInput] = useState("");
  const [appliedPromoCode, setAppliedPromoCode] = useState("");

  const [provinces, setProvinces] = useState<GhnProvince[]>([]);
  const [districts, setDistricts] = useState<GhnDistrict[]>([]);
  const [wards, setWards] = useState<GhnWard[]>([]);
  const [provinceId, setProvinceId] = useState<number>(0);
  const [districtId, setDistrictId] = useState<number>(0);
  const [wardCode, setWardCode] = useState<string>("");

  const [quote, setQuote] = useState<ShowcaseQuote | null>(null);
  const [quoting, setQuoting] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);
  const [lightboxZoomed, setLightboxZoomed] = useState(false);
  const touchStartXRef = useRef<number | null>(null);
  const [successOrder, setSuccessOrder] = useState<{
    orderCode: string;
    subtotal: number;
    discount: number;
    shippingFeeCharged: number;
    total: number;
    packageLabel?: string;
    packagePrice?: number;
  } | null>(null);

  useEffect(() => {
    if (!item) return;
    setRequestId(makeRequestId());
    const pkgs = Array.isArray(item.packages) ? item.packages : [];
    const canRetail = item.allowRetail !== false || pkgs.length === 0;
    const preselectedPkg =
      (initialPackageId ? pkgs.find((p) => p.id === initialPackageId) : null) ||
      pkgs.find((p) => p.isDefault) ||
      (!canRetail ? pkgs[0] : null);
    if (pkgs.length > 0) {
      setStep(1);
      setSelectedPackageId(preselectedPkg ? preselectedPkg.id : SINGLE_OPTION_ID);
      setQuantity(preselectedPkg ? preselectedPkg.quantity : 1);
    } else {
      setStep(2);
      setSelectedPackageId("");
      setQuantity(1);
    }
    setError("");
    setSuccessOrder(null);
    setQuote(null);
    setLightbox(null);
    setLightboxZoomed(false);
    setShowNoteInput(false);
    setShowPriceDetails(true);
    const initCode = preselectedPkg ? "" : String(defaultPromotionCode || "").trim().toUpperCase();
    setPromoInput(initCode);
    setAppliedPromoCode(initCode);
    setShowPromoInput(Boolean(initCode));
  }, [item, initialPackageId, defaultPromotionCode]);

  useEffect(() => {
    if (!lightbox) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightbox(null);
        setLightboxZoomed(false);
      } else if (e.key === "ArrowLeft" && lightbox.images.length > 1) {
        setLightboxZoomed(false);
        setLightbox((prev) =>
          prev
            ? {
                ...prev,
                index: prev.index <= 0 ? prev.images.length - 1 : prev.index - 1,
              }
            : null
        );
      } else if (e.key === "ArrowRight" && lightbox.images.length > 1) {
        setLightboxZoomed(false);
        setLightbox((prev) =>
          prev
            ? {
                ...prev,
                index: prev.index >= prev.images.length - 1 ? 0 : prev.index + 1,
              }
            : null
        );
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightbox]);

  useEffect(() => {
    if (!item || provinces.length > 0) return;
    fetchGhnProvinces()
      .then((res) => {
        if (Array.isArray(res?.items) && res.items.length > 0) {
          setProvinces(res.items);
        }
      })
      .catch(() => {});
  }, [item, provinces.length]);

  useEffect(() => {
    if (!provinceId) {
      setDistricts([]);
      setWards([]);
      return;
    }
    fetchGhnDistricts(provinceId)
      .then((res) => setDistricts(Array.isArray(res?.items) ? res.items : []))
      .catch(() => setDistricts([]));
  }, [provinceId]);

  useEffect(() => {
    if (!districtId) {
      setWards([]);
      return;
    }
    fetchGhnWards(districtId)
      .then((res) => setWards(Array.isArray(res?.items) ? res.items : []))
      .catch(() => setWards([]));
  }, [districtId]);

  const packages: ShowcasePackageOption[] = item && Array.isArray(item.packages) ? item.packages : [];
  const hasPackages = packages.length > 0;
  const selectedPkg =
    hasPackages && selectedPackageId !== SINGLE_OPTION_ID
      ? packages.find((p) => p.id === selectedPackageId) || null
      : null;

  // Live quote for shipping fee + promotions
  useEffect(() => {
    if (!item) return;
    const ctrl = new AbortController();
    const effectiveQty = selectedPkg ? selectedPkg.quantity : quantity;
    const timer = setTimeout(async () => {
      setQuoting(true);
      try {
        const res = await fetch("/api/shop/showcase/quote", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          signal: ctrl.signal,
          body: JSON.stringify({
            productMa: item.productMa,
            packageId: selectedPkg ? selectedPkg.id : undefined,
            quantity: effectiveQty,
            province,
            district,
            ward,
            ghnDistrictId: districtId || undefined,
            ghnWardCode: wardCode || undefined,
            promotionCode: selectedPkg ? undefined : appliedPromoCode || undefined,
            customerPhone: customerPhone.trim() || undefined,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data?.ok && data?.quote) {
          setQuote(data.quote as ShowcaseQuote);
        }
      } catch {
        // Ignore aborted or transient errors
      } finally {
        if (!ctrl.signal.aborted) setQuoting(false);
      }
    }, 220);

    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [
    item,
    selectedPkg?.id,
    selectedPkg?.quantity,
    quantity,
    province,
    district,
    ward,
    districtId,
    wardCode,
    appliedPromoCode,
    customerPhone,
  ]);

  if (!item) return null;

  const allowRetail = item.allowRetail !== false || packages.length === 0;
  const retailShippingMode = item.retailShippingMode || "auto";
  const retailShippingFee = Math.max(0, Number(item.retailShippingFee || 0));
  const retailDisplayLabel = item.retailLabel?.trim() || `Mua lẻ • ${item.displayTitle}`;
  const retailAutoLabel = !enableShippingFee || freeShipOverride ? "Freeship" : "Ship theo địa chỉ";
  const retailShipText = formatShowcaseShipLabel(
    retailShippingMode,
    retailShippingFee,
    retailAutoLabel
  );

  const activeShippingMode: ShowcaseShippingMode = selectedPkg
    ? selectedPkg.shippingMode
    : retailShippingMode;
  const activeShippingFee = selectedPkg
    ? Math.max(0, Number(selectedPkg.shippingFee || 0))
    : retailShippingFee;

  const fallbackSubtotal = selectedPkg ? selectedPkg.packagePrice : item.price * quantity;
  const fallbackShip =
    activeShippingMode === "fixed" ? activeShippingFee : 0;
  const displayUnitPrice = quote ? quote.unitPrice : item.price;
  const singleUnitPrice = selectedPkg ? item.price : displayUnitPrice;
  const subtotal = quote ? quote.subtotal : fallbackSubtotal;
  const goodsDiscount = selectedPkg ? 0 : quote ? quote.goodsDiscount : 0;
  const shippingFeeCharged = quote ? quote.shippingFeeCharged : fallbackShip;
  const totalAmount = quote ? quote.total : fallbackSubtotal + fallbackShip;

  const thumbUrl =
    item.imageUrl || (!isVideoUrl(item.verticalMediaUrl) ? item.verticalMediaUrl : "") || "";
  const activeThumbUrl = selectedPkg?.imageUrl || thumbUrl;
  const retailImages = collectLightboxImages(item.images, thumbUrl);
  const activeImages = selectedPkg
    ? collectLightboxImages(selectedPkg.images, selectedPkg.imageUrl || thumbUrl)
    : retailImages;

  const openLightbox = (opts: Omit<LightboxState, "index"> & { index?: number }) => {
    if (!opts.images.length) return;
    setLightboxZoomed(false);
    setLightbox({
      title: opts.title,
      priceText: opts.priceText,
      images: opts.images,
      index: Math.max(0, Math.min(opts.index || 0, opts.images.length - 1)),
      packageId: opts.packageId,
    });
  };

  const handleSelectFromLightbox = () => {
    if (!lightbox?.packageId) {
      setLightbox(null);
      setLightboxZoomed(false);
      return;
    }
    if (lightbox.packageId === SINGLE_OPTION_ID) {
      setSelectedPackageId(SINGLE_OPTION_ID);
      setQuantity(1);
    } else {
      const targetPkg = packages.find((p) => p.id === lightbox.packageId);
      if (targetPkg) {
        setSelectedPackageId(targetPkg.id);
        setQuantity(targetPkg.quantity);
      }
    }
    setLightbox(null);
    setLightboxZoomed(false);
  };

  const renderZoomableThumb = (opts: {
    src: string;
    alt: string;
    boxClassName: string;
    iconClassName?: string;
    onZoom: () => void;
  }) => {
    if (!opts.src) {
      return (
        <div
          className={`flex shrink-0 items-center justify-center overflow-hidden border border-gray-200 bg-white ${opts.boxClassName}`}
        >
          <ShoppingBag className={opts.iconClassName || "h-4 w-4 text-gray-400"} />
        </div>
      );
    }
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          opts.onZoom();
        }}
        aria-label={`Phóng to ảnh ${opts.alt}`}
        className={`group relative flex shrink-0 cursor-zoom-in items-center justify-center overflow-hidden border border-gray-200 bg-white transition hover:border-emerald-500 ${opts.boxClassName}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={opts.src}
          alt={opts.alt}
          className="h-full w-full object-cover transition group-hover:scale-105"
        />
        <span className="pointer-events-none absolute bottom-0.5 right-0.5 flex h-4 w-4 items-center justify-center rounded-md bg-black/60 text-white shadow-xs">
          <ZoomIn className="h-2.5 w-2.5" />
        </span>
      </button>
    );
  };
  const selectedRetailCompare = selectedPkg
    ? (selectedPkg.catalogPrice || item.price) * selectedPkg.quantity
    : 0;
  const selectedSavings =
    selectedPkg && selectedRetailCompare > selectedPkg.packagePrice
      ? selectedRetailCompare - selectedPkg.packagePrice
      : 0;
  const selectedDiscountPercent =
    selectedSavings > 0 && selectedRetailCompare > 0
      ? Math.round((selectedSavings / selectedRetailCompare) * 100)
      : 0;
  const selectedPerUnit =
    selectedPkg && selectedPkg.quantity > 1
      ? Math.round(selectedPkg.packagePrice / selectedPkg.quantity)
      : 0;
  const step1ShipSummary = selectedPkg
    ? formatShowcaseShipLabel(selectedPkg.shippingMode, selectedPkg.shippingFee)
    : retailShipText;

  const handleApplyPromoCode = () => {
    setAppliedPromoCode(promoInput.trim().toUpperCase());
  };

  const handleClearPromoCode = () => {
    setPromoInput("");
    setAppliedPromoCode("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/shop/showcase/quick-order", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          requestId,
          productMa: item.productMa,
          packageId: selectedPkg ? selectedPkg.id : undefined,
          quantity: selectedPkg ? selectedPkg.quantity : quantity,
          customerName,
          customerPhone,
          province,
          district,
          ward,
          ghnDistrictId: districtId || undefined,
          ghnWardCode: wardCode || undefined,
          shippingAddress,
          customerNote,
          promotionCode: selectedPkg ? undefined : appliedPromoCode || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        setError(data?.error || "Không gửi được đơn hàng. Vui lòng kiểm tra lại thông tin.");
        return;
      }
      setSuccessOrder({
        orderCode: String(data.orderCode || ""),
        subtotal: Number(data.subtotal ?? subtotal),
        discount: Number(data.discount ?? goodsDiscount),
        shippingFeeCharged: Number(data.shippingFeeCharged ?? shippingFeeCharged),
        total: Number(data.total ?? totalAmount),
        packageLabel: selectedPkg ? selectedPkg.label : undefined,
        packagePrice: selectedPkg ? selectedPkg.packagePrice : undefined,
      });
    } catch {
      setError("Lỗi kết nối mạng. Vui lòng thử lại.");
    } finally {
      setSubmitting(false);
    }
  };

  const renderShippingBadgeText = () => {
    if (activeShippingMode === "free") return "Freeship";
    if (activeShippingMode === "fixed") {
      return activeShippingFee === 0
        ? "Freeship"
        : `Đồng giá ship ${activeShippingFee.toLocaleString("vi-VN")}đ`;
    }
    if (activeShippingMode === "subsidy" && activeShippingFee > 0) {
      if (!quote || quote.shippingEstimateStatus === "missing_address") {
        return `Hỗ trợ ship ${activeShippingFee.toLocaleString("vi-VN")}đ`;
      }
      if (quote.shippingEstimateStatus === "estimated") {
        if (quote.freeShipApplied || quote.shippingFeeCharged === 0) return "Freeship";
        return `Ship ${quote.shippingFeeCharged.toLocaleString("vi-VN")}đ (hỗ trợ ${activeShippingFee.toLocaleString("vi-VN")}đ)`;
      }
    }
    if (!enableShippingFee || freeShipOverride) return "Freeship";
    if (!quote || quote.shippingEstimateStatus === "missing_address") return "Chưa tính ship";
    if (quote.shippingEstimateStatus === "needs_confirmation") return "Shop báo ship";
    if (quote.shippingEstimateStatus === "unavailable") return "Liên hệ ship";
    if (quote.freeShipApplied || quote.shippingFeeCharged === 0) return "Freeship";
    return `Ship ${quote.shippingFeeCharged.toLocaleString("vi-VN")}đ`;
  };

  const renderShippingValue = () => {
    if (activeShippingMode === "free") {
      return <span className="font-semibold text-emerald-700">Miễn phí (Freeship)</span>;
    }
    if (activeShippingMode === "fixed") {
      return activeShippingFee === 0 ? (
        <span className="font-semibold text-emerald-700">Miễn phí</span>
      ) : (
        <span className="font-semibold text-gray-900">
          {activeShippingFee.toLocaleString("vi-VN")}đ
        </span>
      );
    }
    if (
      activeShippingMode === "subsidy" &&
      activeShippingFee > 0 &&
      (!quote || quote.shippingEstimateStatus === "missing_address")
    ) {
      return (
        <span className="text-gray-500">
          Chọn Tỉnh &amp; Phường/Xã (hỗ trợ {activeShippingFee.toLocaleString("vi-VN")}đ)
        </span>
      );
    }
    if (!enableShippingFee || freeShipOverride) {
      return <span className="font-semibold text-emerald-700">Miễn phí</span>;
    }
    if (!quote) {
      return <span className="text-gray-400">Chọn địa chỉ để tính</span>;
    }
    if (quote.shippingEstimateStatus === "missing_address") {
      return <span className="text-gray-400">Chọn Tỉnh &amp; Phường/Xã</span>;
    }
    if (quote.shippingEstimateStatus === "needs_confirmation") {
      return <span className="font-medium text-amber-700">Shop xác nhận</span>;
    }
    if (quote.shippingEstimateStatus === "unavailable") {
      return <span className="font-medium text-amber-700">Liên hệ shop</span>;
    }
    if (quote.freeShipApplied || quote.shippingFeeCharged === 0) {
      return (
        <span className="font-semibold text-emerald-700">
          {quote.shippingFee && quote.shippingFee > 0 ? (
            <>
              <span className="mr-1.5 text-gray-400 line-through">
                {quote.shippingFee.toLocaleString("vi-VN")}đ
              </span>
              Miễn phí
            </>
          ) : (
            "Miễn phí"
          )}
        </span>
      );
    }
    return (
      <span className="font-semibold text-gray-900">
        {quote.shippingDiscount > 0 && quote.shippingFee ? (
          <span className="mr-1.5 text-gray-400 line-through">
            {quote.shippingFee.toLocaleString("vi-VN")}đ
          </span>
        ) : null}
        {quote.shippingFeeCharged.toLocaleString("vi-VN")}đ
      </span>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white text-gray-900 shadow-2xl sm:rounded-3xl">
        {/* Drag handle on mobile */}
        <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-gray-300 sm:hidden" />

        {/* Sticky Top Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-gray-100 px-4 py-3">
          {hasPackages && !successOrder ? (
            <>
              <div className="flex min-w-0 flex-1 items-center gap-2">
                {step === 2 && (
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    aria-label="Quay lại chọn gói"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-700 hover:bg-gray-200"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                )}
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition ${
                      step === 1
                        ? "bg-emerald-700 text-white"
                        : "bg-emerald-50 text-emerald-800"
                    }`}
                  >
                    {step === 2 ? (
                      <Check className="h-3 w-3" />
                    ) : (
                      <span>1</span>
                    )}
                    <span>Chọn gói</span>
                  </button>
                  <span className="h-[1.5px] w-4 bg-gray-300" />
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${
                      step === 2
                        ? "bg-emerald-700 text-white"
                        : "bg-gray-100 text-gray-500"
                    }`}
                  >
                    <span>2</span>
                    <span>Giao hàng</span>
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-700"
              >
                <X className="h-5 w-5" />
              </button>
            </>
          ) : (
            <>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
                  Mua ngay nhận ưu đãi COD
                </p>
                <h3 className="truncate text-sm font-bold text-gray-900">{item.displayTitle}</h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-700"
              >
                <X className="h-5 w-5" />
              </button>
            </>
          )}
        </div>

        {/* Success View */}
        {successOrder ? (
          <div className="flex-1 overflow-y-auto px-5 py-6 text-center">
            <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-600" />
            <h4 className="mt-3 text-lg font-bold text-gray-900">Đặt hàng thành công!</h4>
            <p className="mt-1 text-sm text-gray-600">
              Mã đơn: <span className="font-semibold text-gray-900">{successOrder.orderCode}</span>
            </p>
            <div className="mt-4 space-y-1.5 rounded-2xl bg-gray-50 p-3.5 text-left text-xs text-gray-600">
              {successOrder.packageLabel ? (
                <div className="flex justify-between gap-2">
                  <span className="truncate">Gói đã chọn: {successOrder.packageLabel}</span>
                  <span className="shrink-0 font-medium text-gray-900">
                    {(successOrder.packagePrice ?? successOrder.subtotal - successOrder.discount).toLocaleString("vi-VN")}đ
                  </span>
                </div>
              ) : (
                <>
                  <div className="flex justify-between">
                    <span>Tạm tính</span>
                    <span className="font-medium text-gray-900">
                      {successOrder.subtotal.toLocaleString("vi-VN")}đ
                    </span>
                  </div>
                  {successOrder.discount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Giảm giá ưu đãi</span>
                      <span className="font-semibold">
                        -{successOrder.discount.toLocaleString("vi-VN")}đ
                      </span>
                    </div>
                  )}
                </>
              )}
              <div className="flex justify-between">
                <span>Phí vận chuyển</span>
                <span className="font-medium text-gray-900">
                  {successOrder.shippingFeeCharged > 0
                    ? `${successOrder.shippingFeeCharged.toLocaleString("vi-VN")}đ`
                    : "Miễn phí"}
                </span>
              </div>
              <div className="flex justify-between border-t border-gray-200 pt-2 text-sm font-bold text-gray-900">
                <span>Tổng thanh toán COD</span>
                <span className="text-emerald-700">
                  {successOrder.total.toLocaleString("vi-VN")}đ
                </span>
              </div>
            </div>
            <Link
              href="/"
              onClick={onClose}
              className="mt-5 block w-full rounded-full bg-emerald-700 py-3.5 text-center text-sm font-bold text-white shadow-md hover:bg-emerald-800"
            >
              Tiếp tục mua sắm tại Aloha
            </Link>
            <button
              type="button"
              onClick={onClose}
              className="mt-2.5 w-full py-2 text-xs font-semibold text-gray-500 hover:text-gray-800"
            >
              Quay lại sản phẩm vừa xem
            </button>
          </div>
        ) : hasPackages && step === 1 ? (
          /* STEP 1: Choose package or default single product */
          <>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
              {/* Compact Product Header (Highlighted Active Selection) */}
              <div className="mb-3 rounded-2xl border border-amber-400/80 bg-gradient-to-br from-amber-100 via-yellow-200 to-amber-200 p-3 text-amber-950 shadow-sm">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-950">
                    <span className="h-1.5 w-1.5 rounded-full bg-red-600" />
                    Đang chọn
                  </span>
                  <span className="rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold text-white shadow-xs">
                    {step1ShipSummary}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  {renderZoomableThumb({
                    src: activeThumbUrl,
                    alt: selectedPkg?.productName || item.displayTitle,
                    boxClassName: "h-14 w-14 rounded-xl ring-2 ring-white shadow-sm",
                    iconClassName: "h-5 w-5 text-amber-700",
                    onZoom: () =>
                      openLightbox({
                        title: selectedPkg ? selectedPkg.label : retailDisplayLabel,
                        priceText: `${(selectedPkg ? selectedPkg.packagePrice : singleUnitPrice * quantity).toLocaleString("vi-VN")}đ`,
                        images: activeImages,
                      }),
                  })}
                  <div className="min-w-0 flex-1">
                    <div className="line-clamp-2 text-xs font-extrabold leading-snug text-amber-950">
                      {selectedPkg?.productName || item.displayTitle}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <span className="text-base font-extrabold text-red-700">
                        {(selectedPkg ? selectedPkg.packagePrice : singleUnitPrice * quantity).toLocaleString("vi-VN")}đ
                      </span>
                      {selectedSavings > 0 && (
                        <span className="text-xs text-amber-900/55 line-through">
                          {selectedRetailCompare.toLocaleString("vi-VN")}đ
                        </span>
                      )}
                      {selectedDiscountPercent > 0 && (
                        <span className="rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white shadow-xs">
                          -{selectedDiscountPercent}%
                        </span>
                      )}
                    </div>
                    {selectedSavings > 0 && (
                      <div className="mt-0.5 text-[11px] font-bold text-emerald-800">
                        {selectedPerUnit > 0
                          ? `Chỉ ${selectedPerUnit.toLocaleString("vi-VN")}đ/sp • Tiết kiệm ${selectedSavings.toLocaleString("vi-VN")}đ`
                          : `Tiết kiệm ${selectedSavings.toLocaleString("vi-VN")}đ`}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="mb-2 flex items-center gap-2 px-0.5">
                <span className="text-[11px] font-bold uppercase tracking-wide text-gray-500">
                  Chọn gói bên dưới
                </span>
                <span className="h-px flex-1 bg-gray-200" />
              </div>

              {/* Single-select Package Radio Cards */}
              <div className="space-y-2">
                {/* Option 0: Default single retail product (configurable in Admin) */}
                {allowRetail && (() => {
                  const isSingleActive = !selectedPkg;
                  const isRetailFree =
                    retailShippingMode === "free" ||
                    retailShippingMode === "subsidy" ||
                    (retailShippingMode === "fixed" && retailShippingFee === 0) ||
                    (retailShippingMode === "auto" && (!enableShippingFee || freeShipOverride));
                  const isRetailFixed = retailShippingMode === "fixed" && retailShippingFee > 0;
                  return (
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        setSelectedPackageId(SINGLE_OPTION_ID);
                        setQuantity(1);
                        const initCode = String(defaultPromotionCode || "").trim().toUpperCase();
                        if (initCode && !appliedPromoCode) {
                          setPromoInput(initCode);
                          setAppliedPromoCode(initCode);
                          setShowPromoInput(true);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedPackageId(SINGLE_OPTION_ID);
                          setQuantity(1);
                        }
                      }}
                      className={`flex w-full cursor-pointer items-center gap-2.5 rounded-2xl border p-2.5 text-left transition ${
                        isSingleActive
                          ? "border-emerald-600 bg-emerald-50/40 ring-2 ring-emerald-500/20"
                          : "border-gray-200 bg-white hover:border-emerald-300"
                      }`}
                    >
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                          isSingleActive
                            ? "border-emerald-700 bg-emerald-700"
                            : "border-gray-300 bg-white"
                        }`}
                      >
                        {isSingleActive && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                      </span>
                      {renderZoomableThumb({
                        src: thumbUrl,
                        alt: retailDisplayLabel,
                        boxClassName: "h-10 w-10 rounded-lg",
                        onZoom: () =>
                          openLightbox({
                            title: retailDisplayLabel,
                            priceText: `${(singleUnitPrice * (isSingleActive ? quantity : 1)).toLocaleString("vi-VN")}đ`,
                            images: retailImages,
                            packageId: SINGLE_OPTION_ID,
                          }),
                      })}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-bold text-gray-900">
                            {retailDisplayLabel}
                          </span>
                          <span className="shrink-0 text-sm font-extrabold text-rose-600">
                            {(singleUnitPrice * (isSingleActive ? quantity : 1)).toLocaleString("vi-VN")}đ
                          </span>
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-2">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              isRetailFree
                                ? "bg-emerald-100 text-emerald-800"
                                : isRetailFixed
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-gray-100 text-gray-700"
                            }`}
                          >
                            {retailShipText}
                          </span>
                          {isSingleActive && (
                            <div
                              className="flex items-center gap-1.5 rounded-full border border-emerald-200 bg-white px-1.5 py-0.5"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                                className="p-0.5 text-gray-600 hover:text-gray-900"
                                aria-label="Giảm số lượng"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="min-w-5 text-center text-xs font-bold">
                                {quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => setQuantity((q) => Math.min(100, q + 1))}
                                className="p-0.5 text-gray-600 hover:text-gray-900"
                                aria-label="Tăng số lượng"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Configured Combo Packages */}
                {packages.map((pkg) => {
                  const active = selectedPkg?.id === pkg.id;
                  const pkgThumb = pkg.imageUrl || thumbUrl;
                  const pkgImages = collectLightboxImages(pkg.images, pkgThumb);
                  const shipTag = formatShowcaseShipLabel(pkg.shippingMode, pkg.shippingFee);
                  const retailCompare = (pkg.catalogPrice || item.price) * pkg.quantity;
                  const savings = retailCompare > pkg.packagePrice ? retailCompare - pkg.packagePrice : 0;
                  const discountPercent =
                    savings > 0 && retailCompare > 0
                      ? Math.round((savings / retailCompare) * 100)
                      : 0;

                  return (
                    <div
                      key={pkg.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        setSelectedPackageId(pkg.id);
                        setQuantity(pkg.quantity);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedPackageId(pkg.id);
                          setQuantity(pkg.quantity);
                        }
                      }}
                      className={`flex w-full cursor-pointer items-start gap-2.5 rounded-2xl border p-2.5 text-left transition ${
                        active
                          ? "border-emerald-600 bg-emerald-50/40 ring-2 ring-emerald-500/20"
                          : "border-gray-200 bg-white hover:border-emerald-300"
                      }`}
                    >
                      <span
                        className={`mt-3 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                          active
                            ? "border-emerald-700 bg-emerald-700"
                            : "border-gray-300 bg-white"
                        }`}
                      >
                        {active && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                      </span>
                      {renderZoomableThumb({
                        src: pkgThumb,
                        alt: pkg.label,
                        boxClassName: "h-10 w-10 rounded-lg",
                        onZoom: () =>
                          openLightbox({
                            title: pkg.productName ? `${pkg.label} • ${pkg.productName}` : pkg.label,
                            priceText: `${pkg.packagePrice.toLocaleString("vi-VN")}đ`,
                            images: pkgImages,
                            packageId: pkg.id,
                          }),
                      })}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-bold leading-snug text-gray-900">
                            {pkg.label}
                          </span>
                          <span className="shrink-0 text-sm font-extrabold text-rose-600">
                            {pkg.packagePrice.toLocaleString("vi-VN")}đ
                          </span>
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                pkg.shippingMode === "free" ||
                                pkg.shippingMode === "subsidy" ||
                                (pkg.shippingMode === "fixed" && Number(pkg.shippingFee || 0) === 0)
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-amber-100 text-amber-800"
                              }`}
                            >
                              {shipTag}
                            </span>
                            {discountPercent > 0 && (
                              <span className="rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                                -{discountPercent}%
                              </span>
                            )}
                            {pkg.badgeText && (
                              <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                                {pkg.badgeText}
                              </span>
                            )}
                          </div>
                          {savings > 0 && (
                            <span className="shrink-0 text-[11px] text-gray-400 line-through">
                              {retailCompare.toLocaleString("vi-VN")}đ
                            </span>
                          )}
                        </div>
                        {pkg.giftNote && (
                          <p className="mt-1 flex items-center gap-1 text-[11px] text-emerald-800">
                            <Gift className="h-3 w-3 shrink-0" />
                            <span>{pkg.giftNote}</span>
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Sticky Bottom CTA Step 1 */}
            <div className="shrink-0 border-t border-gray-200 bg-white px-4 py-3">
              <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-1.5 text-gray-600">
                  <span>
                    Tạm tính • <strong className="text-emerald-700">{step1ShipSummary}</strong>
                  </span>
                  {selectedSavings > 0 && (
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                      Tiết kiệm {selectedSavings.toLocaleString("vi-VN")}đ
                    </span>
                  )}
                </div>
                <span className="shrink-0 text-base font-extrabold text-rose-600">
                  {totalAmount.toLocaleString("vi-VN")}đ
                </span>
              </div>
              <button
                type="button"
                onClick={() => setStep(2)}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-emerald-700 to-green-600 py-3.5 text-sm font-bold text-white shadow-lg transition active:scale-[0.99]"
              >
                <span>Tiếp tục • Nhập địa chỉ</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </>
        ) : (
          /* STEP 2: Compact 3-row x 2-col delivery form + Sticky Footer */
          <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-4 py-3">
              {/* 1-line Selected Summary (or unit price + stepper if no packages) */}
              {hasPackages ? (
                <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/50 px-3 py-2">
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    {renderZoomableThumb({
                      src: activeThumbUrl,
                      alt: selectedPkg?.productName || item.displayTitle,
                      boxClassName: "h-9 w-9 rounded-lg",
                      onZoom: () =>
                        openLightbox({
                          title: selectedPkg ? selectedPkg.label : retailDisplayLabel,
                          priceText: `${(selectedPkg ? selectedPkg.packagePrice : subtotal).toLocaleString("vi-VN")}đ`,
                          images: activeImages,
                        }),
                    })}
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-bold text-gray-900">
                        {selectedPkg ? selectedPkg.label : `${retailDisplayLabel} (×${quantity})`}
                      </div>
                      <div className="text-[11px] font-semibold text-emerald-800">
                        {(selectedPkg ? selectedPkg.packagePrice : subtotal).toLocaleString("vi-VN")}đ •{" "}
                        {renderShippingBadgeText()}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="shrink-0 rounded-full border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-50"
                  >
                    Đổi gói
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2 rounded-2xl bg-emerald-50 px-3 py-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    {renderZoomableThumb({
                      src: thumbUrl,
                      alt: item.displayTitle,
                      boxClassName: "h-11 w-11 rounded-xl",
                      onZoom: () =>
                        openLightbox({
                          title: item.displayTitle,
                          priceText: `${displayUnitPrice.toLocaleString("vi-VN")}đ`,
                          images: retailImages,
                        }),
                    })}
                    <div>
                      <div className="text-[11px] text-gray-500">Đơn giá ưu đãi</div>
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-base font-extrabold text-emerald-800">
                          {displayUnitPrice.toLocaleString("vi-VN")}đ
                        </span>
                        {displayUnitPrice < item.price && (
                          <span className="text-xs text-gray-400 line-through">
                            {item.price.toLocaleString("vi-VN")}đ
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 rounded-full border border-emerald-200 bg-white px-2 py-1">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      className="p-0.5 text-gray-600"
                      aria-label="Giảm số lượng"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-5 text-center text-xs font-bold">{quantity}</span>
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.min(100, q + 1))}
                      className="p-0.5 text-gray-600"
                      aria-label="Tăng số lượng"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {/* 3-row x 2-column compact form on mobile & desktop */}
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Họ và tên *"
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs outline-none focus:border-emerald-600 sm:text-sm"
                />
                <input
                  type="tel"
                  inputMode="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="Số điện thoại *"
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs outline-none focus:border-emerald-600 sm:text-sm"
                />

                <select
                  required
                  value={province}
                  onChange={(e) => {
                    const name = e.target.value;
                    setProvince(name);
                    setDistrict("");
                    setWard("");
                    setWardCode("");
                    const found = provinces.find((p) => p.name === name);
                    setProvinceId(found ? found.id : 0);
                    setDistrictId(0);
                  }}
                  className="w-full rounded-xl border border-gray-300 bg-white px-2.5 py-2 text-xs outline-none focus:border-emerald-600 sm:text-sm"
                >
                  <option value="">Tỉnh/Thành *</option>
                  {(provinces.length > 0
                    ? provinces.map((p) => p.name)
                    : VN_PROVINCES
                  ).map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>

                {districts.length > 0 ? (
                  <select
                    required
                    value={district}
                    onChange={(e) => {
                      const name = e.target.value;
                      setDistrict(name);
                      setWard("");
                      setWardCode("");
                      const found = districts.find((d) => d.name === name);
                      setDistrictId(found ? found.id : 0);
                    }}
                    className="w-full rounded-xl border border-gray-300 bg-white px-2.5 py-2 text-xs outline-none focus:border-emerald-600 sm:text-sm"
                  >
                    <option value="">Quận/Huyện *</option>
                    {districts.map((d) => (
                      <option key={d.id} value={d.name}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    placeholder="Quận/Huyện"
                    className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs outline-none focus:border-emerald-600 sm:text-sm"
                  />
                )}

                {wards.length > 0 ? (
                  <select
                    required
                    value={ward}
                    onChange={(e) => {
                      const name = e.target.value;
                      setWard(name);
                      const found = wards.find((w) => w.name === name);
                      setWardCode(found ? found.code : "");
                    }}
                    className="col-span-2 w-full rounded-xl border border-gray-300 bg-white px-2.5 py-2 text-xs outline-none focus:border-emerald-600 sm:text-sm"
                  >
                    <option value="">Phường/Xã *</option>
                    {wards.map((w) => (
                      <option key={w.code} value={w.name}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    required
                    value={ward}
                    onChange={(e) => {
                      setWard(e.target.value);
                      setWardCode("");
                    }}
                    placeholder="Phường/Xã *"
                    className="col-span-2 w-full rounded-xl border border-gray-300 px-3 py-2 text-xs outline-none focus:border-emerald-600 sm:text-sm"
                  />
                )}

                <textarea
                  rows={2}
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  placeholder="Số nhà, hẻm, tên đường, tòa nhà..."
                  className="col-span-2 w-full resize-none rounded-xl border border-gray-300 px-3 py-2 text-xs leading-snug outline-none focus:border-emerald-600 sm:text-sm"
                />
              </div>

              {/* Progressive disclosure links for optional Note & Promo Code */}
              <div className="flex flex-wrap items-center gap-3 pt-0.5 text-xs">
                {!showNoteInput && (
                  <button
                    type="button"
                    onClick={() => setShowNoteInput(true)}
                    className="font-medium text-emerald-700 hover:underline"
                  >
                    + Thêm ghi chú cho shop
                  </button>
                )}
                {!selectedPkg && enablePromotions && !showPromoInput && !quote?.appliedPromotion && (
                  <button
                    type="button"
                    onClick={() => setShowPromoInput(true)}
                    className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline"
                  >
                    <Tag className="h-3 w-3" />
                    Nhập mã giảm giá
                  </button>
                )}
              </div>

              {showNoteInput && (
                <input
                  type="text"
                  value={customerNote}
                  onChange={(e) => setCustomerNote(e.target.value)}
                  placeholder="Ghi chú thêm cho shop (tùy chọn)"
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs outline-none focus:border-emerald-600 sm:text-sm"
                />
              )}

              {!selectedPkg &&
                enablePromotions &&
                (showPromoInput || Boolean(quote?.appliedPromotion) || Boolean(quote?.codeError)) && (
                  <div className="rounded-xl border border-gray-200 bg-gray-50/80 p-2">
                    <div className="flex items-center gap-1.5">
                      <div className="relative flex-1">
                        <Tag className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                        <input
                          type="text"
                          value={promoInput}
                          onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleApplyPromoCode();
                            }
                          }}
                          placeholder="Nhập mã giảm giá"
                          className="w-full rounded-lg border border-gray-300 bg-white py-1.5 pl-8 pr-2 text-xs uppercase outline-none focus:border-emerald-600"
                        />
                      </div>
                      {appliedPromoCode ? (
                        <button
                          type="button"
                          onClick={handleClearPromoCode}
                          className="shrink-0 rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-gray-600"
                        >
                          Bỏ mã
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleApplyPromoCode}
                          disabled={!promoInput.trim() || quoting}
                          className="shrink-0 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                        >
                          Áp dụng
                        </button>
                      )}
                    </div>

                    {quote?.codeError && (
                      <p className="mt-1 text-[11px] font-medium text-rose-600">
                        {quote.codeError}
                      </p>
                    )}

                    {quote?.appliedPromotion && quote.appliedPromotion.discountAmount > 0 && (
                      <div className="mt-1.5 flex items-center justify-between rounded-lg bg-emerald-50 px-2 py-1 text-[11px] text-emerald-800">
                        <span className="truncate font-semibold">
                          Ưu đãi: {quote.appliedPromotion.title}
                        </span>
                        <span className="ml-2 shrink-0 font-bold text-emerald-700">
                          -{quote.appliedPromotion.discountAmount.toLocaleString("vi-VN")}đ
                        </span>
                      </div>
                    )}
                  </div>
                )}

              {/* Trust micro-copy */}
              <div className="flex items-center gap-1.5 text-[11px] text-emerald-800">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                <span>Kiểm tra hàng đúng mẫu trước khi thanh toán • COD tận nhà</span>
              </div>

              {error && (
                <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {error}
                </div>
              )}
            </div>

            {/* Sticky Bottom Footer Step 2 */}
            <div className="shrink-0 border-t border-gray-200 bg-white px-4 py-3">
              {showPriceDetails && (
                <div className="mb-2.5 space-y-1 rounded-xl bg-gray-50 p-2.5 text-xs">
                  <div className="flex items-center justify-between text-gray-600">
                    <span className="truncate">
                      {selectedPkg ? selectedPkg.label : `Tạm tính (${quantity} sản phẩm)`}
                    </span>
                    <span className="shrink-0 font-semibold text-gray-900">
                      {(selectedPkg ? selectedPkg.packagePrice : subtotal).toLocaleString("vi-VN")}đ
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-gray-600">
                    <span className="inline-flex items-center gap-1">
                      <Truck className="h-3.5 w-3.5 text-emerald-700" />
                      Phí vận chuyển
                    </span>
                    {renderShippingValue()}
                  </div>
                  {!selectedPkg && quote?.shippingPromotion && quote.shippingPromotion.discountAmount > 0 && (
                    <div className="flex items-center justify-between text-emerald-700">
                      <span className="truncate">Hỗ trợ ship ({quote.shippingPromotion.title})</span>
                      <span className="font-semibold">
                        -{quote.shippingPromotion.discountAmount.toLocaleString("vi-VN")}đ
                      </span>
                    </div>
                  )}
                  {!selectedPkg && goodsDiscount > 0 && (
                    <div className="flex items-center justify-between text-emerald-700">
                      <span className="truncate">Giảm giá ưu đãi</span>
                      <span className="font-bold">-{goodsDiscount.toLocaleString("vi-VN")}đ</span>
                    </div>
                  )}
                </div>
              )}

              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs text-gray-600">
                  <span>Tổng COD</span>
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                    {quoting ? "Đang tính..." : renderShippingBadgeText()}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowPriceDetails((s) => !s)}
                    className="inline-flex items-center gap-0.5 text-[11px] font-medium text-emerald-700 hover:underline"
                  >
                    Chi tiết
                    {showPriceDetails ? (
                      <ChevronUp className="h-3 w-3" />
                    ) : (
                      <ChevronDown className="h-3 w-3" />
                    )}
                  </button>
                </div>
                <span className="text-base font-extrabold text-rose-600">
                  {totalAmount.toLocaleString("vi-VN")}đ
                </span>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-emerald-700 to-green-600 py-3.5 text-sm font-bold text-white shadow-lg transition active:scale-[0.99] disabled:opacity-60"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Đặt hàng ngay • {totalAmount.toLocaleString("vi-VN")}đ
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Fullscreen Lightbox for Mobile / Desktop Image Preview */}
      {lightbox && (
        <div
          className="fixed inset-0 z-[60] flex flex-col bg-black/95 text-white"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            setLightbox(null);
            setLightboxZoomed(false);
          }}
        >
          {/* Top Bar */}
          <div
            className="flex shrink-0 items-center justify-between px-4 py-3"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold">
              {lightbox.index + 1} / {lightbox.images.length}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setLightboxZoomed((z) => !z)}
                aria-label={lightboxZoomed ? "Thu nhỏ ảnh" : "Phóng to ảnh"}
                className="inline-flex h-9 items-center gap-1 rounded-full bg-white/15 px-3 text-xs font-semibold text-white hover:bg-white/25"
              >
                {lightboxZoomed ? (
                  <>
                    <ZoomOut className="h-4 w-4" />
                    <span>1×</span>
                  </>
                ) : (
                  <>
                    <ZoomIn className="h-4 w-4" />
                    <span>2×</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setLightbox(null);
                  setLightboxZoomed(false);
                }}
                aria-label="Đóng xem ảnh"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Main Image Stage with Swipe Support */}
          <div
            className="relative flex min-h-0 flex-1 items-center justify-center overflow-auto px-3"
            onTouchStart={(e) => {
              touchStartXRef.current = e.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={(e) => {
              if (lightboxZoomed || lightbox.images.length <= 1) return;
              const startX = touchStartXRef.current;
              const endX = e.changedTouches[0]?.clientX;
              touchStartXRef.current = null;
              if (startX == null || endX == null) return;
              const dx = endX - startX;
              if (Math.abs(dx) < 40) return;
              setLightbox((prev) =>
                prev
                  ? {
                      ...prev,
                      index:
                        dx > 0
                          ? prev.index <= 0
                            ? prev.images.length - 1
                            : prev.index - 1
                          : prev.index >= prev.images.length - 1
                            ? 0
                            : prev.index + 1,
                    }
                  : null
              );
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lightbox.images[lightbox.index]}
              alt={`${lightbox.title} - ảnh ${lightbox.index + 1}`}
              onClick={(e) => {
                e.stopPropagation();
                setLightboxZoomed((z) => !z);
              }}
              className={`max-h-[68dvh] max-w-full rounded-xl object-contain transition-transform duration-200 select-none ${
                lightboxZoomed ? "scale-150 cursor-zoom-out" : "cursor-zoom-in"
              }`}
            />

            {lightbox.images.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setLightboxZoomed(false);
                    setLightbox((prev) =>
                      prev
                        ? {
                            ...prev,
                            index:
                              prev.index <= 0 ? prev.images.length - 1 : prev.index - 1,
                          }
                        : null
                    );
                  }}
                  aria-label="Ảnh trước"
                  className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setLightboxZoomed(false);
                    setLightbox((prev) =>
                      prev
                        ? {
                            ...prev,
                            index:
                              prev.index >= prev.images.length - 1 ? 0 : prev.index + 1,
                          }
                        : null
                    );
                  }}
                  aria-label="Ảnh tiếp theo"
                  className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </>
            )}
          </div>

          {/* Thumbnail Strip */}
          {lightbox.images.length > 1 && (
            <div
              className="flex shrink-0 justify-center gap-2 overflow-x-auto px-4 py-2"
              onClick={(e) => e.stopPropagation()}
            >
              {lightbox.images.map((src, i) => (
                <button
                  key={`${src}-${i}`}
                  type="button"
                  onClick={() => {
                    setLightboxZoomed(false);
                    setLightbox((prev) => (prev ? { ...prev, index: i } : null));
                  }}
                  className={`h-12 w-12 shrink-0 overflow-hidden rounded-lg border-2 transition ${
                    i === lightbox.index
                      ? "border-emerald-400 opacity-100"
                      : "border-transparent opacity-55 hover:opacity-90"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={src}
                    alt={`${lightbox.title} - thu nhỏ ${i + 1}`}
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}

          {/* Bottom Bar with Quick Select */}
          <div
            className="flex shrink-0 items-center justify-between gap-3 border-t border-white/10 bg-black/80 px-4 py-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-bold text-white">{lightbox.title}</div>
              <div className="text-sm font-extrabold text-amber-400">{lightbox.priceText}</div>
            </div>
            {lightbox.packageId ? (
              <button
                type="button"
                onClick={handleSelectFromLightbox}
                className="shrink-0 rounded-full bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-md hover:bg-emerald-500"
              >
                Chọn gói này
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setLightbox(null);
                  setLightboxZoomed(false);
                }}
                className="shrink-0 rounded-full bg-white/15 px-4 py-2 text-xs font-bold text-white hover:bg-white/25"
              >
                Đóng
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
