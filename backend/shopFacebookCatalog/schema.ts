import { z } from "zod";

export const FbCatalogListQuerySchema = z.object({
  q: z.string().trim().max(120).optional().default(""),
  status: z
    .enum(["all", "active", "failed", "pending", "needs_republish", "not_synced"])
    .optional()
    .default("all"),
  subFilter: z
    .enum(["all", "low_stock", "missing_description", "missing_image", "ready"])
    .optional()
    .default("all"),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(200).optional().default(20),
});

export const FbCatalogPickerQuerySchema = z.object({
  q: z.string().trim().max(120).optional().default(""),
  categoryIds: z.string().trim().max(500).optional().default(""),
  limit: z.coerce.number().int().min(1).max(200).optional().default(60),
});

export const FbCatalogSyncBodySchema = z.object({
  productIds: z
    .array(z.string().trim().min(1).max(120))
    .min(1, "Vui lòng chọn ít nhất 1 sản phẩm")
    .max(500, "Tối đa 500 sản phẩm mỗi lần đồng bộ"),
});

export const FbCatalogRemoveBodySchema = z.object({
  productIds: z
    .array(z.string().trim().min(1).max(120))
    .min(1, "Vui lòng chọn ít nhất 1 sản phẩm")
    .max(500, "Tối đa 500 sản phẩm mỗi lần gỡ"),
});

export const FbCatalogEditItemsSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().trim().min(1).max(120),
        fbDescription: z.string().max(5000).optional(),
        fbInventory: z.number().int().min(0).max(1_000_000).nullable().optional(),
      })
    )
    .min(1)
    .max(200),
  publish: z.boolean().optional().default(false),
});
