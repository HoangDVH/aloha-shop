export type ShowcasePackageOption = {
  id: string;
  label: string;
  productMa?: string;
  quantity: number;
  packagePrice: number;
  shippingMode: "free" | "fixed" | "auto";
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
  retailShippingMode?: "auto" | "free" | "fixed";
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
