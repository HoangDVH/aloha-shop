"use client";

import {
  ArrowRight,
  CheckCircle2,
  Gift,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Truck,
} from "lucide-react";
import type { PublicShowcaseItem } from "./types";

type ShowcaseSlideProps = {
  item: PublicShowcaseItem;
  index: number;
  onOpenRegister: (item: PublicShowcaseItem) => void;
};

function renderBetweenBlock(
  idx: number,
  item: PublicShowcaseItem,
  onOpenRegister: (item: PublicShowcaseItem) => void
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
          {item.ctaLabel || "Đăng ký nhận ưu đãi ngay"}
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

export function ShowcaseSlide({ item, index, onOpenRegister }: ShowcaseSlideProps) {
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

      {/* Full-width separated images with high-contrast conversion blocks */}
      {gallery.length > 0 ? (
        <div>
          {gallery.map((src, imgIdx) => (
            <div key={`${item.productMa}-img-${imgIdx}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={src}
                alt={`${item.displayTitle} - ảnh ${imgIdx + 1}`}
                className="block h-auto w-full object-contain"
                loading={index === 0 && imgIdx === 0 ? "eager" : "lazy"}
              />
              {renderBetweenBlock(imgIdx, item, onOpenRegister)}
            </div>
          ))}
        </div>
      ) : (
        <div className="flex h-64 items-center justify-center bg-gray-100 text-gray-400">
          <ShoppingBag className="h-12 w-12" />
        </div>
      )}
    </article>
  );
}
