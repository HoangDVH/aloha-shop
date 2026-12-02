import type { Express, Response } from "express";
import type { Db } from "mongodb";
import {
  checkSameOrigin,
  requireActive,
  requireAuth,
  requireManager,
  type AuthRequest,
  type GetDb,
} from "../auth/middleware.js";
import { clientIpFromReq, rateLimitAllow } from "../shopRateLimit.js";
import { setShopCors } from "../shopOrders/orderRouteShared.js";
import {
  ShowcaseConfigUpdateSchema,
  ShowcaseQuickOrderSchema,
  ShowcaseQuoteSchema,
} from "./schema.js";
import { listAdminShowcasePromotions } from "./quoteHelper.js";
import {
  createShowcaseQuickOrder,
  getAdminShowcaseConfig,
  getAdminShowcaseProductMap,
  getPublicShowcase,
  getPublicShowcaseProduct,
  quoteShowcaseOrder,
  updateShowcaseConfig,
} from "./service.js";

export function registerShopShowcaseRoutes(
  app: Express,
  getOpsDb: GetDb,
  getShopDb: () => Promise<Db>
) {
  const adminGuards = [requireAuth(getOpsDb), requireActive, requireManager];

  app.options("/api/shop/showcase", (req, res) => {
    setShopCors(req, res);
    res.sendStatus(204);
  });

  app.options("/api/shop/showcase/quick-order", (req, res) => {
    setShopCors(req, res);
    res.sendStatus(204);
  });

  app.options("/api/shop/showcase/quote", (req, res) => {
    setShopCors(req, res);
    res.sendStatus(204);
  });

  app.get("/api/shop/showcase", async (req, res: Response) => {
    setShopCors(req, res);
    try {
      const shopDb = await getShopDb();
      const data = await getPublicShowcase(shopDb);
      res.json({ ok: true, ...data });
    } catch {
      res.status(500).json({ error: "Không tải được danh sách sản phẩm" });
    }
  });

  app.get("/api/shop/showcase/:ma", async (req, res: Response) => {
    setShopCors(req, res);
    const ma = String(req.params.ma || "").trim();
    if (!ma) {
      return res.status(400).json({ error: "Thiếu mã sản phẩm" });
    }
    try {
      const shopDb = await getShopDb();
      const data = await getPublicShowcaseProduct(shopDb, ma);
      if (!data) {
        return res.status(404).json({ error: "Sản phẩm không tồn tại hoặc đang ẩn" });
      }
      return res.json({ ok: true, ...data });
    } catch {
      return res.status(500).json({ error: "Không tải được sản phẩm" });
    }
  });

  app.post("/api/shop/showcase/quote", async (req, res: Response) => {
    setShopCors(req, res);
    const parsed = ShowcaseQuoteSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || "Thông tin báo giá không hợp lệ",
      });
    }

    const ip = clientIpFromReq(req);
    if (!(await rateLimitAllow(`showcase-quote:${ip}`, 60, 60_000))) {
      return res.status(429).json({
        error: "Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.",
      });
    }

    try {
      const [shopDb, mainDb] = await Promise.all([getShopDb(), getOpsDb()]);
      const result = await quoteShowcaseOrder(shopDb, parsed.data, mainDb);
      if (result.ok === false) {
        return res.status(result.status).json({ error: result.error });
      }
      return res.json({ ok: true, quote: result.quote });
    } catch {
      return res.status(500).json({ error: "Không tính được phí ship và ưu đãi" });
    }
  });

  app.post(
    "/api/shop/showcase/quick-order",
    checkSameOrigin,
    async (req, res: Response) => {
      setShopCors(req, res);
      const parsed = ShowcaseQuickOrderSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: parsed.error.issues[0]?.message || "Thông tin đặt hàng không hợp lệ",
        });
      }

      const ip = clientIpFromReq(req);
      if (!(await rateLimitAllow(`showcase-quick-order:${ip}`, 12, 15 * 60_000))) {
        return res.status(429).json({
          error: "Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.",
        });
      }

      try {
        const [shopDb, mainDb] = await Promise.all([getShopDb(), getOpsDb()]);
        const result = await createShowcaseQuickOrder(shopDb, parsed.data, mainDb);
        if (result.ok === false) {
          return res.status(result.status).json({ error: result.error });
        }
        return res.status(result.replayed ? 200 : 201).json(result);
      } catch {
        return res.status(500).json({
          error: "Chưa tạo được đơn hàng. Vui lòng thử lại hoặc liên hệ hotline.",
        });
      }
    }
  );

  app.get("/api/shop/admin/showcase", ...adminGuards, async (_req: AuthRequest, res: Response) => {
    try {
      const shopDb = await getShopDb();
      const [config, activePromotions] = await Promise.all([
        getAdminShowcaseConfig(shopDb),
        listAdminShowcasePromotions(shopDb).catch(() => []),
      ]);
      const allCodes = config.items.flatMap((i) => [
        i.productMa,
        ...(Array.isArray(i.packages)
          ? i.packages.map((p) => String(p.productMa || "").trim()).filter(Boolean)
          : []),
      ]);
      const productDetails = await getAdminShowcaseProductMap(shopDb, allCodes).catch(() => ({}));
      res.json({ ok: true, config, activePromotions, productDetails });
    } catch {
      res.status(500).json({ error: "Không tải được cấu hình trang 1 sản phẩm" });
    }
  });

  app.put("/api/shop/admin/showcase", ...adminGuards, async (req: AuthRequest, res: Response) => {
    const parsed = ShowcaseConfigUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || "Dữ liệu cấu hình không hợp lệ",
      });
    }

    try {
      const shopDb = await getShopDb();
      const actor = String(req.auth?.username || req.auth?.userId || "admin");
      const result = await updateShowcaseConfig(shopDb, parsed.data, actor);
      if (result.ok === false) {
        return res.status(400).json({ error: result.error });
      }
      const allCodes = result.config.items.flatMap((i) => [
        i.productMa,
        ...(Array.isArray(i.packages)
          ? i.packages.map((p) => String(p.productMa || "").trim()).filter(Boolean)
          : []),
      ]);
      const productDetails = await getAdminShowcaseProductMap(shopDb, allCodes).catch(() => ({}));
      return res.json({
        ok: true,
        config: result.config,
        productDetails,
        autoAddedMas: result.autoAddedMas,
      });
    } catch {
      return res.status(500).json({ error: "Không lưu được cấu hình trang 1 sản phẩm" });
    }
  });
}
