import type { Metadata } from "next";
import { MobileShowcaseFeed } from "@/components/showcase/MobileShowcaseFeed";
import type { PublicShowcasePayload } from "@/components/showcase/types";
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
    const items = Array.isArray(data.items) ? data.items : [];
    return {
      pageTitle: data.pageTitle || items[0]?.displayTitle || "Ưu đãi nổi bật",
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
  const pageUrl = `${SHOP_ORIGIN}/xem-nhanh`;
  const firstItem = data.items[0];
  const ogImage =
    toAbsoluteImageUrl(firstItem?.imageUrl) ||
    toAbsoluteImageUrl(firstItem?.images?.find((src) => !VIDEO_EXT_RE.test(src)));
  const title = `${data.pageTitle} | Aloha Shop`;
  const description =
    data.promoBannerText ||
    "Xem nhanh sản phẩm và mua ngay để được ưu đãi COD toàn quốc tại Aloha Thế Giới Chậu Cây.";

  return {
    title,
    description,
    alternates: { canonical: pageUrl },
    openGraph: {
      type: "website",
      siteName: "ALOHA THẾ GIỚI CHẬU CÂY",
      locale: "vi_VN",
      url: pageUrl,
      title,
      description,
      ...(ogImage ? { images: [{ url: ogImage, alt: data.pageTitle }] } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      ...(ogImage ? { images: [ogImage] } : {}),
    },
  };
}

export default async function XemNhanhPage() {
  const initialData = await loadInitialShowcase();
  return <MobileShowcaseFeed initialData={initialData} />;
}
