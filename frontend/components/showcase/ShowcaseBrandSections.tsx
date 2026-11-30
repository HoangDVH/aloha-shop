"use client";

import Link from "next/link";
import useEmblaCarousel from "embla-carousel-react";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Leaf,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Star,
} from "lucide-react";
import { CUSTOMER_REVIEWS_SEED } from "@/components/about/customerReviewsSeed";

export function ShowcaseBrandSections() {
  const [emblaRef, emblaApi] = useEmblaCarousel({
    align: "start",
    loop: true,
  });

  return (
    <div className="divide-y divide-stone-200/80">
      {/* 1. Về Aloha Thế Giới Chậu Cây (1 cột cố định, không vỡ trên desktop) */}
      <section className="bg-[#FCFAF6] px-4 py-7 text-slate-800">
        <div className="mb-3 flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-[#2D5A27]">
          <span className="h-[1px] w-6 bg-[#2D5A27]" />
          Về Aloha Thế Giới Chậu Cây
        </div>

        <h2 className="text-2xl font-extrabold leading-tight text-slate-900">
          Hơn 8 năm <span className="text-[#2D5A27]">gieo mầm xanh</span> cho không gian Việt
        </h2>

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <div className="aspect-[4/5] overflow-hidden rounded-2xl bg-stone-200 shadow-sm">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/banners/trust/cua-hang-1.webp"
              alt="Showroom và xưởng chậu Aloha"
              loading="lazy"
              className="h-full w-full object-cover"
            />
          </div>
          <div className="aspect-[4/5] overflow-hidden rounded-2xl bg-stone-200 shadow-sm">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/banners/trust/cua-hang-2.webp"
              alt="Vườn ươm cây cảnh Aloha"
              loading="lazy"
              className="h-full w-full object-cover"
            />
          </div>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-slate-600">
          Aloha Thế Giới Chậu Cây mang đến giải pháp toàn diện từ sản xuất chậu cây đa dạng kích thước mẫu mã, tuyển chọn cây cảnh phong thủy thuần dưỡng kỹ càng đến cung ứng giá thể sạch chuyên biệt.
        </p>

        <div className="mt-4 space-y-2.5">
          <div className="flex items-start gap-3 rounded-2xl bg-[#ECFDF5] p-3.5 ring-1 ring-emerald-200/70">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#16794B] text-white">
              <Leaf className="h-4 w-4" />
            </span>
            <div>
              <div className="text-xs font-bold uppercase tracking-wide text-slate-900">
                Với khách hàng
              </div>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                Mang đến sản phẩm <strong>đẹp – chất lượng – giá trị thực</strong>, cây khỏe thuần dưỡng tốt và chính sách đổi trả minh bạch.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-2xl bg-[#FFFBEB] p-3.5 ring-1 ring-amber-200/70">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#C25E00] text-white">
              <ShieldCheck className="h-4 w-4" />
            </span>
            <div>
              <div className="text-xs font-bold uppercase tracking-wide text-slate-900">
                Với đối tác &amp; doanh nghiệp
              </div>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                Nguồn cung tận xưởng ổn định, chính sách giá sỉ cạnh tranh và hỗ trợ quà tặng doanh nghiệp.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 rounded-2xl bg-white p-3.5 text-center shadow-xs ring-1 ring-stone-200/80">
          <div>
            <div className="text-2xl font-extrabold text-[#1D4E35]">1.997+</div>
            <div className="text-xs text-slate-500">Mẫu chậu &amp; cây</div>
          </div>
          <div className="border-l border-stone-200">
            <div className="text-2xl font-extrabold text-[#1D4E35]">4,9/5</div>
            <div className="text-xs text-slate-500">Đánh giá hài lòng</div>
          </div>
        </div>
      </section>

      {/* 2. Khách hàng nói gì về Aloha? (Carousel 1 thẻ / lần xem) */}
      <section className="bg-[#F6F4EC] px-4 py-7">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold text-[#1D4E35]">
            Khách hàng nói gì về Aloha?
          </h2>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => emblaApi?.scrollPrev()}
              aria-label="Đánh giá trước"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-slate-700 shadow-xs ring-1 ring-stone-200"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => emblaApi?.scrollNext()}
              aria-label="Đánh giá tiếp"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-slate-700 shadow-xs ring-1 ring-stone-200"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div ref={emblaRef} className="overflow-hidden">
          <div className="flex gap-3">
            {CUSTOMER_REVIEWS_SEED.map((rev) => (
              <div
                key={rev.id}
                className="flex-[0_0_88%] shrink-0 rounded-2xl bg-white p-3.5 shadow-xs ring-1 ring-stone-200/70"
              >
                <div className="flex gap-3">
                  {rev.image && (
                    <div className="h-28 w-24 shrink-0 overflow-hidden rounded-xl bg-stone-100">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={rev.image}
                        alt={rev.name}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-slate-900">
                      {rev.name}
                      {rev.location && (
                        <span className="font-normal text-slate-500">
                          {" "}
                          · {rev.location}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-0.5 text-amber-400">
                      {Array.from({ length: rev.rating }).map((_, i) => (
                        <Star key={i} className="h-3.5 w-3.5 fill-amber-400" />
                      ))}
                    </div>
                    <p className="mt-2 line-clamp-4 text-xs leading-relaxed text-slate-600">
                      “{rev.content}”
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Footer Aloha (1 cột gọn đẹp) */}
      <footer className="bg-[#FAF8F5] px-4 py-7 text-stone-800">
        <div className="text-lg font-extrabold tracking-wide text-[#1D4E35]">
          ALOHA <span className="font-normal text-stone-500">| Thế Giới Chậu Cây</span>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-stone-600">
          Xưởng sản xuất chậu cây &amp; vườn ươm cây cảnh thuần dưỡng. Kiến tạo không gian sống trong lành, thẩm mỹ cho gia đình &amp; văn phòng Việt.
        </p>

        <div className="mt-4 space-y-2 text-xs text-stone-700">
          <div className="flex items-start gap-2">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#2D5A27]" />
            <span>90/2 Nguyễn Phúc Chu, Phường Tân Bình, TP. Hồ Chí Minh</span>
          </div>
          <div className="flex items-center gap-2">
            <Phone className="h-4 w-4 shrink-0 text-[#2D5A27]" />
            <a href="tel:0794901233" className="font-semibold text-[#1D4E35]">
              079 490 1233 (Zalo)
            </a>
          </div>
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 shrink-0 text-[#2D5A27]" />
            <span>08:00 – 18:30 (Thứ 2 – Chủ Nhật)</span>
          </div>
          <div className="flex items-center gap-2">
            <Mail className="h-4 w-4 shrink-0 text-[#2D5A27]" />
            <span>alohathegioichaucay01@gmail.com</span>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-4 border-t border-stone-200 pt-4 text-xs">
          <div className="space-y-1.5">
            <div className="font-bold uppercase tracking-wide text-stone-900">
              Khám phá
            </div>
            <Link href="/ve-aloha" className="block text-stone-600 hover:text-[#2D5A27]">
              Về Aloha &amp; Tầm nhìn
            </Link>
            <Link href="/tim" className="block text-stone-600 hover:text-[#2D5A27]">
              Tất cả sản phẩm
            </Link>
            <Link href="/bac-si-cay" className="block text-stone-600 hover:text-[#2D5A27]">
              Bác sĩ cây cảnh AI
            </Link>
          </div>
          <div className="space-y-1.5">
            <div className="font-bold uppercase tracking-wide text-stone-900">
              Chính sách
            </div>
            <Link href="/chinh-sach-bao-hanh" className="block text-stone-600 hover:text-[#2D5A27]">
              Bảo hành &amp; đổi trả
            </Link>
            <Link href="/giao-hang" className="block text-stone-600 hover:text-[#2D5A27]">
              Đóng gói &amp; giao hàng
            </Link>
            <Link href="/uu-dai" className="block text-stone-600 hover:text-[#2D5A27]">
              Kho voucher ưu đãi
            </Link>
          </div>
        </div>

        <div className="mt-5 border-t border-stone-200 pt-3 text-center text-[11px] text-stone-500">
          © 2026 ALOHA THẾ GIỚI CHẬU CÂY
        </div>
      </footer>
    </div>
  );
}
