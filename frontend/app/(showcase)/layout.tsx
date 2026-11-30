import type { Metadata } from "next";
import "./showcase.css";

export const metadata: Metadata = {
  title: "Xem nhanh ưu đãi | Aloha Shop",
  description: "Khám phá từng sản phẩm nổi bật và đăng ký nhận ưu đãi nhanh.",
};

export default function ShowcaseLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-neutral-100 text-gray-900">
      {children}
    </div>
  );
}
