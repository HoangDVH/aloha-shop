"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Modal, Pagination } from "antd";
import {
  CheckCircle2,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Trash2,
  UploadCloud,
  AlertTriangle,
} from "lucide-react";
import { toast } from "@/components/admin/toast";
import { isPageVisible } from "@/lib/sharedSseLeader";
import {
  fbCatalogKeys,
  fetchFbCatalogList,
  patchFbCatalogItems,
  refreshFbCatalogStatuses,
  removeFbCatalogProducts,
  syncFbCatalogProducts,
} from "./api";
import { FbCatalogEditModal } from "./FbCatalogEditModal";
import { FbCatalogPublishModal } from "./FbCatalogPublishModal";
import { FbCatalogTable } from "./FbCatalogTable";
import type {
  FbCatalogListItem,
  FbCatalogTab,
  FbRepublishSubFilter,
} from "./types";

const TABS: Array<{ key: FbCatalogTab; label: string; countClass?: string }> = [
  { key: "all", label: "Tất cả" },
  { key: "active", label: "Hoạt động", countClass: "bg-emerald-50 text-emerald-700" },
  { key: "failed", label: "Thất bại", countClass: "bg-red-50 text-red-700" },
  { key: "pending", label: "Chờ duyệt", countClass: "bg-sky-50 text-sky-700" },
  {
    key: "needs_republish",
    label: "Cần đăng lại",
    countClass: "bg-amber-50 text-amber-700",
  },
  { key: "not_synced", label: "Chưa đăng", countClass: "bg-slate-100 text-slate-600" },
];

const REPUBLISH_SUB_FILTERS: Array<{
  key: FbRepublishSubFilter;
  label: string;
}> = [
  { key: "all", label: "Tất cả" },
  { key: "low_stock", label: "Tồn nhỏ hơn 1" },
  { key: "missing_description", label: "Thiếu mô tả" },
  { key: "missing_image", label: "Thiếu ảnh" },
  { key: "ready", label: "Đạt điều kiện đăng" },
];

export function FacebookCatalogAdmin() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<FbCatalogTab>("all");
  const [subFilter, setSubFilter] = useState<FbRepublishSubFilter>("all");
  const [draftSearch, setDraftSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [publishModalOpen, setPublishModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [editItems, setEditItems] = useState<FbCatalogListItem[]>([]);
  const [removeTargetIds, setRemoveTargetIds] = useState<string[] | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setAppliedSearch(draftSearch.trim());
      setPage(1);
    }, 280);
    return () => clearTimeout(t);
  }, [draftSearch]);

  const listQuery = useQuery({
    queryKey: fbCatalogKeys.list({
      q: appliedSearch,
      status: tab,
      subFilter,
      page,
      limit,
    }),
    queryFn: () =>
      fetchFbCatalogList({
        q: appliedSearch,
        status: tab,
        subFilter,
        page,
        limit,
      }),
    placeholderData: (prev) => prev,
  });

  const data = listQuery.data;
  const rows = data?.items || [];
  const counts = data?.counts || {
    all: 0,
    active: 0,
    failed: 0,
    pending: 0,
    needs_republish: 0,
    not_synced: 0,
  };
  const subCounts = data?.republishSubCounts || {
    all: 0,
    low_stock: 0,
    missing_description: 0,
    missing_image: 0,
    ready: 0,
  };

  const syncMutation = useMutation({
    mutationFn: syncFbCatalogProducts,
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: fbCatalogKeys.all });
      setSelectedIds([]);
      if (res.failed > 0 && res.succeeded === 0) {
        toast.error(
          `Không thể đẩy ${res.failed} sản phẩm: ${res.errors[0]?.error || "Kiểm tra lại dữ liệu"}`
        );
      } else if (res.failed > 0) {
        toast.warning(
          `Đã gửi ${res.succeeded} SP chờ duyệt (${res.failed} SP lỗi — xem chi tiết ở cột Trạng thái)`
        );
      } else {
        toast.success(
          `Đã gửi ${res.succeeded} sản phẩm lên Facebook Catalog` +
            (res.showcaseAdded > 0
              ? ` & tự tạo ${res.showcaseAdded} mục Trang 1 sản phẩm`
              : "")
        );
      }
    },
    onError: (err: Error) => {
      toast.error(err.message || "Đồng bộ lên Facebook thất bại");
    },
    onSettled: () => setBusyId(null),
  });

  const removeMutation = useMutation({
    mutationFn: removeFbCatalogProducts,
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: fbCatalogKeys.all });
      setSelectedIds([]);
      setRemoveTargetIds(null);
      toast.success(`Đã gỡ ${res.removed} sản phẩm khỏi Facebook Catalog`);
    },
    onError: (err: Error) => {
      toast.error(err.message || "Gỡ sản phẩm khỏi Facebook thất bại");
    },
    onSettled: () => setBusyId(null),
  });

  const refreshMutation = useMutation({
    mutationFn: refreshFbCatalogStatuses,
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: fbCatalogKeys.all });
      toast.success(
        `Đã làm mới từ Meta: ${res.active} Hoạt động, ${res.pending} Chờ duyệt, ${res.failed} Thất bại`
      );
    },
    onError: (err: Error) => {
      toast.error(err.message || "Không lấy được trạng thái từ Meta");
    },
  });

  const editMutation = useMutation({
    mutationFn: patchFbCatalogItems,
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: fbCatalogKeys.all });
      setSelectedIds([]);
      const sync = res.sync;
      if (sync) {
        toast.success(
          `Đã lưu & gửi ${sync.succeeded}/${sync.requested} sản phẩm lên Facebook`
        );
      } else {
        toast.success(`Đã cập nhật ${res.updated} sản phẩm`);
      }
    },
    onError: (err: Error) => {
      toast.error(err.message || "Không lưu được chỉnh sửa");
    },
  });

  // Tự động đồng bộ trạng thái từ Meta mỗi 60s khi có sản phẩm đang Chờ duyệt (không cần F5)
  useEffect(() => {
    if (!data?.config?.configured || counts.pending <= 0) return;
    const timer = setInterval(() => {
      if (!isPageVisible() || refreshMutation.isPending) return;
      void refreshFbCatalogStatuses()
        .then(() => qc.invalidateQueries({ queryKey: fbCatalogKeys.all }))
        .catch(() => {});
    }, 60_000);
    return () => clearInterval(timer);
  }, [data?.config?.configured, counts.pending, qc, refreshMutation.isPending]);

  const handleToggleOne = (id: string, checked: boolean) => {
    setSelectedIds((prev) =>
      checked ? [...new Set([...prev, id])] : prev.filter((x) => x !== id)
    );
  };

  const handleToggleAll = (checked: boolean) => {
    const pageIds = rows.map((r) => r.productId);
    if (checked) {
      setSelectedIds((prev) => [...new Set([...prev, ...pageIds])]);
    } else {
      const rm = new Set(pageIds);
      setSelectedIds((prev) => prev.filter((id) => !rm.has(id)));
    }
  };

  const selectedRows = rows.filter((r) => selectedIds.includes(r.productId));
  const isConfigured = data ? data.config.configured : true;

  return (
    <div className="flex h-full min-h-[calc(100vh-56px)] flex-col gap-2.5 p-3 lg:px-5 lg:py-3.5">
      {/* Khối Header + Tabs gộp gọn chuẩn KiotViet */}
      <div className="rounded-xl border border-slate-200/90 bg-white px-4 pt-2.5 pb-2 shadow-2xs">
        {/* Hàng 1: Tiêu đề + Pill Catalog + Ô tìm kiếm */}
        <div className="flex flex-wrap items-center gap-3 pb-2">
          <h1 className="text-[17px] font-bold tracking-tight text-slate-900 lg:hidden">
            Facebook Catalog
          </h1>

          <button
            type="button"
            onClick={() => setSettingsModalOpen(true)}
            title="Xem trạng thái kết nối Meta Catalog"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                isConfigured ? "bg-emerald-500" : "bg-amber-500"
              }`}
            />
            <span>Aloha Thế Giới Chậu Cây</span>
            {!isConfigured ? (
              <span className="text-[11px] font-medium text-amber-700">
                (Chưa cấu hình .env)
              </span>
            ) : null}
          </button>

          <div className="relative w-64 sm:w-80">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={draftSearch}
              onChange={(e) => setDraftSearch(e.target.value)}
              placeholder="Tìm hàng hóa theo tên, mã hàng..."
              className="w-full rounded-lg border border-slate-300 bg-white py-1 pl-8 pr-7 text-[13px] text-slate-800 outline-none focus:border-[#2D5A27]"
            />
            {draftSearch ? (
              <button
                type="button"
                onClick={() => setDraftSearch("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600"
              >
                ✕
              </button>
            ) : null}
          </div>
        </div>

        {/* Hàng 2: Tabs trạng thái bên trái + Nút thao tác bên phải */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-1">
          <div className="flex flex-wrap items-center gap-0.5">
            {TABS.map((t) => {
              const active = tab === t.key;
              const countVal = counts[t.key];
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => {
                    setTab(t.key);
                    setPage(1);
                    setSelectedIds([]);
                  }}
                  className={`flex items-center gap-1.5 border-b-2 px-2.5 py-2 text-[13px] font-semibold transition ${
                    active
                      ? "border-[#2D5A27] text-[#2D5A27]"
                      : "border-transparent text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <span>{t.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
                      t.countClass || "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {countVal.toLocaleString("vi-VN")}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 py-1">
            <Button
              size="small"
              icon={
                <RefreshCw
                  className={`h-3.5 w-3.5 ${
                    refreshMutation.isPending ? "animate-spin" : ""
                  }`}
                />
              }
              loading={refreshMutation.isPending}
              onClick={() => refreshMutation.mutate()}
            >
              Làm mới từ Meta
            </Button>
            <Button
              size="small"
              type="primary"
              icon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => setPublishModalOpen(true)}
            >
              Đăng hàng hóa
            </Button>
            <Button
              size="small"
              icon={<Settings className="h-3.5 w-3.5" />}
              onClick={() => setSettingsModalOpen(true)}
            >
              Thiết lập
            </Button>
          </div>
        </div>

        {/* Sub-filter pills khi chọn tab Cần đăng lại */}
        {tab === "needs_republish" ? (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2">
            {REPUBLISH_SUB_FILTERS.map((sf) => {
              const active = subFilter === sf.key;
              return (
                <button
                  key={sf.key}
                  type="button"
                  onClick={() => {
                    setSubFilter(sf.key);
                    setPage(1);
                  }}
                  className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold transition ${
                    active
                      ? "border-[#2D5A27] bg-[#EAF3E8] text-[#2D5A27]"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {sf.label} ({subCounts[sf.key]})
                </button>
              );
            })}
          </div>
        ) : null}

        {/* Thanh thao tác hàng loạt khi tick chọn checkbox */}
        {selectedIds.length > 0 ? (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-1.5">
            <span className="text-xs font-semibold text-emerald-900">
              Đã chọn {selectedIds.length} hàng hóa
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="primary"
                size="small"
                icon={<UploadCloud className="h-3.5 w-3.5" />}
                loading={syncMutation.isPending}
                onClick={() => syncMutation.mutate(selectedIds)}
              >
                Đăng / Cập nhật lên Facebook
              </Button>
              {selectedRows.length > 0 ? (
                <Button size="small" onClick={() => setEditItems(selectedRows)}>
                  Chỉnh sửa ({selectedRows.length})
                </Button>
              ) : null}
              <Button
                danger
                size="small"
                icon={<Trash2 className="h-3.5 w-3.5" />}
                loading={removeMutation.isPending}
                onClick={() => setRemoveTargetIds(selectedIds)}
              >
                Gỡ khỏi Facebook
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      {/* Bảng danh sách sản phẩm */}
      <FbCatalogTable
        rows={rows}
        loading={listQuery.isLoading || listQuery.isFetching}
        selectedIds={selectedIds}
        onToggleOne={handleToggleOne}
        onToggleAll={handleToggleAll}
        busyId={busyId}
        onSyncOne={(row) => {
          setBusyId(row.productId);
          syncMutation.mutate([row.productId]);
        }}
        onEditOne={(row) => setEditItems([row])}
        onRemoveOne={(row) => setRemoveTargetIds([row.productId])}
      />

      {/* Phân trang */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs text-slate-600">
        <span>
          Hiển thị {rows.length} / {(data?.total || 0).toLocaleString("vi-VN")} sản phẩm
        </span>
        <Pagination
          size="small"
          current={data?.page || page}
          pageSize={limit}
          total={data?.total || 0}
          showSizeChanger
          pageSizeOptions={["20", "50", "100"]}
          onChange={(nextPage, nextSize) => {
            setPage(nextPage);
            if (nextSize !== limit) setLimit(nextSize);
          }}
        />
      </div>

      {/* Modal Đăng hàng hóa lên Catalog */}
      <FbCatalogPublishModal
        open={publishModalOpen}
        onClose={() => setPublishModalOpen(false)}
        publishing={syncMutation.isPending}
        onPublish={async (ids) => {
          await syncMutation.mutateAsync(ids);
        }}
      />

      {/* Modal Sửa mô tả & Tồn kho */}
      <FbCatalogEditModal
        open={editItems.length > 0}
        items={editItems}
        onClose={() => setEditItems([])}
        saving={editMutation.isPending}
        onSaveAndPublish={async (patches) => {
          await editMutation.mutateAsync({ items: patches, publish: true });
        }}
      />

      {/* Modal Thiết lập / Kiểm tra kết nối Meta */}
      <Modal
        open={settingsModalOpen}
        onCancel={() => setSettingsModalOpen(false)}
        title={<span className="text-base font-bold text-slate-900">Thiết lập kết nối Facebook Catalog</span>}
        width={520}
        footer={
          <Button type="primary" onClick={() => setSettingsModalOpen(false)}>
            Đóng
          </Button>
        }
      >
        <div className="space-y-3 pt-1 text-xs text-slate-700">
          <div
            className={`flex items-center gap-2 rounded-lg border p-3 ${
              isConfigured
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-amber-200 bg-amber-50 text-amber-900"
            }`}
          >
            {isConfigured ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            )}
            <span className="font-semibold">
              {isConfigured
                ? "Đã kết nối Meta Graph API"
                : "Chưa cấu hình META_CATALOG_ID hoặc META_SYSTEM_USER_TOKEN trong .env"}
            </span>
          </div>

          <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div>
              <span className="text-slate-500">Catalog ID: </span>
              <span className="font-mono font-semibold text-slate-900">
                {data?.config?.catalogId || "Chưa thiết lập"}
              </span>
            </div>
            <div>
              <span className="text-slate-500">Graph API: </span>
              <span className="font-mono font-semibold text-slate-900">
                {data?.config?.graphVersion || "v21.0"}
              </span>
            </div>
            <div>
              <span className="text-slate-500">Domain đích (/xem-nhanh/[ma]): </span>
              <span className="font-mono font-semibold text-slate-900">
                {data?.config?.siteUrl || "https://alohathegioichaucay.com"}
              </span>
            </div>
          </div>

          {!isConfigured ? (
            <p className="text-[11px] leading-relaxed text-slate-500">
              Thêm <code>META_CATALOG_ID</code>, <code>META_SYSTEM_USER_TOKEN</code> và{" "}
              <code>NEXT_PUBLIC_SITE_URL</code> vào file <code>.env</code> trên máy chủ API rồi khởi động lại server.
            </p>
          ) : null}
        </div>
      </Modal>

      {/* Modal xác nhận Xóa / Gỡ khỏi Facebook */}
      <Modal
        open={Boolean(removeTargetIds?.length)}
        onCancel={() => setRemoveTargetIds(null)}
        title={<span className="text-base font-bold text-slate-900">Xóa hàng hóa?</span>}
        width={420}
        footer={
          <div className="flex justify-end gap-2">
            <Button
              onClick={() => setRemoveTargetIds(null)}
              disabled={removeMutation.isPending}
            >
              Huỷ
            </Button>
            <Button
              danger
              type="primary"
              loading={removeMutation.isPending}
              onClick={() => {
                if (removeTargetIds?.length) {
                  removeMutation.mutate(removeTargetIds);
                }
              }}
            >
              Xóa
            </Button>
          </div>
        }
      >
        <p className="text-sm text-slate-600">
          Xóa {removeTargetIds?.length || 0} hàng hóa khỏi Catalog{" "}
          <strong className="text-slate-900">
            Products for Aloha Thế Giới Chậu Cây
          </strong>
          {data?.config?.catalogId ? ` (${data.config.catalogId})` : ""}?
        </p>
      </Modal>
    </div>
  );
}
