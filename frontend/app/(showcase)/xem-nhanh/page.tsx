import type { Metadata } from "next";
import { MobileShowcaseFeed } from "@/components/showcase/MobileShowcaseFeed";
import type { PublicShowcasePayload } from "@/components/showcase/types";

export const dynamic = "force-dynamic";

async function loadInitialShowcase(): Promise<PublicShowcasePayload> {
  const apiBase = (
    process.env.SHOP_API_INTERNAL ||
    process.env.NEXT_PUBLIC_API_BASE ||
    "http://127.0.0.1:3001"
  ).replace(/\/$/, "");

  try {
    const res = await fetch(`${apiBase}/api/shop/showcase`, {
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as Partial<PublicShowcasePayload>;
    const items = Array.isArray(data.items) ? data.items.slice(0, 1) : [];
    return {
      pageTitle: items[0]?.displayTitle || data.pageTitle || "Ưu đãi nổi bật",
      promoBannerText: data.promoBannerText || "",
      promoEnabled: Boolean(data.promoEnabled),
      enablePromotions: data.enablePromotions !== false,
      enableShippingFee: data.enableShippingFee !== false,
      freeShipOverride: Boolean(data.freeShipOverride),
      defaultPromotionCode: data.defaultPromotionCode || "",
      items,
    };
  } catch {
    return {
      pageTitle: "Ưu đãi nổi bật",
      promoBannerText: "",
      promoEnabled: false,
      enablePromotions: true,
      enableShippingFee: true,
      freeShipOverride: false,
      defaultPromotionCode: "",
      items: [],
    };
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const data = await loadInitialShowcase();
  return {
    title: `${data.pageTitle} | Aloha Shop`,
    description: data.promoBannerText || "Xem nhanh sản phẩm và mua ngay để được ưu đãi.",
  };
}

export default async function XemNhanhPage() {
  const initialData = await loadInitialShowcase();
  return <MobileShowcaseFeed initialData={initialData} />;
}
