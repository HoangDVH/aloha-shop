"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, Phone, ShoppingBag } from "lucide-react";
import type { PublicShowcaseItem, PublicShowcasePayload } from "./types";
import { ShowcaseSlide } from "./ShowcaseSlide";
import { QuickRegisterDrawer } from "./QuickRegisterDrawer";
import { ShowcaseBrandSections } from "./ShowcaseBrandSections";

export function MobileShowcaseFeed({
  initialData,
}: {
  initialData: PublicShowcasePayload;
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [selectedItem, setSelectedItem] = useState<PublicShowcaseItem | null>(null);
  const [initialPackageId, setInitialPackageId] = useState<string>("");

  const openRegister = (item: PublicShowcaseItem, packageId?: string) => {
    setSelectedItem(item);
    setInitialPackageId(packageId || "");
  };

  const items = initialData.items;
  const activeItem = items[activeIndex] || items[0] || null;

  useEffect(() => {
    if (items.length <= 1) return;
    const sections = Array.from(document.querySelectorAll<HTMLElement>("[data-slide-index]"));
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const idx = Number(entry.target.getAttribute("data-slide-index") || 0);
            setActiveIndex(idx);
          }
        }
      },
      { threshold: 0.25 }
    );
    sections.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [items.length]);

  const jumpToProduct = (idx: number, productMa: string) => {
    setActiveIndex(idx);
    const el = document.getElementById(`product-${productMa}`);
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  if (items.length === 0) {
    return (
      <div className="showcase-column flex min-h-screen flex-col items-center justify-center bg-white px-6 text-center">
        <ShoppingBag className="h-12 w-12 text-gray-300" />
        <h1 className="mt-4 text-lg font-bold text-gray-900">
          Chưa có sản phẩm nào trong trang xem nhanh
        </h1>
        <p className="mt-1 text-sm text-gray-500">
          Vào Admin → Website bán hàng → Trang 1 sản phẩm để thêm sản phẩm hiển thị.
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex items-center gap-2 rounded-full bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Về trang chủ cửa hàng
        </Link>
      </div>
    );
  }

  return (
    <div className="showcase-column relative min-h-screen bg-white pb-24 shadow-xl">
      {/* Sticky Top Header + Promo */}
      <header className="sticky top-0 z-30 border-b border-gray-100 bg-white/95 backdrop-blur-md">
        {initialData.promoEnabled && initialData.promoBannerText && (
          <div className="bg-gradient-to-r from-emerald-700 to-green-600 px-3 py-1.5 text-center text-xs font-semibold text-white">
            {initialData.promoBannerText}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 px-3 py-2">
          <Link
            href="/"
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-gray-100 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-200"
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
            Trang chủ
          </Link>

          <span className="min-w-0 flex-1 truncate text-center text-xs font-bold uppercase tracking-wide text-emerald-800">
            Aloha Showcase
          </span>

          <a
            href="tel:0824701111"
            aria-label="Gọi tư vấn"
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
          >
            <Phone className="h-3.5 w-3.5 shrink-0" />
            Tư vấn
          </a>
        </div>

        {/* Product quick-jump tabs when multiple products exist */}
        {items.length > 1 && (
          <div className="showcase-tabs flex gap-1.5 overflow-x-auto border-t border-gray-100 px-3 py-2">
            {items.map((item, idx) => (
              <button
                key={item.productMa}
                type="button"
                onClick={() => jumpToProduct(idx, item.productMa)}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition ${
                  idx === activeIndex
                    ? "bg-emerald-700 text-white"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                {idx + 1}. {item.displayTitle}
              </button>
            ))}
          </div>
        )}
      </header>

      {/* Full-width vertical sections (all images of each product) */}
      <main>
        {items.map((item, idx) => (
          <ShowcaseSlide
            key={item.productMa}
            item={item}
            index={idx}
            onOpenRegister={openRegister}
          />
        ))}
      </main>

      {/* 3 khối thương hiệu Aloha: Về Aloha + Khách hàng nói gì + Footer (1 cột cố định) */}
      <ShowcaseBrandSections />

      {/* Sticky Bottom CTA Bar */}
      {activeItem && (
        <div className="showcase-column fixed inset-x-0 bottom-0 z-30 border-t border-gray-200 bg-white/95 px-4 py-3 backdrop-blur-md">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-medium text-gray-600">
                {activeItem.displayTitle}
              </div>
              <div className="text-base font-extrabold text-rose-600">
                {activeItem.price.toLocaleString("vi-VN")}đ
              </div>
            </div>
            <button
              type="button"
              onClick={() => openRegister(activeItem)}
              className="shrink-0 rounded-full bg-gradient-to-r from-emerald-700 to-green-600 px-5 py-3 text-sm font-bold text-white shadow-lg transition active:scale-[0.98]"
            >
              {activeItem.ctaLabel || "Mua ngay để được ưu đãi"}
            </button>
          </div>
        </div>
      )}

      {/* Quick registration / COD order drawer */}
      <QuickRegisterDrawer
        item={selectedItem}
        initialPackageId={initialPackageId}
        enablePromotions={initialData.enablePromotions !== false}
        enableShippingFee={initialData.enableShippingFee !== false}
        freeShipOverride={Boolean(initialData.freeShipOverride)}
        defaultPromotionCode={initialData.defaultPromotionCode || ""}
        onClose={() => {
          setSelectedItem(null);
          setInitialPackageId("");
        }}
      />
    </div>
  );
}
