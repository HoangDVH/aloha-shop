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
};

export type PublicShowcasePayload = {
  pageTitle: string;
  promoBannerText: string;
  promoEnabled: boolean;
  items: PublicShowcaseItem[];
};
