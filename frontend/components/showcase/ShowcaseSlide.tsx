"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Gift,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Truck,
  X,
} from "lucide-react";
import type { PublicShowcaseItem, ShowcasePackageOption } from "./types";

type ShowcaseSlideProps = {
  item: PublicShowcaseItem;
  index: number;
  onOpenRegister: (item: PublicShowcaseItem, packageId?: string) => void;
};

function renderBetweenBlock(
  idx: number,
  item: PublicShowcaseItem,
  onOpenRegister: (item: PublicShowcaseItem, packageId?: string) => void
) {
  if (idx === 0) {
    return (
      <div className="bg-gradient-to-br from-[#163826] via-[#1f4d34] to-[#2D5A27] px-4 py-5 text-white">
        <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-300 ring-1 ring-amber-400/40">
          <Gift className="h-3.5 w-3.5" />
          Điểm nổi bật &amp; Ưu đãi
        </div>

        <p className="text-sm leading-relaxed text-emerald-50/95">
          {item.subtitle ||
            "Tuyển chọn cây khỏe thuần dưỡng kỹ, đóng gói chống sốc cẩn thận trước khi giao tận tay."}
        </p>

        <ul className="mt-3 space-y-1.5 text-xs text-emerald-100">
          <li className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-amber-400" />
            <span>Cây khỏe thuần dưỡng sẵn, dễ chăm tại nhà &amp; văn phòng</span>
          </li>
          <li className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-amber-400" />
            <span>Đóng gói chống sốc 3 lớp, bảo hành vận chuyển toàn quốc</span>
          </li>
          <li className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-amber-400" />
            <span>Kiểm tra hàng đúng mẫu trước khi thanh toán COD</span>
          </li>
        </ul>

        <button
          type="button"
          onClick={() => onOpenRegister(item)}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 py-3.5 text-sm font-extrabold uppercase tracking-wide text-stone-950 shadow-lg transition active:scale-[0.98]"
        >
          {item.ctaLabel || "Mua ngay để được ưu đãi"}
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    );
  }

  if (idx === 1) {
    return (
      <div className="bg-[#FAF8F5] px-4 py-5">
        <div className="mb-3 text-center">
          <span className="text-[11px] font-bold uppercase tracking-widest text-emerald-800">
            Cam kết từ Aloha
          </span>
          <h4 className="mt-0.5 text-base font-extrabold text-gray-900">
            An tâm đặt hàng chỉ với 1 chạm
          </h4>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-2xl border border-emerald-100 bg-white p-3 text-center shadow-xs">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-700 text-white shadow-sm">
              <Truck className="h-5 w-5" />
            </div>
            <p className="mt-2 text-xs font-bold text-gray-900">Giao toàn quốc</p>
            <p className="mt-0.5 text-[11px] leading-tight text-gray-500">
              Đóng gói chống sốc
            </p>
          </div>

          <div className="rounded-2xl border border-amber-100 bg-white p-3 text-center shadow-xs">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500 text-white shadow-sm">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <p className="mt-2 text-xs font-bold text-gray-900">Xem hàng trước</p>
            <p className="mt-0.5 text-[11px] leading-tight text-gray-500">
              Đúng mẫu mới nhận
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-100 bg-white p-3 text-center shadow-xs">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <p className="mt-2 text-xs font-bold text-gray-900">COD tại nhà</p>
            <p className="mt-0.5 text-[11px] leading-tight text-gray-500">
              Không cần cọc trước
            </p>
          </div>
        </div>
      </div>
    );
  }

  const stepLabel = String(idx + 1).padStart(2, "0");
  return (
    <div className="bg-white px-4 py-3.5">
      <div className="flex items-center gap-3 rounded-xl border-l-4 border-emerald-700 bg-emerald-50/70 px-3.5 py-2.5">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-700 text-xs font-extrabold text-white">
          {stepLabel}
        </span>
        <div className="min-w-0">
          <p className="text-xs font-bold text-emerald-950">
            Hình ảnh thực tế tại xưởng &amp; vườn Aloha
          </p>
          <p className="truncate text-[11px] text-emerald-800/80">
            Ảnh chi tiết #{idx + 1} • Tư vấn chăm sóc miễn phí trọn đời
          </p>
        </div>
      </div>
    </div>
  );
}

const VIDEO_EXT_RE = /\.(mp4|webm|mov|m4v)(\?.*)?$/i;

function isVideoUrl(url?: string): boolean {
  return VIDEO_EXT_RE.test(String(url || "").trim());
}

export function ShowcaseSlide({ item, index, onOpenRegister }: ShowcaseSlideProps) {
  const [previewPkg, setPreviewPkg] = useState<ShowcasePackageOption | null>(null);
  const [previewImgIdx, setPreviewImgIdx] = useState(0);

  const gallery =
    Array.isArray(item.images) && item.images.length > 0
      ? item.images
      : item.verticalMediaUrl || item.imageUrl
        ? [item.verticalMediaUrl || item.imageUrl]
        : [];

  const discountPercent =
    item.originalPrice > item.price && item.originalPrice > 0
      ? Math.round(((item.originalPrice - item.price) / item.originalPrice) * 100)
      : 0;

  return (
    <article
      id={`product-${item.productMa}`}
      data-slide-index={index}
      className="border-b-8 border-neutral-200 bg-white"
    >
      {/* Text block above first image */}
      <div className="px-4 pb-3 pt-4">
        {(item.badgeText || discountPercent > 0) && (
          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            {item.badgeText && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-700 px-2.5 py-0.5 text-xs font-semibold text-white">
                <Sparkles className="h-3 w-3" />
                {item.badgeText}
              </span>
            )}
            {discountPercent > 0 && (
              <span className="rounded-full bg-rose-600 px-2.5 py-0.5 text-xs font-bold text-white">
                Giảm {discountPercent}%
              </span>
            )}
          </div>
        )}

        <h2 className="text-lg font-extrabold leading-snug text-gray-900">
          {item.displayTitle}
        </h2>

        <div className="mt-1.5 flex items-baseline gap-2">
          <span className="text-2xl font-extrabold text-rose-600">
            {item.price.toLocaleString("vi-VN")}đ
          </span>
          {item.originalPrice > item.price && (
            <span className="text-sm text-gray-400 line-through">
              {item.originalPrice.toLocaleString("vi-VN")}đ
            </span>
          )}
          {item.unit && <span className="text-xs text-gray-500">/ {item.unit}</span>}
        </div>
      </div>

      {/* Full-width separated images/videos with high-contrast conversion blocks */}
      {gallery.length > 0 ? (
        <div>
          {gallery.map((src, imgIdx) => (
            <div key={`${item.productMa}-img-${imgIdx}`}>
              {isVideoUrl(src) ? (
                <video
                  src={src}
                  poster={
                    item.imageUrl && !isVideoUrl(item.imageUrl) ? item.imageUrl : undefined
                  }
                  autoPlay
                  muted
                  loop
                  playsInline
                  controls
                  preload="metadata"
                  className="block max-h-[80dvh] w-full bg-black object-contain"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={src}
                  alt={`${item.displayTitle} - ảnh ${imgIdx + 1}`}
                  className="block h-auto w-full object-contain"
                  loading={index === 0 && imgIdx === 0 ? "eager" : "lazy"}
                />
              )}
              {renderBetweenBlock(imgIdx, item, onOpenRegister)}
            </div>
          ))}
        </div>
      ) : (
        <div className="flex h-64 items-center justify-center bg-gray-100 text-gray-400">
          <ShoppingBag className="h-12 w-12" />
        </div>
      )}

      {/* Visual preview of configured packages / extra SKU options */}
      {Array.isArray(item.packages) && item.packages.length > 0 && (
        <div className="border-t border-stone-100 bg-[#FAF8F5] px-4 py-4">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wide text-emerald-900">
              Các gói &amp; mẫu sản phẩm ưu đãi
            </span>
            <span className="text-[11px] font-medium text-emerald-700">Chạm để chọn mua</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {item.packages.map((pkg) => {
              const pkgMa = (pkg.productMa || "").trim() || item.productMa;
              const isOtherSku = pkgMa.toLowerCase() !== item.productMa.trim().toLowerCase();
              const pkgImg = pkg.imageUrl || item.imageUrl || item.verticalMediaUrl;
              const shipLabel =
                pkg.shippingMode === "free"
                  ? "Freeship"
                  : pkg.shippingMode === "fixed"
                    ? Number(pkg.shippingFee || 0) === 0
                      ? "Freeship"
                      : `Hỗ trợ ship ${Number(pkg.shippingFee || 0).toLocaleString("vi-VN")}đ`
                    : "Ship theo địa chỉ";
              const retailCompare = (pkg.catalogPrice || item.price) * pkg.quantity;
              const savings = retailCompare > pkg.packagePrice ? retailCompare - pkg.packagePrice : 0;
              const discountPercent =
                savings > 0 && retailCompare > 0
                  ? Math.round((savings / retailCompare) * 100)
                  : 0;
              return (
                <button
                  key={pkg.id}
                  type="button"
                  onClick={() => {
                    if (isOtherSku) {
                      setPreviewImgIdx(0);
                      setPreviewPkg(pkg);
                    } else {
                      onOpenRegister(item, pkg.id);
                    }
                  }}
                  className="flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white text-left shadow-xs transition active:scale-[0.98]"
                >
                  <div className="relative aspect-square w-full bg-stone-100">
                    {pkgImg ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={pkgImg}
                        alt={pkg.label}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-stone-300">
                        <ShoppingBag className="h-8 w-8" />
                      </div>
                    )}
                    {pkg.badgeText && (
                      <span className="absolute left-2 top-2 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white shadow-xs">
                        {pkg.badgeText}
                      </span>
                    )}
                    {discountPercent > 0 && (
                      <span className="absolute right-2 top-2 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-extrabold text-white shadow-xs">
                        -{discountPercent}%
                      </span>
                    )}
                    {isOtherSku && (
                      <span className="absolute bottom-2 right-2 rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-xs">
                        Xem ảnh
                      </span>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-2.5">
                    <div className="line-clamp-2 text-xs font-bold leading-snug text-gray-900">
                      {pkg.label}
                    </div>
                    <div className="mt-1.5 space-y-1">
                      <div className="flex flex-wrap items-baseline gap-1.5">
                        <span className="text-sm font-extrabold text-rose-600">
                          {pkg.packagePrice.toLocaleString("vi-VN")}đ
                        </span>
                        {savings > 0 && (
                          <span className="text-[11px] text-gray-400 line-through">
                            {retailCompare.toLocaleString("vi-VN")}đ
                          </span>
                        )}
                      </div>
                      <span className="inline-block rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                        {shipLabel}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Quick View Gallery Modal/Sheet for external SKUs inside packages */}
      {previewPkg && (() => {
        const previewMa = (previewPkg.productMa || "").trim() || item.productMa;
        const previewImages =
          Array.isArray(previewPkg.images) && previewPkg.images.length > 0
            ? previewPkg.images
            : previewPkg.imageUrl
              ? [previewPkg.imageUrl]
              : item.imageUrl
                ? [item.imageUrl]
                : [];
        const previewCompare = (previewPkg.catalogPrice || item.price) * previewPkg.quantity;
        const previewSavings =
          previewCompare > previewPkg.packagePrice ? previewCompare - previewPkg.packagePrice : 0;
        const previewDiscount =
          previewSavings > 0 && previewCompare > 0
            ? Math.round((previewSavings / previewCompare) * 100)
            : 0;
        const previewShip =
          previewPkg.shippingMode === "free"
            ? "Freeship"
            : previewPkg.shippingMode === "fixed"
              ? Number(previewPkg.shippingFee || 0) === 0
                ? "Freeship"
                : `Hỗ trợ ship ${Number(previewPkg.shippingFee || 0).toLocaleString("vi-VN")}đ`
              : "Ship theo địa chỉ";

        return (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-xs sm:items-center sm:p-4"
            role="dialog"
            aria-modal="true"
          >
            <div className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white text-gray-900 shadow-2xl sm:rounded-3xl">
              <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-gray-300 sm:hidden" />

              {/* Sticky Quick View Header */}
              <div className="flex shrink-0 items-start justify-between gap-2 border-b border-gray-100 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-emerald-700">
                      Xem nhanh mẫu sản phẩm
                    </span>
                    <Link
                      href={`/xem-nhanh/${encodeURIComponent(previewMa)}`}
                      className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                    >
                      Xem trang riêng
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  </div>
                  <h4 className="mt-1 text-sm font-extrabold leading-snug text-gray-900">
                    {previewPkg.productName || previewPkg.label}
                  </h4>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <span className="text-base font-extrabold text-rose-600">
                      {previewPkg.packagePrice.toLocaleString("vi-VN")}đ
                    </span>
                    {previewSavings > 0 && (
                      <span className="text-xs text-gray-400 line-through">
                        {previewCompare.toLocaleString("vi-VN")}đ
                      </span>
                    )}
                    {previewDiscount > 0 && (
                      <span className="rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        -{previewDiscount}%
                      </span>
                    )}
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                      {previewShip}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewPkg(null)}
                  aria-label="Đóng"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Interactive Quick View Gallery (Arrows + Counter + Thumbnail Strip) */}
              <div className="min-h-0 flex-1 overflow-y-auto bg-stone-50 p-3">
                {previewImages.length > 0 ? (
                  <>
                    <div className="relative overflow-hidden rounded-2xl border border-stone-200 bg-white">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={previewImages[Math.min(previewImgIdx, previewImages.length - 1)]}
                        alt={`${previewPkg.productName || previewPkg.label} - ảnh ${previewImgIdx + 1}`}
                        className="block max-h-[46dvh] w-full object-contain"
                      />

                      {previewImages.length > 1 && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewImgIdx((i) =>
                                i <= 0 ? previewImages.length - 1 : i - 1
                              )
                            }
                            aria-label="Ảnh trước"
                            className="absolute left-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white shadow-md transition hover:bg-black/75"
                          >
                            <ChevronLeft className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewImgIdx((i) =>
                                i >= previewImages.length - 1 ? 0 : i + 1
                              )
                            }
                            aria-label="Ảnh tiếp theo"
                            className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white shadow-md transition hover:bg-black/75"
                          >
                            <ChevronRight className="h-4 w-4" />
                          </button>
                          <span className="absolute bottom-2 right-2 rounded-full bg-black/65 px-2.5 py-0.5 text-[11px] font-bold text-white">
                            {Math.min(previewImgIdx + 1, previewImages.length)} / {previewImages.length}
                          </span>
                        </>
                      )}
                    </div>

                    {previewImages.length > 1 && (
                      <div className="flex gap-2 overflow-x-auto pt-2.5">
                        {previewImages.map((src, i) => {
                          const active = i === Math.min(previewImgIdx, previewImages.length - 1);
                          return (
                            <button
                              key={`${previewMa}-thumb-${i}`}
                              type="button"
                              onClick={() => setPreviewImgIdx(i)}
                              className={`h-14 w-14 shrink-0 overflow-hidden rounded-xl border bg-white transition ${
                                active
                                  ? "border-emerald-700 ring-2 ring-emerald-600/30"
                                  : "border-stone-200 opacity-75 hover:opacity-100"
                              }`}
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={src}
                                alt={`Ảnh ${i + 1}`}
                                className="h-full w-full object-cover"
                              />
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="flex h-48 items-center justify-center rounded-2xl bg-white text-gray-400">
                    <ShoppingBag className="h-10 w-10" />
                  </div>
                )}
              </div>

              {/* Sticky Quick View Footer */}
              <div className="shrink-0 border-t border-gray-200 bg-white px-4 py-3">
                <button
                  type="button"
                  onClick={() => {
                    const targetPkgId = previewPkg.id;
                    setPreviewPkg(null);
                    onOpenRegister(item, targetPkgId);
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-emerald-700 to-green-600 py-3.5 text-sm font-bold text-white shadow-lg transition active:scale-[0.99]"
                >
                  <span>
                    Chọn mua mẫu này • {previewPkg.packagePrice.toLocaleString("vi-VN")}đ
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </article>
  );
}
