import { publicImages, publicTon } from "../shopCatalog/catalog/publicProduct.js";
import {
  FB_CATALOG_BRAND,
  type FbProductValidation,
  type FbValidationFlags,
  type MetaCatalogItemData,
} from "./types.js";

const HTML_ENTITY_MAP: Record<string, string> = {
  "&nbsp;": " ",
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
};

export function getSiteUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.SHOP_PUBLIC_URL ||
    process.env.NEXT_PUBLIC_SHOP_ORIGIN ||
    "https://alohathegioichaucay.com";
  return String(raw).trim().replace(/\/+$/, "");
}

export function stripHtmlToPlainText(raw: unknown): string {
  const str = String(raw || "");
  if (!str.trim()) return "";
  return str
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(nbsp|amp|lt|gt|quot|#39);/gi, (m) => HTML_ENTITY_MAP[m.toLowerCase()] || " ")
    .replace(/[ \t]+/g, " ")
    .replace(/[ \t]*\n[ \t]*/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function toAbsoluteHttpsUrl(raw: unknown, siteUrl: string): string {
  const s = String(raw || "").trim();
  if (!s) return "";
  const candidate = s.startsWith("/") ? `${siteUrl}${s}` : s;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "https:") return "";
    return parsed.toString();
  } catch {
    return "";
  }
}

export function resolveEffectiveInventory(doc: Record<string, unknown>): number {
  if (doc.fbInventory != null && doc.fbInventory !== "") {
    const override = Number(doc.fbInventory);
    if (Number.isFinite(override) && override >= 0) {
      return Math.floor(override);
    }
  }
  return Math.max(0, Math.floor(publicTon(doc)));
}

export function resolveRawDescription(doc: Record<string, unknown>): string {
  const candidates = [
    doc.fbDescription,
    doc.description,
    doc.moTaNgan,
    doc.seoDescription,
  ];
  for (const c of candidates) {
    const clean = stripHtmlToPlainText(c);
    if (clean) return clean;
  }
  return "";
}

function isAllCapsText(text: string): boolean {
  const letters = text.replace(/[^a-zA-ZÀ-ỹ]/g, "");
  return letters.length >= 6 && letters === letters.toUpperCase();
}

export function buildShowcasePreviewUrl(ma: string, siteUrl: string): string {
  return `${siteUrl}/xem-nhanh/${encodeURIComponent(ma)}?source=fblive`;
}

/**
 * Kiểm tra đủ 9 trường bắt buộc của Meta Commerce Catalog (v21.0+)
 * và dựng payload chuẩn cho `items_batch`.
 */
export function validateAndBuildMetaItem(
  doc: Record<string, unknown>,
  opts: {
    siteUrl: string;
    price: number;
    salePrice: number | null;
    itemGroupId?: string | null;
    nhom?: string;
  }
): FbProductValidation {
  const issues: string[] = [];
  const warnings: string[] = [];

  const ma = String(doc.ma || doc._id || "").trim();
  const retailerId = ma.slice(0, 100);
  if (!ma) {
    issues.push("Thiếu mã SKU / ID sản phẩm (retailer_id)");
  } else if (ma.length > 100) {
    issues.push("Mã SKU vượt quá 100 ký tự");
  }

  const rawName = String(doc.ten || "").trim();
  const name = rawName.slice(0, 200);
  if (!name) {
    issues.push("Thiếu tên sản phẩm");
  }
  const allCapsTitle = Boolean(name && isAllCapsText(name));
  if (allCapsTitle) {
    warnings.push("Tên sản phẩm đang viết IN HOA toàn bộ (Meta khuyến nghị viết thường)");
  }

  const rawDesc = resolveRawDescription(doc);
  const missingDescription = !rawDesc;
  const dvt = String(doc.dvt || doc.donViTinh || "").trim();
  const nhom = String(opts.nhom || doc.categoryName || "").trim();
  let description = rawDesc.slice(0, 5000);
  if (!description || description.toLowerCase() === name.toLowerCase()) {
    const suffixParts = [
      nhom ? `Danh mục: ${nhom}` : "",
      dvt ? `ĐVT: ${dvt}` : "",
      `Sản phẩm chính hãng tại ${FB_CATALOG_BRAND}, giao hàng toàn quốc.`,
    ].filter(Boolean);
    description = `${name || retailerId} — ${suffixParts.join(". ")}`.slice(0, 5000);
  }
  if (!description) {
    issues.push("Thiếu mô tả sản phẩm");
  }

  const rawImages = publicImages(doc);
  const absImages = [
    ...new Set(
      rawImages
        .map((img) => toAbsoluteHttpsUrl(img, opts.siteUrl))
        .filter(Boolean)
    ),
  ];
  const imageUrl = absImages[0] || "";
  const missingImage = !imageUrl;
  if (missingImage) {
    issues.push("Thiếu ảnh đại diện hợp lệ (bắt buộc https://)");
  }
  const additionalImageUrls = absImages.slice(1, 11);

  const intPrice = Math.round(Number(opts.price) || 0);
  const missingPrice = !(intPrice > 0);
  if (missingPrice) {
    issues.push("Chưa có giá bán web (giá phải > 0đ)");
  }

  const intSalePrice =
    opts.salePrice != null ? Math.round(Number(opts.salePrice) || 0) : 0;
  const validSalePrice = intSalePrice > 0 && intSalePrice < intPrice ? intSalePrice : null;

  const inventory = resolveEffectiveInventory(doc);
  const lowStock = inventory < 1;
  const availability: "in stock" | "out of stock" =
    doc.isActive !== false && inventory > 0 ? "in stock" : "out of stock";
  const condition = "new" as const;

  const url = ma ? buildShowcasePreviewUrl(ma, opts.siteUrl) : "";
  if (!url || !url.startsWith("https://")) {
    issues.push("Thiếu hoặc sai cấu hình domain website (bắt buộc https://)");
  }

  const brand = FB_CATALOG_BRAND;
  if (!brand) {
    issues.push("Thiếu thương hiệu (brand)");
  }

  const flags: FbValidationFlags = {
    missingImage,
    missingPrice,
    missingDescription,
    lowStock,
    allCapsTitle,
    readyToPublish: issues.length === 0,
  };

  if (issues.length > 0) {
    return {
      valid: false,
      issues,
      warnings,
      flags,
      metaItem: null,
    };
  }

  const metaItem: MetaCatalogItemData = {
    id: retailerId,
    ...(opts.itemGroupId && opts.itemGroupId.length <= 100
      ? { item_group_id: opts.itemGroupId }
      : {}),
    title: name,
    description,
    availability,
    condition,
    price: `${intPrice} VND`,
    ...(validSalePrice ? { sale_price: `${validSalePrice} VND` } : {}),
    link: url,
    image_link: imageUrl,
    ...(additionalImageUrls.length
      ? { additional_image_link: additionalImageUrls }
      : {}),
    brand,
    inventory,
  };

  return {
    valid: true,
    issues: [],
    warnings,
    flags,
    metaItem,
  };
}
