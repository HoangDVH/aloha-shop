"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Loader2, Minus, Plus, X } from "lucide-react";
import {
  fetchGhnDistricts,
  fetchGhnProvinces,
  fetchGhnWards,
  type GhnDistrict,
  type GhnProvince,
  type GhnWard,
} from "@/lib/ghnLocations";
import { VN_PROVINCES } from "@/lib/vnLocations";
import type { PublicShowcaseItem } from "./types";

type QuickRegisterDrawerProps = {
  item: PublicShowcaseItem | null;
  onClose: () => void;
};

function makeRequestId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `req_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function QuickRegisterDrawer({ item, onClose }: QuickRegisterDrawerProps) {
  const [requestId, setRequestId] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [province, setProvince] = useState("");
  const [district, setDistrict] = useState("");
  const [ward, setWard] = useState("");
  const [shippingAddress, setShippingAddress] = useState("");
  const [customerNote, setCustomerNote] = useState("");

  const [provinces, setProvinces] = useState<GhnProvince[]>([]);
  const [districts, setDistricts] = useState<GhnDistrict[]>([]);
  const [wards, setWards] = useState<GhnWard[]>([]);
  const [provinceId, setProvinceId] = useState<number>(0);
  const [districtId, setDistrictId] = useState<number>(0);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [successOrder, setSuccessOrder] = useState<{
    orderCode: string;
    total: number;
  } | null>(null);

  useEffect(() => {
    if (!item) return;
    setRequestId(makeRequestId());
    setQuantity(1);
    setError("");
    setSuccessOrder(null);
  }, [item]);

  useEffect(() => {
    if (!item || provinces.length > 0) return;
    fetchGhnProvinces()
      .then((res) => {
        if (Array.isArray(res?.items) && res.items.length > 0) {
          setProvinces(res.items);
        }
      })
      .catch(() => {});
  }, [item, provinces.length]);

  useEffect(() => {
    if (!provinceId) {
      setDistricts([]);
      setWards([]);
      return;
    }
    fetchGhnDistricts(provinceId)
      .then((res) => setDistricts(Array.isArray(res?.items) ? res.items : []))
      .catch(() => setDistricts([]));
  }, [provinceId]);

  useEffect(() => {
    if (!districtId) {
      setWards([]);
      return;
    }
    fetchGhnWards(districtId)
      .then((res) => setWards(Array.isArray(res?.items) ? res.items : []))
      .catch(() => setWards([]));
  }, [districtId]);

  if (!item) return null;

  const totalAmount = item.price * quantity;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/shop/showcase/quick-order", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          requestId,
          productMa: item.productMa,
          quantity,
          customerName,
          customerPhone,
          province,
          district,
          ward,
          shippingAddress,
          customerNote,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        setError(data?.error || "Không gửi được đăng ký. Vui lòng kiểm tra lại thông tin.");
        return;
      }
      setSuccessOrder({
        orderCode: String(data.orderCode || ""),
        total: Number(data.total || totalAmount),
      });
    } catch {
      setError("Lỗi kết nối mạng. Vui lòng thử lại.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-white p-5 text-gray-900 shadow-2xl sm:rounded-2xl">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
              Đăng ký nhận ưu đãi COD
            </p>
            <h3 className="text-base font-bold text-gray-900">{item.displayTitle}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-full p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {successOrder ? (
          <div className="py-6 text-center">
            <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-600" />
            <h4 className="mt-3 text-lg font-bold text-gray-900">
              Đăng ký thành công!
            </h4>
            <p className="mt-1 text-sm text-gray-600">
              Mã đơn: <span className="font-semibold text-gray-900">{successOrder.orderCode}</span>
            </p>
            <p className="mt-1 text-sm text-gray-600">
              Tổng thanh toán khi nhận hàng:{" "}
              <span className="font-bold text-emerald-700">
                {successOrder.total.toLocaleString("vi-VN")}đ
              </span>
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-5 w-full rounded-full bg-emerald-700 py-3 text-sm font-bold text-white"
            >
              Tiếp tục xem sản phẩm khác
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="flex items-center justify-between rounded-xl bg-emerald-50 p-3">
              <div>
                <div className="text-xs text-gray-500">Đơn giá ưu đãi</div>
                <div className="text-lg font-bold text-emerald-800">
                  {item.price.toLocaleString("vi-VN")}đ
                </div>
              </div>
              <div className="flex items-center gap-2 rounded-full border border-emerald-200 bg-white px-2 py-1">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="p-1 text-gray-600"
                  aria-label="Giảm số lượng"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="min-w-6 text-center text-sm font-bold">{quantity}</span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(100, q + 1))}
                  className="p-1 text-gray-600"
                  aria-label="Tăng số lượng"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Họ và tên *"
                className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-600"
              />
              <input
                type="tel"
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="Số điện thoại *"
                className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-600"
              />
            </div>

            <div className="grid gap-2 sm:grid-cols-3">
              <select
                required
                value={province}
                onChange={(e) => {
                  const name = e.target.value;
                  setProvince(name);
                  setDistrict("");
                  setWard("");
                  const found = provinces.find((p) => p.name === name);
                  setProvinceId(found ? found.id : 0);
                  setDistrictId(0);
                }}
                className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-600"
              >
                <option value="">Tỉnh/Thành *</option>
                {(provinces.length > 0
                  ? provinces.map((p) => p.name)
                  : VN_PROVINCES
                ).map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>

              {districts.length > 0 ? (
                <select
                  required
                  value={district}
                  onChange={(e) => {
                    const name = e.target.value;
                    setDistrict(name);
                    setWard("");
                    const found = districts.find((d) => d.name === name);
                    setDistrictId(found ? found.id : 0);
                  }}
                  className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-600"
                >
                  <option value="">Quận/Huyện *</option>
                  {districts.map((d) => (
                    <option key={d.id} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  placeholder="Quận/Huyện"
                  className="w-full rounded-xl border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-emerald-600"
                />
              )}

              {wards.length > 0 ? (
                <select
                  required
                  value={ward}
                  onChange={(e) => setWard(e.target.value)}
                  className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-600"
                >
                  <option value="">Phường/Xã *</option>
                  {wards.map((w) => (
                    <option key={w.code} value={w.name}>
                      {w.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  required
                  value={ward}
                  onChange={(e) => setWard(e.target.value)}
                  placeholder="Phường/Xã *"
                  className="w-full rounded-xl border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-emerald-600"
                />
              )}
            </div>

            <input
              type="text"
              value={shippingAddress}
              onChange={(e) => setShippingAddress(e.target.value)}
              placeholder="Số nhà, tên đường (không bắt buộc)"
              className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-600"
            />

            <input
              type="text"
              value={customerNote}
              onChange={(e) => setCustomerNote(e.target.value)}
              placeholder="Ghi chú thêm cho shop"
              className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-600"
            />

            {error && (
              <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-emerald-700 to-green-600 py-3.5 text-sm font-bold text-white shadow-lg transition disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Đặt ngay • {totalAmount.toLocaleString("vi-VN")}đ (COD)
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
