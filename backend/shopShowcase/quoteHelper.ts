import type { Db } from "mongodb";
import { getShippingQuote, type ShippingEstimateStatus } from "../shopShipping/quoteService.js";
import { quoteWithCampaign } from "../shopCampaigns/quoteCampaign.js";
import {
  evaluateGoodsPromotions,
  evaluateShippingForCheckout,
  loadActivePromotions,
  shippingPromotionHint,
} from "../shopPromotions/checkoutPromotions.js";
import { resolveGoodsShipCombo } from "../shopPromotions/combineShip.js";
import { normalizeVietnamesePhone } from "../shopPromotions/phoneNormalization.js";
import { isShippingPromotion } from "../shopPromotions/evaluator.js";
import type { PromotionDoc } from "../shopPromotions/types.js";

export type ShowcaseQuoteOptions = {
  enablePromotions: boolean;
  enableShippingFee: boolean;
  freeShipOverride: boolean;
};

export type ShowcaseQuoteProduct = {
  ma: string;
  ten: string;
  price: number;
  trongLuong?: number;
  categoryId?: string;
};

export type ShowcaseQuoteCandidate = {
  promotionId: string;
  title: string;
  type: "auto" | "code";
  discountType: "percentage" | "fixed";
  discountValue: number;
  maxDiscountVnd?: number;
  minOrderThreshold?: number;
  eligible: boolean;
  calculatedDiscount: number;
  ineligibleReason?: string;
};

export type ShowcaseQuoteResult = {
  unitPrice: number;
  subtotal: number;
  flashSavings: number;
  goodsDiscount: number;
  shippingFee: number | null;
  shippingDiscount: number;
  shippingFeeCharged: number;
  freeShipApplied: boolean;
  freeShipMinVnd: number;
  shippingEstimateStatus: ShippingEstimateStatus;
  shippingCarrier: string | null;
  shippingCarrierName: string | null;
  shippingEta: string | null;
  shippingPromotionHint: string | null;
  total: number;
  appliedPromotion: {
    promotionId: string;
    title: string;
    code?: string;
    discountAmount: number;
  } | null;
  shippingPromotion: {
    promotionId: string;
    title: string;
    discountAmount: number;
  } | null;
  candidates: ShowcaseQuoteCandidate[];
  codeError: string | null;
  selectedPackage?: {
    id: string;
    label: string;
    productMa: string;
    quantity: number;
    packagePrice: number;
    shippingMode: "free" | "subsidy" | "fixed" | "auto";
    shippingFee: number;
    giftNote: string;
  } | null;
};

/**
 * Filter active promotions suitable for unauthenticated guest buyers on `/xem-nhanh`:
 * - Exclude wallet-required (`claimRequired`) vouchers since guests have no account wallet
 * - Exclude wholesale-only and account-history-only (`new_web`, `returning_web`) vouchers
 */
export function filterGuestEligiblePromotions(promotions: PromotionDoc[]): PromotionDoc[] {
  return promotions.filter((p) => {
    if (p.claimRequired === true) return false;
    if (
      p.targetCustomer === "wholesale" ||
      p.targetCustomer === "new_web" ||
      p.targetCustomer === "returning_web"
    ) {
      return false;
    }
    return true;
  });
}

/** Build a per-phone customerKey for guest showcase buyers so usage limits never collide across guests. */
export function guestCustomerKeyFromPhone(rawPhone?: string): string | undefined {
  const norm = normalizeVietnamesePhone(String(rawPhone || ""));
  if (!norm.valid || !norm.normalized) return undefined;
  return `phone:${norm.normalized}`;
}

/**
 * Compute showcase quote (promotions + shipping) using the exact same core engines
 * as main shop checkout, without modifying main shop routes or requiring login.
 */
export async function computeShowcaseQuote(args: {
  shopDb: Db;
  mainDb?: Db;
  product: ShowcaseQuoteProduct;
  quantity: number;
  province?: string;
  district?: string;
  ward?: string;
  ghnDistrictId?: number;
  ghnWardCode?: string;
  promotionCode?: string;
  customerPhone?: string;
  options: ShowcaseQuoteOptions;
}): Promise<ShowcaseQuoteResult> {
  const { shopDb, mainDb, product, quantity, options } = args;
  const now = new Date();
  const baseSubtotal = product.price * quantity;
  const selectedCode = String(args.promotionCode || "").trim().toUpperCase();
  const customerKey = guestCustomerKeyFromPhone(args.customerPhone);
  const buyerPhone = String(args.customerPhone || "").trim();

  // 1. Campaign / flash sale pricing (only when promotions enabled)
  const campaign = options.enablePromotions
    ? await quoteWithCampaign(
        shopDb,
        [
          {
            ma: product.ma,
            ten: product.ten,
            price: product.price,
            quantity,
            categoryId: product.categoryId,
          },
        ],
        { phone: buyerPhone || undefined }
      )
    : {
        items: [
          {
            ma: product.ma,
            ten: product.ten,
            price: product.price,
            quantity,
            categoryId: product.categoryId,
          },
        ],
        lines: [{ ma: product.ma, price: product.price, quantity }],
        flashSavings: 0,
      };

  const evalItems = campaign.items;
  const effectiveUnitPrice = evalItems[0]?.price ?? product.price;
  const subtotal = effectiveUnitPrice * quantity;
  const flashSavings = Math.max(0, Number(campaign.flashSavings) || 0);

  // 2. Load guest-eligible active promotions from main promotion collection
  const allActive = options.enablePromotions ? await loadActivePromotions(shopDb, now) : [];
  const guestPromos = filterGuestEligiblePromotions(allActive);

  const buyerCtx = {
    phone: buyerPhone || undefined,
    isWholesale: false,
    isWholesaleTinh: false,
    isWholesaleHcm: false,
  };

  const evalGoods = (list: PromotionDoc[]) =>
    evaluateGoodsPromotions(shopDb, {
      items: evalItems,
      buyer: buyerCtx,
      customerKey,
      promotions: list,
      selectedCode: selectedCode || undefined,
      autoMode: true,
      now,
    });

  // 3. Shipping quote helper
  const province = String(args.province || "").trim();
  const district = String(args.district || "").trim();
  const ward = String(args.ward || "").trim();
  const hasAddress = Boolean(province && ward);

  const quoteShipFor = async (discountTotal: number) => {
    if (!options.enableShippingFee || options.freeShipOverride) {
      return {
        shippingEstimateStatus: "estimated" as ShippingEstimateStatus,
        estimatedShippingFee: 0,
        freeShipApplied: true,
        freeShipMinVnd: 0,
        selected: null,
      };
    }
    if (!hasAddress || !mainDb) {
      return {
        shippingEstimateStatus: "missing_address" as ShippingEstimateStatus,
        estimatedShippingFee: null,
        freeShipApplied: false,
        freeShipMinVnd: 0,
        selected: null,
      };
    }
    try {
      const q = await getShippingQuote(mainDb, {
        items: [
          {
            productCode: product.ma,
            productName: product.ten,
            trongLuong: product.trongLuong || 0,
            quantity,
            price: product.price,
          },
        ],
        province,
        district: district || undefined,
        ward,
        ghnDistrictId: args.ghnDistrictId || undefined,
        ghnWardCode: args.ghnWardCode || undefined,
        discountTotal: flashSavings + discountTotal,
        freeShipItems: campaign.lines,
      });
      return q;
    } catch {
      return {
        shippingEstimateStatus: "needs_confirmation" as ShippingEstimateStatus,
        estimatedShippingFee: null,
        freeShipApplied: false,
        freeShipMinVnd: 0,
        selected: null,
      };
    }
  };

  const evalShip = (q: Awaited<ReturnType<typeof quoteShipFor>>) => {
    if (!options.enablePromotions || !mainDb || !hasAddress) return Promise.resolve(null);
    if (q.shippingEstimateStatus === "unavailable" || q.shippingEstimateStatus === "missing_address") {
      return Promise.resolve(null);
    }
    return evaluateShippingForCheckout(shopDb, mainDb, {
      items: evalItems,
      buyer: buyerCtx,
      customerKey,
      promotions: guestPromos,
      deliveryMethod: "giao_tan_noi",
      shippingFee: q.shippingEstimateStatus === "needs_confirmation" ? null : q.estimatedShippingFee,
      freeShipApplied: q.freeShipApplied,
      address: { province, district, ghnDistrictId: args.ghnDistrictId || null },
      now,
    });
  };

  // 4. Evaluate goods + shipping combo (identical flow to main shop)
  const emptyGoods = {
    discountTotal: 0,
    applied: undefined,
    candidates: [] as Array<{
      promotionId: string;
      title: string;
      type: "auto" | "code";
      benefitType?: "goods" | "shipping";
      discountType: "percentage" | "fixed";
      discountValue: number;
      maxDiscountVnd?: number;
      minOrderThreshold?: number;
      eligible: boolean;
      calculatedDiscount: number;
      ineligibleReason?: string;
      code?: string;
      isPublic?: boolean;
    }>,
  };
  const firstGoods = options.enablePromotions ? await evalGoods(guestPromos) : emptyGoods;

  let shipQuote = await quoteShipFor(firstGoods.discountTotal);
  let goods: typeof firstGoods = firstGoods;
  let ship = await evalShip(shipQuote);

  if (options.enablePromotions && ship) {
    const combo = await resolveGoodsShipCombo({
      goods: firstGoods as any,
      ship,
      promotions: guestPromos,
      manualCode: Boolean(selectedCode),
      reevaluateGoods: evalGoods,
    });
    goods = combo.goods;
    ship = combo.ship;
    if (goods !== firstGoods) {
      shipQuote = await quoteShipFor(goods.discountTotal);
      ship = await evalShip(shipQuote);
    }
  }

  const goodsDiscount = Math.max(0, Math.min(subtotal, Number(goods.discountTotal) || 0));
  const rawShipFee =
    shipQuote.shippingEstimateStatus === "estimated" && typeof shipQuote.estimatedShippingFee === "number"
      ? Math.max(0, shipQuote.estimatedShippingFee)
      : null;
  const shippingDiscount =
    rawShipFee !== null ? Math.min(rawShipFee, Math.max(0, Number(ship?.applied?.discountAmount) || 0)) : 0;
  const shippingFeeCharged =
    rawShipFee !== null ? Math.max(0, rawShipFee - shippingDiscount) : 0;
  const total = Math.max(0, subtotal - goodsDiscount + shippingFeeCharged);

  const primaryApplied = goods.applied && goods.applied.discountAmount > 0 ? goods.applied : null;
  const candidates: ShowcaseQuoteCandidate[] = (Array.isArray(goods.candidates) ? goods.candidates : [])
    .filter((c) => c.isPublic !== false && !isShippingPromotion({ benefitType: c.benefitType } as PromotionDoc))
    .map((c) => ({
      promotionId: c.promotionId,
      title: c.title,
      type: c.type,
      discountType: c.discountType,
      discountValue: c.discountValue,
      maxDiscountVnd: c.maxDiscountVnd,
      minOrderThreshold: c.minOrderThreshold,
      eligible: c.eligible,
      calculatedDiscount: c.calculatedDiscount,
      ineligibleReason: c.ineligibleReason,
    }));

  let codeError: string | null = null;
  if (selectedCode && options.enablePromotions) {
    const appliedCode = String(primaryApplied?.code || "").toUpperCase();
    if (appliedCode !== selectedCode) {
      const matchedCandidate = (Array.isArray(goods.candidates) ? goods.candidates : []).find(
        (c) => String(c.code || "").toUpperCase() === selectedCode
      );
      codeError =
        matchedCandidate?.ineligibleReason ||
        "Mã giảm giá không hợp lệ hoặc không áp dụng cho sản phẩm này";
    }
  }

  return {
    unitPrice: baseSubtotal > 0 ? effectiveUnitPrice : product.price,
    subtotal,
    flashSavings,
    goodsDiscount,
    shippingFee: rawShipFee,
    shippingDiscount,
    shippingFeeCharged,
    freeShipApplied: Boolean(shipQuote.freeShipApplied) || (rawShipFee !== null && shippingFeeCharged === 0),
    freeShipMinVnd: Number(shipQuote.freeShipMinVnd || 0),
    shippingEstimateStatus: shipQuote.shippingEstimateStatus,
    shippingCarrier: shipQuote.selected?.carrier || null,
    shippingCarrierName: shipQuote.selected?.name || null,
    shippingEta: shipQuote.selected?.eta || null,
    shippingPromotionHint: shipQuote.freeShipApplied ? null : shippingPromotionHint(ship) || null,
    total,
    appliedPromotion: primaryApplied
      ? {
          promotionId: primaryApplied.promotionId,
          title: primaryApplied.title,
          code: primaryApplied.code,
          discountAmount: primaryApplied.discountAmount,
        }
      : null,
    shippingPromotion: ship?.applied
      ? {
          promotionId: ship.applied.promotionId,
          title: ship.applied.title,
          discountAmount: ship.applied.discountAmount,
        }
      : null,
    candidates,
    codeError,
  };
}

export type AdminActivePromotionSummary = {
  id: string;
  name: string;
  title: string;
  type: "auto" | "code";
  benefitType: "goods" | "shipping";
  discountType: "percentage" | "fixed";
  discountValue: number;
  maxDiscountVnd?: number;
  minOrderThreshold?: number;
  scope: "all" | "category" | "product";
  productMas?: string[];
  categoryIds?: string[];
  guestEligible: boolean;
  guestIneligibleReason?: string;
};

/** List active promotions from the main promotion system for display in ShowcaseAdminPanel. */
export async function listAdminShowcasePromotions(shopDb: Db): Promise<AdminActivePromotionSummary[]> {
  const active = await loadActivePromotions(shopDb, new Date());
  return active.map((p) => {
    let guestEligible = true;
    let guestIneligibleReason: string | undefined;
    if (p.claimRequired === true) {
      guestEligible = false;
      guestIneligibleReason = "Yêu cầu lưu vào ví (chỉ cho khách đăng nhập)";
    } else if (
      p.targetCustomer === "wholesale" ||
      p.targetCustomer === "new_web" ||
      p.targetCustomer === "returning_web"
    ) {
      guestEligible = false;
      guestIneligibleReason = `Chỉ áp dụng nhóm khách ${p.targetCustomer} (cần đăng nhập)`;
    }
    return {
      id: p.id,
      name: p.name,
      title: p.title,
      type: p.type,
      benefitType: p.benefitType || "goods",
      discountType: p.discountType,
      discountValue: p.discountValue,
      maxDiscountVnd: p.maxDiscountVnd,
      minOrderThreshold: p.minOrderThreshold,
      scope: p.scope || "all",
      productMas: p.productMas,
      categoryIds: p.categoryIds,
      guestEligible,
      guestIneligibleReason,
    };
  });
}
