import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MobileShowcaseFeed } from "@/components/showcase/MobileShowcaseFeed";
import type { PublicShowcaseItem, PublicShowcasePayload } from "@/components/showcase/types";
import { SHOP_ORIGIN } from "@/lib/seo";

export const dynamic = "force-dynamic";

const VIDEO_EXT_RE = /\.(mp4|webm|mov|m4v)(\?.*)?$/i;

function toAbsoluteImageUrl(url?: string): string {
  const s = String(url || "").trim();
  if (!s || VIDEO_EXT_RE.test(s)) return "";
  if (s.startsWith("https://") || s.startsWith("http://")) return s;
  if (s.startsWith("/")) return `${SHOP_ORIGIN}${s}`;
  return "";
}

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
  if (!data || !data.items[0]) {
    return { title: "Sản phẩm không tồn tại | Aloha Shop" };
  }
  const item = data.items[0];
  const pageUrl = `${SHOP_ORIGIN}/xem-nhanh/${encodeURIComponent(item.productMa)}`;
  const ogImage =
    toAbsoluteImageUrl(item.imageUrl) ||
    toAbsoluteImageUrl(item.images?.find((src) => !VIDEO_EXT_RE.test(src)));
  const ogTitle = `${item.displayTitle} | ${item.price > 0 ? `${item.price.toLocaleString("vi-VN")}đ` : "Ưu đãi nổi bật"}`;
  const description =
    item.subtitle ||
    data.promoBannerText ||
    "Mua ngay để được ưu đãi COD toàn quốc tại Aloha Thế Giới Chậu Cây.";

  return {
    title: `${item.displayTitle} | Aloha Shop`,
    description,
    alternates: { canonical: pageUrl },
    openGraph: {
      type: "website",
      siteName: "ALOHA THẾ GIỚI CHẬU CÂY",
      locale: "vi_VN",
      url: pageUrl,
      title: ogTitle,
      description,
      ...(ogImage ? { images: [{ url: ogImage, alt: item.displayTitle }] } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: ogTitle,
      description,
      ...(ogImage ? { images: [ogImage] } : {}),
    },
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
