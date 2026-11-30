import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_SHOWCASE_ITEMS,
  ShowcaseConfigUpdateSchema,
  ShowcaseQuickOrderSchema,
} from "../backend/shopShowcase/schema.js";
import {
  createShowcaseQuickOrder,
  getPublicShowcase,
  updateShowcaseConfig,
} from "../backend/shopShowcase/service.js";
import { publicReadCache } from "../backend/cache/readCache.js";

function createMockDb(seedProducts: Record<string, unknown>[] = []) {
  const collections = new Map<string, Record<string, unknown>[]>();
  collections.set("aloha_products", [...seedProducts]);
  collections.set("shop_mobile_showcase", []);
  collections.set("aloha_shop_orders", []);

  const makeCol = (name: string) => {
    if (!collections.has(name)) collections.set(name, []);
    const rows = collections.get(name)!;
    return {
      createIndex: async () => `${name}_idx`,
      findOne: async (query: Record<string, unknown>) => {
        return (
          rows.find((r) =>
            Object.entries(query).every(([k, v]) => r[k] === v)
          ) ?? null
        );
      },
      find: (query: Record<string, unknown>) => ({
        toArray: async () =>
          rows.filter((r) =>
            Object.entries(query).every(([k, v]) => {
              if (v && typeof v === "object" && "$in" in v) {
                return (v as { $in: unknown[] }).$in.includes(r[k]);
              }
              return r[k] === v;
            })
          ),
      }),
      updateOne: async (
        filter: Record<string, unknown>,
        update: { $set?: Record<string, unknown> },
        opts?: { upsert?: boolean }
      ) => {
        const idx = rows.findIndex((r) =>
          Object.entries(filter).every(([k, v]) => r[k] === v)
        );
        if (idx >= 0) {
          rows[idx] = { ...rows[idx], ...(update.$set || {}) };
        } else if (opts?.upsert) {
          rows.push({ ...filter, ...(update.$set || {}) });
        }
        return { acknowledged: true };
      },
      insertOne: async (doc: Record<string, unknown>) => {
        const insertedId = `mock_${rows.length + 1}`;
        rows.push({ ...doc, _id: insertedId });
        return { insertedId };
      },
    };
  };

  return {
    collection: (name: string) => makeCol(name),
  } as unknown as import("mongodb").Db;
}

describe("shopShowcase schema validation", () => {
  it("accepts valid config and rejects > MAX_SHOWCASE_ITEMS", () => {
    const valid = ShowcaseConfigUpdateSchema.safeParse({
      pageTitle: "Ưu đãi",
      promoEnabled: true,
      items: [{ productMa: "SP01", enabled: true, sortOrder: 0 }],
    });
    assert.equal(valid.success, true);

    const tooMany = ShowcaseConfigUpdateSchema.safeParse({
      pageTitle: "Ưu đãi",
      items: Array.from({ length: MAX_SHOWCASE_ITEMS + 1 }, (_, i) => ({
        productMa: `SP${i}`,
        enabled: true,
        sortOrder: i,
      })),
    });
    assert.equal(tooMany.success, false);
  });

  it("rejects unsafe media URL schemes", () => {
    const bad = ShowcaseConfigUpdateSchema.safeParse({
      pageTitle: "Ưu đãi",
      items: [
        {
          productMa: "SP01",
          verticalMediaUrl: "javascript:alert(1)",
        },
      ],
    });
    assert.equal(bad.success, false);
  });

  it("validates VN phone and quantity in quick order", () => {
    const ok = ShowcaseQuickOrderSchema.safeParse({
      requestId: "req-12345678",
      productMa: "SP01",
      quantity: 2,
      customerName: "Nguyễn Văn A",
      customerPhone: "0912345678",
      province: "Hà Nội",
      ward: "Phường Dịch Vọng",
    });
    assert.equal(ok.success, true);

    const badPhone = ShowcaseQuickOrderSchema.safeParse({
      requestId: "req-12345678",
      productMa: "SP01",
      quantity: 1,
      customerName: "Nguyễn Văn A",
      customerPhone: "123",
      province: "Hà Nội",
      ward: "Phường Dịch Vọng",
    });
    assert.equal(badPhone.success, false);
  });
});

describe("shopShowcase service & idempotency", () => {
  it("rejects missing productMa and hydrates enabled products in order", async () => {
    await publicReadCache.invalidate("showcase");
    const db = createMockDb([
      { ma: "SP01", ten: "Chậu gốm A", giaWeb: 250000, ton: 5, anh: "/a.jpg" },
      { ma: "SP02", ten: "Chậu gốm B", giaWeb: 180000, ton: 0, anh: "/b.jpg" },
      { ma: "SP03", ten: "Chậu gốm C", giaWeb: 300000, ton: 10, anh: "/c.jpg" },
    ]);

    const badUpdate = await updateShowcaseConfig(
      db,
      {
        pageTitle: "Test",
        promoBannerText: "",
        promoEnabled: false,
        hideOutOfStock: false,
        items: [{ productMa: "NO_SUCH", enabled: true, sortOrder: 0, customTitle: "", customSubtitle: "", badgeText: "", verticalMediaUrl: "", ctaLabel: "Mua ngay" }],
      },
      "admin"
    );
    assert.equal(badUpdate.ok, false);

    const okUpdate = await updateShowcaseConfig(
      db,
      {
        pageTitle: "Ưu đãi hot",
        promoBannerText: "Freeship",
        promoEnabled: true,
        hideOutOfStock: true,
        items: [
          { productMa: "SP03", enabled: true, sortOrder: 0, customTitle: "Chậu C Hot", customSubtitle: "", badgeText: "Top 1", verticalMediaUrl: "", ctaLabel: "Đặt ngay" },
          { productMa: "SP02", enabled: true, sortOrder: 1, customTitle: "", customSubtitle: "", badgeText: "", verticalMediaUrl: "", ctaLabel: "Đặt ngay" },
          { productMa: "SP01", enabled: false, sortOrder: 2, customTitle: "", customSubtitle: "", badgeText: "", verticalMediaUrl: "", ctaLabel: "Đặt ngay" },
        ],
      },
      "admin"
    );
    assert.equal(okUpdate.ok, true);

    const pub = await getPublicShowcase(db);
    assert.equal(pub.items.length, 1);
    assert.equal(pub.items[0].productMa, "SP03");
    assert.equal(pub.items[0].displayTitle, "Chậu C Hot");
    assert.equal(pub.items[0].price, 300000);
  });

  it("enforces idempotency on quick order creation", async () => {
    const db = createMockDb([
      { ma: "SP01", ten: "Chậu gốm A", giaWeb: 250000, ton: 5, anh: "/a.jpg" },
    ]);

    const payload = {
      requestId: "req-idemp-0001",
      productMa: "SP01",
      quantity: 2,
      variantLabel: "",
      customerName: "Trần Thị B",
      customerPhone: "0987654321",
      province: "TP Hồ Chí Minh",
      district: "Quận 1",
      ward: "Phường Bến Nghé",
      shippingAddress: "12 Lê Lợi",
      customerNote: "",
    };

    const first = await createShowcaseQuickOrder(db, payload);
    assert.equal(first.ok, true);
    if (!first.ok) return;
    assert.equal(first.total, 500000);
    assert.equal(first.replayed, undefined);

    const replay = await createShowcaseQuickOrder(db, payload);
    assert.equal(replay.ok, true);
    if (!replay.ok) return;
    assert.equal(replay.orderCode, first.orderCode);
    assert.equal(replay.replayed, true);

    const conflict = await createShowcaseQuickOrder(db, {
      ...payload,
      quantity: 3,
    });
    assert.equal(conflict.ok, false);
    if (conflict.ok) return;
    assert.equal(conflict.status, 409);
  });
});
