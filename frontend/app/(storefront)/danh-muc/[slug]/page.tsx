import { normalizeWebBadge } from "@/lib/webBadge";
import { Suspense } from "react";
import type { Metadata } from "next";
import { ShopPageLoader } from "@/components/ShopPageLoader";
import { fetchSessionProducts } from "@/lib/shopCatalogSessionServer";
import { fetchCategories, fetchCategoryTree } from "@/lib/api";
import type { ShopCategory, ShopCategoryNavNode } from "@/lib/api";
import { parseNhomList } from "@/lib/parseNhom";
import { parseAttrList, parseDvtList } from "@/lib/parseShopFilters";
import { ProductGrid } from "@/components/ProductCard";
import { CatalogLayout } from "@/components/CatalogLayout";
import { NOINDEX_FOLLOW, SHOP_ORIGIN, shouldNoIndexCatalog } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type CatSp = {
  nhom?: string | string[];
  categoryId?: string | string[];
  attr?: string | string[];
  dvt?: string | string[];
  loai?: string;
  gift?: string;
  minPrice?: string;
  maxPrice?: string;
  inStock?: string;
  sort?: string;
  badge?: string;
  page?: string;
};

function parseCategoryIdList(sp: CatSp): number[] {
  const raw = sp.categoryId;
  const out: number[] = [];
  const push = (x: unknown) => {
    const n = Number(x);
    if (Number.isFinite(n) && n > 0) out.push(Math.round(n));
  };
  if (Array.isArray(raw)) raw.forEach(push);
  else if (raw != null && String(raw).trim()) {
    String(raw)
      .split(/[,;\s]+/)
      .filter(Boolean)
      .forEach(push);
  }
  return [...new Set(out)];
}

function pickBestCategoryMatch<T extends { slug: string; count?: number; subs?: unknown[] }>(
  matches: T[]
): T | null {
  let best: T | null = null;
  for (const item of matches) {
    if (!best) {
      best = item;
      continue;
    }
    const itemCount = Number(item.count) || 0;
    const bestCount = Number(best.count) || 0;
    if (
      itemCount > bestCount ||
      (itemCount === bestCount && (item.subs?.length || 0) > (best.subs?.length || 0))
    ) {
      best = item;
    }
  }
  return best;
}

function findTreeBySlug(
  nodes: ShopCategoryNavNode[],
  s: string
): ShopCategoryNavNode | null {
  const matches: ShopCategoryNavNode[] = [];
  const walk = (list: ShopCategoryNavNode[]) => {
    for (const n of list) {
      if (n.slug === s) matches.push(n);
      if (n.subs?.length) walk(n.subs);
    }
  };
  walk(nodes);
  return pickBestCategoryMatch(matches);
}

function findCategoryBySlug(
  items: ShopCategory[] | undefined,
  s: string
): ShopCategory | null {
  return pickBestCategoryMatch((items || []).filter((c) => c.slug === s));
}

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<CatSp>;
}): Promise<Metadata> {
  const { slug } = await params;
  const sp = await searchParams;
  const canonical = `${SHOP_ORIGIN}/danh-muc/${encodeURIComponent(slug)}`;

  if (shouldNoIndexCatalog(sp, { defaultSort: "ten" })) {
    return {
      robots: NOINDEX_FOLLOW,
      alternates: { canonical },
    };
  }

  let name = slug;
  try {
    const [cats, tree] = await Promise.all([
      fetchCategories(),
      fetchCategoryTree(),
    ]);
    const treeNode = findTreeBySlug(tree.items || [], slug);
    const bySlug = findCategoryBySlug(cats.items, slug);
    name = treeNode?.name || bySlug?.name || slug;
  } catch {
    /* giữ slug */
  }

  const title = name;
  const description = `Mua ${name} tại ALOHA THẾ GIỚI CHẬU CÂY — chọn nhanh, giá rõ, giao TP.HCM.`;

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      type: "website",
      locale: "vi_VN",
      url: canonical,
      title,
      description,
    },
  };
}

async function CategoryBody({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<CatSp>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const nhomList = parseNhomList(sp);
  const categoryIdList = parseCategoryIdList(sp);
  const attrList = parseAttrList(sp);
  const dvtList = parseDvtList(sp);
  const loai = String(sp.loai || "").trim();
  const page = Math.max(1, Number(sp.page) || 1);
  const minPrice = Number(sp.minPrice) || 0;
  const maxPrice = Number(sp.maxPrice) || 0;
  const inStock = String(sp.inStock || "") === "1";
  const sort = String(sp.sort || "ban_chay");

  let items: Awaited<ReturnType<typeof fetchSessionProducts>>["items"] = [];
  let total = 0;
  let pages = 1;
  let err = "";
  let title = slug;

  const listOpts = {
    attr: attrList.length ? attrList : undefined,
    dvt: dvtList.length ? dvtList : undefined,
    loai: loai || undefined,
    page,
    limit: 35,
    gift: sp.gift || undefined,
    minPrice: minPrice || undefined,
    maxPrice: maxPrice || undefined,
    inStock: inStock || undefined,
    badge: normalizeWebBadge(sp.badge) || undefined,
    sort,
  };

  let treeNode: ShopCategoryNavNode | null = null;
  let bySlug: ShopCategory | null = null;
  let defaultPath = "";
  let defaultCategoryId = 0;

  try {
    // Luôn lấy cây để resolve slug → categoryId (link Google/sitelink thường chỉ có /danh-muc/{slug}).
    const [cats, treeRes] = await Promise.all([
      fetchCategories(),
      fetchCategoryTree(),
    ]);
    treeNode = findTreeBySlug(treeRes.items || [], slug);
    bySlug = findCategoryBySlug(cats.items, slug);
    defaultPath = treeNode?.path || bySlug?.path || bySlug?.name || "";
    defaultCategoryId = Number(treeNode?.id) || 0;
  } catch (e: any) {
    err = e?.message || "Lỗi tải danh mục";
  }

  // Resolve categoryId/nhom từ slug — giữ URL sạch /danh-muc/{slug} (khớp canonical).
  // Không 301 gắn ?categoryId=&nhom= (GSC: trùng lặp / xung đột canonical).
  try {
    const resolvedCategoryIds =
      categoryIdList.length > 0
        ? categoryIdList
        : defaultCategoryId > 0
          ? [defaultCategoryId]
          : [];
    const filterNhoms = nhomList.length
      ? nhomList
      : defaultPath
        ? [defaultPath]
        : [];

    title =
      resolvedCategoryIds.length === 1
        ? treeNode?.name || bySlug?.name || slug
        : nhomList.length === 1
          ? nhomList[0].split(/\s*>>\s*/).pop() || nhomList[0]
          : nhomList.length > 1 || resolvedCategoryIds.length > 1
            ? `${Math.max(nhomList.length, resolvedCategoryIds.length)} nhóm hàng`
            : treeNode?.name || bySlug?.name || slug;

    // Không bao giờ trả cả shop khi đang ở /danh-muc/[slug] mà không resolve được nhóm.
    if (!resolvedCategoryIds.length && !filterNhoms.length) {
      if (!err) err = "Không tìm thấy nhóm hàng tương ứng.";
      items = [];
      total = 0;
      pages = 1;
    } else {
      const prod = await fetchSessionProducts({
        categoryId: resolvedCategoryIds.length ? resolvedCategoryIds : undefined,
        nhom: !resolvedCategoryIds.length && filterNhoms.length ? filterNhoms : undefined,
        ...listOpts,
      });
      items = prod.items;
      total = prod.total;
      pages = prod.pages;
    }
  } catch (e: any) {
    err = e?.message || "Lỗi tải danh mục";
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <CatalogLayout total={total} page={page} pages={pages} title={title}>
        {err ? <p className="mb-4 text-sm text-amber-800">{err}</p> : null}
        <ProductGrid products={items} shopee />
      </CatalogLayout>
    </div>
  );
}

export default function CategoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<CatSp>;
}) {
  return (
    <Suspense fallback={<ShopPageLoader fullscreen={false} />}>
      <CategoryBody params={params} searchParams={searchParams} />
    </Suspense>
  );
}
