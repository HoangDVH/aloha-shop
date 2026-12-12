"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button, Checkbox, Modal, Popover } from "antd";
import {
  AlertTriangle,
  Info,
  ListFilter,
  PackageOpen,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { fbCatalogKeys, fetchFbCatalogPicker } from "./api";
import type { FbCatalogListItem } from "./types";

function fmtVnd(n: number): string {
  return `${Math.round(Number(n) || 0).toLocaleString("vi-VN")}đ`;
}

export function FbCatalogPublishModal({
  open,
  onClose,
  onPublish,
  publishing,
}: {
  open: boolean;
  onClose: () => void;
  onPublish: (productIds: string[]) => Promise<void>;
  publishing: boolean;
}) {
  const [searchText, setSearchText] = useState("");
  const [categoryPopupOpen, setCategoryPopupOpen] = useState(false);
  const [categorySearch, setCategorySearch] = useState("");
  const [draftCategoryIds, setDraftCategoryIds] = useState<number[]>([]);
  const [selectedItems, setSelectedItems] = useState<FbCatalogListItem[]>([]);
  const [checkedSelectedIds, setCheckedSelectedIds] = useState<string[]>([]);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const pickerQuery = useQuery({
    queryKey: fbCatalogKeys.picker(searchText, draftCategoryIds),
    queryFn: () =>
      fetchFbCatalogPicker({
        q: searchText,
        categoryIds: draftCategoryIds,
        limit: 100,
      }),
    enabled: open,
    staleTime: 30_000,
  });

  const pickerItems = pickerQuery.data?.items || [];
  const categories = pickerQuery.data?.categories || [];

  const filteredCategories = useMemo(() => {
    const q = categorySearch.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter((c) => c.name.toLowerCase().includes(q));
  }, [categories, categorySearch]);

  const addItems = (itemsToAdd: FbCatalogListItem[]) => {
    setSelectedItems((prev) => {
      const map = new Map(prev.map((x) => [x.productId, x]));
      for (const it of itemsToAdd) {
        if (!map.has(it.productId)) map.set(it.productId, it);
      }
      return [...map.values()];
    });
  };

  const removeSelected = (ids: string[]) => {
    const rm = new Set(ids);
    setSelectedItems((prev) => prev.filter((x) => !rm.has(x.productId)));
    setCheckedSelectedIds((prev) => prev.filter((id) => !rm.has(id)));
  };

  const handleApplyCategories = () => {
    addItems(pickerItems);
    setCategoryPopupOpen(false);
  };

  const handleSubmit = async () => {
    if (!selectedItems.length) return;
    await onPublish(selectedItems.map((x) => x.productId));
    setSelectedItems([]);
    setCheckedSelectedIds([]);
    setSearchText("");
    onClose();
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      title={<span className="text-base font-bold text-slate-900">Đăng hàng hóa lên Catalog</span>}
      width={1020}
      footer={
        <div className="flex items-center justify-between pt-1">
          <span className="text-xs text-slate-500">
            Đã chọn <strong className="text-slate-800">{selectedItems.length}</strong> hàng hóa
            (tự tạo mục Trang 1 sản phẩm khi đăng)
          </span>
          <div className="flex items-center gap-2">
            <Button onClick={onClose} disabled={publishing}>
              Huỷ
            </Button>
            <Button
              type="primary"
              loading={publishing}
              disabled={!selectedItems.length}
              onClick={() => void handleSubmit()}
            >
              Đăng hàng hóa ({selectedItems.length})
            </Button>
          </div>
        </div>
      }
      destroyOnHidden
    >
      <div className="grid grid-cols-1 gap-4 pt-2 lg:grid-cols-[1fr_290px]">
        {/* Cột trái: Tìm kiếm + Chọn danh mục + Bảng đã chọn */}
        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[240px] flex-1">
              <div className="flex items-center rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 focus-within:border-[#2D5A27]">
                <Search className="mr-2 h-4 w-4 shrink-0 text-slate-400" />
                <input
                  value={searchText}
                  onFocus={() => setDropdownOpen(true)}
                  onChange={(e) => {
                    setSearchText(e.target.value);
                    setDropdownOpen(true);
                  }}
                  placeholder="Tìm hàng hóa theo tên hoặc mã SKU..."
                  className="w-full bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400"
                />
                {searchText ? (
                  <button
                    type="button"
                    onClick={() => setSearchText("")}
                    className="ml-1 text-xs text-slate-400 hover:text-slate-600"
                  >
                    ✕
                  </button>
                ) : null}
              </div>

              {dropdownOpen && searchText.trim() ? (
                <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-72 overflow-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
                  {pickerQuery.isFetching ? (
                    <div className="px-3 py-4 text-center text-xs text-slate-500">
                      Đang tìm hàng hóa...
                    </div>
                  ) : pickerItems.length === 0 ? (
                    <div className="px-3 py-4 text-center text-xs text-slate-500">
                      Không tìm thấy sản phẩm phù hợp
                    </div>
                  ) : (
                    pickerItems.slice(0, 20).map((it) => {
                      const added = selectedItems.some((s) => s.productId === it.productId);
                      return (
                        <button
                          key={it.productId}
                          type="button"
                          onClick={() => {
                            addItems([it]);
                            setDropdownOpen(false);
                          }}
                          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition hover:bg-emerald-50/70"
                        >
                          <div className="h-9 w-9 shrink-0 overflow-hidden rounded-md bg-slate-100 ring-1 ring-slate-200">
                            {it.anh ? (
                              <img src={it.anh} alt={it.ten} className="h-full w-full object-cover" />
                            ) : null}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-semibold text-slate-800">
                              {it.ten}
                              {it.dvt ? (
                                <span className="ml-1 font-normal text-sky-600">({it.dvt})</span>
                              ) : null}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                              <span className="font-mono">{it.ma}</span>
                              <span>Giá: {fmtVnd(it.price)}</span>
                              <span>Tồn: {it.inventory}</span>
                            </div>
                          </div>
                          <span className="text-[11px] font-semibold text-[#2D5A27]">
                            {added ? "Đã chọn" : "+ Chọn"}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              ) : null}
            </div>

            {/* Chọn theo Danh mục hàng hóa (KiotViet style) */}
            <Popover
              open={categoryPopupOpen}
              onOpenChange={setCategoryPopupOpen}
              trigger="click"
              placement="bottomRight"
              content={
                <div className="w-[300px] space-y-2.5 p-1">
                  <div className="text-sm font-bold text-slate-800">Danh mục hàng hóa</div>
                  <input
                    value={categorySearch}
                    onChange={(e) => setCategorySearch(e.target.value)}
                    placeholder="Tìm nhóm hàng..."
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs outline-none focus:border-[#2D5A27]"
                  />
                  <div className="max-h-56 space-y-1 overflow-auto pr-1">
                    {filteredCategories.map((c) => {
                      const checked = draftCategoryIds.includes(c.categoryId);
                      return (
                        <label
                          key={c.categoryId}
                          className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-xs hover:bg-slate-50"
                        >
                          <Checkbox
                            checked={checked}
                            onChange={(e) => {
                              setDraftCategoryIds((prev) =>
                                e.target.checked
                                  ? [...prev, c.categoryId]
                                  : prev.filter((id) => id !== c.categoryId)
                              );
                            }}
                          />
                          <span className="truncate text-slate-700">{c.name}</span>
                        </label>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-2">
                    <Button
                      size="small"
                      onClick={() => {
                        setDraftCategoryIds([]);
                        setCategoryPopupOpen(false);
                      }}
                    >
                      Huỷ
                    </Button>
                    <Button
                      type="primary"
                      size="small"
                      disabled={!draftCategoryIds.length || pickerQuery.isFetching}
                      onClick={handleApplyCategories}
                    >
                      Thêm nhóm ({pickerItems.length})
                    </Button>
                  </div>
                </div>
              }
            >
              <Button icon={<ListFilter className="h-4 w-4" />} title="Chọn theo danh mục hàng hóa">
                Danh mục {draftCategoryIds.length ? `(${draftCategoryIds.length})` : ""}
              </Button>
            </Popover>

            <Button
              icon={<RefreshCw className={`h-4 w-4 ${pickerQuery.isFetching ? "animate-spin" : ""}`} />}
              onClick={() => void pickerQuery.refetch()}
              title="Làm mới danh sách"
            />

            <span className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700">
              Giá web
            </span>

            {checkedSelectedIds.length > 0 ? (
              <Button
                danger
                size="small"
                icon={<Trash2 className="h-3.5 w-3.5" />}
                onClick={() => removeSelected(checkedSelectedIds)}
              >
                Xóa ({checkedSelectedIds.length})
              </Button>
            ) : null}
          </div>

          {/* Bảng hàng hóa đã chọn */}
          <div className="min-h-[300px] max-h-[360px] overflow-auto rounded-xl border border-slate-200 bg-white">
            {selectedItems.length === 0 ? (
              <div className="flex h-[290px] flex-col items-center justify-center px-4 text-center">
                <PackageOpen className="mb-2 h-11 w-11 text-sky-500/60" />
                <p className="text-sm font-semibold text-slate-700">
                  Bạn chưa chọn hàng hóa nào
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Dùng thanh tìm kiếm hoặc nút Danh mục để chọn hàng hóa đăng lên Catalog
                </p>
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <tr>
                    <th className="w-9 px-3 py-2.5">
                      <Checkbox
                        checked={
                          selectedItems.length > 0 &&
                          checkedSelectedIds.length === selectedItems.length
                        }
                        onChange={(e) =>
                          setCheckedSelectedIds(
                            e.target.checked ? selectedItems.map((x) => x.productId) : []
                          )
                        }
                      />
                    </th>
                    <th className="px-3 py-2.5">Hàng hóa</th>
                    <th className="px-3 py-2.5 text-right">Tồn kho</th>
                    <th className="px-3 py-2.5 text-right">Giá bán</th>
                    <th className="w-16 px-3 py-2.5 text-center">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedItems.map((it) => (
                    <tr key={it.productId} className="hover:bg-slate-50/80">
                      <td className="px-3 py-2">
                        <Checkbox
                          checked={checkedSelectedIds.includes(it.productId)}
                          onChange={(e) =>
                            setCheckedSelectedIds((prev) =>
                              e.target.checked
                                ? [...prev, it.productId]
                                : prev.filter((id) => id !== it.productId)
                            )
                          }
                        />
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2.5">
                          <div className="h-9 w-9 shrink-0 overflow-hidden rounded-md bg-slate-100 ring-1 ring-slate-200">
                            {it.anh ? (
                              <img src={it.anh} alt={it.ten} className="h-full w-full object-cover" />
                            ) : null}
                          </div>
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-slate-800">{it.ten}</div>
                            <div className="font-mono text-[11px] text-slate-400">{it.ma}</div>
                            {!it.flags.readyToPublish ? (
                              <div className="mt-0.5 text-[11px] text-red-600">
                                {it.validationIssues.join("; ")}
                              </div>
                            ) : null}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-slate-700">
                        {it.inventory}
                      </td>
                      <td className="px-3 py-2 text-right font-medium tabular-nums text-slate-800">
                        {fmtVnd(it.price)}
                      </td>
                      <td className="px-3 py-2 text-center">
                        <button
                          type="button"
                          onClick={() => removeSelected([it.productId])}
                          className="text-xs font-medium text-red-600 hover:underline"
                        >
                          Xóa
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Cột phải: Điều kiện đăng hàng hóa (chuẩn KiotViet) */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs text-slate-700">
          <div className="mb-2.5 text-sm font-bold text-slate-900">
            Điều kiện đăng hàng hóa
          </div>
          <ul className="list-disc space-y-1.5 pl-4 leading-relaxed">
            <li>
              Tối đa <strong>500 hàng hóa</strong>/lượt đăng (tự chia batch gửi Meta)
            </li>
            <li>
              Hàng hóa bắt buộc có <strong>hình ảnh</strong> & <strong>giá bán web &gt; 0</strong>
            </li>
            <li>
              <strong>Mô tả</strong> tối đa 5.000 ký tự (tự sinh dự phòng nếu trống)
            </li>
            <li>
              <strong>Tên hàng hóa</strong> ≤ 200 ký tự, hạn chế viết hoa toàn bộ
            </li>
            <li>
              <strong>Hình ảnh</strong> chuẩn HTTPS, khuyến nghị ≥ 500×500 px
            </li>
            <li>
              Link mua từ Live tự trỏ về <strong>Trang 1 sản phẩm</strong> (<code>/xem-nhanh/[ma]</code>)
            </li>
          </ul>

          <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-800">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Các từ khóa như <em>&quot;thuốc&quot;</em>, <em>&quot;kéo&quot;</em> có thể bị AI Meta quét nhầm — nếu bị từ chối hãy kiểm tra cột Lý do lỗi.
            </span>
          </div>

          <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50 p-2.5 text-[11px] text-sky-800">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Hàng hóa khi đăng lên Catalog thường mất <strong>5–15 phút</strong> (tối đa 24h) để Meta duyệt và hiển thị trên Live/Messenger.
            </span>
          </div>
        </div>
      </div>
    </Modal>
  );
}
