import Link from "next/link";
import type { Metadata } from "next";
import { fetchAppearance, fallbackAppearance } from "@/lib/appearance";
import { SHOP_BRAND } from "@/lib/brand";
import { SHOP_ORIGIN } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Chính sách quyền riêng tư",
  description:
    "Chính sách quyền riêng tư và hướng dẫn xóa dữ liệu người dùng của ALOHA THẾ GIỚI CHẬU CÂY cho website alohathegioichaucay.com và ứng dụng Aloha Chatbot trên Facebook / Messenger.",
  alternates: { canonical: "/privacy-policy" },
};

const DEFAULT_ADDRESS = "90/2 Nguyễn Phúc Chu, Phường Tân Bình, Thành phố Hồ Chí Minh";
const DEFAULT_PHONE = "079 490 1233";
const DEFAULT_EMAIL = "alohathegioichaucay01@gmail.com";

export default async function PrivacyPolicyPage() {
  const app = await fetchAppearance().catch(() => fallbackAppearance());
  const footer = app.theme?.footer;
  const address = footer?.address?.trim() || DEFAULT_ADDRESS;
  const phone = footer?.phone?.trim() || DEFAULT_PHONE;
  const email = footer?.email?.trim() || DEFAULT_EMAIL;

  return (
    <div className="bg-[#F7F7F4] py-8">
      <article className="mx-auto max-w-3xl space-y-5 rounded-2xl bg-white p-6 text-[15px] leading-relaxed text-slate-700 ring-1 ring-[var(--aloha-line)] sm:p-8">
        <header>
          <h1 className="text-2xl font-extrabold text-[var(--aloha-green-dark)]">
            Chính sách quyền riêng tư
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Áp dụng cho {SHOP_BRAND} ({SHOP_ORIGIN}) và ứng dụng Aloha Chatbot · Cập nhật lần cuối: 25/12/2026
          </p>
        </header>

        <section>
          <h2 className="font-bold text-slate-900">1. Phạm vi áp dụng</h2>
          <p className="mt-1">
            Chính sách này giải thích cách <strong>{SHOP_BRAND}</strong> thu thập, sử dụng, lưu trữ và bảo vệ
            dữ liệu cá nhân khi bạn sử dụng:
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>
              Website bán hàng công khai tại{" "}
              <a href={SHOP_ORIGIN} className="font-semibold text-[var(--aloha-green-dark)] underline">
                {SHOP_ORIGIN}
              </a>
              .
            </li>
            <li>
              Ứng dụng <strong>Aloha Chatbot</strong> hoạt động trên nền tảng Facebook / Messenger của các
              Trang (Fanpage) chính thức thuộc {SHOP_BRAND}.
            </li>
          </ul>
          <p className="mt-2 text-sm text-slate-600">
            Đối với dữ liệu hồ sơ ứng viên tuyển dụng, vui lòng xem thêm tại{" "}
            <Link
              href="/tuyen-dung/quyen-rieng-tu"
              className="font-semibold text-[var(--aloha-green-dark)] underline"
            >
              Thông báo xử lý dữ liệu tuyển dụng
            </Link>
            .
          </p>
        </section>

        <section>
          <h2 className="font-bold text-slate-900">2. Thông tin chúng tôi thu thập</h2>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            <li>
              <strong>Khi đặt hàng hoặc tạo tài khoản trên website:</strong> họ tên, số điện thoại, địa chỉ
              giao hàng, email (nếu cung cấp), nội dung đơn hàng và lịch sử mua hàng.
            </li>
            <li>
              <strong>Khi tương tác với Aloha Chatbot qua Facebook / Messenger:</strong> mã định danh người
              dùng trên Trang (PSID), tên hiển thị công khai do Meta cung cấp, nội dung tin nhắn và bình luận
              bạn gửi đến Trang của {SHOP_BRAND} để nhận tư vấn hoặc hỗ trợ đơn hàng.
            </li>
            <li>
              <strong>Dữ liệu kỹ thuật cơ bản:</strong> cookie phiên đăng nhập, giỏ hàng và thông tin trình
              duyệt cần thiết để website vận hành ổn định và an toàn.
            </li>
          </ul>
        </section>

        <section>
          <h2 className="font-bold text-slate-900">3. Mục đích sử dụng dữ liệu</h2>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            <li>Tư vấn sản phẩm, giải đáp thắc mắc và hỗ trợ khách hàng qua website và Aloha Chatbot.</li>
            <li>Xác nhận, đóng gói, giao hàng, thanh toán và chăm sóc sau bán hàng.</li>
            <li>Vận hành, cải thiện chất lượng phản hồi của Aloha Chatbot và bảo vệ hệ thống khỏi gian lận.</li>
            <li>Tuân thủ các quy định pháp luật hiện hành khi có yêu cầu hợp pháp từ cơ quan có thẩm quyền.</li>
          </ul>
          <p className="mt-2">
            Chúng tôi <strong>không bán, cho thuê hoặc chia sẻ</strong> dữ liệu cá nhân của bạn cho bên thứ
            ba vì mục đích quảng cáo trái phép.
          </p>
        </section>

        <section>
          <h2 className="font-bold text-slate-900">4. Lưu trữ và bảo mật dữ liệu</h2>
          <p className="mt-1">
            Dữ liệu được lưu trữ trên hệ thống bảo mật, chỉ nhân sự được phân quyền của {SHOP_BRAND} mới có
            thể truy cập để phục vụ tư vấn và xử lý đơn hàng. Chúng tôi chỉ lưu giữ dữ liệu trong thời gian
            cần thiết để thực hiện các mục đích nêu trên hoặc theo quy định của pháp luật.
          </p>
        </section>

        <section id="xoa-du-lieu" className="scroll-mt-24">
          <h2 className="font-bold text-slate-900">
            5. Quyền của người dùng và hướng dẫn yêu cầu xóa dữ liệu
          </h2>
          <p className="mt-1">
            Bạn có quyền yêu cầu xem, chỉnh sửa hoặc xóa dữ liệu cá nhân mà {SHOP_BRAND} đã thu thập qua
            website hoặc <strong>Aloha Chatbot</strong> (Facebook / Messenger) bất kỳ lúc nào.
          </p>
          <p className="mt-2">Để gửi yêu cầu xóa dữ liệu, bạn vui lòng thực hiện theo một trong các cách sau:</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>
              Gửi email đến{" "}
              <a
                href={`mailto:${email}?subject=Yeu%20cau%20xoa%20du%20lieu%20ca%20nhan`}
                className="font-semibold text-[var(--aloha-green-dark)] underline"
              >
                {email}
              </a>{" "}
              với tiêu đề <em>&ldquo;Yêu cầu xóa dữ liệu cá nhân&rdquo;</em>.
            </li>
            <li>
              Gọi điện hoặc nhắn tin Zalo qua số{" "}
              <a
                href={`tel:${phone.replace(/\s+/g, "")}`}
                className="font-semibold text-[var(--aloha-green-dark)] underline"
              >
                {phone}
              </a>
              .
            </li>
            <li>Nhắn tin trực tiếp cho Fanpage chính thức của {SHOP_BRAND} trên Facebook / Messenger.</li>
          </ul>
          <p className="mt-2">
            Vui lòng cung cấp tên hiển thị Facebook / số điện thoại hoặc email đã sử dụng để chúng tôi xác
            minh đúng chủ thể dữ liệu. Yêu cầu hợp lệ sẽ được xử lý và hoàn tất trong vòng{" "}
            <strong>07 ngày làm việc</strong>.
          </p>
        </section>

        <section>
          <h2 className="font-bold text-slate-900">6. Thông tin liên hệ</h2>
          <ul className="mt-1 list-none space-y-1">
            <li>
              <strong>Đơn vị vận hành:</strong> {SHOP_BRAND}
            </li>
            <li>
              <strong>Địa chỉ:</strong> {address}
            </li>
            <li>
              <strong>Điện thoại / Zalo:</strong>{" "}
              <a href={`tel:${phone.replace(/\s+/g, "")}`} className="underline">
                {phone}
              </a>
            </li>
            <li>
              <strong>Email:</strong>{" "}
              <a href={`mailto:${email}`} className="underline">
                {email}
              </a>
            </li>
            <li>
              <strong>Website:</strong>{" "}
              <a href={SHOP_ORIGIN} className="underline">
                {SHOP_ORIGIN}
              </a>
            </li>
          </ul>
        </section>

        <p className="pt-2">
          <Link href="/" className="font-bold text-[var(--aloha-green-dark)] underline">
            ← Quay lại trang chủ
          </Link>
        </p>
      </article>
    </div>
  );
}
