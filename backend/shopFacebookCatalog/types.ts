export const PRODUCTS_COL = "aloha_products";
export const FB_CATALOG_SYNC_COL = "aloha_shop_fb_catalog";
export const FB_CATALOG_BRAND = "ALOHA Thế Giới Chậu Cây";
export const FB_BATCH_CHUNK_SIZE = 100;

export type FbSyncStatus =
  | "not_synced"
  | "active"
  | "pending"
  | "failed"
  | "needs_republish";

export type FbCatalogTab = "all" | FbSyncStatus;

export type FbRepublishSubFilter =
  | "all"
  | "low_stock"
  | "missing_description"
  | "missing_image"
  | "ready";

export type FbValidationFlags = {
  missingImage: boolean;
  missingPrice: boolean;
  missingDescription: boolean;
  lowStock: boolean;
  allCapsTitle: boolean;
  readyToPublish: boolean;
};

export type MetaCatalogItemData = {
  retailer_id: string;
  item_group_id?: string;
  name: string;
  description: string;
  availability: "in stock" | "out of stock";
  condition: "new";
  price: string;
  sale_price?: string;
  url: string;
  image_url: string;
  additional_image_urls?: string[];
  brand: string;
  inventory: number;
};

export type FbProductValidation = {
  valid: boolean;
  issues: string[];
  warnings: string[];
  flags: FbValidationFlags;
  metaItem: MetaCatalogItemData | null;
};

export type FbCatalogCounts = {
  all: number;
  active: number;
  failed: number;
  pending: number;
  needs_republish: number;
  not_synced: number;
};

export type FbRepublishSubCounts = {
  all: number;
  low_stock: number;
  missing_description: number;
  missing_image: number;
  ready: number;
};

export type FbCatalogListItem = {
  productId: string;
  ma: string;
  ten: string;
  dvt: string;
  nhom: string;
  nhomPath: string;
  anh: string;
  additionalImageCount: number;
  price: number;
  salePrice: number | null;
  inventory: number;
  inStock: boolean;
  attributes: Array<{ attributeName: string; attributeValue: string }>;
  itemGroupId: string | null;
  description: string;
  fbDescription: string;
  fbInventory: number | null;
  isSyncedToFb: boolean;
  fbSyncStatus: FbSyncStatus;
  fbCatalogItemId: string;
  fbSyncError: string;
  fbLastSyncedAt: string | null;
  fbNeedsRepublishReason: string;
  previewUrl: string;
  validationIssues: string[];
  validationWarnings: string[];
  flags: FbValidationFlags;
};

export type BatchSyncResult = {
  ok: boolean;
  requested: number;
  submitted: number;
  succeeded: number;
  failed: number;
  showcaseAdded: number;
  handles: string[];
  errors: Array<{ productId: string; error: string }>;
};

export type RefreshStatusResult = {
  ok: boolean;
  fetched: number;
  matched: number;
  active: number;
  pending: number;
  failed: number;
};
