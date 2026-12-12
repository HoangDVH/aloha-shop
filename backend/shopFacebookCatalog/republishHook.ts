import type { Db } from "mongodb";
import { syncBus } from "../syncBus.js";
import { FB_CATALOG_SYNC_COL, PRODUCTS_COL } from "./types.js";

let indexesReady: Promise<void> | null = null;

export async function ensureFbCatalogIndexes(db: Db): Promise<void> {
  if (!indexesReady) {
    indexesReady = db
      .collection(PRODUCTS_COL)
      .createIndexes([
        { key: { fbSyncStatus: 1, isActive: 1 }, name: "fb_sync_status_active" },
        { key: { isSyncedToFb: 1 }, name: "fb_is_synced", sparse: true },
      ])
      .then(() => undefined)
      .catch((err) => {
        indexesReady = null;
        console.warn("[fb-catalog] createIndexes warning:", err?.message || err);
      });
  }
  return indexesReady;
}

/** Chỉ đánh dấu cần đăng lại khi tồn kho chuyển ngưỡng còn/hết (0 ↔ >0). */
export function didStockCrossZeroBoundary(prevTon: number, nextTon: number): boolean {
  return (Number(prevTon) > 0) !== (Number(nextTon) > 0);
}

/**
 * Đánh dấu các sản phẩm đang đồng bộ (`isSyncedToFb: true` & `fbSyncStatus === 'active'`)
 * sang trạng thái `'needs_republish'` khi dữ liệu web thay đổi.
 */
export async function markFbCatalogNeedsRepublish(
  db: Db,
  mas: string[],
  reason = "product_updated"
): Promise<number> {
  const clean = [...new Set(mas.map((m) => String(m || "").trim()).filter(Boolean))];
  if (!clean.length) return 0;

  const variants = [
    ...new Set(clean.flatMap((m) => [m, m.toUpperCase(), m.toLowerCase()])),
  ];

  const result = await db.collection(PRODUCTS_COL).updateMany(
    {
      isSyncedToFb: true,
      fbSyncStatus: "active",
      $or: [{ ma: { $in: variants } }, { _id: { $in: variants as any[] } }],
    },
    {
      $set: {
        fbSyncStatus: "needs_republish",
        fbNeedsRepublishReason: reason.slice(0, 80),
        fbNeedsRepublishAt: new Date(),
      },
    }
  );

  if (result.modifiedCount > 0) {
    syncBus.publish([FB_CATALOG_SYNC_COL, PRODUCTS_COL], "fb-catalog-needs-republish", {
      ids: clean.slice(0, 100),
    });
  }

  return result.modifiedCount;
}
