import { BRAND_COLORS } from "@/constants/home";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, handler: (response: unknown) => void) => void;
    };
  }
}

export const RAZORPAY_SCRIPT_URL =
  "https://checkout.razorpay.com/v1/checkout.js";

/** The accent colour of the Checkout window. */
export const RAZORPAY_THEME = { color: BRAND_COLORS.primary };

/** What Checkout hands back after a payment; the API verifies the signature. */
export type RazorpaySuccess = {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
};

/** The order amount in paise, or null when it is not a charge Razorpay accepts (under one rupee). */
export function amountToPaise(amount: number): number | null {
  const paise = Math.round(Number(amount) * 100);
  return Number.isFinite(paise) && paise >= 100 ? paise : null;
}
