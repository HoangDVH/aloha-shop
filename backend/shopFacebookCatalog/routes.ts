import type { Express, Response } from "express";
import type { AnyBulkWriteOperation, Db } from "mongodb";
import {
  checkSameOrigin,
  requireActive,
  requireAuth,
  requireManager,
  type AuthRequest,
  type GetDb,
} from "../auth/middleware.js";
import { normalizeString } from "../utils/helpers.js";
import { syncBus } from "../syncBus.js";
import {
  FbCatalogEditItemsSchema,
  FbCatalogListQuerySchema,
  FbCatalogPickerQuerySchema,
  FbCatalogRemoveBodySchema,
  FbCatalogSyncBodySchema,
} from "./schema.js";
import {
  batchDeleteProducts,
  batchUpsertProducts,
  buildCatalogListItems,
  findDocsByProductIds,
  getMetaCatalogConfig,
  syncReviewStatusesFromMeta,
} from "./metaCatalogService.js";
import { ensureFbCatalogIndexes } from "./republishHook.js";
import {
  FB_CATALOG_SYNC_COL,
  PRODUCTS_COL,
  type FbCatalogCounts,
  type FbCatalogListItem,
  type FbRepublishSubCounts,
} from "./types.js";
import { CATEGORY_COL } from "../shopCatalog/categoryCollection.js";

function matchesSearchQuery(item: FbCatalogListItem, q: string): boolean {
  const needle = normalizeString(q);
  if (!needle) return true;
  const hay = normalizeString(`${item.ma} ${item.ten} ${item.nhom}`);
  if (!hay) return false;
  const tokens = needle.split(/\s+/).filter(Boolean);
  if (tokens.length <= 1) {
    return hay.includes(needle) || hay.replace(/\s+/g, "").includes(needle);
  }
  return tokens.every((t) => hay.includes(t) || hay.replace(/\s+/g, "").includes(t));
}

function computeCounts(items: FbCatalogListItem[]): FbCatalogCounts {
  const counts: FbCatalogCounts = {
    all: 0,
    active: 0,
    failed: 0,
    pending: 0,
    needs_republish: 0,
    not_synced: 0,
  };
  for (const it of items) {
    counts[it.fbSyncStatus] += 1;
  }
  counts.all =
    counts.active + counts.failed + counts.pending + counts.needs_republish;
  return counts;
}

function computeRepublishSubCounts(items: FbCatalogListItem[]): FbRepublishSubCounts {
  const republishItems = items.filter((it) => it.fbSyncStatus === "needs_republish");
  const out: FbRepublishSubCounts = {
    all: republishItems.length,
    low_stock: 0,
    missing_description: 0,
    missing_image: 0,
    ready: 0,
  };
  for (const it of republishItems) {
    if (it.flags.lowStock) out.low_stock += 1;
    if (it.flags.missingDescription) out.missing_description += 1;
    if (it.flags.missingImage) out.missing_image += 1;
    if (it.flags.readyToPublish && !it.flags.lowStock) out.ready += 1;
  }
  return out;
}

const LIST_PROJECTION = {
  ma: 1,
  ten: 1,
  dvt: 1,
  donViTinh: 1,
  anh: 1,
  images: 1,
  categoryId: 1,
  categoryName: 1,
  ancestor: 1,
  giaWeb: 1,
  giaBan: 1,
  giaChung: 1,
  basePrice: 1,
  priceBooks: 1,
  ton: 1,
  onHand: 1,
  kvTon: 1,
  isActive: 1,
  hienThiWeb: 1,
  attributes: 1,
  masterCode: 1,
  description: 1,
  moTaNgan: 1,
  seoDescription: 1,
  fbDescription: 1,
  fbInventory: 1,
  isSyncedToFb: 1,
  fbSyncStatus: 1,
  fbCatalogItemId: 1,
  fbSyncError: 1,
  fbLastSyncedAt: 1,
  fbNeedsRepublishReason: 1,
};

export function registerShopFacebookCatalogRoutes(
  app: Express,
  getOpsDb: GetDb,
  getShopDb: () => Promise<Db>
) {
  const gate = [requireAuth(getOpsDb), requireActive, requireManager];

  app.get(
    "/api/shop/admin/facebook-catalog/counts",
    ...gate,
    async (_req: AuthRequest, res: Response) => {
      try {
        const db = await getShopDb();
        await ensureFbCatalogIndexes(db);
        const rows = await db
          .collection(PRODUCTS_COL)
          .aggregate([
            {
              $match: {
                mergedInto: { $exists: false },
                isActive: { $ne: false },
              },
            },
            {
              $group: {
                _id: { $ifNull: ["$fbSyncStatus", "not_synced"] },
                count: { $sum: 1 },
              },
            },
          ])
          .toArray();

        const counts: FbCatalogCounts = {
          all: 0,
          active: 0,
          failed: 0,
          pending: 0,
          needs_republish: 0,
          not_synced: 0,
        };
        for (const r of rows) {
          const k = String(r._id || "not_synced") as keyof FbCatalogCounts;
          const n = Number(r.count) || 0;
          if (k in counts && k !== "all") {
            counts[k] += n;
          } else {
            counts.not_synced += n;
          }
        }
        counts.all =
          counts.active +
          counts.failed +
          counts.pending +
          counts.needs_republish;
        return res.json({ ok: true, counts });
      } catch (e: any) {
        return res
          .status(500)
          .json({ error: e?.message || "facebook_catalog_counts_failed" });
      }
    }
  );

  app.get(
    "/api/shop/admin/facebook-catalog",
    ...gate,
    async (req: AuthRequest, res: Response) => {
      try {
        const parsed = FbCatalogListQuerySchema.safeParse(req.query);
        if (!parsed.success) {
          return res.status(400).json({ error: "Tham số lọc không hợp lệ" });
        }
        const { q, status, subFilter, page, limit } = parsed.data;
        const db = await getShopDb();
        await ensureFbCatalogIndexes(db);

        const docs = await db
          .collection(PRODUCTS_COL)
          .find({
            mergedInto: { $exists: false },
            isActive: { $ne: false },
          })
          .project(LIST_PROJECTION)
          .sort({ fbLastSyncedAt: -1, ten: 1 })
          .toArray();

        const cfg = getMetaCatalogConfig();
        const allItems = await buildCatalogListItems(
          db,
          docs as Array<Record<string, unknown>>,
          cfg.siteUrl
        );

        const searched = q
          ? allItems.filter((it) => matchesSearchQuery(it, q))
          : allItems;
        const counts = computeCounts(searched);
        const republishSubCounts = computeRepublishSubCounts(searched);

        let filtered =
          status === "all"
            ? searched.filter((it) => it.fbSyncStatus !== "not_synced")
            : searched.filter((it) => it.fbSyncStatus === status);

        if (status === "needs_republish" && subFilter !== "all") {
          filtered = filtered.filter((it) => {
            if (subFilter === "low_stock") return it.flags.lowStock;
            if (subFilter === "missing_description") return it.flags.missingDescription;
            if (subFilter === "missing_image") return it.flags.missingImage;
            if (subFilter === "ready") {
              return it.flags.readyToPublish && !it.flags.lowStock;
            }
            return true;
          });
        }

        const total = filtered.length;
        const pages = Math.max(1, Math.ceil(total / limit));
        const safePage = Math.min(page, pages);
        const items = filtered.slice((safePage - 1) * limit, safePage * limit);

        return res.json({
          ok: true,
          items,
          total,
          page: safePage,
          pages,
          limit,
          counts,
          republishSubCounts,
          config: {
            configured: cfg.configured,
            catalogId: cfg.catalogId,
            siteUrl: cfg.siteUrl,
            graphVersion: cfg.graphVersion,
          },
        });
      } catch (e: any) {
        return res
          .status(500)
          .json({ error: e?.message || "facebook_catalog_list_failed" });
      }
    }
  );

  app.get(
    "/api/shop/admin/facebook-catalog/picker",
    ...gate,
    async (req: AuthRequest, res: Response) => {
      try {
        const parsed = FbCatalogPickerQuerySchema.safeParse(req.query);
        if (!parsed.success) {
          return res.status(400).json({ error: "Tham số tìm kiếm không hợp lệ" });
        }
        const { q, categoryIds, limit } = parsed.data;
        const db = await getShopDb();

        const catIdNums = categoryIds
          .split(",")
          .map((s) => Number(s.trim()))
          .filter((n) => Number.isFinite(n) && n > 0);

        const filter: Record<string, unknown> = {
          mergedInto: { $exists: false },
          isActive: { $ne: false },
        };
        if (catIdNums.length) {
          filter.categoryId = { $in: catIdNums };
        }

        const [docs, categories] = await Promise.all([
          db
            .collection(PRODUCTS_COL)
            .find(filter)
            .project(LIST_PROJECTION)
            .sort({ ten: 1 })
            .toArray(),
          db
            .collection(CATEGORY_COL)
            .find({})
            .project({ _id: 0, categoryId: 1, name: 1, categoryName: 1, parentId: 1 })
            .sort({ name: 1, categoryName: 1 })
            .toArray(),
        ]);

        const cfg = getMetaCatalogConfig();
        const itemsAll = await buildCatalogListItems(
          db,
          docs as Array<Record<string, unknown>>,
          cfg.siteUrl
        );
        const matched = q
          ? itemsAll.filter((it) => matchesSearchQuery(it, q))
          : itemsAll;

        return res.json({
          ok: true,
          items: matched.slice(0, limit),
          total: matched.length,
          categories: categories
            .map((c: any) => ({
              categoryId: Number(c.categoryId) || 0,
              name: String(c.categoryName || c.name || "").trim(),
              parentId: c.parentId != null ? Number(c.parentId) : null,
            }))
            .filter((c) => c.categoryId > 0 && c.name),
        });
      } catch (e: any) {
        return res
          .status(500)
          .json({ error: e?.message || "facebook_catalog_picker_failed" });
      }
    }
  );

  app.post(
    "/api/shop/admin/facebook-catalog/sync",
    ...gate,
    checkSameOrigin,
    async (req: AuthRequest, res: Response) => {
      try {
        const parsed = FbCatalogSyncBodySchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({
            error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ",
          });
        }
        const db = await getShopDb();
        const actor = String(req.auth?.username || req.auth?.userId || "admin");
        const result = await batchUpsertProducts(db, parsed.data.productIds, {
          actor,
        });
        return res.json(result);
      } catch (e: any) {
        return res
          .status(500)
          .json({ error: e?.message || "facebook_catalog_sync_failed" });
      }
    }
  );

  app.post(
    "/api/shop/admin/facebook-catalog/remove",
    ...gate,
    checkSameOrigin,
    async (req: AuthRequest, res: Response) => {
      try {
        const parsed = FbCatalogRemoveBodySchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({
            error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ",
          });
        }
        const db = await getShopDb();
        const actor = String(req.auth?.username || req.auth?.userId || "admin");
        const result = await batchDeleteProducts(db, parsed.data.productIds, {
          actor,
        });
        return res.json(result);
      } catch (e: any) {
        return res
          .status(500)
          .json({ error: e?.message || "facebook_catalog_remove_failed" });
      }
    }
  );

  app.post(
    "/api/shop/admin/facebook-catalog/refresh-status",
    ...gate,
    checkSameOrigin,
    async (_req: AuthRequest, res: Response) => {
      try {
        const db = await getShopDb();
        const result = await syncReviewStatusesFromMeta(db);
        return res.json(result);
      } catch (e: any) {
        return res
          .status(500)
          .json({ error: e?.message || "facebook_catalog_refresh_failed" });
      }
    }
  );

  app.patch(
    "/api/shop/admin/facebook-catalog/items",
    ...gate,
    checkSameOrigin,
    async (req: AuthRequest, res: Response) => {
      try {
        const parsed = FbCatalogEditItemsSchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({
            error: parsed.error.issues[0]?.message || "Dữ liệu chỉnh sửa không hợp lệ",
          });
        }
        const db = await getShopDb();
        const ids = parsed.data.items.map((it) => it.productId);
        const docs = await findDocsByProductIds(db, ids);
        const docByUpper = new Map<string, Record<string, unknown>>();
        for (const d of docs) {
          const k = String(d.ma || d._id || "").trim().toUpperCase();
          if (k) docByUpper.set(k, d);
        }

        const bulkOps: AnyBulkWriteOperation[] = [];
        const updatedMas: string[] = [];

        for (const patch of parsed.data.items) {
          const doc = docByUpper.get(patch.productId.toUpperCase());
          if (!doc) continue;
          const $set: Record<string, unknown> = { fbMetaUpdatedAt: new Date() };
          const $unset: Record<string, ""> = {};
          if (patch.fbDescription !== undefined) {
            $set.fbDescription = patch.fbDescription.trim();
          }
          if (patch.fbInventory === null) {
            $unset.fbInventory = "";
          } else if (patch.fbInventory !== undefined) {
            $set.fbInventory = Math.max(0, Math.floor(patch.fbInventory));
          }

          if (!parsed.data.publish && doc.isSyncedToFb && doc.fbSyncStatus === "active") {
            $set.fbSyncStatus = "needs_republish";
            $set.fbNeedsRepublishReason = "fb_edit";
          }

          bulkOps.push({
            updateOne: {
              filter: { _id: doc._id as any },
              update: {
                $set,
                ...(Object.keys($unset).length ? { $unset } : {}),
              },
            },
          });
          updatedMas.push(String(doc.ma || patch.productId));
        }

        if (bulkOps.length) {
          await db.collection(PRODUCTS_COL).bulkWrite(bulkOps, { ordered: false });
          syncBus.publish([FB_CATALOG_SYNC_COL, PRODUCTS_COL], "fb-catalog-edit", {
            ids: updatedMas.slice(0, 100),
          });
        }

        if (parsed.data.publish && updatedMas.length) {
          const actor = String(req.auth?.username || req.auth?.userId || "admin");
          const syncRes = await batchUpsertProducts(db, updatedMas, { actor });
          return res.json({ ok: true, updated: updatedMas.length, sync: syncRes });
        }

        return res.json({ ok: true, updated: updatedMas.length });
      } catch (e: any) {
        return res
          .status(500)
          .json({ error: e?.message || "facebook_catalog_edit_failed" });
      }
    }
  );
}
