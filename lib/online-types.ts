export type OnlineCategory = {
  id: string;
  name: string;
  color: string;
  subtitle: string;
  image: string;
};

export const ONLINE_CATEGORIES: OnlineCategory[] = [
  {
    id: "man",
    name: "Man",
    color: "bg-emerald-500",
    subtitle: "Shop Men's",
    image: "https://ik.imagekit.io/kherwalbazaar/Man.png?updatedAt=1765775617439",
  },
  {
    id: "women",
    name: "Woman",
    color: "bg-pink-500",
    subtitle: "Shop Women's",
    image: "https://ik.imagekit.io/kherwalbazaar/Women.png?updatedAt=1765775701461",
  },
  {
    id: "kids",
    name: "Kids",
    color: "bg-teal-500",
    subtitle: "For Little Ones",
    image: "https://ik.imagekit.io/kherwalbazaar/kids.png?updatedAt=1765775581014",
  },
  {
    id: "books",
    name: "Books",
    color: "bg-orange-500",
    subtitle: "Read & Learn",
    image: "https://ik.imagekit.io/kherwalbazaar/Books.png?updatedAt=1765775651995",
  },
  {
    id: "t-shirts",
    name: "T-Shirts",
    color: "bg-violet-500",
    subtitle: "Fresh Prints",
    image: "https://ik.imagekit.io/kherwalbazaar/T-Shirt.png?updatedAt=1760068030543",
  },
  {
    id: "inner",
    name: "Inner",
    color: "bg-indigo-500",
    subtitle: "Essentials",
    image: "https://ik.imagekit.io/kherwalbazaar/Inner.png?updatedAt=1739335242944",
  },
  {
    id: "bags",
    name: "Bags",
    color: "bg-amber-500",
    subtitle: "Carry Stylish",
    image: "https://ik.imagekit.io/kherwalbazaar/Bags.jpg?updatedAt=1743923113390",
  },
  {
    id: "blouse",
    name: "Blouse",
    color: "bg-rose-500",
    subtitle: "Traditional",
    image: "https://ik.imagekit.io/kherwalbazaar/blouse?updatedAt=1760067136045",
  },
  {
    id: "gamchha",
    name: "Gamchha",
    color: "bg-cyan-500",
    subtitle: "Handloom",
    image: "https://ik.imagekit.io/kherwalbazaar/Gamchha.png?updatedAt=1743924427916",
  },
];

export type OnlineProduct = {
  slug: string;
  name: string;
  price: number;
  sellingPrice?: number;
  image: string;
  quantity?: number;
  category?: string;
  categorySlug?: string;
  discountPercent?: number;
};

export type OnlineGalleryImage = {
  id: string;
  url: string;
  label?: string;
  createdAt: string;
};

export type OrderStatus =
  | "PENDING_PAYMENT"
  | "CONFIRMED"
  | "PACKED"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED";

export type AdvancePaymentStatus =
  | "PENDING"
  | "PAID"
  | "FAILED"
  | "CANCELLED"
  | "REFUNDED";

export type OrderPaymentStatus =
  | "PENDING"
  | "PARTIAL_PAID"
  | "PAID"
  | "FULLY_PAID"
  | "FAILED"
  | "CANCELLED"
  | "REFUNDED";

export type OrderItemSnapshot = {
  slug: string;
  name: string;
  price: number;
  sellingPrice?: number;
  image: string;
  qty: number;
  category?: string;
};

export type PaymentTransactionRecord = {
  id: string;
  orderId: string;
  transactionType: "PREPAID_FULL" | "COD_ADVANCE" | "COD_COLLECTION";
  paymentMethod: string;
  gatewayTransactionId: string;
  amountPaise: number;
  amountRupees: number;
  currency: "INR";
  status: "PAID" | "FAILED" | "CANCELLED";
  verifiedBy: "SERVER_VERIFY" | "SIGNED_WEBHOOK" | "ADMIN_COLLECTION";
  note?: string;
  createdAt: string;
};

export type RefundRecord = {
  id: string;
  orderId: string;
  originalTransactionId?: string;
  refundAmount: number;
  refundAmountPaise: number;
  cancellationFee: number;
  refundTransactionId: string;
  status: "PROCESSED";
  reason: string;
  refundedAt: string;
};

export type OnlineOrderRecord = {
  orderId: string;
  createdAt: string;
  updatedAt: string;
  currency: "INR";

  items: OrderItemSnapshot[];
  subtotal: number;
  productDiscount: number;
  couponDiscount: number;
  couponCode: string | null;
  deliveryCharge: number;
  platformFee: number;
  packagingFee: number;
  finalTotal: number;
  finalTotalPaise: number;

  paymentMode: "ONLINE" | "COD";
  paymentMethod: string;
  advancePercentage: number;
  advanceAmount: number;
  advanceAmountPaise: number;
  advancePaymentStatus: AdvancePaymentStatus;
  advanceTransactionId: string | null;
  advancePaidAt: string | null;

  remainingCodAmount: number;
  codCollectedAmount: number;
  codCollectionMethod: string | null;
  codCollectedAt: string | null;

  paymentStatus: OrderPaymentStatus;
  orderStatus: OrderStatus;
  paymentFailureReason?: string | null;

  customerKey?: string;
  customer: {
    uid?: string;
    name: string;
    phone: string;
    email?: string;
    address: string;
    addressLabel?: string;
    note?: string;
  };

  refundRecord?: RefundRecord | null;
};

export type PinCodeDeliveryRule = {
  pinCode: string;
  region?: string;
  fee: number;
  available: boolean;
  allowFreeDelivery: boolean;
  estimatedDays?: string;
};

export type CouponAutomatedStatus =
  | "ACTIVE"
  | "SCHEDULED"
  | "EXPIRED"
  | "INACTIVE"
  | "USAGE_LIMIT_REACHED";

export type CouponConfig = {
  id?: string;
  code: string;
  type: "PERCENT" | "FLAT";
  value: number;
  maxDiscount?: number | null;
  minOrderAmount?: number;
  startDate?: string | null;
  expiresAt?: string | null;
  usageLimit?: number | null;
  perCustomerLimit?: number;
  usedCount?: number;
  active: boolean;
  description?: string;
  createdAt?: string | null;
  updatedAt?: string | null;
};

export type CouponRedemptionRecord = {
  id: string;
  couponId: string;
  couponCode: string;
  orderId: string;
  customerKey: string;
  customerUid?: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  discountAmount: number;
  orderTotal: number;
  status: "APPLIED" | "CANCELLED";
  orderStatus?: string;
  paymentStatus?: string;
  redeemedAt: string;
  releasedAt?: string | null;
};

function parseCouponBoundaryDate(
  value: string | null | undefined,
  boundary: "start" | "end"
): Date | null {
  const raw = String(value || "").trim();
  if (!raw) return null;
  let parsed: Date;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [year, month, day] = raw.split("-").map(Number);
    parsed =
      boundary === "start"
        ? new Date(year, (month || 1) - 1, day || 1, 0, 0, 0, 0)
        : new Date(year, (month || 1) - 1, day || 1, 23, 59, 59, 999);
  } else {
    parsed = new Date(raw);
  }
  return Number.isFinite(parsed.getTime()) ? parsed : null;
}

export function isCouponScheduled(
  startDate?: string | null,
  now: Date = new Date()
): boolean {
  const parsed = parseCouponBoundaryDate(startDate, "start");
  if (!parsed) return false;
  return now.getTime() < parsed.getTime();
}

export function isCouponExpired(
  expiresAt?: string | null,
  now: Date = new Date()
): boolean {
  const parsed = parseCouponBoundaryDate(expiresAt, "end");
  if (!parsed) return false;
  return now.getTime() > parsed.getTime();
}

export function getCouponAutomatedStatus(
  coupon: CouponConfig,
  now: Date = new Date()
): CouponAutomatedStatus {
  if (!coupon.active) return "INACTIVE";
  if (isCouponExpired(coupon.expiresAt, now)) return "EXPIRED";
  if (isCouponScheduled(coupon.startDate, now)) return "SCHEDULED";
  if (
    coupon.usageLimit != null &&
    coupon.usageLimit > 0 &&
    Number(coupon.usedCount || 0) >= Number(coupon.usageLimit)
  ) {
    return "USAGE_LIMIT_REACHED";
  }
  return "ACTIVE";
}

export type RefundPolicyConfig = {
  codAdvanceRefundable: boolean;
  fullRefundWindowHours: number;
  cancellationFeePercent: number;
  policyNote: string;
};

export type PaymentAndChargeSettings = {
  deliveryEnabled: boolean;
  standardDeliveryFee: number;
  freeDeliveryThreshold: number;
  defaultEstimatedDelivery: string;
  pinCodeRules: PinCodeDeliveryRule[];

  platformFeeEnabled: boolean;
  platformFee: number;

  packagingFeeEnabled: boolean;
  packagingFee: number;

  codEnabled: boolean;
  codAdvancePercentage: number;
  codMinOrderAmount: number;
  codMaxOrderAmount: number;
  allowPartialCodCollection: boolean;

  prepaidEnabled: boolean;
  prepaidAdvancePercentage: number;

  coupons: CouponConfig[];
  refundPolicy: RefundPolicyConfig;
  updatedAt: string;
};

export const DEFAULT_PAYMENT_CHARGE_SETTINGS: PaymentAndChargeSettings = {
  deliveryEnabled: true,
  standardDeliveryFee: 49,
  freeDeliveryThreshold: 999,
  defaultEstimatedDelivery: "2-4 business days",
  pinCodeRules: [],
  platformFeeEnabled: true,
  platformFee: 5,
  packagingFeeEnabled: true,
  packagingFee: 10,
  codEnabled: true,
  codAdvancePercentage: 20,
  codMinOrderAmount: 0,
  codMaxOrderAmount: 0,
  allowPartialCodCollection: false,
  prepaidEnabled: true,
  prepaidAdvancePercentage: 100,
  coupons: [],
  refundPolicy: {
    codAdvanceRefundable: true,
    fullRefundWindowHours: 24,
    cancellationFeePercent: 0,
    policyNote:
      "Advance COD payments and prepaid amounts are eligible for refund upon valid cancellation prior to dispatch.",
  },
  updatedAt: "2026-01-01T00:00:00.000Z",
};

export type CustomerAuthSettings = {
  phoneOtpEnabled: boolean;
  googleSignInEnabled: boolean;
  updatedAt: string;
};

export const DEFAULT_CUSTOMER_AUTH_SETTINGS: CustomerAuthSettings = {
  phoneOtpEnabled: true,
  googleSignInEnabled: true,
  updatedAt: "2026-01-01T00:00:00.000Z",
};

export type OnlineSocialPlatform =
  | "whatsapp"
  | "instagram"
  | "youtube"
  | "playstore"
  | "website"
  | "facebook"
  | "telegram"
  | "x"
  | "custom";

export type OnlineSocialVisibility = "all" | "website" | "apk";

export type OnlineSocialLink = {
  id: string;
  platform: OnlineSocialPlatform;
  name: string;
  url: string;
  iconType: "preset" | "image";
  iconUrl?: string;
  tooltip: string;
  visibility: OnlineSocialVisibility;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};
