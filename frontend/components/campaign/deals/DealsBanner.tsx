"use client";

import type { ReactNode } from "react";
import type { CampaignBannerUI, CampaignUI } from "@/lib/campaign/campaignApi";
import { CampaignEffect } from "./CampaignEffect";
import { DealsBannerGrid } from "./DealsBannerGrid";

/** Banner mặc định của chiến dịch nếu backend chưa cấu hình ảnh main */
const DEFAULT_DEALS_BANNERS: CampaignBannerUI[] = [
  {
    id: "banner_2010_default",
    kind: "main",
    imageUrl: "/banners/banner-2010-desktop.webp",
    mobileImageUrl: "/banners/banner-2010-mobile.webp",
    alt: "Mừng ngày Phụ nữ Việt Nam 20/10 — Nhắn ALOHA đặt quà",
    href: "https://zalo.me/0794901233",
  },
  {
    id: "banner_1010_default",
    kind: "main",
    imageUrl: "/banners/banner-1010-desktop.webp",
    alt: "Chào mừng 10/10 — Kho Voucher ưu đãi",
    href: "/uu-dai?tab=voucher",
  },
];

/** Banner chiến dịch đầu trang ưu đãi (banner chính tự trượt + banner phụ) + `below` (ô lối tắt). */
export function DealsBanner({ campaign, below }: { campaign: CampaignUI; below?: ReactNode }) {
  const { banners, hero, effect } = campaign.display;
  const hasMain = banners.some((b) => b.kind === "main" && b.imageUrl);
  const effectiveBanners = hasMain ? banners : DEFAULT_DEALS_BANNERS;

  return (
    <section aria-label="Banner chương trình" className="-mx-3 sm:mx-0">
      <div className="relative">
        <DealsBannerGrid banners={effectiveBanners} />
        <CampaignEffect effect={effect} scope="banner" />
      </div>
      {below}
      <h1 className="sr-only">{hero.title || campaign.name}</h1>
    </section>
  );
}
