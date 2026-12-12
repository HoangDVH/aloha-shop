import { adminFetch } from "@/components/admin/api/adminFetch";
import type {
  FbBatchSyncResponse,
  FbCatalogCounts,
  FbCatalogListResponse,
  FbCatalogTab,
  FbPickerResponse,
  FbRefreshStatusResponse,
  FbRepublishSubFilter,
} from "./types";

export const fbCatalogKeys = {
  all: ["admin", "facebook-catalog"] as const,
  list: (params: {
    q: string;
    status: FbCatalogTab;
    subFilter: FbRepublishSubFilter;
    page: number;
    limit: number;
  }) => ["admin", "facebook-catalog", "list", params] as const,
  summary: ["admin", "facebook-catalog", "summary"] as const,
  picker: (q: string, categoryIds: number[]) =>
    ["admin", "facebook-catalog", "picker", q, categoryIds.join(",")] as const,
};

export function fetchFbCatalogCounts(): Promise<{
  ok: boolean;
  counts: FbCatalogCounts;
}> {
  return adminFetch<{ ok: boolean; counts: FbCatalogCounts }>(
    "/api/shop/admin/facebook-catalog/counts"
  );
}

export function fetchFbCatalogList(params: {
  q: string;
  status: FbCatalogTab;
  subFilter: FbRepublishSubFilter;
  page: number;
  limit: number;
}): Promise<FbCatalogListResponse> {
  const qs = new URLSearchParams({
    q: params.q,
    status: params.status,
    subFilter: params.subFilter,
    page: String(params.page),
    limit: String(params.limit),
  });
  return adminFetch<FbCatalogListResponse>(`/api/shop/admin/facebook-catalog?${qs}`);
}

export function fetchFbCatalogPicker(params: {
  q: string;
  categoryIds: number[];
  limit?: number;
}): Promise<FbPickerResponse> {
  const qs = new URLSearchParams({
    q: params.q,
    categoryIds: params.categoryIds.join(","),
    limit: String(params.limit || 80),
  });
  return adminFetch<FbPickerResponse>(
    `/api/shop/admin/facebook-catalog/picker?${qs}`
  );
}

export function syncFbCatalogProducts(
  productIds: string[]
): Promise<FbBatchSyncResponse> {
  return adminFetch<FbBatchSyncResponse>("/api/shop/admin/facebook-catalog/sync", {
    method: "POST",
    body: JSON.stringify({ productIds }),
  });
}

export function removeFbCatalogProducts(
  productIds: string[]
): Promise<{ ok: true; removed: number; handles: string[] }> {
  return adminFetch("/api/shop/admin/facebook-catalog/remove", {
    method: "POST",
    body: JSON.stringify({ productIds }),
  });
}

export function refreshFbCatalogStatuses(): Promise<FbRefreshStatusResponse> {
  return adminFetch<FbRefreshStatusResponse>(
    "/api/shop/admin/facebook-catalog/refresh-status",
    { method: "POST", body: JSON.stringify({}) }
  );
}

export function patchFbCatalogItems(payload: {
  items: Array<{
    productId: string;
    fbDescription?: string;
    fbInventory?: number | null;
  }>;
  publish?: boolean;
}): Promise<{ ok: boolean; updated: number; sync?: FbBatchSyncResponse }> {
  return adminFetch("/api/shop/admin/facebook-catalog/items", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}
