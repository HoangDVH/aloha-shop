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

export type FbCatalogListResponse = {
  ok: boolean;
  items: FbCatalogListItem[];
  total: number;
  page: number;
  pages: number;
  limit: number;
  counts: FbCatalogCounts;
  republishSubCounts: FbRepublishSubCounts;
  config: {
    configured: boolean;
    catalogId: string;
    siteUrl: string;
    graphVersion: string;
  };
};

export type FbPickerCategory = {
  categoryId: number;
  name: string;
  parentId: number | null;
};

export type FbPickerResponse = {
  ok: boolean;
  items: FbCatalogListItem[];
  total: number;
  categories: FbPickerCategory[];
};

export type FbBatchSyncResponse = {
  ok: boolean;
  requested: number;
  submitted: number;
  succeeded: number;
  failed: number;
  showcaseAdded: number;
  handles: string[];
  errors: Array<{ productId: string; error: string }>;
};

export type FbRefreshStatusResponse = {
  ok: boolean;
  fetched: number;
  matched: number;
  active: number;
  pending: number;
  failed: number;
};
