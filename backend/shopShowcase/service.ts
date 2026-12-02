import { createHash } from "node:crypto";
import type { Db } from "mongodb";
import { publicReadCache } from "../cache/readCache.js";
import { redisInvalidateShopCache } from "../redis.js";
import { syncBus } from "../syncBus.js";
import { SHOP_ORDERS, newShopOrderCode, type ShopOrderDetail } from "../shopOrders/models.js";
import { holdOrderStock, pushOrderToKv } from "../shopOrders/create/kvOrderPush.js";
import { isStepFail } from "../shopOrders/create/stepResult.js";
import { holdPromotion, releasePromotionHold } from "../shopPromotions/redemptionService.js";
import {
  computeShowcaseQuote,
  guestCustomerKeyFromPhone,
  type ShowcaseQuoteResult,
} from "./quoteHelper.js";
import type {
  ShowcaseConfigUpdate,
  ShowcaseItemInput,
  ShowcasePackageOption,
  ShowcaseQuickOrderInput,
  ShowcaseQuoteInput,
} from "./schema.js";

export const SHOWCASE_COL = "shop_mobile_showcase";
export const SHOWCASE_DOC_ID = "default";
export const SHOWCASE_CACHE_KEY = "shop:showcase:public";
const PRODUCTS_COL = "aloha_products";
export const DEFAULT_SHOWCASE_CTA_LABEL = "Mua ngay để được ưu đãi";
const LEGACY_SHOWCASE_CTA_LABELS = new Set([
  "Đăng ký nhận ưu đãi",
  "Đăng ký nhận ưu đãi ngay",
  "Đăng kí nhận ưu đãi",
]);

function normalizeCtaLabel(raw?: string): string {
  const trimmed = String(raw || "").trim();
  if (!trimmed || LEGACY_SHOWCASE_CTA_LABELS.has(trimmed)) {
    return DEFAULT_SHOWCASE_CTA_LABEL;
  }
  return trimmed;
}

export type ShowcaseConfigDoc = {
  id: string;
  pageTitle: string;
  promoBannerText: string;
  promoEnabled: boolean;
  hideOutOfStock: boolean;
  enablePromotions: boolean;
  enableShippingFee: boolean;
  freeShipOverride: boolean;
  defaultPromotionCode: string;
  items: ShowcaseItemInput[];
  updatedAt: Date;
  updatedBy?: string;
};

export type PublicShowcasePackageOption = ShowcasePackageOption & {
  imageUrl?: string;
  images?: string[];
  catalogPrice?: number;
  productName?: string;
};

export type ShowcaseShippingMode = "auto" | "free" | "subsidy" | "fixed";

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
  allowRetail: boolean;
  retailLabel: string;
  retailShippingMode: ShowcaseShippingMode;
  retailShippingFee: number;
  packages: PublicShowcasePackageOption[];
};

export type PublicShowcasePayload = {
  pageTitle: string;
  promoBannerText: string;
  promoEnabled: boolean;
  enablePromotions: boolean;
  enableShippingFee: boolean;
  freeShipOverride: boolean;
  defaultPromotionCode: string;
  items: PublicShowcaseItem[];
};

const indexed = new WeakMap<Db, Promise<unknown>>();

export async function ensureShowcaseIndexes(db: Db): Promise<void> {
  let pending = indexed.get(db);
  if (!pending) {
    pending = db
      .collection(SHOWCASE_COL)
      .createIndex({ id: 1 }, { unique: true })
      .catch((err) => {
        indexed.delete(db);
        throw err;
      });
    indexed.set(db, pending);
  }
  await pending;
}

function defaultConfig(): ShowcaseConfigDoc {
  return {
    id: SHOWCASE_DOC_ID,
    pageTitle: "Ưu đãi nổi bật",
    promoBannerText: "Ưu đãi giao nhanh toàn quốc — Đặt hàng chỉ 1 chạm",
    promoEnabled: true,
    hideOutOfStock: false,
    enablePromotions: true,
    enableShippingFee: true,
    freeShipOverride: false,
    defaultPromotionCode: "",
    items: [],
    updatedAt: new Date(0),
  };
}

function resolvePrice(doc: Record<string, unknown>): number {
  const candidates = [doc.giaWeb, doc.giaBan, doc.giaChung, doc.basePrice];
  for (const raw of candidates) {
    const n = Number(raw);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return 0;
}

function resolveOriginalPrice(doc: Record<string, unknown>, salePrice: number): number {
  const raw = Number(doc.giaGoc ?? doc.giaNiemYet ?? doc.compareAtPrice ?? 0);
  return Number.isFinite(raw) && raw > salePrice ? raw : 0;
}

function resolveStock(doc: Record<string, unknown>): number {
  const n = Number(doc.ton ?? doc.onHand ?? doc.kvTon ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function resolveImage(doc: Record<string, unknown>): string {
  if (typeof doc.anh === "string" && doc.anh.trim()) return doc.anh.trim();
  if (Array.isArray(doc.images) && doc.images[0]) return String(doc.images[0]).trim();
  return "";
}

function resolveAllImages(doc: Record<string, unknown>, customMedia?: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (val: unknown) => {
    const s = typeof val === "string" ? val.trim() : "";
    if (s && !seen.has(s)) {
      seen.add(s);
      out.push(s);
    }
  };
  push(customMedia);
  push(doc.anh);
  if (Array.isArray(doc.images)) {
    for (const img of doc.images) push(img);
  }
  return out;
}

function normalizeRetailShippingMode(raw?: string): ShowcaseShippingMode {
  return raw === "free" || raw === "subsidy" || raw === "fixed" ? raw : "auto";
}

export async function getAdminShowcaseConfig(shopDb: Db): Promise<ShowcaseConfigDoc> {
  await ensureShowcaseIndexes(shopDb);
  const doc = await shopDb
    .collection<ShowcaseConfigDoc>(SHOWCASE_COL)
    .findOne({ id: SHOWCASE_DOC_ID }, { projection: { _id: 0 } });
  const merged = doc ? { ...defaultConfig(), ...doc } : defaultConfig();
  return {
    ...merged,
    items: Array.isArray(merged.items)
      ? merged.items.map((it) => ({
          ...it,
          ctaLabel: normalizeCtaLabel(it.ctaLabel),
          allowRetail: it.allowRetail !== false,
          retailLabel: String(it.retailLabel || ""),
          retailShippingMode: normalizeRetailShippingMode(it.retailShippingMode),
          retailShippingFee: Math.max(0, Number(it.retailShippingFee || 0)),
          packages: Array.isArray(it.packages) ? it.packages : [],
        }))
      : [],
  };
}

export type AdminShowcaseProductInfo = {
  ma: string;
  ten: string;
  anh: string;
  price: number;
  ton: number;
};

export async function getAdminShowcaseProductMap(
  shopDb: Db,
  productMas: string[]
): Promise<Record<string, AdminShowcaseProductInfo>> {
  const codes = Array.from(new Set(productMas.map((c) => String(c || "").trim()).filter(Boolean)));
  if (!codes.length) return {};
  const docs = await shopDb
    .collection(PRODUCTS_COL)
    .find(
      { ma: { $in: codes } },
      {
        projection: {
          _id: 0,
          ma: 1,
          ten: 1,
          anh: 1,
          images: 1,
          giaWeb: 1,
          giaBan: 1,
          giaChung: 1,
          basePrice: 1,
          ton: 1,
          onHand: 1,
          kvTon: 1,
        },
      }
    )
    .toArray();
  const out: Record<string, AdminShowcaseProductInfo> = {};
  for (const d of docs) {
    const rec = d as Record<string, unknown>;
    const ma = String(rec.ma || "").trim();
    if (!ma) continue;
    out[ma] = {
      ma,
      ten: String(rec.ten || ma).trim(),
      anh: resolveImage(rec),
      price: resolvePrice(rec),
      ton: resolveStock(rec),
    };
  }
  return out;
}

export async function getPublicShowcase(shopDb: Db): Promise<PublicShowcasePayload> {
  const { body } = await publicReadCache.read<PublicShowcasePayload>(
    "showcase",
    "public",
    async () => {
    const cfg = await getAdminShowcaseConfig(shopDb);
    const activeItems = [...cfg.items]
      .filter((item) => item.enabled !== false)
      .sort((a, b) => a.sortOrder - b.sortOrder);

    if (!activeItems.length) {
      return {
        pageTitle: cfg.pageTitle,
        promoBannerText: cfg.promoBannerText,
        promoEnabled: cfg.promoEnabled,
        enablePromotions: cfg.enablePromotions !== false,
        enableShippingFee: cfg.enableShippingFee !== false,
        freeShipOverride: Boolean(cfg.freeShipOverride),
        defaultPromotionCode: String(cfg.defaultPromotionCode || "").trim().toUpperCase(),
        items: [],
      };
    }

    const codes = Array.from(
      new Set(
        activeItems.flatMap((i) => [
          i.productMa,
          ...(Array.isArray(i.packages)
            ? i.packages.map((p) => String(p.productMa || "").trim()).filter(Boolean)
            : []),
        ])
      )
    );
    const products = await shopDb
      .collection(PRODUCTS_COL)
      .find(
        { ma: { $in: codes } },
        {
          projection: {
            _id: 0,
            ma: 1,
            ten: 1,
            giaWeb: 1,
            giaBan: 1,
            giaChung: 1,
            basePrice: 1,
            giaGoc: 1,
            giaNiemYet: 1,
            compareAtPrice: 1,
            ton: 1,
            onHand: 1,
            kvTon: 1,
            anh: 1,
            images: 1,
            donViTinh: 1,
            moTaNgan: 1,
            ngungKinhDoanh: 1,
          },
        }
      )
      .toArray();

    const byMa = new Map<string, Record<string, unknown>>();
    for (const p of products) {
      byMa.set(String(p.ma || ""), p as Record<string, unknown>);
    }

    const hydrated: PublicShowcaseItem[] = [];
    for (const item of activeItems) {
      const prod = byMa.get(item.productMa);
      if (!prod || prod.ngungKinhDoanh === true) continue;
      const stock = resolveStock(prod);
      if (cfg.hideOutOfStock && stock <= 0) continue;

      const price = resolvePrice(prod);
      const originalPrice = resolveOriginalPrice(prod, price);
      const productName = String(prod.ten || item.productMa).trim();
      const imageUrl = resolveImage(prod);
      const images = resolveAllImages(prod, item.verticalMediaUrl);

      hydrated.push({
        productMa: item.productMa,
        productName,
        displayTitle: item.customTitle?.trim() || productName,
        subtitle: item.customSubtitle?.trim() || String(prod.moTaNgan || "").trim(),
        badgeText: item.badgeText?.trim() || "",
        ctaLabel: normalizeCtaLabel(item.ctaLabel),
        price,
        originalPrice,
        stock,
        imageUrl,
        images,
        verticalMediaUrl: item.verticalMediaUrl?.trim() || imageUrl,
        unit: String(prod.donViTinh || "").trim(),
        sortOrder: item.sortOrder,
        allowRetail: item.allowRetail !== false,
        retailLabel: String(item.retailLabel || "").trim(),
        retailShippingMode: normalizeRetailShippingMode(item.retailShippingMode),
        retailShippingFee: Math.max(0, Number(item.retailShippingFee || 0)),
        packages: (Array.isArray(item.packages) ? item.packages : []).map((pkg) => {
          const pkgMa = String(pkg.productMa || "").trim() || item.productMa;
          const pkgProd = byMa.get(pkgMa);
          const pkgImage = pkgProd ? resolveImage(pkgProd) || imageUrl : imageUrl;
          const pkgImages = pkgProd ? resolveAllImages(pkgProd) : images;
          const pkgPrice = pkgProd ? resolvePrice(pkgProd) || price : price;
          const pkgName = pkgProd ? String(pkgProd.ten || pkgMa).trim() : productName;
          return {
            ...pkg,
            imageUrl: pkgImage,
            images: pkgImages.length > 0 ? pkgImages : pkgImage ? [pkgImage] : [],
            catalogPrice: pkgPrice,
            productName: pkgName,
          };
        }),
      });
    }

    return {
      pageTitle: cfg.pageTitle,
      promoBannerText: cfg.promoBannerText,
      promoEnabled: cfg.promoEnabled,
      enablePromotions: cfg.enablePromotions !== false,
      enableShippingFee: cfg.enableShippingFee !== false,
      freeShipOverride: Boolean(cfg.freeShipOverride),
      defaultPromotionCode: String(cfg.defaultPromotionCode || "").trim().toUpperCase(),
      items: hydrated,
    };
  }, 30);
  return body;
}

export async function getPublicShowcaseProduct(
  shopDb: Db,
  productMa: string
): Promise<(Omit<PublicShowcasePayload, "items"> & { item: PublicShowcaseItem }) | null> {
  const payload = await getPublicShowcase(shopDb);
  const needle = productMa.trim().toLowerCase();
  let item = payload.items.find((i) => i.productMa.toLowerCase() === needle) || null;

  // Also resolve SKUs referenced inside any active showcase item's packages (even before re-saving in Admin)
  if (!item) {
    let matchedPkgMa = "";
    for (const parent of payload.items) {
      for (const pkg of parent.packages || []) {
        const pkgMa = String(pkg.productMa || "").trim();
        if (pkgMa && pkgMa.toLowerCase() === needle) {
          matchedPkgMa = pkgMa;
          break;
        }
      }
      if (matchedPkgMa) break;
    }

    if (matchedPkgMa) {
      const prod = await shopDb.collection(PRODUCTS_COL).findOne(
        { ma: matchedPkgMa },
        {
          projection: {
            _id: 0,
            ma: 1,
            ten: 1,
            giaWeb: 1,
            giaBan: 1,
            giaChung: 1,
            basePrice: 1,
            giaGoc: 1,
            giaNiemYet: 1,
            compareAtPrice: 1,
            ton: 1,
            onHand: 1,
            kvTon: 1,
            anh: 1,
            images: 1,
            donViTinh: 1,
            moTaNgan: 1,
            ngungKinhDoanh: 1,
          },
        }
      );
      if (prod && prod.ngungKinhDoanh !== true) {
        const rec = prod as Record<string, unknown>;
        const price = resolvePrice(rec);
        const originalPrice = resolveOriginalPrice(rec, price);
        const stock = resolveStock(rec);
        const productName = String(rec.ten || matchedPkgMa).trim();
        const imageUrl = resolveImage(rec);
        const images = resolveAllImages(rec);
        item = {
          productMa: String(rec.ma || matchedPkgMa).trim(),
          productName,
          displayTitle: productName,
          subtitle: String(rec.moTaNgan || "").trim(),
          badgeText: "",
          ctaLabel: DEFAULT_SHOWCASE_CTA_LABEL,
          price,
          originalPrice,
          stock,
          imageUrl,
          images,
          verticalMediaUrl: imageUrl,
          unit: String(rec.donViTinh || "").trim(),
          sortOrder: 0,
          allowRetail: true,
          retailLabel: "",
          retailShippingMode: "auto",
          retailShippingFee: 0,
          packages: [],
        };
      }
    }
  }

  if (!item) return null;
  return {
    pageTitle: item.displayTitle || payload.pageTitle,
    promoBannerText: payload.promoBannerText,
    promoEnabled: payload.promoEnabled,
    enablePromotions: payload.enablePromotions,
    enableShippingFee: payload.enableShippingFee,
    freeShipOverride: payload.freeShipOverride,
    defaultPromotionCode: payload.defaultPromotionCode,
    item,
  };
}

export async function updateShowcaseConfig(
  shopDb: Db,
  payload: ShowcaseConfigUpdate,
  updatedBy: string
): Promise<
  | { ok: true; config: ShowcaseConfigDoc; autoAddedMas: string[] }
  | { ok: false; error: string }
> {
  await ensureShowcaseIndexes(shopDb);

  const normalizedItems = payload.items.map((item, idx) => ({
    ...item,
    sortOrder: idx,
  }));

  if (normalizedItems.length > 0) {
    const codes = Array.from(
      new Set(
        normalizedItems.flatMap((i) => [
          i.productMa,
          ...((i.packages || []).map((p) => p.productMa?.trim()).filter(Boolean) as string[]),
        ])
      )
    );
    const found = await shopDb
      .collection(PRODUCTS_COL)
      .find({ ma: { $in: codes } }, { projection: { _id: 0, ma: 1 } })
      .toArray();
    const foundSet = new Set(found.map((d) => String(d.ma || "")));
    const missing = codes.filter((c) => !foundSet.has(c));
    if (missing.length > 0) {
      return { ok: false, error: `Không tìm thấy sản phẩm: ${missing.join(", ")}` };
    }
  }

  // Auto-create dedicated top-level showcase items & /xem-nhanh/<ma> links for external SKUs attached in packages
  const existingMaSet = new Set(
    normalizedItems.map((i) => i.productMa.trim().toLowerCase())
  );
  const autoAddedMas: string[] = [];
  for (const item of normalizedItems) {
    for (const pkg of item.packages || []) {
      const sku = String(pkg.productMa || "").trim();
      if (!sku) continue;
      const key = sku.toLowerCase();
      if (existingMaSet.has(key)) continue;
      if (normalizedItems.length >= 50) break;
      existingMaSet.add(key);
      autoAddedMas.push(sku);
      normalizedItems.push({
        productMa: sku,
        enabled: true,
        sortOrder: normalizedItems.length,
        customTitle: "",
        customSubtitle: "",
        badgeText: "",
        verticalMediaUrl: "",
        ctaLabel: DEFAULT_SHOWCASE_CTA_LABEL,
        allowRetail: true,
        retailLabel: "",
        retailShippingMode: "auto",
        retailShippingFee: 0,
        packages: [],
      });
    }
  }

  const now = new Date();
  const nextDoc: ShowcaseConfigDoc = {
    id: SHOWCASE_DOC_ID,
    pageTitle: payload.pageTitle,
    promoBannerText: payload.promoBannerText ?? "",
    promoEnabled: payload.promoEnabled,
    hideOutOfStock: payload.hideOutOfStock,
    enablePromotions: payload.enablePromotions !== false,
    enableShippingFee: payload.enableShippingFee !== false,
    freeShipOverride: Boolean(payload.freeShipOverride),
    defaultPromotionCode: String(payload.defaultPromotionCode || "").trim().toUpperCase(),
    items: normalizedItems.map((it, idx) => ({
      ...it,
      sortOrder: idx,
      ctaLabel: normalizeCtaLabel(it.ctaLabel),
      allowRetail: it.allowRetail !== false,
      retailLabel: String(it.retailLabel || "").trim(),
      retailShippingMode: normalizeRetailShippingMode(it.retailShippingMode),
      retailShippingFee: Math.max(0, Number(it.retailShippingFee || 0)),
      packages: Array.isArray(it.packages) ? it.packages : [],
    })),
    updatedAt: now,
    updatedBy,
  };

  await shopDb.collection<ShowcaseConfigDoc>(SHOWCASE_COL).updateOne(
    { id: SHOWCASE_DOC_ID },
    { $set: nextDoc },
    { upsert: true }
  );

  await publicReadCache.invalidate("showcase");
  await redisInvalidateShopCache().catch(() => {});
  syncBus.publish(["shop_mobile_showcase"], "admin-showcase-update");

  return { ok: true, config: nextDoc, autoAddedMas };
}

function resolveSelectedPackage(
  cfg: ShowcaseConfigDoc,
  itemProductMa: string,
  packageId?: string
): { showcaseItem?: ShowcaseItemInput; pkg: ShowcasePackageOption | null; error?: string } {
  const needle = itemProductMa.trim().toLowerCase();
  const showcaseItem = cfg.items.find((i) => i.productMa.trim().toLowerCase() === needle);
  const packages = Array.isArray(showcaseItem?.packages) ? showcaseItem.packages : [];
  const requestedId = String(packageId || "").trim();
  if (requestedId) {
    const found = packages.find((p) => p.id === requestedId);
    if (!found) {
      return { showcaseItem, pkg: null, error: "Gói sản phẩm không tồn tại hoặc đã thay đổi" };
    }
    return { showcaseItem, pkg: found };
  }
  if (showcaseItem && showcaseItem.allowRetail === false && packages.length > 0) {
    return {
      showcaseItem,
      pkg: null,
      error: "Sản phẩm này chỉ bán theo gói, vui lòng chọn một gói",
    };
  }
  return { showcaseItem, pkg: null };
}

function buildShowcaseQuoteOptions(
  cfg: ShowcaseConfigDoc,
  showcaseItem: ShowcaseItemInput | undefined,
  selectedPkg: ShowcasePackageOption | null
) {
  if (selectedPkg) {
    const pkgMode = selectedPkg.shippingMode;
    const pkgFee = Math.max(0, Number(selectedPkg.shippingFee) || 0);
    return {
      options: {
        enablePromotions: false,
        enableShippingFee:
          (pkgMode === "auto" || pkgMode === "subsidy") && cfg.enableShippingFee !== false,
        freeShipOverride: pkgMode === "free" || (pkgMode === "fixed" && pkgFee === 0),
      },
      fixedShip: pkgMode === "fixed" ? pkgFee : (null as number | null),
      subsidyCap: pkgMode === "subsidy" ? pkgFee : 0,
    };
  }
  const retailMode = normalizeRetailShippingMode(showcaseItem?.retailShippingMode);
  const retailFee = Math.max(0, Number(showcaseItem?.retailShippingFee || 0));
  return {
    options: {
      enablePromotions: cfg.enablePromotions !== false,
      enableShippingFee:
        retailMode === "auto" || retailMode === "subsidy"
          ? cfg.enableShippingFee !== false
          : false,
      freeShipOverride:
        retailMode === "free"
          ? true
          : retailMode === "fixed"
            ? retailFee === 0
            : retailMode === "subsidy"
              ? false
              : Boolean(cfg.freeShipOverride),
    },
    fixedShip: retailMode === "fixed" ? retailFee : null,
    subsidyCap: retailMode === "subsidy" ? retailFee : 0,
  };
}

function applySubsidyToShipping(quote: ShowcaseQuoteResult, subsidyCap: number) {
  if (
    subsidyCap <= 0 ||
    quote.shippingEstimateStatus !== "estimated" ||
    typeof quote.shippingFee !== "number"
  ) {
    return {
      shippingFee: quote.shippingFee,
      shippingDiscount: quote.shippingDiscount,
      shippingFeeCharged: quote.shippingFeeCharged,
      freeShipApplied: quote.freeShipApplied,
    };
  }
  const rawFee = Math.max(0, quote.shippingFee);
  const effectiveDiscount = Math.min(rawFee, Math.max(quote.shippingDiscount || 0, subsidyCap));
  const charged = Math.max(0, rawFee - effectiveDiscount);
  return {
    shippingFee: rawFee,
    shippingDiscount: effectiveDiscount,
    shippingFeeCharged: charged,
    freeShipApplied: charged === 0,
  };
}

function buildShowcaseShipNote(params: {
  fixedShip: number | null;
  subsidyCap: number;
  shippingFee: number | null;
  shippingFeeCharged: number;
  freeShipApplied: boolean;
  shippingEstimateStatus: string;
}): string {
  const { fixedShip, subsidyCap, shippingFee, shippingFeeCharged, freeShipApplied, shippingEstimateStatus } =
    params;
  if (fixedShip !== null) {
    return shippingFeeCharged === 0
      ? "[Freeship]"
      : `[Đồng giá ship: ${shippingFeeCharged.toLocaleString("vi-VN")}đ]`;
  }
  if (subsidyCap > 0) {
    if (shippingEstimateStatus !== "estimated" || shippingFee == null) {
      return `[Ship theo địa chỉ (Hỗ trợ tối đa ${subsidyCap.toLocaleString("vi-VN")}đ) - Shop xác nhận]`;
    }
    if (shippingFeeCharged === 0) {
      return `[Freeship (Hỗ trợ tối đa ${subsidyCap.toLocaleString("vi-VN")}đ)]`;
    }
    const subsidized = Math.min(shippingFee, subsidyCap);
    return `[Ship thu khách: ${shippingFeeCharged.toLocaleString("vi-VN")}đ (Cước ${shippingFee.toLocaleString("vi-VN")}đ - Hỗ trợ ${subsidized.toLocaleString("vi-VN")}đ)]`;
  }
  if (freeShipApplied || (shippingEstimateStatus === "estimated" && shippingFeeCharged === 0)) {
    return "[Freeship]";
  }
  if (shippingEstimateStatus !== "estimated") {
    return "[Ship theo địa chỉ - Shop xác nhận]";
  }
  return `[Ship thu khách: ${shippingFeeCharged.toLocaleString("vi-VN")}đ]`;
}

export async function quoteShowcaseOrder(
  shopDb: Db,
  input: ShowcaseQuoteInput,
  mainDb?: Db
): Promise<
  | { ok: true; quote: ShowcaseQuoteResult }
  | { ok: false; status: number; error: string }
> {
  const cfg = await getAdminShowcaseConfig(shopDb);
  const resolvedPkg = resolveSelectedPackage(cfg, input.productMa, input.packageId);
  if (resolvedPkg.error) {
    return { ok: false, status: 400, error: resolvedPkg.error };
  }
  const selectedPkg = resolvedPkg.pkg;
  const targetMa = selectedPkg?.productMa?.trim() || input.productMa;

  const prod = await shopDb.collection(PRODUCTS_COL).findOne(
    { ma: targetMa },
    {
      projection: {
        _id: 0,
        ma: 1,
        ten: 1,
        giaWeb: 1,
        giaBan: 1,
        giaChung: 1,
        basePrice: 1,
        trongLuong: 1,
        categoryId: 1,
        ngungKinhDoanh: 1,
      },
    }
  );

  if (!prod || prod.ngungKinhDoanh === true) {
    return { ok: false, status: 404, error: "Sản phẩm không tồn tại hoặc đã ngừng kinh doanh" };
  }

  const unitPrice = resolvePrice(prod as Record<string, unknown>);
  if (unitPrice <= 0) {
    return { ok: false, status: 400, error: "Sản phẩm chưa có giá bán hợp lệ" };
  }

  const effectiveQuantity = selectedPkg ? selectedPkg.quantity : input.quantity;
  const { options, fixedShip, subsidyCap } = buildShowcaseQuoteOptions(
    cfg,
    resolvedPkg.showcaseItem,
    selectedPkg
  );

  const quote = await computeShowcaseQuote({
    shopDb,
    mainDb,
    product: {
      ma: String(prod.ma || targetMa),
      ten: String(prod.ten || targetMa).trim(),
      price: unitPrice,
      trongLuong: Number(prod.trongLuong || 0) || 0,
      categoryId: prod.categoryId ? String(prod.categoryId) : undefined,
    },
    quantity: effectiveQuantity,
    province: input.province,
    district: input.district,
    ward: input.ward,
    ghnDistrictId: input.ghnDistrictId,
    ghnWardCode: input.ghnWardCode,
    promotionCode: selectedPkg ? "" : input.promotionCode || cfg.defaultPromotionCode || "",
    customerPhone: input.customerPhone,
    options,
  });

  if (selectedPkg) {
    const pkgPrice = Math.max(0, Number(selectedPkg.packagePrice) || 0);
    const subShip = subsidyCap > 0 ? applySubsidyToShipping(quote, subsidyCap) : null;
    const shippingFeeCharged =
      fixedShip !== null
        ? fixedShip
        : subShip
          ? subShip.shippingFeeCharged
          : quote.shippingFeeCharged;
    const shippingFee =
      fixedShip !== null ? fixedShip : subShip ? subShip.shippingFee : quote.shippingFee;
    const shippingDiscount =
      fixedShip !== null ? 0 : subShip ? subShip.shippingDiscount : quote.shippingDiscount;
    const freeShipApplied =
      selectedPkg.shippingMode === "free" ||
      (fixedShip !== null
        ? fixedShip === 0
        : subShip
          ? subShip.freeShipApplied
          : quote.freeShipApplied);

    return {
      ok: true,
      quote: {
        ...quote,
        unitPrice: Math.round(pkgPrice / effectiveQuantity),
        subtotal: pkgPrice,
        flashSavings: 0,
        goodsDiscount: 0,
        shippingFee,
        shippingDiscount,
        shippingFeeCharged,
        freeShipApplied,
        shippingEstimateStatus:
          fixedShip !== null ? "estimated" : quote.shippingEstimateStatus,
        total: pkgPrice + shippingFeeCharged,
        appliedPromotion: null,
        shippingPromotion: null,
        candidates: [],
        codeError: null,
        selectedPackage: {
          id: selectedPkg.id,
          label: selectedPkg.label,
          productMa: targetMa,
          quantity: selectedPkg.quantity,
          packagePrice: pkgPrice,
          shippingMode: selectedPkg.shippingMode,
          shippingFee:
            fixedShip ?? (subsidyCap > 0 ? subsidyCap : shippingFeeCharged),
          giftNote: selectedPkg.giftNote || "",
        },
      },
    };
  }

  if (fixedShip !== null) {
    return {
      ok: true,
      quote: {
        ...quote,
        shippingFee: fixedShip,
        shippingDiscount: 0,
        shippingFeeCharged: fixedShip,
        freeShipApplied: fixedShip === 0,
        shippingEstimateStatus: "estimated",
        shippingPromotion: null,
        total: Math.max(0, quote.subtotal - quote.goodsDiscount) + fixedShip,
      },
    };
  }

  if (subsidyCap > 0) {
    const subShip = applySubsidyToShipping(quote, subsidyCap);
    return {
      ok: true,
      quote: {
        ...quote,
        ...subShip,
        total: Math.max(0, quote.subtotal - quote.goodsDiscount) + subShip.shippingFeeCharged,
      },
    };
  }

  return { ok: true, quote };
}

export async function createShowcaseQuickOrder(
  shopDb: Db,
  input: ShowcaseQuickOrderInput,
  mainDb?: Db
): Promise<
  | {
      ok: true;
      orderCode: string;
      orderId: string;
      subtotal: number;
      discount: number;
      shippingFeeCharged: number;
      total: number;
      replayed?: boolean;
    }
  | { ok: false; status: number; error: string }
> {
  const cfg = await getAdminShowcaseConfig(shopDb);
  const resolvedPkg = resolveSelectedPackage(cfg, input.productMa, input.packageId);
  if (resolvedPkg.error) {
    return { ok: false, status: 400, error: resolvedPkg.error };
  }
  const selectedPkg = resolvedPkg.pkg;
  const actualProductMa = selectedPkg?.productMa?.trim() || input.productMa;

  const prod = await shopDb.collection(PRODUCTS_COL).findOne(
    { ma: actualProductMa },
    {
      projection: {
        _id: 0,
        ma: 1,
        ten: 1,
        giaWeb: 1,
        giaBan: 1,
        giaChung: 1,
        basePrice: 1,
        trongLuong: 1,
        anh: 1,
        images: 1,
        categoryId: 1,
        ngungKinhDoanh: 1,
      },
    }
  );
  if (!prod || prod.ngungKinhDoanh === true) {
    return { ok: false, status: 404, error: "Sản phẩm không tồn tại hoặc đã ngừng kinh doanh" };
  }

  const baseUnitPrice = resolvePrice(prod as Record<string, unknown>);
  if (baseUnitPrice <= 0) {
    return { ok: false, status: 400, error: "Sản phẩm chưa có giá bán hợp lệ" };
  }

  const idempotencyKey = `showcase:${input.requestId}`;
  const bodyHash = createHash("sha256")
    .update(JSON.stringify({ ...input, requestId: undefined }))
    .digest("hex");

  const ordersCol = shopDb.collection(SHOP_ORDERS);
  const existing = await ordersCol.findOne({ idempotencyKey });
  if (existing) {
    if (existing.bodyHash && existing.bodyHash !== bodyHash) {
      return { ok: false, status: 409, error: "Thông tin đơn hàng đã thay đổi, vui lòng gửi lại" };
    }
    return {
      ok: true,
      orderCode: String(existing.code || ""),
      orderId: String(existing._id),
      subtotal: Number(existing.subtotal || 0),
      discount: Number(existing.discount || 0),
      shippingFeeCharged: Number(existing.shippingFeeCharged || 0),
      total: Number(existing.total || 0),
      replayed: true,
    };
  }

  const productName = String(prod.ten || actualProductMa).trim();
  const effectiveQuantity = selectedPkg ? selectedPkg.quantity : input.quantity;
  const effectivePromoCode = selectedPkg ? "" : String(input.promotionCode || "").trim().toUpperCase();
  const { options, fixedShip, subsidyCap } = buildShowcaseQuoteOptions(
    cfg,
    resolvedPkg.showcaseItem,
    selectedPkg
  );

  const quote = await computeShowcaseQuote({
    shopDb,
    mainDb,
    product: {
      ma: String(prod.ma || actualProductMa),
      ten: productName,
      price: baseUnitPrice,
      trongLuong: Number(prod.trongLuong || 0) || 0,
      categoryId: prod.categoryId ? String(prod.categoryId) : undefined,
    },
    quantity: effectiveQuantity,
    province: input.province,
    district: input.district,
    ward: input.ward,
    ghnDistrictId: input.ghnDistrictId,
    ghnWardCode: input.ghnWardCode,
    promotionCode: effectivePromoCode,
    customerPhone: input.customerPhone,
    options,
  });

  if (effectivePromoCode && quote.codeError) {
    return { ok: false, status: 400, error: quote.codeError };
  }

  let unitPrice = quote.unitPrice;
  let subtotal = quote.subtotal;
  let goodsDiscount = quote.goodsDiscount;
  let shippingFee = quote.shippingFee;
  let shippingDiscount = selectedPkg ? 0 : quote.shippingDiscount;
  let shippingFeeCharged = quote.shippingFeeCharged;
  let freeShipApplied = quote.freeShipApplied;
  let shippingEstimateStatus = quote.shippingEstimateStatus;
  let total = quote.total;

  if (selectedPkg) {
    const pkgPrice = Math.max(0, Number(selectedPkg.packagePrice) || 0);
    const catalogSubtotal = baseUnitPrice * effectiveQuantity;
    if (pkgPrice <= catalogSubtotal) {
      unitPrice = baseUnitPrice;
      subtotal = catalogSubtotal;
      goodsDiscount = catalogSubtotal - pkgPrice;
    } else {
      unitPrice = Math.round(pkgPrice / effectiveQuantity);
      subtotal = pkgPrice;
      goodsDiscount = 0;
    }
    if (fixedShip !== null) {
      shippingFee = fixedShip;
      shippingDiscount = 0;
      shippingFeeCharged = fixedShip;
      freeShipApplied = fixedShip === 0;
      shippingEstimateStatus = "estimated";
    } else if (subsidyCap > 0) {
      const subShip = applySubsidyToShipping(quote, subsidyCap);
      shippingFee = subShip.shippingFee;
      shippingDiscount = subShip.shippingDiscount;
      shippingFeeCharged = subShip.shippingFeeCharged;
      freeShipApplied = subShip.freeShipApplied;
    }
    total = pkgPrice + shippingFeeCharged;
  } else if (fixedShip !== null) {
    shippingFee = fixedShip;
    shippingDiscount = 0;
    shippingFeeCharged = fixedShip;
    freeShipApplied = fixedShip === 0;
    shippingEstimateStatus = "estimated";
    total = Math.max(0, subtotal - goodsDiscount) + shippingFeeCharged;
  } else if (subsidyCap > 0) {
    const subShip = applySubsidyToShipping(quote, subsidyCap);
    shippingFee = subShip.shippingFee;
    shippingDiscount = subShip.shippingDiscount;
    shippingFeeCharged = subShip.shippingFeeCharged;
    freeShipApplied = subShip.freeShipApplied;
    total = Math.max(0, subtotal - goodsDiscount) + shippingFeeCharged;
  }

  const now = new Date();
  const code = newShopOrderCode();
  const fullAddress = [
    input.shippingAddress.trim(),
    input.ward.trim(),
    input.district.trim(),
    input.province.trim(),
  ]
    .filter(Boolean)
    .join(", ");

  // Hold promotion redemptions (goods and/or shipping) only when NOT using a combo package
  const customerKey = guestCustomerKeyFromPhone(input.customerPhone);
  let heldAnyPromo = false;
  if (!selectedPkg && quote.appliedPromotion && quote.appliedPromotion.discountAmount > 0) {
    const holdGoods = await holdPromotion(shopDb, {
      orderCode: code,
      promotionId: quote.appliedPromotion.promotionId,
      promotionCode: quote.appliedPromotion.code,
      discountAmount: quote.appliedPromotion.discountAmount,
      benefitType: "goods",
      buyerId: "guest_showcase",
      buyerPhone: input.customerPhone.trim(),
      customerKey,
      idempotencyKey,
    });
    if (holdGoods.ok === false) {
      return { ok: false, status: 400, error: holdGoods.error || "Ưu đãi không còn khả dụng" };
    }
    heldAnyPromo = true;
  }
  if (!selectedPkg && quote.shippingPromotion && quote.shippingPromotion.discountAmount > 0) {
    const holdShip = await holdPromotion(shopDb, {
      orderCode: code,
      promotionId: quote.shippingPromotion.promotionId,
      discountAmount: quote.shippingPromotion.discountAmount,
      benefitType: "shipping",
      buyerId: "guest_showcase",
      buyerPhone: input.customerPhone.trim(),
      customerKey,
      idempotencyKey,
    });
    if (holdShip.ok === false) {
      if (heldAnyPromo) await releasePromotionHold(shopDb, code).catch(() => undefined);
      return {
        ok: false,
        status: 409,
        error: holdShip.error || "Hỗ trợ phí ship không còn khả dụng, vui lòng thử lại",
      };
    }
    heldAnyPromo = true;
  }

  const pkgNotePart = selectedPkg
    ? `[Gói: ${selectedPkg.label}${selectedPkg.giftNote ? ` | Quà: ${selectedPkg.giftNote}` : ""}]`
    : "";
  const shipNotePart = buildShowcaseShipNote({
    fixedShip,
    subsidyCap,
    shippingFee,
    shippingFeeCharged,
    freeShipApplied,
    shippingEstimateStatus,
  });
  const rawUserNote = input.customerNote?.trim() || "";
  const combinedNote = [pkgNotePart, shipNotePart, rawUserNote].filter(Boolean).join(" ").trim();

  const orderDetails: ShopOrderDetail[] = [
    {
      productCode: actualProductMa,
      categoryId: prod.categoryId ? String(prod.categoryId) : undefined,
      productName,
      quantity: effectiveQuantity,
      price: unitPrice,
      variantLabel: selectedPkg ? selectedPkg.label : input.variantLabel?.trim() || undefined,
      imageUrl: resolveImage(prod as Record<string, unknown>) || undefined,
      priceKind: "web",
    },
  ];

  const orderDoc: Record<string, unknown> = {
    code,
    accountId: "guest_showcase",
    source: "mobile_showcase",
    isTest: false,
    customerName: input.customerName.trim(),
    customerPhone: input.customerPhone.trim(),
    deliveryMethod: "giao_tan_noi",
    province: input.province.trim(),
    district: input.district.trim(),
    ward: input.ward.trim(),
    shippingAddress: fullAddress,
    orderDetails,
    subtotal,
    discount: goodsDiscount,
    goodsDiscount,
    shippingFee,
    shippingDiscount,
    shippingFeeCharged,
    freeShipApplied,
    shippingEstimateStatus,
    shippingCarrier: quote.shippingCarrier,
    promotionId: selectedPkg ? null : quote.appliedPromotion?.promotionId || null,
    promotionCode: selectedPkg ? null : quote.appliedPromotion?.code || null,
    promotionTitle: selectedPkg ? null : quote.appliedPromotion?.title || null,
    shippingPromotionId: selectedPkg ? null : quote.shippingPromotion?.promotionId || null,
    shippingPromotionTitle: selectedPkg ? null : quote.shippingPromotion?.title || null,
    packageId: selectedPkg?.id || null,
    packageLabel: selectedPkg?.label || null,
    packageGiftNote: selectedPkg?.giftNote || "",
    total,
    paymentMethod: "Cash",
    usingCod: true,
    paymentStatus: "cod",
    status: "cho_xac_nhan",
    customerNote: combinedNote,
    idempotencyKey,
    bodyHash,
    createdAt: now,
    updatedAt: now,
  };

  try {
    const ins = await ordersCol.insertOne(orderDoc);
    let finalCode = code;
    if (mainDb) {
      const kvCtx = {
        shopDb,
        mainDb,
        mongoId: ins.insertedId,
        doc: orderDoc,
        code,
        user: null,
        orderDetails,
        customerName: input.customerName.trim(),
        customerPhone: input.customerPhone.trim(),
        customerNote: combinedNote,
        address: {
          deliveryMethod: "giao_tan_noi",
          shippingAddress: input.shippingAddress.trim() || fullAddress,
          ward: input.ward.trim(),
          district: input.district.trim(),
          province: input.province.trim(),
        },
        hasPreOrder: false,
        isNewWebPromo: false,
        isTest: false,
        reviewFirst: false,
        isTransfer: false,
        ctvNote: "Showcase",
        kvPreOrderHint: "",
        reviewKvDescription: "",
        total,
        shippingFeeCharged,
        shippingSurcharge:
          shippingFeeCharged > 0 && Number(process.env.SHOP_KV_SURCHARGE_ID || 1847) > 0
            ? {
                surchargeId: Number(process.env.SHOP_KV_SURCHARGE_ID || 1847),
                surchargeCode: String(process.env.SHOP_KV_SURCHARGE_CODE || "THK000001").trim(),
                surchargeName: "THU PHÍ SHIP",
                amount: shippingFeeCharged,
              }
            : undefined,
        discount: goodsDiscount,
      };
      await holdOrderStock(kvCtx);
      const kvRes = await pushOrderToKv(kvCtx);
      if (isStepFail(kvRes)) {
        return {
          ok: false,
          status: kvRes.status,
          error: String(kvRes.body?.error || "Không đẩy được đơn lên KiotViet"),
        };
      }
      finalCode = kvRes.code;
    }
    return {
      ok: true,
      orderCode: finalCode,
      orderId: String(ins.insertedId),
      subtotal,
      discount: goodsDiscount,
      shippingFeeCharged,
      total,
    };
  } catch (err: unknown) {
    if (heldAnyPromo) {
      await releasePromotionHold(shopDb, code).catch(() => undefined);
    }
    const mongoErr = err as { code?: number };
    if (mongoErr?.code === 11000) {
      const replay = await ordersCol.findOne({ idempotencyKey });
      if (replay) {
        return {
          ok: true,
          orderCode: String(replay.code || ""),
          orderId: String(replay._id),
          subtotal: Number(replay.subtotal || 0),
          discount: Number(replay.discount || 0),
          shippingFeeCharged: Number(replay.shippingFeeCharged || 0),
          total: Number(replay.total || 0),
          replayed: true,
        };
      }
    }
    throw err;
  }
}
