"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Script from "next/script";

import type { RazorpaySuccess } from "@/lib/razorpay";
import type { CoachCatalogPlan, CoachSuggestedPromo } from "@/types/premium";

import { CoachPhoto } from "@/components/coach-photo";
import { defaultPlanId, PlanPicker } from "@/components/premium/plan-picker";
import { AlertBanner } from "@/components/ui/alert-banner";
import { firstApiError, isApiSuccess } from "@/lib/api/normalize";
import { confirmPremiumOrder, createPremiumOrder } from "@/lib/api/premium";
import { refreshPremiumStatus } from "@/lib/auth/premium-status";
import { quoteCheckout } from "@/lib/premium-pricing";
import {
  amountToPaise,
  RAZORPAY_SCRIPT_URL,
  RAZORPAY_THEME,
} from "@/lib/razorpay";

type Props = {
  plans: CoachCatalogPlan[];
  promo?: CoachSuggestedPromo | null;
  coachId: number;
  coachCode: string;
  displayName?: string;
  photoUrl?: string;
};

export function PremiumCheckout({
  plans,
  promo,
  coachId,
  coachCode,
  displayName = "",
  photoUrl = "",
}: Props) {
  const router = useRouter();
  const suggestedPromo = promo?.code?.trim() ? promo : null;
  const checkoutLock = useRef(false);
  const coachName = displayName.trim();

  const [planId, setPlanId] = useState(() => defaultPlanId(plans));
  const [promoCode, setPromoCode] = useState(suggestedPromo?.code ?? "");
  const [status, setStatus] = useState<
    "idle" | "loading" | "success" | "error"
  >("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [scriptReady, setScriptReady] = useState(false);

  const selected = useMemo(
    () => plans.find((p) => String(p.planId) === planId) ?? plans[0],
    [plans, planId],
  );

  const quote = useMemo(
    () => quoteCheckout(selected, suggestedPromo, promoCode),
    [selected, suggestedPromo, promoCode],
  );

  const canPay = coachId > 0 || Boolean(coachCode.trim());

  async function startCheckout() {
    if (checkoutLock.current) return;
    setStatus("loading");
    setMessage(null);

    if (!selected) {
      setStatus("error");
      setMessage("Select a premium plan.");
      return;
    }

    const resolvedId = coachId;
    const resolvedCode = coachCode.trim() || undefined;

    if (resolvedId <= 0 && !resolvedCode) {
      setStatus("error");
      setMessage("Coach account is missing. Please sign in and try again.");
      return;
    }

    checkoutLock.current = true;

    try {
      const orderRes = await createPremiumOrder({
        coachId: resolvedId > 0 ? resolvedId : 0,
        coachCode: resolvedCode,
        planId: selected.planId,
        promoCode: promoCode.trim() || undefined,
      });

      if (!isApiSuccess(orderRes)) {
        checkoutLock.current = false;
        setStatus("error");
        setMessage(
          firstApiError(orderRes) ??
            orderRes.responseObj?.error ??
            "Could not create order.",
        );
        return;
      }

      const order = orderRes.responseObj;
      if (!order) {
        checkoutLock.current = false;
        setStatus("error");
        setMessage("Could not create order.");
        return;
      }
      if (order.error) {
        checkoutLock.current = false;
        setStatus("error");
        setMessage(order.error);
        return;
      }
      if (!order.razorpayOrderId || !order.keyId) {
        checkoutLock.current = false;
        setStatus("error");
        setMessage(
          "Payment could not start right now. Please try again in a moment.",
        );
        return;
      }
      if (!window.Razorpay || !scriptReady) {
        checkoutLock.current = false;
        setStatus("error");
        setMessage("Payment checkout failed to load. Refresh and try again.");
        return;
      }

      const amountPaise = amountToPaise(order.amount);
      if (amountPaise === null) {
        checkoutLock.current = false;
        setStatus("error");
        setMessage("Invalid payment amount. Please try again.");
        return;
      }

      // Prefer the coach id the order was created for.
      const paidCoachId = order.coachId > 0 ? order.coachId : resolvedId;

      const rzp = new window.Razorpay({
        key: order.keyId,
        amount: amountPaise,
        currency: order.currency || "INR",
        name: "Mera Coach",
        description: `${order.planName} · ${order.durationMonths} months`,
        order_id: order.razorpayOrderId,
        handler: async (raw: unknown) => {
          const response = raw as RazorpaySuccess;
          setStatus("loading");
          setMessage("Confirming payment…");
          try {
            const confirmRes = await confirmPremiumOrder({
              orderId: order.orderId,
              coachId: paidCoachId > 0 ? paidCoachId : order.coachId,
              coachCode: resolvedCode,
              planId: order.planId,
              amount: order.amount,
              promoCode: order.promoCode ?? undefined,
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });
            if (!isApiSuccess(confirmRes) || !confirmRes.responseObj?.isPaid) {
              checkoutLock.current = false;
              setStatus("error");
              setMessage(
                firstApiError(confirmRes) ??
                  confirmRes.responseObj?.error ??
                  "Payment received but confirmation failed. Contact support with your payment reference.",
              );
              return;
            }
            const periodEnd = confirmRes.responseObj.periodEnd;
            const qs = new URLSearchParams({
              orderId: confirmRes.responseObj.orderId,
              plan: confirmRes.responseObj.planName,
            });
            if (periodEnd) qs.set("periodEnd", periodEnd);
            try {
              await refreshPremiumStatus();
            } catch {
              // Success page retries. Checkout still continues.
            }
            router.push(`/premium/success?${qs.toString()}`);
          } catch (error) {
            checkoutLock.current = false;
            setStatus("error");
            setMessage(
              error instanceof Error ?
                error.message
              : "Payment confirmation failed.",
            );
          }
        },
        theme: RAZORPAY_THEME,
        modal: {
          ondismiss: () => {
            checkoutLock.current = false;
            setStatus("error");
            setMessage("Checkout was closed before payment completed.");
          },
        },
      });

      rzp.on("payment.failed", () => {
        checkoutLock.current = false;
        setStatus("error");
        setMessage("Payment was not completed. You can try again when ready.");
      });

      rzp.open();
      // Stay in loading so Pay now cannot double-submit while Razorpay is open.
      setMessage("Complete payment in the secure checkout window.");
    } catch (error) {
      checkoutLock.current = false;
      setStatus("error");
      setMessage(
        error instanceof Error ? error.message : "Checkout could not start.",
      );
    }
  }

  const busy = status === "loading";

  return (
    <div className="min-w-0 space-y-6">
      <Script
        src={RAZORPAY_SCRIPT_URL}
        strategy="afterInteractive"
        onLoad={() => setScriptReady(true)}
        onError={() => {
          setScriptReady(false);
          setStatus("error");
          setMessage("Could not load payment checkout. Refresh and try again.");
        }}
      />

      {coachName ?
        <div className="flex min-w-0 items-center gap-3 rounded-[var(--radius-md)] border border-line bg-surface p-3 sm:p-4">
          <div className="relative size-12 shrink-0 overflow-hidden rounded-full ring-1 ring-[color:var(--mc-secondary)]/20">
            <CoachPhoto
              src={photoUrl}
              alt={coachName}
              name={coachName}
              className="object-cover"
              sizes="48px"
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-mc-secondary">
              Paying for
            </p>
            <p className="truncate font-display text-lg font-bold text-ink">
              {coachName}
            </p>
          </div>
        </div>
      : null}

      <PlanPicker
        plans={plans}
        selected={selected}
        quote={quote}
        promo={suggestedPromo}
        promoCode={promoCode}
        busy={busy}
        onPlanId={setPlanId}
        onPromoCode={setPromoCode}
      />

      <button
        type="button"
        onClick={() => void startCheckout()}
        disabled={busy || plans.length === 0 || !canPay}
        className="mc-btn-primary mc-btn-pay w-full max-w-full sm:w-auto"
      >
        {status === "loading" ?
          message?.startsWith("Complete payment") ?
            "Waiting for payment…"
          : message?.startsWith("Confirming") ?
            "Confirming…"
          : "Starting checkout…"
        : "Pay now"}
      </button>

      {message ?
        <AlertBanner
          tone={
            status === "success" ? "success"
            : status === "error" ?
              "error"
            : "info"
          }
        >
          {message}
        </AlertBanner>
      : null}
    </div>
  );
}
