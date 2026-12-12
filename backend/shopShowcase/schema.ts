import { z } from "zod";
import { isValidCheckoutPhone } from "../../shared/checkoutPhone.js";

export const MAX_SHOWCASE_ITEMS = 1000;

export const ShowcasePackageOptionSchema = z.object({
  id: z.string().trim().min(1).max(60),
  label: z.string().trim().min(1, "Vui lòng nhập tên gói").max(160),
  productMa: z.string().trim().max(80).optional().default(""),
  quantity: z.number().int().min(1).max(100).default(1),
  packagePrice: z.number().min(0).max(500_000_000),
  shippingMode: z.enum(["free", "subsidy", "fixed", "auto"]).default("free"),
  shippingFee: z.number().min(0).max(50_000_000).optional().default(0),
  badgeText: z.string().trim().max(40).optional().default(""),
  giftNote: z.string().trim().max(160).optional().default(""),
  isDefault: z.boolean().optional().default(false),
});

export const ShowcaseItemInputSchema = z.object({
  productMa: z.string().trim().min(1, "Mã sản phẩm không được để trống").max(80),
  enabled: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(10_000).default(0),
  customTitle: z.string().trim().max(120).optional().default(""),
  customSubtitle: z.string().trim().max(240).optional().default(""),
  badgeText: z.string().trim().max(40).optional().default(""),
  verticalMediaUrl: z
    .string()
    .trim()
    .max(500)
    .optional()
    .default("")
    .refine(
      (v) => !v || v.startsWith("/") || v.startsWith("https://") || v.startsWith("http://"),
      "URL media phải bắt đầu bằng /, http:// hoặc https://"
    ),
  ctaLabel: z.string().trim().max(40).optional().default("Mua ngay để được ưu đãi"),
  allowRetail: z.boolean().optional().default(true),
  retailLabel: z.string().trim().max(120).optional().default(""),
  retailShippingMode: z.enum(["auto", "free", "subsidy", "fixed"]).optional().default("auto"),
  retailShippingFee: z.number().min(0).max(50_000_000).optional().default(0),
  hiddenFromFeed: z.boolean().optional().default(false),
  packages: z.array(ShowcasePackageOptionSchema).max(10).optional().default([]),
});

export const ShowcaseConfigUpdateSchema = z.object({
  pageTitle: z.string().trim().min(1).max(100).default("Ưu đãi nổi bật"),
  promoBannerText: z.string().trim().max(160).optional().default(""),
  promoEnabled: z.boolean().default(false),
  hideOutOfStock: z.boolean().default(false),
  enablePromotions: z.boolean().optional().default(true),
  enableShippingFee: z.boolean().optional().default(true),
  freeShipOverride: z.boolean().optional().default(false),
  defaultPromotionCode: z.string().trim().max(40).optional().default(""),
  items: z.array(ShowcaseItemInputSchema).max(MAX_SHOWCASE_ITEMS, `Tối đa ${MAX_SHOWCASE_ITEMS} sản phẩm`),
});

export const ShowcaseQuoteSchema = z.object({
  productMa: z.string().trim().min(1, "Thiếu mã sản phẩm").max(80),
  packageId: z.string().trim().max(60).optional().default(""),
  quantity: z.number().int().min(1, "Số lượng tối thiểu 1").max(100, "Số lượng tối đa 100"),
  province: z.string().trim().max(100).optional().default(""),
  district: z.string().trim().max(100).optional().default(""),
  ward: z.string().trim().max(100).optional().default(""),
  ghnDistrictId: z.number().int().min(0).optional(),
  ghnWardCode: z.string().trim().max(40).optional().default(""),
  promotionCode: z.string().trim().max(40).optional().default(""),
  customerPhone: z.string().trim().max(30).optional().default(""),
});

export const ShowcaseQuickOrderSchema = z.object({
  requestId: z.string().trim().min(8, "Thiếu mã yêu cầu").max(120),
  productMa: z.string().trim().min(1, "Thiếu mã sản phẩm").max(80),
  packageId: z.string().trim().max(60).optional().default(""),
  quantity: z.number().int().min(1, "Số lượng tối thiểu 1").max(100, "Số lượng tối đa 100"),
  variantLabel: z.string().trim().max(80).optional().default(""),
  customerName: z.string().trim().min(2, "Vui lòng nhập họ tên").max(100),
  customerPhone: z
    .string()
    .trim()
    .refine(isValidCheckoutPhone, "Số điện thoại không hợp lệ"),
  province: z.string().trim().min(1, "Vui lòng chọn Tỉnh/Thành").max(100),
  district: z.string().trim().max(100).optional().default(""),
  ward: z.string().trim().min(1, "Vui lòng chọn Phường/Xã").max(100),
  ghnDistrictId: z.number().int().min(0).optional(),
  ghnWardCode: z.string().trim().max(40).optional().default(""),
  shippingAddress: z.string().trim().max(250).optional().default(""),
  customerNote: z.string().trim().max(255).optional().default(""),
  promotionCode: z.string().trim().max(40).optional().default(""),
});

export type ShowcasePackageOption = z.infer<typeof ShowcasePackageOptionSchema>;
export type ShowcaseItemInput = z.infer<typeof ShowcaseItemInputSchema>;
export type ShowcaseConfigUpdate = z.infer<typeof ShowcaseConfigUpdateSchema>;
export type ShowcaseQuoteInput = z.infer<typeof ShowcaseQuoteSchema>;
export type ShowcaseQuickOrderInput = z.infer<typeof ShowcaseQuickOrderSchema>;
