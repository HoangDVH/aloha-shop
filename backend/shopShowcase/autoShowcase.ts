import type { Db } from "mongodb";
import { publicReadCache } from "../cache/readCache.js";
import { redisInvalidateShopCache } from "../redis.js";
import { syncBus } from "../syncBus.js";
import { MAX_SHOWCASE_ITEMS, type ShowcaseItemInput } from "./schema.js";
import {
  DEFAULT_SHOWCASE_CTA_LABEL,
  SHOWCASE_COL,
  SHOWCASE_DOC_ID,
  type ShowcaseConfigDoc,
} from "./service.js";

/**
 * Đảm bảo các mã SP đẩy lên Facebook Catalog đều đã có mục tương ứng trong Trang 1 sản phẩm (`shop_mobile_showcase`)
 * để khách bấm từ Facebook Live mở được `/xem-nhanh/[ma]?source=fblive` ngay lập tức.
 */
export async function ensureShowcaseItemsForMas(
  shopDb: Db,
  mas: string[],
  updatedBy = "facebook-catalog"
): Promise<string[]> {
  const cleanMas = [
    ...new Set(mas.map((m) => String(m || "").trim()).filter(Boolean)),
  ];
  if (!cleanMas.length) return [];

  const col = shopDb.collection<ShowcaseConfigDoc>(SHOWCASE_COL);
  const existing = await col.findOne({ id: SHOWCASE_DOC_ID });

  const currentItems: ShowcaseItemInput[] = Array.isArray(existing?.items)
    ? [...existing.items]
    : [];
  const existingSet = new Set(
    currentItems.map((it) => String(it.productMa || "").trim().toLowerCase())
  );

  const addedMas: string[] = [];
  for (const ma of cleanMas) {
    const key = ma.toLowerCase();
    if (existingSet.has(key)) continue;
    if (currentItems.length >= MAX_SHOWCASE_ITEMS) break;
    existingSet.add(key);
    addedMas.push(ma);
    currentItems.push({
      productMa: ma,
      enabled: true,
      sortOrder: currentItems.length,
      customTitle: "",
      customSubtitle: "",
      badgeText: "",
      verticalMediaUrl: "",
      ctaLabel: DEFAULT_SHOWCASE_CTA_LABEL,
      allowRetail: true,
      retailLabel: "",
      retailShippingMode: "auto",
      retailShippingFee: 0,
      hiddenFromFeed: true,
      packages: [],
    });
  }

  if (!addedMas.length) return [];

  const now = new Date();
  const nextDoc: ShowcaseConfigDoc = {
    id: SHOWCASE_DOC_ID,
    pageTitle: existing?.pageTitle || "Ưu đãi nổi bật",
    promoBannerText: existing?.promoBannerText || "",
    promoEnabled: Boolean(existing?.promoEnabled),
    hideOutOfStock: Boolean(existing?.hideOutOfStock),
    enablePromotions: existing?.enablePromotions !== false,
    enableShippingFee: existing?.enableShippingFee !== false,
    freeShipOverride: Boolean(existing?.freeShipOverride),
    defaultPromotionCode: existing?.defaultPromotionCode || "",
    items: currentItems.map((it, idx) => ({ ...it, sortOrder: idx })),
    updatedAt: now,
    updatedBy,
  };

  await col.updateOne(
    { id: SHOWCASE_DOC_ID },
    { $set: nextDoc },
    { upsert: true }
  );

  await publicReadCache.invalidate("showcase");
  await redisInvalidateShopCache().catch(() => {});
  syncBus.publish([SHOWCASE_COL], "fb-catalog-auto-showcase", {
    ids: addedMas.slice(0, 100),
  });

  return addedMas;
}
