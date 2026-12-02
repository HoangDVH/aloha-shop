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
