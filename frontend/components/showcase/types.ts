export type ShowcaseShippingMode = "auto" | "free" | "subsidy" | "fixed";

export function formatShowcaseShipLabel(
  mode?: ShowcaseShippingMode,
  fee?: number,
  autoLabel = "Ship theo địa chỉ"
): string {
  const n = Math.max(0, Number(fee || 0));
  if (mode === "free") return "Freeship";
  if (mode === "subsidy") {
    return n === 0 ? autoLabel : `Hỗ trợ ship ${n.toLocaleString("vi-VN")}đ`;
  }
  if (mode === "fixed") {
    return n === 0 ? "Freeship" : `Đồng giá ship ${n.toLocaleString("vi-VN")}đ`;
  }
  return autoLabel;
}

export type ShowcasePackageOption = {
  id: string;
  label: string;
  productMa?: string;
  quantity: number;
  packagePrice: number;
  shippingMode: ShowcaseShippingMode;
  shippingFee?: number;
  badgeText?: string;
  giftNote?: string;
  isDefault?: boolean;
  imageUrl?: string;
  images?: string[];
  catalogPrice?: number;
  productName?: string;
};

export type PublicShowcaseItem = {
  productMa: string;
  productName: string;
  displayTitle: string;
  subtitle: string;
  badgeText: string;
  ctaLabel: string;
  price: number;
  originalPrice: number;
  stock: number;
  imageUrl: string;
  images: string[];
  verticalMediaUrl: string;
  unit: string;
  sortOrder: number;
  allowRetail?: boolean;
  retailLabel?: string;
  retailShippingMode?: ShowcaseShippingMode;
  retailShippingFee?: number;
  packages?: ShowcasePackageOption[];
};

export type PublicShowcasePayload = {
  pageTitle: string;
  promoBannerText: string;
  promoEnabled: boolean;
  enablePromotions?: boolean;
  enableShippingFee?: boolean;
  freeShipOverride?: boolean;
  defaultPromotionCode?: string;
  items: PublicShowcaseItem[];
};
