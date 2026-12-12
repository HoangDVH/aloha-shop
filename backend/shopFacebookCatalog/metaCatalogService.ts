import type { Db, AnyBulkWriteOperation } from "mongodb";
import { syncBus } from "../syncBus.js";
import {
  loadCategoryMetaById,
  overlayProductCategoryFields,
} from "../shopCatalog/categoryMeta.js";
import {
  applyPriceBookOverlay,
  resolveShopPrice,
} from "../shopCatalog/priceOverlay.js";
import { ensureShowcaseItemsForMas } from "../shopShowcase/autoShowcase.js";
import {
  FB_BATCH_CHUNK_SIZE,
  FB_CATALOG_SYNC_COL,
  PRODUCTS_COL,
  type BatchSyncResult,
  type FbSyncStatus,
  type MetaCatalogItemData,
  type RefreshStatusResult,
} from "./types.js";
import {
  getSiteUrl,
  validateAndBuildMetaItem,
} from "./validation.js";
import {
  buildCatalogListItems,
  findDocsByProductIds,
  loadActiveCampaignSalePriceMap,
  loadPriceBooksByMaChunked,
  normalizeFbSyncStatus,
  resolveVariantItemGroupIds,
} from "./catalogData.js";

export { buildCatalogListItems, findDocsByProductIds };

const META_RATE_LIMIT_CODES = new Set([4, 17, 32, 613]);

export type MetaCatalogEnvConfig = {
  catalogId: string;
  token: string;
  graphVersion: string;
  siteUrl: string;
  configured: boolean;
};

export function getMetaCatalogConfig(): MetaCatalogEnvConfig {
  const catalogId = String(process.env.META_CATALOG_ID || "").trim();
  const token = String(process.env.META_SYSTEM_USER_TOKEN || "").trim();
  const graphVersion =
    String(process.env.META_GRAPH_VERSION || "v21.0").trim() || "v21.0";
  const siteUrl = getSiteUrl();
  return {
    catalogId,
    token,
    graphVersion,
    siteUrl,
    configured: Boolean(catalogId && token),
  };
}

function assertConfigured(cfg: MetaCatalogEnvConfig) {
  if (!cfg.catalogId || !cfg.token) {
    throw new Error(
      "Chưa cấu hình META_CATALOG_ID hoặc META_SYSTEM_USER_TOKEN trong biến môi trường (.env)"
    );
  }
}

async function sleepMs(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export async function metaGraphFetch(
  url: string,
  init: RequestInit,
  fetchFn: typeof fetch = fetch
): Promise<Record<string, any>> {
  let lastError: Error | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetchFn(url, {
      ...init,
      signal: init.signal ?? AbortSignal.timeout(25_000),
    });
    const rawText = await res.text();
    let json: Record<string, any> = {};
    try {
      json = rawText ? (JSON.parse(rawText) as Record<string, any>) : {};
    } catch {
      json = { rawText };
    }
    const errCode = Number(json?.error?.code || 0);
    const shouldRetry =
      attempt < 2 &&
      (res.status === 429 ||
        res.status >= 500 ||
        META_RATE_LIMIT_CODES.has(errCode));
    if (shouldRetry) {
      await sleepMs(600 * (attempt + 1));
      continue;
    }
    if (!res.ok || json?.error) {
      const msg =
        json?.error?.error_user_msg ||
        json?.error?.message ||
        `Meta Graph API lỗi HTTP ${res.status}`;
      lastError = new Error(String(msg));
      throw lastError;
    }
    return json;
  }
  throw lastError || new Error("Meta Graph API timeout");
}

function formatValidationErrors(rawErrors: unknown): string {
  if (!Array.isArray(rawErrors) || !rawErrors.length) return "";
  return rawErrors
    .map((e: any) =>
      String(e?.message || e?.error_message || e?.description || JSON.stringify(e))
    )
    .filter(Boolean)
    .join("; ")
    .slice(0, 600);
}

export async function batchUpsertProducts(
  db: Db,
  productIds: string[],
  opts?: { actor?: string; fetchFn?: typeof fetch }
): Promise<BatchSyncResult> {
  const cfg = getMetaCatalogConfig();
  assertConfigured(cfg);

  const docs = await findDocsByProductIds(db, productIds);
  if (!docs.length) {
    throw new Error("Không tìm thấy sản phẩm hợp lệ để đồng bộ");
  }

  const mas = docs.map((d) => String(d.ma || "").trim()).filter(Boolean);
  const [metaById, pbByMa, campaignSaleByMa, itemGroupByMa] = await Promise.all([
    loadCategoryMetaById(db),
    loadPriceBooksByMaChunked(db, mas),
    loadActiveCampaignSalePriceMap(db),
    resolveVariantItemGroupIds(db, docs),
  ]);

  const now = new Date();
  const bulkOps: AnyBulkWriteOperation[] = [];
  const validItems: Array<{ doc: Record<string, unknown>; metaItem: MetaCatalogItemData }> = [];
  const errors: Array<{ productId: string; error: string }> = [];

  for (const rawDoc of docs) {
    const aligned = overlayProductCategoryFields(rawDoc, metaById);
    const ma = String(aligned.ma || aligned._id || "").trim();
    const maUpper = ma.toUpperCase();
    const overlaid = applyPriceBookOverlay(aligned, pbByMa.get(maUpper));
    const { gia: webPrice } = resolveShopPrice(overlaid, "web");
    const rawSale = campaignSaleByMa.get(maUpper) ?? null;
    const salePrice =
      rawSale != null && rawSale > 0 && rawSale < webPrice ? rawSale : null;

    const validation = validateAndBuildMetaItem(overlaid, {
      siteUrl: cfg.siteUrl,
      price: webPrice,
      salePrice,
      itemGroupId: itemGroupByMa.get(maUpper) || null,
      nhom: String(aligned.categoryName || ""),
    });

    if (!validation.valid || !validation.metaItem) {
      const msg = validation.issues.join("; ");
      errors.push({ productId: ma, error: msg });
      bulkOps.push({
        updateOne: {
          filter: { _id: rawDoc._id as any },
          update: {
            $set: {
              fbSyncStatus: "failed",
              fbSyncError: msg,
              fbLastSyncedAt: now,
            },
          },
        },
      });
      continue;
    }

    validItems.push({ doc: rawDoc, metaItem: validation.metaItem });
  }

  let showcaseAdded = 0;
  if (validItems.length) {
    const validMas = validItems
      .map((v) => String(v.doc.ma || "").trim())
      .filter(Boolean);
    const added = await ensureShowcaseItemsForMas(
      db,
      validMas,
      opts?.actor || "facebook-catalog"
    );
    showcaseAdded = added.length;
  }

  const handles: string[] = [];
  let succeeded = 0;

  for (let i = 0; i < validItems.length; i += FB_BATCH_CHUNK_SIZE) {
    const chunk = validItems.slice(i, i + FB_BATCH_CHUNK_SIZE);
    const url = `https://graph.facebook.com/${cfg.graphVersion}/${encodeURIComponent(
      cfg.catalogId
    )}/items_batch`;
    const body = {
      access_token: cfg.token,
      item_type: "PRODUCT_ITEM",
      allow_upsert: true,
      requests: chunk.map(({ metaItem }) => ({
        method: "UPDATE",
        data: metaItem,
      })),
    };

    const resJson = await metaGraphFetch(
      url,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      },
      opts?.fetchFn
    );

    const chunkHandle =
      Array.isArray(resJson.handles) && resJson.handles[0]
        ? String(resJson.handles[0])
        : "";
    if (Array.isArray(resJson.handles)) {
      for (const h of resJson.handles) {
        if (h) handles.push(String(h));
      }
    }

    const actor = opts?.actor || "admin";
    const validationErrByRetailer = new Map<string, string>();
    let batchFallbackError = "";
    if (Array.isArray(resJson.validation_status)) {
      for (const vs of resJson.validation_status) {
        const rid = String(vs?.id || vs?.retailer_id || "").trim();
        const errText = formatValidationErrors(vs?.errors);
        if (rid && errText) {
          validationErrByRetailer.set(rid.toUpperCase(), errText);
        } else if (errText && !batchFallbackError) {
          batchFallbackError = errText;
        }
      }
    }
    if (!chunkHandle && batchFallbackError) {
      // Meta rejected the batch without returning a handle
      for (const { doc, metaItem } of chunk) {
        errors.push({ productId: metaItem.id, error: batchFallbackError });
        bulkOps.push({
          updateOne: {
            filter: { _id: doc._id as any },
            update: {
              $set: {
                fbSyncStatus: "failed",
                fbSyncError: batchFallbackError,
                fbLastSyncedAt: now,
                fbLastSyncedBy: actor,
              },
              $unset: { fbLastBatchHandle: "" },
            },
          },
        });
      }
      continue;
    }

    for (const { doc, metaItem } of chunk) {
      const errText = validationErrByRetailer.get(metaItem.id.toUpperCase());
      if (errText) {
        errors.push({ productId: metaItem.id, error: errText });
        bulkOps.push({
          updateOne: {
            filter: { _id: doc._id as any },
            update: {
              $set: {
                fbSyncStatus: "failed",
                fbSyncError: errText,
                fbLastSyncedAt: now,
                fbLastSyncedBy: actor,
              },
              $unset: { fbLastBatchHandle: "" },
            },
          },
        });
      } else {
        succeeded += 1;
        bulkOps.push({
          updateOne: {
            filter: { _id: doc._id as any },
            update: {
              $set: {
                isSyncedToFb: true,
                fbSyncStatus: "pending",
                fbSyncError: "",
                fbLastSyncedAt: now,
                fbLastSyncedBy: actor,
                ...(chunkHandle ? { fbLastBatchHandle: chunkHandle } : {}),
              },
              $unset: {
                fbNeedsRepublishReason: "",
                fbNeedsRepublishAt: "",
              },
            },
          },
        });
      }
    }
  }

  if (bulkOps.length) {
    await db.collection(PRODUCTS_COL).bulkWrite(bulkOps, { ordered: false });
    syncBus.publish([FB_CATALOG_SYNC_COL, PRODUCTS_COL], "fb-catalog-sync", {
      ids: mas.slice(0, 100),
    });
  }

  return {
    ok: true,
    requested: docs.length,
    submitted: validItems.length,
    succeeded,
    failed: errors.length,
    showcaseAdded,
    handles,
    errors,
  };
}

export async function batchDeleteProducts(
  db: Db,
  productIds: string[],
  opts?: { actor?: string; fetchFn?: typeof fetch }
): Promise<{ ok: true; removed: number; handles: string[] }> {
  const cfg = getMetaCatalogConfig();
  assertConfigured(cfg);

  const docs = await findDocsByProductIds(db, productIds);
  if (!docs.length) {
    throw new Error("Không tìm thấy sản phẩm để gỡ khỏi Facebook");
  }

  const now = new Date();
  const handles: string[] = [];
  const bulkOps: AnyBulkWriteOperation[] = [];

  for (let i = 0; i < docs.length; i += FB_BATCH_CHUNK_SIZE) {
    const chunk = docs.slice(i, i + FB_BATCH_CHUNK_SIZE);
    const url = `https://graph.facebook.com/${cfg.graphVersion}/${encodeURIComponent(
      cfg.catalogId
    )}/items_batch`;
    const body = {
      access_token: cfg.token,
      item_type: "PRODUCT_ITEM",
      requests: chunk.map((d) => ({
        method: "DELETE",
        data: {
          id: String(d.ma || d._id || "").trim().slice(0, 100),
        },
      })),
    };

    const resJson = await metaGraphFetch(
      url,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      },
      opts?.fetchFn
    );

    if (Array.isArray(resJson.handles)) {
      for (const h of resJson.handles) {
        if (h) handles.push(String(h));
      }
    }

    const actor = opts?.actor || "admin";
    for (const d of chunk) {
      bulkOps.push({
        updateOne: {
          filter: { _id: d._id as any },
          update: {
            $set: {
              isSyncedToFb: false,
              fbSyncStatus: "not_synced",
              fbSyncError: "",
              fbCatalogItemId: "",
              fbLastSyncedAt: now,
              fbLastSyncedBy: actor,
            },
            $unset: {
              fbNeedsRepublishReason: "",
              fbNeedsRepublishAt: "",
              fbLastBatchHandle: "",
            },
          },
        },
      });
    }
  }

  if (bulkOps.length) {
    await db.collection(PRODUCTS_COL).bulkWrite(bulkOps, { ordered: false });
    const mas = docs.map((d) => String(d.ma || "").trim()).filter(Boolean);
    syncBus.publish([FB_CATALOG_SYNC_COL, PRODUCTS_COL], "fb-catalog-remove", {
      ids: mas.slice(0, 100),
    });
  }

  return { ok: true, removed: docs.length, handles };
}

let refreshInFlight: Promise<RefreshStatusResult> | null = null;

async function checkPendingBatchHandles(
  db: Db,
  cfg: MetaCatalogEnvConfig,
  unresolvedPendingDocs: Array<Record<string, unknown>>,
  now: Date,
  fetchFn?: typeof fetch
): Promise<{ failedOps: AnyBulkWriteOperation[]; failedCount: number }> {
  const handles = [
    ...new Set(
      unresolvedPendingDocs
        .map((d) => String(d.fbLastBatchHandle || "").trim())
        .filter(Boolean)
    ),
  ].slice(0, 10);

  if (!handles.length) return { failedOps: [], failedCount: 0 };

  const errorByMaUpper = new Map<string, string>();
  for (const handle of handles) {
    const url = `https://graph.facebook.com/${cfg.graphVersion}/${encodeURIComponent(
      cfg.catalogId
    )}/check_batch_request_status?handle=${encodeURIComponent(
      handle
    )}&access_token=${encodeURIComponent(cfg.token)}`;
    const resJson = await metaGraphFetch(url, { method: "GET" }, fetchFn).catch(
      () => null
    );
    const row = Array.isArray(resJson?.data) ? resJson.data[0] : resJson;
    const errs = Array.isArray(row?.errors) ? row.errors : [];
    for (const err of errs) {
      const rid = String(err?.retailer_id || err?.id || "").trim().toUpperCase();
      const msg = String(
        err?.message || err?.error_message || err?.description || "Lỗi xử lý batch từ Meta"
      ).trim();
      if (rid && msg) {
        errorByMaUpper.set(rid, msg.slice(0, 600));
      }
    }
  }

  const failedOps: AnyBulkWriteOperation[] = [];
  let failedCount = 0;
  for (const doc of unresolvedPendingDocs) {
    const maUpper = String(doc.ma || doc._id || "").trim().toUpperCase();
    const errMsg = errorByMaUpper.get(maUpper);
    if (!errMsg) continue;
    failedCount += 1;
    failedOps.push({
      updateOne: {
        filter: { _id: doc._id as any },
        update: {
          $set: {
            fbSyncStatus: "failed",
            fbSyncError: errMsg,
            fbLastSyncedAt: now,
          },
          $unset: { fbLastBatchHandle: "" },
        },
      },
    });
  }
  return { failedOps, failedCount };
}

async function runSyncReviewStatusesFromMeta(
  db: Db,
  opts?: { fetchFn?: typeof fetch }
): Promise<RefreshStatusResult> {
  const cfg = getMetaCatalogConfig();
  assertConfigured(cfg);

  const metaItems: Array<{
    id: string;
    retailer_id: string;
    review_status: string;
    errors?: Array<Record<string, unknown>>;
  }> = [];

  let nextUrl: string | null =
    `https://graph.facebook.com/${cfg.graphVersion}/${encodeURIComponent(
      cfg.catalogId
    )}/products?fields=id,retailer_id,review_status,errors&limit=500&access_token=${encodeURIComponent(
      cfg.token
    )}`;

  let pages = 0;
  while (nextUrl && pages < 50) {
    pages += 1;
    const json = await metaGraphFetch(
      nextUrl,
      { method: "GET" },
      opts?.fetchFn
    );
    if (Array.isArray(json.data)) {
      for (const row of json.data) {
        metaItems.push(row);
      }
    }
    nextUrl =
      typeof json?.paging?.next === "string" && json.paging.next
        ? json.paging.next
        : null;
  }

  const now = new Date();
  const bulkOps: AnyBulkWriteOperation[] = [];
  const resolvedMaUpper = new Set<string>();
  let matched = 0;
  let active = 0;
  let pending = 0;
  let failed = 0;

  if (metaItems.length) {
    const rids = [
      ...new Set(
        metaItems.map((m) => String(m.retailer_id || "").trim()).filter(Boolean)
      ),
    ];
    const matchedDocs = await findDocsByProductIds(db, rids);
    const docByMaUpper = new Map<string, Record<string, unknown>>();
    for (const d of matchedDocs) {
      const key = String(d.ma || d._id || "").trim().toUpperCase();
      if (key) docByMaUpper.set(key, d);
    }

    for (const m of metaItems) {
      const rid = String(m.retailer_id || "").trim().toUpperCase();
      const doc = docByMaUpper.get(rid);
      if (!doc) continue;

      matched += 1;
      resolvedMaUpper.add(rid);
      const reviewStatus = String(m.review_status || "").trim().toLowerCase();
      const errText = formatValidationErrors(m.errors);
      const curStatus = normalizeFbSyncStatus(doc);

      let nextStatus: FbSyncStatus = "pending";
      let nextErr = "";
      if (reviewStatus === "rejected" || errText) {
        nextStatus = "failed";
        nextErr = errText || "Meta từ chối duyệt sản phẩm";
        failed += 1;
      } else if (reviewStatus === "approved" || reviewStatus === "") {
        // Giữ trạng thái needs_republish nếu dữ liệu web vừa đổi trong lúc chờ
        nextStatus = curStatus === "needs_republish" ? "needs_republish" : "active";
        active += 1;
      } else {
        nextStatus = "pending";
        pending += 1;
      }

      bulkOps.push({
        updateOne: {
          filter: { _id: doc._id as any },
          update: {
            $set: {
              isSyncedToFb: true,
              fbCatalogItemId: String(m.id || "").trim(),
              fbSyncStatus: nextStatus,
              fbSyncError: nextErr,
              fbLastSyncedAt: now,
            },
            ...(nextStatus !== "pending"
              ? { $unset: { fbLastBatchHandle: "" } }
              : {}),
          },
        },
      });
    }
  }

  // Kiểm tra lỗi ngầm qua check_batch_request_status cho các SP vẫn đang pending
  const pendingWithHandle = await db
    .collection(PRODUCTS_COL)
    .find({
      fbSyncStatus: "pending",
      fbLastBatchHandle: { $exists: true, $ne: "" },
    })
    .project({ _id: 1, ma: 1, fbLastBatchHandle: 1 })
    .toArray();

  const unresolved = (pendingWithHandle as Array<Record<string, unknown>>).filter(
    (d) => !resolvedMaUpper.has(String(d.ma || d._id || "").trim().toUpperCase())
  );
  if (unresolved.length) {
    const batchCheck = await checkPendingBatchHandles(
      db,
      cfg,
      unresolved,
      now,
      opts?.fetchFn
    );
    bulkOps.push(...batchCheck.failedOps);
    failed += batchCheck.failedCount;
  }

  if (bulkOps.length) {
    await db.collection(PRODUCTS_COL).bulkWrite(bulkOps, { ordered: false });
    syncBus.publish([FB_CATALOG_SYNC_COL, PRODUCTS_COL], "fb-catalog-refresh");
  }

  return {
    ok: true,
    fetched: metaItems.length,
    matched,
    active,
    pending,
    failed,
  };
}

export async function syncReviewStatusesFromMeta(
  db: Db,
  opts?: { fetchFn?: typeof fetch }
): Promise<RefreshStatusResult> {
  if (opts?.fetchFn) {
    return runSyncReviewStatusesFromMeta(db, opts);
  }
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = runSyncReviewStatusesFromMeta(db).finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}
