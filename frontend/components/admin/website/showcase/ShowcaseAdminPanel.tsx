"use client";

import { useCallback, useEffect, useState } from "react";
import { Button, Card, Empty, Input, Switch, Tag } from "antd";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  ExternalLink,
  Loader2,
  Plus,
  Save,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { adminFetch } from "@/components/admin/api/adminFetch";

type ShowcaseItem = {
  productMa: string;
  enabled: boolean;
  sortOrder: number;
  customTitle: string;
  customSubtitle: string;
  badgeText: string;
  verticalMediaUrl: string;
  ctaLabel: string;
};

type ShowcaseConfig = {
  pageTitle: string;
  promoBannerText: string;
  promoEnabled: boolean;
  hideOutOfStock: boolean;
  items: ShowcaseItem[];
};

type CatalogProduct = {
  ma: string;
  ten: string;
  giaWeb?: number;
  giaBan?: number;
  ton?: number;
  anh?: string;
};

const EMPTY_CONFIG: ShowcaseConfig = {
  pageTitle: "Ưu đãi nổi bật",
  promoBannerText: "Ưu đãi giao nhanh toàn quốc — Đặt hàng chỉ 1 chạm",
  promoEnabled: true,
  hideOutOfStock: false,
  items: [],
};

export function ShowcaseAdminPanel() {
  const [config, setConfig] = useState<ShowcaseConfig>(EMPTY_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [searchQ, setSearchQ] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<CatalogProduct[]>([]);
  const [productMap, setProductMap] = useState<Record<string, CatalogProduct>>({});

  const loadConfig = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminFetch<{ ok: boolean; config: ShowcaseConfig }>(
        "/api/shop/admin/showcase"
      );
      if (res?.config) {
        setConfig({
          pageTitle: res.config.pageTitle || "Ưu đãi nổi bật",
          promoBannerText: res.config.promoBannerText || "",
          promoEnabled: res.config.promoEnabled !== false,
          hideOutOfStock: Boolean(res.config.hideOutOfStock),
          items: Array.isArray(res.config.items) ? res.config.items : [],
        });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không tải được cấu hình");
    } finally {
      setLoading(false);
    }
  }, []);

  const searchCatalog = useCallback(async (q: string) => {
    setSearching(true);
    try {
      const res = await adminFetch<{ items?: CatalogProduct[] }>(
        `/api/shop/admin/products?q=${encodeURIComponent(q)}&limit=16`
      );
      const list = Array.isArray(res?.items) ? res.items : [];
      setSearchResults(list);
      setProductMap((prev) => {
        const next = { ...prev };
        for (const p of list) next[p.ma] = p;
        return next;
      });
    } catch {
      toast.error("Không tìm được sản phẩm trong kho");
    } finally {
      setSearching(false);
    }
  }, []);

  useEffect(() => {
    void loadConfig();
    void searchCatalog("");
  }, [loadConfig, searchCatalog]);

  const addProduct = (prod: CatalogProduct) => {
    if (config.items.some((i) => i.productMa === prod.ma)) {
      toast.info(`Sản phẩm ${prod.ma} đã có trong danh sách`);
      return;
    }
    setConfig((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          productMa: prod.ma,
          enabled: true,
          sortOrder: prev.items.length,
          customTitle: "",
          customSubtitle: "",
          badgeText: "",
          verticalMediaUrl: "",
          ctaLabel: "Đăng ký nhận ưu đãi",
        },
      ],
    }));
    toast.success(`Đã thêm ${prod.ten}`);
  };

  const moveItem = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= config.items.length) return;
    setConfig((prev) => {
      const next = [...prev.items];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return {
        ...prev,
        items: next.map((item, i) => ({ ...item, sortOrder: i })),
      };
    });
  };

  const updateItem = (idx: number, patch: Partial<ShowcaseItem>) => {
    setConfig((prev) => ({
      ...prev,
      items: prev.items.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    }));
  };

  const removeItem = (idx: number) => {
    setConfig((prev) => ({
      ...prev,
      items: prev.items
        .filter((_, i) => i !== idx)
        .map((item, i) => ({ ...item, sortOrder: i })),
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await adminFetch<{ ok: boolean; config: ShowcaseConfig }>(
        "/api/shop/admin/showcase",
        {
          method: "PUT",
          body: JSON.stringify(config),
        }
      );
      if (res?.config) setConfig(res.config);
      toast.success("Đã lưu cấu hình trang 1 sản phẩm");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Lưu cấu hình thất bại");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[320px] items-center justify-center rounded-xl bg-white">
        <Loader2 className="h-6 w-6 animate-spin text-[#2D5A27]" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e8eaed] bg-white p-4">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">
            Trang 1 sản phẩm / 1 màn hình (/xem-nhanh)
          </h2>
          <p className="text-sm text-gray-500">
            Chọn sản phẩm hiển thị riêng cho giao diện vuốt dọc trên mobile & form đăng ký nhanh.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <a
            href="/xem-nhanh"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-solid border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            <ExternalLink className="h-4 w-4" />
            Xem trang /xem-nhanh
          </a>
          <Button
            type="primary"
            icon={<Save className="h-4 w-4" />}
            loading={saving}
            onClick={handleSave}
            style={{ backgroundColor: "#2D5A27" }}
          >
            Lưu thay đổi
          </Button>
        </div>
      </div>

      <Card title="Cài đặt chung" size="small">
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">
              Tiêu đề trang
            </label>
            <Input
              value={config.pageTitle}
              onChange={(e) => setConfig((p) => ({ ...p, pageTitle: e.target.value }))}
              placeholder="Ưu đãi nổi bật"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">
              Thanh thông báo ưu đãi trên cùng
            </label>
            <Input
              value={config.promoBannerText}
              onChange={(e) => setConfig((p) => ({ ...p, promoBannerText: e.target.value }))}
              placeholder="Ví dụ: Miễn phí ship đơn từ 200K..."
            />
          </div>
          <div className="flex items-center gap-3">
            <Switch
              checked={config.promoEnabled}
              onChange={(v) => setConfig((p) => ({ ...p, promoEnabled: v }))}
            />
            <span className="text-sm text-gray-700">Hiển thị thanh thông báo ưu đãi</span>
          </div>
          <div className="flex items-center gap-3">
            <Switch
              checked={config.hideOutOfStock}
              onChange={(v) => setConfig((p) => ({ ...p, hideOutOfStock: v }))}
            />
            <span className="text-sm text-gray-700">Tự động ẩn sản phẩm hết tồn kho</span>
          </div>
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-12">
        <Card title="1. Tìm & thêm sản phẩm từ kho" size="small" className="lg:col-span-5">
          <div className="mb-3 flex gap-2">
            <Input
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              onPressEnter={() => void searchCatalog(searchQ)}
              placeholder="Nhập tên hoặc mã sản phẩm..."
              prefix={<Search className="h-4 w-4 text-gray-400" />}
            />
            <Button onClick={() => void searchCatalog(searchQ)} loading={searching}>
              Tìm
            </Button>
          </div>
          <div className="max-h-[480px] space-y-2 overflow-y-auto pr-1">
            {searchResults.map((prod) => {
              const added = config.items.some((i) => i.productMa === prod.ma);
              const price = Number(prod.giaWeb ?? prod.giaBan ?? 0);
              return (
                <div
                  key={prod.ma}
                  className="flex items-center justify-between gap-2 rounded-lg border border-gray-200 p-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-gray-900">
                      {prod.ten}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-gray-500">
                      <span>Mã: {prod.ma}</span>
                      <span>•</span>
                      <span>{price.toLocaleString("vi-VN")}đ</span>
                      {(prod.ton ?? 0) <= 0 && <Tag color="red">Hết hàng</Tag>}
                    </div>
                  </div>
                  <Button
                    size="small"
                    type={added ? "default" : "primary"}
                    disabled={added}
                    icon={<Plus className="h-3.5 w-3.5" />}
                    onClick={() => addProduct(prod)}
                    style={added ? undefined : { backgroundColor: "#2D5A27" }}
                  >
                    {added ? "Đã thêm" : "Thêm"}
                  </Button>
                </div>
              );
            })}
          </div>
        </Card>

        <Card
          title={`2. Danh sách hiển thị (${config.items.length} sản phẩm)`}
          size="small"
          className="lg:col-span-7"
        >
          {config.items.length === 0 ? (
            <Empty description="Chưa có sản phẩm nào. Hãy chọn sản phẩm ở cột bên trái." />
          ) : (
            <div className="space-y-3">
              {config.items.map((item, idx) => {
                const info = productMap[item.productMa];
                return (
                  <div
                    key={item.productMa}
                    className="rounded-lg border border-gray-200 bg-gray-50/60 p-3"
                  >
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Tag color="green">#{idx + 1}</Tag>
                        <span className="font-medium text-gray-900">
                          {info?.ten || item.productMa}
                        </span>
                        <span className="text-xs text-gray-500">({item.productMa})</span>
                        <a
                          href={`/xem-nhanh/${encodeURIComponent(item.productMa)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                        >
                          <ExternalLink className="h-3 w-3" />
                          /xem-nhanh/{item.productMa}
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            const url = `${window.location.origin}/xem-nhanh/${encodeURIComponent(item.productMa)}`;
                            void navigator.clipboard.writeText(url);
                            toast.success(`Đã copy link: /xem-nhanh/${item.productMa}`);
                          }}
                          className="inline-flex items-center gap-1 rounded border border-solid border-gray-300 bg-white px-2 py-0.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                        >
                          <Copy className="h-3 w-3" />
                          Copy link
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Switch
                          size="small"
                          checked={item.enabled}
                          onChange={(v) => updateItem(idx, { enabled: v })}
                        />
                        <Button
                          size="small"
                          icon={<ArrowUp className="h-3.5 w-3.5" />}
                          disabled={idx === 0}
                          onClick={() => moveItem(idx, -1)}
                        />
                        <Button
                          size="small"
                          icon={<ArrowDown className="h-3.5 w-3.5" />}
                          disabled={idx === config.items.length - 1}
                          onClick={() => moveItem(idx, 1)}
                        />
                        <Button
                          size="small"
                          danger
                          icon={<Trash2 className="h-3.5 w-3.5" />}
                          onClick={() => removeItem(idx)}
                        />
                      </div>
                    </div>

                    <div className="grid gap-2 md:grid-cols-2">
                      <Input
                        size="small"
                        value={item.customTitle}
                        onChange={(e) => updateItem(idx, { customTitle: e.target.value })}
                        placeholder="Tiêu đề tùy chỉnh (bỏ trống = tên gốc)"
                      />
                      <Input
                        size="small"
                        value={item.badgeText}
                        onChange={(e) => updateItem(idx, { badgeText: e.target.value })}
                        placeholder="Nhãn nổi bật (vd: Bán chạy, -30%)"
                      />
                      <Input
                        size="small"
                        value={item.customSubtitle}
                        onChange={(e) => updateItem(idx, { customSubtitle: e.target.value })}
                        placeholder="Mô tả ngắn ưu đãi"
                      />
                      <Input
                        size="small"
                        value={item.verticalMediaUrl}
                        onChange={(e) => updateItem(idx, { verticalMediaUrl: e.target.value })}
                        placeholder="URL ảnh dọc riêng (tùy chọn)"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
