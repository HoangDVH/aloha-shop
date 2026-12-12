import test from "node:test";
import assert from "node:assert/strict";
import {
  buildShowcasePreviewUrl,
  stripHtmlToPlainText,
  validateAndBuildMetaItem,
} from "../backend/shopFacebookCatalog/validation.js";
import {
  didStockCrossZeroBoundary,
  markFbCatalogNeedsRepublish,
} from "../backend/shopFacebookCatalog/republishHook.js";
import {
  batchDeleteProducts,
  batchUpsertProducts,
  syncReviewStatusesFromMeta,
} from "../backend/shopFacebookCatalog/metaCatalogService.js";

function createInMemoryDb(seed: Record<string, Array<Record<string, any>>>) {
  const store = new Map<string, Array<Record<string, any>>>();
  for (const [k, rows] of Object.entries(seed)) {
    store.set(k, rows.map((r) => ({ ...r })));
  }

  function matches(doc: Record<string, any>, filter: Record<string, any>): boolean {
    if (!filter || !Object.keys(filter).length) return true;
    for (const [k, cond] of Object.entries(filter)) {
      if (k === "$or") {
        if (!(cond as any[]).some((sub) => matches(doc, sub))) return false;
        continue;
      }
      if (k === "$and") {
        if (!(cond as any[]).every((sub) => matches(doc, sub))) return false;
        continue;
      }
      const val = doc[k];
      if (cond && typeof cond === "object" && !Array.isArray(cond) && !(cond instanceof Date)) {
        if ("$in" in cond) {
          if (!(cond.$in as any[]).includes(val)) return false;
        }
        if ("$ne" in cond) {
          if (val === cond.$ne) return false;
        }
        if ("$exists" in cond) {
          const has = val !== undefined;
          if (Boolean(cond.$exists) !== has) return false;
        }
      } else if (val !== cond) {
        return false;
      }
    }
    return true;
  }

  function applyUpdate(doc: Record<string, any>, update: Record<string, any>) {
    if (update.$set) {
      for (const [k, v] of Object.entries(update.$set)) doc[k] = v;
    }
    if (update.$unset) {
      for (const k of Object.keys(update.$unset)) delete doc[k];
    }
  }

  const db = {
    collection(name: string) {
      if (!store.has(name)) store.set(name, []);
      const rows = store.get(name)!;
      return {
        async createIndexes() {
          return [];
        },
        find(filter: Record<string, any> = {}) {
          const matched = rows.filter((r) => matches(r, filter));
          return {
            project() {
              return this;
            },
            sort() {
              return this;
            },
            limit() {
              return this;
            },
            skip() {
              return this;
            },
            async toArray() {
              return matched.map((r) => ({ ...r }));
            },
          };
        },
        async findOne(filter: Record<string, any> = {}) {
          const found = rows.find((r) => matches(r, filter));
          return found ? { ...found } : null;
        },
        async updateOne(
          filter: Record<string, any>,
          update: Record<string, any>,
          opts?: { upsert?: boolean }
        ) {
          const found = rows.find((r) => matches(r, filter));
          if (found) {
            applyUpdate(found, update);
            return { matchedCount: 1, modifiedCount: 1 };
          }
          if (opts?.upsert) {
            const next: Record<string, any> = { ...filter };
            applyUpdate(next, update);
            rows.push(next);
            return { matchedCount: 0, modifiedCount: 0, upsertedCount: 1 };
          }
          return { matchedCount: 0, modifiedCount: 0 };
        },
        async updateMany(filter: Record<string, any>, update: Record<string, any>) {
          let modifiedCount = 0;
          for (const r of rows) {
            if (matches(r, filter)) {
              applyUpdate(r, update);
              modifiedCount += 1;
            }
          }
          return { matchedCount: modifiedCount, modifiedCount };
        },
        async bulkWrite(ops: any[]) {
          let modifiedCount = 0;
          for (const op of ops) {
            if (op.updateOne) {
              const r = await this.updateOne(
                op.updateOne.filter,
                op.updateOne.update,
                { upsert: op.updateOne.upsert }
              );
              modifiedCount += r.modifiedCount;
            }
          }
          return { modifiedCount, upsertedCount: 0 };
        },
      };
    },
    _rows(name: string) {
      return store.get(name) || [];
    },
  };
  return db as any;
}

test("stripHtmlToPlainText removes HTML and normalizes whitespace", () => {
  const out = stripHtmlToPlainText("<p>Chậu&nbsp;<strong>Lan Ý</strong><br/>Đẹp</p>");
  assert.equal(out, "Chậu Lan Ý\nĐẹp");
});

test("validateAndBuildMetaItem enforces all 9 required Meta fields and formats price/url", () => {
  const doc = {
    _id: "id-1",
    ma: "LYTS",
    ten: "Cây Lan Ý Thủy Sinh",
    dvt: "Cây",
    anh: "/uploads/lyts.jpg",
    images: Array.from({ length: 14 }, (_, i) => `https://cdn.example.com/img-${i}.jpg`),
    ton: 8,
    isActive: true,
    description: "",
  };

  const res = validateAndBuildMetaItem(doc, {
    siteUrl: "https://alohathegioichaucay.com",
    price: 150000,
    salePrice: 120000,
    itemGroupId: "GRP1",
    nhom: "Cây thủy sinh",
  });

  assert.equal(res.valid, true);
  assert.ok(res.metaItem);
  assert.equal(res.metaItem.retailer_id, "LYTS");
  assert.equal(res.metaItem.item_group_id, "GRP1");
  assert.equal(res.metaItem.price, "150000 VND");
  assert.equal(res.metaItem.sale_price, "120000 VND");
  assert.equal(res.metaItem.availability, "in stock");
  assert.equal(res.metaItem.condition, "new");
  assert.equal(res.metaItem.brand, "ALOHA Thế Giới Chậu Cây");
  assert.equal(
    res.metaItem.url,
    buildShowcasePreviewUrl("LYTS", "https://alohathegioichaucay.com")
  );
  assert.equal(
    res.metaItem.image_url,
    "https://alohathegioichaucay.com/uploads/lyts.jpg"
  );
  assert.equal(res.metaItem.additional_image_urls?.length, 10);
  assert.notEqual(res.metaItem.description, res.metaItem.name);
  assert.equal(res.flags.missingDescription, true);
});

test("validateAndBuildMetaItem blocks missing image and zero price with clear issues", () => {
  const res = validateAndBuildMetaItem(
    { _id: "id-2", ma: "NOIMG", ten: "Chậu test", ton: 0 },
    { siteUrl: "https://alohathegioichaucay.com", price: 0, salePrice: null }
  );
  assert.equal(res.valid, false);
  assert.equal(res.metaItem, null);
  assert.equal(res.flags.missingImage, true);
  assert.equal(res.flags.missingPrice, true);
  assert.ok(res.issues.some((x) => x.includes("Thiếu ảnh đại diện")));
  assert.ok(res.issues.some((x) => x.includes("Chưa có giá bán web")));
});

test("didStockCrossZeroBoundary and markFbCatalogNeedsRepublish only flip active synced items", async () => {
  assert.equal(didStockCrossZeroBoundary(5, 4), false);
  assert.equal(didStockCrossZeroBoundary(1, 0), true);
  assert.equal(didStockCrossZeroBoundary(0, 3), true);

  const db = createInMemoryDb({
    aloha_products: [
      { _id: "1", ma: "SP1", isSyncedToFb: true, fbSyncStatus: "active" },
      { _id: "2", ma: "SP2", isSyncedToFb: false, fbSyncStatus: "not_synced" },
      { _id: "3", ma: "SP3", isSyncedToFb: true, fbSyncStatus: "pending" },
    ],
  });

  const modified = await markFbCatalogNeedsRepublish(db, ["SP1", "SP2", "SP3"], "kv-poll");
  assert.equal(modified, 1);
  const rows = db._rows("aloha_products");
  assert.equal(rows[0].fbSyncStatus, "needs_republish");
  assert.equal(rows[1].fbSyncStatus, "not_synced");
  assert.equal(rows[2].fbSyncStatus, "pending");
});

test("batchUpsertProducts, syncReviewStatusesFromMeta, and batchDeleteProducts end-to-end with mocked Meta API", async () => {
  process.env.META_CATALOG_ID = "123456789";
  process.env.META_SYSTEM_USER_TOKEN = "test-token";
  process.env.NEXT_PUBLIC_SITE_URL = "https://alohathegioichaucay.com";

  const db = createInMemoryDb({
    aloha_products: [
      {
        _id: "p1",
        ma: "SP_OK",
        ten: "Chậu Sứ Trắng",
        anh: "https://cdn.example.com/ok.jpg",
        giaWeb: 180000,
        ton: 5,
        isActive: true,
      },
      {
        _id: "p2",
        ma: "SP_BAD",
        ten: "Thuốc kích rễ",
        anh: "https://cdn.example.com/bad.jpg",
        giaWeb: 50000,
        ton: 3,
        isActive: true,
      },
      {
        _id: "p3",
        ma: "SP_NOIMG",
        ten: "Chậu thiếu ảnh",
        giaWeb: 90000,
        ton: 2,
        isActive: true,
      },
    ],
    shop_mobile_showcase: [],
  });

  const mockUpsertFetch: typeof fetch = async () =>
    new Response(
      JSON.stringify({
        handles: ["handle_1"],
        validation_status: [
          {
            retailer_id: "SP_BAD",
            errors: [{ message: "Restricted product keyword" }],
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );

  const upsertRes = await batchUpsertProducts(db, ["SP_OK", "SP_BAD", "SP_NOIMG"], {
    actor: "admin",
    fetchFn: mockUpsertFetch,
  });

  assert.equal(upsertRes.succeeded, 1);
  assert.equal(upsertRes.failed, 2);
  assert.equal(upsertRes.showcaseAdded, 2);
  const showcaseDoc = db._rows("shop_mobile_showcase")[0];
  assert.equal(showcaseDoc.items.length, 2);
  assert.equal(showcaseDoc.items[0].hiddenFromFeed, true);

  const pRows = db._rows("aloha_products");
  assert.equal(pRows[0].fbSyncStatus, "pending");
  assert.equal(pRows[0].isSyncedToFb, true);
  assert.equal(pRows[0].fbLastBatchHandle, "handle_1");
  assert.equal(pRows[0].fbLastSyncedBy, "admin");
  assert.equal(pRows[1].fbSyncStatus, "failed");
  assert.match(pRows[1].fbSyncError, /Restricted product keyword/);
  assert.equal(pRows[2].fbSyncStatus, "failed");

  const mockRefreshFetch: typeof fetch = async (url) => {
    const u = String(url);
    if (u.includes("check_batch_request_status")) {
      return new Response(
        JSON.stringify({
          data: [
            {
              status: "finished",
              errors: [{ retailer_id: "SP_ASYNC_ERR", message: "Image fetch 404" }],
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    return new Response(
      JSON.stringify({
        data: [
          { id: "fb_item_1", retailer_id: "SP_OK", review_status: "approved", errors: [] },
          {
            id: "fb_item_2",
            retailer_id: "SP_BAD",
            review_status: "rejected",
            errors: [{ message: "Policy violation" }],
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  };

  pRows.push({
    _id: "p4",
    ma: "SP_ASYNC_ERR",
    ten: "SP lỗi ảnh ngầm",
    isSyncedToFb: true,
    fbSyncStatus: "pending",
    fbLastBatchHandle: "handle_async_1",
  });

  const refreshRes = await syncReviewStatusesFromMeta(db, {
    fetchFn: mockRefreshFetch,
  });
  assert.equal(refreshRes.active, 1);
  assert.equal(refreshRes.failed, 2);
  assert.equal(pRows[0].fbSyncStatus, "active");
  assert.equal(pRows[0].fbCatalogItemId, "fb_item_1");
  assert.equal(pRows[3].fbSyncStatus, "failed");
  assert.match(pRows[3].fbSyncError, /Image fetch 404/);

  const mockDeleteFetch: typeof fetch = async () =>
    new Response(JSON.stringify({ handles: ["del_1"] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });

  const delRes = await batchDeleteProducts(db, ["SP_OK"], {
    fetchFn: mockDeleteFetch,
  });
  assert.equal(delRes.removed, 1);
  assert.equal(pRows[0].isSyncedToFb, false);
  assert.equal(pRows[0].fbSyncStatus, "not_synced");
  // Showcase item is preserved on delete
  assert.equal(db._rows("shop_mobile_showcase")[0].items.length, 2);
});
