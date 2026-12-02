import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MobileShowcaseFeed } from "@/components/showcase/MobileShowcaseFeed";
import type { PublicShowcaseItem, PublicShowcasePayload } from "@/components/showcase/types";

export const dynamic = "force-dynamic";

type SingleProductApiResponse = {
  ok?: boolean;
  pageTitle?: string;
  promoBannerText?: string;
  promoEnabled?: boolean;
  enablePromotions?: boolean;
  enableShippingFee?: boolean;
  freeShipOverride?: boolean;
  defaultPromotionCode?: string;
  item?: PublicShowcaseItem;
};

async function loadSingleShowcaseProduct(ma: string): Promise<PublicShowcasePayload | null> {
  const apiBase = (
    process.env.SHOP_API_INTERNAL ||
    process.env.NEXT_PUBLIC_API_BASE ||
    "http://127.0.0.1:3001"
  ).replace(/\/$/, "");

  try {
    const res = await fetch(`${apiBase}/api/shop/showcase/${encodeURIComponent(ma)}`, {
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as SingleProductApiResponse;
    if (!data?.item) return null;
    return {
      pageTitle: data.pageTitle || data.item.displayTitle || "Ưu đãi nổi bật",
      promoBannerText: data.promoBannerText || "",
      promoEnabled: Boolean(data.promoEnabled),
      enablePromotions: data.enablePromotions !== false,
      enableShippingFee: data.enableShippingFee !== false,
      freeShipOverride: Boolean(data.freeShipOverride),
      defaultPromotionCode: data.defaultPromotionCode || "",
      items: [data.item],
    };
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ ma: string }>;
}): Promise<Metadata> {
  const { ma } = await params;
  const data = await loadSingleShowcaseProduct(ma);
  if (!data) {
    return { title: "Sản phẩm không tồn tại | Aloha Shop" };
  }
  return {
    title: `${data.items[0].displayTitle} | Aloha Shop`,
    description: data.items[0].subtitle || data.promoBannerText || "Mua ngay để được ưu đãi.",
  };
}

export default async function XemNhanhProductPage({
  params,
}: {
  params: Promise<{ ma: string }>;
}) {
  const { ma } = await params;
  const data = await loadSingleShowcaseProduct(ma);
  if (!data) notFound();
  return <MobileShowcaseFeed initialData={data} />;
}
