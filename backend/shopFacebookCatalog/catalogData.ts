import { ObjectId, type Db } from "mongodb";
import {
  loadCategoryMetaById,
  overlayProductCategoryFields,
} from "../shopCatalog/categoryMeta.js";
import {
  applyPriceBookOverlay,
  loadPriceBooksByMa,
  resolveShopPrice,
} from "../shopCatalog/priceOverlay.js";
import { publicImages } from "../shopCatalog/catalog/publicProduct.js";
import {
  normalizeAttrs,
  scoreCanonical,
  variantGroupKey,
} from "../shopVariantGroup.js";
import { campaignEnabled } from "../shopCampaigns/flags.js";
import { getCurrentCampaign } from "../shopCampaigns/currentCampaign.js";
import { isSelling } from "../shopCampaigns/campaignPhase.js";
import {
  PRODUCTS_COL,
  type FbCatalogListItem,
  type FbSyncStatus,
} from "./types.js";
import {
  buildShowcasePreviewUrl,
  getSiteUrl,
  resolveEffectiveInventory,
  resolveRawDescription,
  validateAndBuildMetaItem,
} from "./validation.js";

export async function loadPriceBooksByMaChunked(
  db: Db,
  mas: string[]
): Promise<Map<string, Record<string, unknown>>> {
  const uniq = [
    ...new Set(mas.map((m) => String(m || "").trim()).filter(Boolean)),
  ];
  const merged = new Map<string, Record<string, unknown>>();
  const CHUNK = 200;
  for (let i = 0; i < uniq.length; i += CHUNK) {
    const slice = uniq.slice(i, i + CHUNK);
    const part = await loadPriceBooksByMa(db, slice);
    for (const [k, v] of part) {
      merged.set(k, v);
    }
  }
  return merged;
}

export async function loadActiveCampaignSalePriceMap(
  db: Db
): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!campaignEnabled()) return out;
  const { active } = await getCurrentCampaign(db, Date.now(), {
    isTestBuyer: false,
  });
  if (!active || !isSelling(active.phase)) return out;
  for (const p of active.content.products) {
    if (p.paused) continue;
    const ma = String(p.ma || "").trim().toUpperCase();
    const sale = Math.round(Number(p.salePrice) || 0);
    if (ma && sale > 0) out.set(ma, sale);
  }
  return out;
}

export async function resolveVariantItemGroupIds(
  db: Db,
  docs: Array<Record<string, unknown>>
): Promise<Map<string, string>> {
  const groupIdByMa = new Map<string, string>();
  const tenSet = new Set<string>();
  const masterCodes = new Set<string>();

  for (const d of docs) {
    const attrs = normalizeAttrs(d.attributes);
    if (attrs.length && d.ten) tenSet.add(String(d.ten).trim());
    const mc = String(d.masterCode || "").trim();
    if (mc) {
      masterCodes.add(mc);
      masterCodes.add(mc.toUpperCase());
    }
  }

  const orClauses: Record<string, unknown>[] = [];
  if (tenSet.size) orClauses.push({ ten: { $in: [...tenSet] } });
  if (masterCodes.size) {
    orClauses.push(
      { masterCode: { $in: [...masterCodes] } },
      { ma: { $in: [...masterCodes] } }
    );
  }
  if (!orClauses.length) return groupIdByMa;

  const peers = await db
    .collection(PRODUCTS_COL)
    .find({
      mergedInto: { $exists: false },
      isActive: { $ne: false },
      $or: orClauses,
    })
    .project({
      ma: 1,
      ten: 1,
      dvt: 1,
      ton: 1,
      onHand: 1,
      kvTon: 1,
      giaWeb: 1,
      giaBan: 1,
      attributes: 1,
      masterCode: 1,
    })
    .toArray();

  const buckets = new Map<string, Array<Record<string, unknown>>>();
  for (const p of peers) {
    const attrs = normalizeAttrs(p.attributes);
    const vKey = attrs.length
      ? variantGroupKey({ ten: String(p.ten || ""), attributes: attrs })
      : "";
    const mc = String(p.masterCode || "").trim().toUpperCase();
    const bucketKey = vKey || (mc ? `mc::${mc}` : "");
    if (!bucketKey) continue;
    const arr = buckets.get(bucketKey) || [];
    arr.push(p as Record<string, unknown>);
    buckets.set(bucketKey, arr);
  }

  for (const arr of buckets.values()) {
    if (arr.length < 2) continue;
    arr.sort((a, b) => {
      const diff = scoreCanonical(b as any) - scoreCanonical(a as any);
      if (diff !== 0) return diff;
      return String(a.ma || "").localeCompare(String(b.ma || ""));
    });
    const canonicalMa = String(arr[0]?.ma || "").trim().slice(0, 100);
    if (!canonicalMa) continue;
    for (const item of arr) {
      const maKey = String(item.ma || "").trim().toUpperCase();
      if (maKey) groupIdByMa.set(maKey, canonicalMa);
    }
  }

  return groupIdByMa;
}

export function normalizeFbSyncStatus(doc: Record<string, unknown>): FbSyncStatus {
  const raw = String(doc.fbSyncStatus || "").trim();
  if (
    raw === "active" ||
    raw === "pending" ||
    raw === "failed" ||
    raw === "needs_republish" ||
    raw === "not_synced"
  ) {
    return raw;
  }
  return "not_synced";
}

export async function findDocsByProductIds(
  db: Db,
  productIds: string[]
): Promise<Array<Record<string, unknown>>> {
  const clean = [
    ...new Set(productIds.map((x) => String(x || "").trim()).filter(Boolean)),
  ];
  if (!clean.length) return [];

  const objectIds = clean
    .filter((id) => ObjectId.isValid(id) && String(new ObjectId(id)) === id)
    .map((id) => new ObjectId(id));
  const maVariants = [
    ...new Set(clean.flatMap((id) => [id, id.toUpperCase(), id.toLowerCase()])),
  ];

  const docs = await db
    .collection(PRODUCTS_COL)
    .find({
      mergedInto: { $exists: false },
      $or: [
        { ma: { $in: maVariants } },
        { _id: { $in: clean as any[] } },
        ...(objectIds.length ? [{ _id: { $in: objectIds } }] : []),
      ],
    })
    .toArray();

  const seen = new Set<string>();
  const unique: Array<Record<string, unknown>> = [];
  for (const d of docs) {
    const key = String(d.ma || d._id || "").trim().toUpperCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    unique.push(d as Record<string, unknown>);
  }
  return unique;
}

export async function buildCatalogListItems(
  db: Db,
  docs: Array<Record<string, unknown>>,
  siteUrl = getSiteUrl()
): Promise<FbCatalogListItem[]> {
  if (!docs.length) return [];
  const mas = docs.map((d) => String(d.ma || "").trim()).filter(Boolean);
  const [metaById, pbByMa, campaignSaleByMa, itemGroupByMa] = await Promise.all([
    loadCategoryMetaById(db),
    loadPriceBooksByMaChunked(db, mas),
    loadActiveCampaignSalePriceMap(db),
    resolveVariantItemGroupIds(db, docs),
  ]);

  return docs.map((rawDoc) => {
    const aligned = overlayProductCategoryFields(rawDoc, metaById);
    const ma = String(aligned.ma || aligned._id || "").trim();
    const maUpper = ma.toUpperCase();
    const overlaid = applyPriceBookOverlay(aligned, pbByMa.get(maUpper));
    const { gia: webPrice } = resolveShopPrice(overlaid, "web");
    const rawSale = campaignSaleByMa.get(maUpper) ?? null;
    const salePrice =
      rawSale != null && rawSale > 0 && rawSale < webPrice ? rawSale : null;

    const ancestor = Array.isArray(aligned.ancestor)
      ? aligned.ancestor.map((x: unknown) => String(x || "").trim()).filter(Boolean)
      : [];
    const categoryName = String(aligned.categoryName || "").trim();
    const nhomPath = ancestor.length ? ancestor.join(" >> ") : categoryName;
    const nhom =
      categoryName ||
      nhomPath.split(/\s*[▸>\/|]\s*/).filter(Boolean).pop() ||
      "";

    const itemGroupId = itemGroupByMa.get(maUpper) || null;
    const validation = validateAndBuildMetaItem(overlaid, {
      siteUrl,
      price: webPrice,
      salePrice,
      itemGroupId,
      nhom,
    });

    const imgs = publicImages(overlaid);
    const inventory = resolveEffectiveInventory(overlaid);
    const lastSyncedRaw = overlaid.fbLastSyncedAt;
    const fbLastSyncedAt =
      lastSyncedRaw instanceof Date
        ? lastSyncedRaw.toISOString()
        : lastSyncedRaw
          ? String(lastSyncedRaw)
          : null;

    return {
      productId: ma,
      ma,
      ten: String(overlaid.ten || ma).trim(),
      dvt: String(overlaid.dvt || overlaid.donViTinh || "").trim(),
      nhom,
      nhomPath: nhomPath || nhom,
      anh: imgs[0] || "",
      additionalImageCount: Math.max(0, imgs.length - 1),
      price: Math.round(webPrice),
      salePrice,
      inventory,
      inStock: overlaid.isActive !== false && inventory > 0,
      attributes: normalizeAttrs(overlaid.attributes),
      itemGroupId,
      description: resolveRawDescription(overlaid),
      fbDescription: String(overlaid.fbDescription || "").trim(),
      fbInventory:
        overlaid.fbInventory != null && overlaid.fbInventory !== ""
          ? Math.max(0, Math.floor(Number(overlaid.fbInventory) || 0))
          : null,
      isSyncedToFb: Boolean(overlaid.isSyncedToFb),
      fbSyncStatus: normalizeFbSyncStatus(overlaid),
      fbCatalogItemId: String(overlaid.fbCatalogItemId || "").trim(),
      fbSyncError: String(overlaid.fbSyncError || "").trim(),
      fbLastSyncedAt,
      fbNeedsRepublishReason: String(overlaid.fbNeedsRepublishReason || "").trim(),
      previewUrl: buildShowcasePreviewUrl(ma, siteUrl),
      validationIssues: validation.issues,
      validationWarnings: validation.warnings,
      flags: validation.flags,
    };
  });
}
