"use client";

import { useEffect, useState } from "react";
import { Button, InputNumber, Modal, Popover, Radio } from "antd";
import { CheckCircle2, Pencil } from "lucide-react";
import type { FbCatalogListItem } from "./types";

type DraftRow = {
  productId: string;
  ma: string;
  ten: string;
  dvt: string;
  anh: string;
  additionalImageCount: number;
  description: string;
  inventory: number;
};

export function FbCatalogEditModal({
  open,
  items,
  onClose,
  onSaveAndPublish,
  saving,
}: {
  open: boolean;
  items: FbCatalogListItem[];
  onClose: () => void;
  onSaveAndPublish: (
    patches: Array<{ productId: string; fbDescription: string; fbInventory: number }>
  ) => Promise<void>;
  saving: boolean;
}) {
  const [rows, setRows] = useState<DraftRow[]>([]);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkValue, setBulkValue] = useState<number | null>(10);
  const [bulkMode, setBulkMode] = useState<"zero_only" | "all">("zero_only");

  useEffect(() => {
    if (!open) return;
    setRows(
      items.map((it) => ({
        productId: it.productId,
        ma: it.ma,
        ten: it.ten,
        dvt: it.dvt,
        anh: it.anh,
        additionalImageCount: it.additionalImageCount,
        description: it.fbDescription || it.description || "",
        inventory: Math.max(0, it.inventory),
      }))
    );
  }, [open, items]);

  const applyBulkStock = () => {
    const val = Math.max(0, Math.floor(Number(bulkValue) || 0));
    setRows((prev) =>
      prev.map((r) =>
        bulkMode === "all" || r.inventory <= 0 ? { ...r, inventory: val } : r
      )
    );
    setBulkOpen(false);
  };

  const handleSave = async () => {
    await onSaveAndPublish(
      rows.map((r) => ({
        productId: r.productId,
        fbDescription: r.description,
        fbInventory: r.inventory,
      }))
    );
    onClose();
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      title={
        <div className="flex flex-wrap items-center justify-between gap-3 pr-6">
          <span className="text-base font-bold text-slate-900">
            Sửa hàng hóa ({rows.length})
          </span>
          <Popover
            open={bulkOpen}
            onOpenChange={setBulkOpen}
            trigger="click"
            placement="bottomRight"
            content={
              <div className="w-[290px] space-y-3 p-1">
                <div className="text-sm font-bold text-slate-800">
                  Điều chỉnh tồn hàng loạt
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-600">Nhập tồn kho</span>
                  <InputNumber
                    min={0}
                    max={999999}
                    size="small"
                    value={bulkValue}
                    onChange={(v) => setBulkValue(v)}
                    className="w-28"
                  />
                </div>
                <Radio.Group
                  value={bulkMode}
                  onChange={(e) => setBulkMode(e.target.value)}
                  className="flex flex-col gap-1.5"
                >
                  <Radio value="zero_only" className="text-xs">
                    Chỉ áp dụng cho hàng hóa có tồn ≤ 0
                  </Radio>
                  <Radio value="all" className="text-xs">
                    Áp dụng cho tất cả hàng hóa
                  </Radio>
                </Radio.Group>
                <div className="flex justify-end gap-2 border-t border-slate-100 pt-2">
                  <Button size="small" onClick={() => setBulkOpen(false)}>
                    Bỏ qua
                  </Button>
                  <Button type="primary" size="small" onClick={applyBulkStock}>
                    Lưu
                  </Button>
                </div>
              </div>
            }
          >
            <button
              type="button"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-600 hover:text-sky-700"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>Điều chỉnh tồn hàng loạt</span>
            </button>
          </Popover>
        </div>
      }
      width={920}
      footer={
        <div className="flex justify-end gap-2">
          <Button onClick={onClose} disabled={saving}>
            Huỷ
          </Button>
          <Button
            type="primary"
            loading={saving}
            disabled={!rows.length}
            onClick={() => void handleSave()}
          >
            Lưu và đăng hàng hóa
          </Button>
        </div>
      }
      destroyOnHidden
    >
      <div className="max-h-[440px] overflow-auto rounded-xl border border-slate-200">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 z-10 border-b border-slate-200 bg-sky-50/70 text-[11px] font-semibold text-slate-700">
            <tr>
              <th className="w-16 px-3 py-2.5">Ảnh</th>
              <th className="w-56 px-3 py-2.5">Tên</th>
              <th className="px-3 py-2.5">Mô tả đẩy Facebook</th>
              <th className="w-36 px-3 py-2.5 text-right">Tồn kho</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.productId} className="align-top">
                <td className="px-3 py-3">
                  <div className="relative h-12 w-12 overflow-hidden rounded-lg bg-slate-100 ring-1 ring-slate-200">
                    {r.anh ? (
                      <img src={r.anh} alt={r.ten} className="h-full w-full object-cover" />
                    ) : null}
                    {r.additionalImageCount > 0 ? (
                      <span className="absolute inset-0 flex items-center justify-center bg-black/35 text-[11px] font-bold text-white">
                        +{r.additionalImageCount}
                      </span>
                    ) : null}
                  </div>
                </td>
                <td className="px-3 py-3">
                  <div className="font-semibold text-slate-900">{r.ten}</div>
                  {r.dvt ? (
                    <div className="text-[11px] text-sky-600">({r.dvt})</div>
                  ) : null}
                  <div className="mt-0.5 font-mono text-[11px] text-slate-400">{r.ma}</div>
                </td>
                <td className="px-3 py-3">
                  <textarea
                    rows={3}
                    value={r.description}
                    onChange={(e) => {
                      const val = e.target.value;
                      setRows((prev) =>
                        prev.map((x) =>
                          x.productId === r.productId ? { ...x, description: val } : x
                        )
                      );
                    }}
                    placeholder="Nhập mô tả chuẩn bán hàng (không chứa HTML, khác tên sản phẩm)..."
                    className="w-full rounded-lg border border-slate-300 p-2 text-xs text-slate-800 outline-none focus:border-[#2D5A27]"
                  />
                </td>
                <td className="px-3 py-3">
                  <div className="flex items-center justify-end gap-1.5">
                    <InputNumber
                      min={0}
                      max={999999}
                      size="small"
                      value={r.inventory}
                      onChange={(v) => {
                        const nextVal = Math.max(0, Math.floor(Number(v) || 0));
                        setRows((prev) =>
                          prev.map((x) =>
                            x.productId === r.productId ? { ...x, inventory: nextVal } : x
                          )
                        );
                      }}
                      className="w-24"
                    />
                    <CheckCircle2
                      className={`h-4 w-4 shrink-0 ${
                        r.inventory > 0 ? "text-emerald-600" : "text-slate-300"
                      }`}
                    />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Modal>
  );
}
