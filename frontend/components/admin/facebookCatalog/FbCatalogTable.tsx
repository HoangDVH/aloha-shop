"use client";

import { Checkbox, Dropdown, Tooltip, type MenuProps } from "antd";
import {
  AlertCircle,
  ExternalLink,
  ImageOff,
  Loader2,
  MoreHorizontal,
  PackageOpen,
  Pencil,
  RefreshCw,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { AdminTableRowSkeleton } from "@/components/admin/ui/AdminSkeleton";
import type { FbCatalogListItem, FbSyncStatus } from "./types";

function fmtVnd(n: number): string {
  return `${Math.round(Number(n) || 0).toLocaleString("vi-VN")}`;
}

function fmtDateTime(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const STATUS_META: Record<
  FbSyncStatus,
  { label: string; textClass: string }
> = {
  active: { label: "Hoạt động", textClass: "text-emerald-600" },
  pending: { label: "Chờ duyệt", textClass: "text-sky-600" },
  needs_republish: { label: "Cần đăng lại", textClass: "text-slate-800" },
  failed: { label: "Thất bại", textClass: "text-red-600" },
  not_synced: { label: "Chưa đăng", textClass: "text-slate-500" },
};

function buildInlineIssueHint(row: FbCatalogListItem): string[] {
  const hints: string[] = [];
  if (row.flags.lowStock) hints.push("Tồn nhỏ hơn 1");
  if (row.flags.missingDescription) hints.push("Thiếu mô tả");
  if (row.flags.missingImage) hints.push("Thiếu ảnh");
  if (row.flags.missingPrice) hints.push("Chưa có giá web");
  return hints;
}

export function FbCatalogTable({
  rows,
  loading,
  selectedIds,
  onToggleOne,
  onToggleAll,
  busyId,
  onSyncOne,
  onEditOne,
  onRemoveOne,
}: {
  rows: FbCatalogListItem[];
  loading: boolean;
  selectedIds: string[];
  onToggleOne: (id: string, checked: boolean) => void;
  onToggleAll: (checked: boolean) => void;
  busyId: string | null;
  onSyncOne: (row: FbCatalogListItem) => void;
  onEditOne: (row: FbCatalogListItem) => void;
  onRemoveOne: (row: FbCatalogListItem) => void;
}) {
  const allChecked =
    rows.length > 0 && rows.every((r) => selectedIds.includes(r.productId));
  const someChecked =
    !allChecked && rows.some((r) => selectedIds.includes(r.productId));

  return (
    <div className="min-h-0 flex-1 overflow-auto rounded-xl border border-slate-200 bg-white">
      <table className="w-full min-w-[920px] text-left text-[13px]">
        <thead className="sticky top-0 z-10 border-b border-slate-200 bg-[#EEF5FC] text-[12px] font-semibold text-slate-700">
          <tr>
            <th className="w-10 px-3 py-2.5">
              <Checkbox
                checked={allChecked}
                indeterminate={someChecked}
                onChange={(e) => onToggleAll(e.target.checked)}
              />
            </th>
            <th className="px-3 py-2.5">Hàng hóa</th>
            <th className="w-36 px-3 py-2.5">Trạng thái tồn</th>
            <th className="w-32 px-3 py-2.5 text-right">Giá bán (Web)</th>
            <th className="w-56 px-3 py-2.5">Trạng thái</th>
            <th className="w-36 px-3 py-2.5 text-right">Thao tác</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {loading && rows.length === 0 ? (
            <>
              {Array.from({ length: 8 }, (_, idx) => (
                <AdminTableRowSkeleton key={idx} cols={6} />
              ))}
            </>
          ) : rows.length === 0 ? (
            <tr>
              <td colSpan={6} className="px-4 py-16 text-center">
                <div className="mx-auto flex max-w-sm flex-col items-center">
                  <PackageOpen className="mb-2.5 h-12 w-12 text-sky-500/60" />
                  <p className="text-sm font-semibold text-slate-700">
                    Chưa có hàng hóa trên Catalog
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Bấm &quot;Đăng hàng hóa&quot; hoặc chuyển sang tab &quot;Chưa đăng&quot; để đẩy sản phẩm lên Facebook.
                  </p>
                </div>
              </td>
            </tr>
          ) : (
            rows.map((row) => {
              const checked = selectedIds.includes(row.productId);
              const meta = STATUS_META[row.fbSyncStatus];
              const inlineHints = buildInlineIssueHint(row);
              const isRowBusy = busyId === row.productId;
              const syncedAtText = fmtDateTime(row.fbLastSyncedAt);

              const menuItems: MenuProps["items"] = [
                {
                  key: "edit",
                  icon: <Pencil className="h-3.5 w-3.5" />,
                  label: "Chỉnh sửa mô tả & tồn",
                  onClick: () => onEditOne(row),
                },
                {
                  key: "preview",
                  icon: <ExternalLink className="h-3.5 w-3.5" />,
                  label: "Xem Trang 1 sản phẩm",
                  onClick: () => {
                    window.open(row.previewUrl, "_blank", "noopener,noreferrer");
                  },
                },
                ...(row.isSyncedToFb
                  ? [
                      { type: "divider" as const },
                      {
                        key: "remove",
                        danger: true,
                        icon: <Trash2 className="h-3.5 w-3.5" />,
                        label: "Gỡ khỏi Facebook",
                        onClick: () => onRemoveOne(row),
                      },
                    ]
                  : []),
              ];

              return (
                <tr
                  key={row.productId}
                  className={`group transition hover:bg-slate-50/90 ${
                    checked ? "bg-emerald-50/40" : ""
                  }`}
                >
                  <td className="px-3 py-2 align-middle">
                    <Checkbox
                      checked={checked}
                      onChange={(e) => onToggleOne(row.productId, e.target.checked)}
                    />
                  </td>

                  {/* Hàng hóa */}
                  <td className="px-3 py-2 align-middle">
                    <div className="flex items-center gap-2.5">
                      <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-md bg-slate-100 ring-1 ring-slate-200">
                        {row.anh ? (
                          <img
                            src={row.anh}
                            alt={row.ten}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-slate-400">
                            <ImageOff className="h-4 w-4" />
                          </div>
                        )}
                        {row.additionalImageCount > 0 ? (
                          <span className="absolute inset-0 flex items-center justify-center bg-black/35 text-[10px] font-bold text-white">
                            +{row.additionalImageCount}
                          </span>
                        ) : null}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1 text-[13px] font-medium text-slate-900">
                          <span className="break-words">{row.ten}</span>
                          {row.dvt ? (
                            <span className="text-[12px] text-sky-600">
                              ({row.dvt.toUpperCase()})
                            </span>
                          ) : null}
                          <Tooltip title="Mở Trang 1 sản phẩm (/xem-nhanh)" placement="top">
                            <a
                              href={row.previewUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex text-slate-400 hover:text-[#2D5A27]"
                            >
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          </Tooltip>
                        </div>

                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                          <span className="font-mono">{row.ma}</span>
                          {row.itemGroupId ? (
                            <span className="rounded bg-slate-100 px-1.5 py-0.2 text-[10px] text-slate-500">
                              Nhóm: {row.itemGroupId}
                            </span>
                          ) : null}
                          {row.attributes.map((a) => (
                            <span
                              key={`${a.attributeName}-${a.attributeValue}`}
                              className="rounded-full bg-emerald-50 px-1.5 py-0.2 text-[10px] font-medium text-emerald-800"
                            >
                              {a.attributeName}: {a.attributeValue}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  </td>

                  {/* Trạng thái tồn */}
                  <td className="px-3 py-2 align-middle">
                    <div
                      className={`text-[13px] ${
                        row.inStock ? "text-slate-800" : "text-rose-600"
                      }`}
                    >
                      {row.inStock ? "Còn hàng" : "Hết hàng"}
                    </div>
                    <div className="text-[11px] tabular-nums text-slate-400">
                      Tồn: {row.inventory.toLocaleString("vi-VN")}
                      {row.fbInventory != null ? " (đã chỉnh)" : ""}
                    </div>
                  </td>

                  {/* Giá bán */}
                  <td className="px-3 py-2 text-right align-middle tabular-nums">
                    {row.salePrice != null && row.salePrice < row.price ? (
                      <div>
                        <div className="text-[13px] font-semibold text-rose-600">
                          {fmtVnd(row.salePrice)}
                        </div>
                        <div className="text-[11px] text-slate-400 line-through">
                          {fmtVnd(row.price)}
                        </div>
                      </div>
                    ) : (
                      <div className="text-[13px] font-medium text-slate-800">
                        {row.price > 0 ? fmtVnd(row.price) : "0"}
                      </div>
                    )}
                  </td>

                  {/* Trạng thái */}
                  <td className="px-3 py-2 align-middle">
                    <div className="flex items-center gap-1.5">
                      <span className={`text-[13px] font-medium ${meta.textClass}`}>
                        {meta.label}
                      </span>

                      {row.fbSyncStatus === "failed" && row.fbSyncError ? (
                        <Tooltip title={row.fbSyncError} placement="top">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0 cursor-help text-red-600" />
                        </Tooltip>
                      ) : null}
                    </div>

                    {row.fbSyncStatus === "failed" && row.fbSyncError ? (
                      <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-red-600">
                        {row.fbSyncError}
                      </p>
                    ) : null}

                    {(row.fbSyncStatus === "needs_republish" ||
                      row.fbSyncStatus === "not_synced") &&
                    inlineHints.length > 0 ? (
                      <p className="mt-0.5 text-[11px] leading-snug text-amber-700">
                        {inlineHints.join(", ")}
                      </p>
                    ) : row.fbSyncStatus === "needs_republish" &&
                      row.flags.readyToPublish ? (
                      <p className="mt-0.5 text-[11px] font-medium text-emerald-700">
                        Đạt điều kiện đăng
                      </p>
                    ) : null}

                    {syncedAtText ? (
                      <div className="text-[10px] text-slate-400">
                        {syncedAtText}
                      </div>
                    ) : null}
                  </td>

                  {/* Thao tác (Shopify / Shopee style: mềm nhẹ mặc định, nổi đậm khi hover dòng + menu ⋯) */}
                  <td className="px-3 py-2 text-right align-middle">
                    <div className="flex items-center justify-end gap-1.5">
                      {isRowBusy ? (
                        <Loader2 className="h-4 w-4 animate-spin text-[#2D5A27]" />
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => onSyncOne(row)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-emerald-200/90 bg-white px-2.5 py-1 text-xs font-semibold text-[#2D5A27] transition group-hover:border-[#2D5A27] group-hover:bg-[#2D5A27] group-hover:text-white group-hover:shadow-2xs"
                          >
                            {row.isSyncedToFb ? (
                              <RefreshCw className="h-3 w-3" />
                            ) : (
                              <UploadCloud className="h-3 w-3" />
                            )}
                            <span>{row.isSyncedToFb ? "Đăng lại" : "Đăng"}</span>
                          </button>

                          <Dropdown
                            menu={{ items: menuItems }}
                            trigger={["click"]}
                            placement="bottomRight"
                          >
                            <button
                              type="button"
                              aria-label="Thao tác khác"
                              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:border-slate-300 hover:bg-slate-100 hover:text-slate-800"
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </button>
                          </Dropdown>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
