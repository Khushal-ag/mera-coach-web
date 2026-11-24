"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Script from "next/script";

import type { RazorpaySuccess } from "@/lib/razorpay";
import type { CoachCatalogPlan, CoachSuggestedPromo } from "@/types/premium";

import { CoachPhoto } from "@/components/coach-photo";
import { defaultPlanId, PlanPicker } from "@/components/premium/plan-picker";
import { AlertBanner } from "@/components/ui/alert-banner";
import { fetchCoachProfile } from "@/lib/api/coach";
import { firstApiError, isApiSuccess } from "@/lib/api/normalize";
import { confirmPremiumOrder, createPremiumOrder } from "@/lib/api/premium";
import { refreshPremiumStatus } from "@/lib/auth/premium-status";
import { resolveCoachPhotoUrl } from "@/lib/media/media-url";
import { quoteCheckout } from "@/lib/premium-pricing";
import {
  amountToPaise,
  RAZORPAY_SCRIPT_URL,
  RAZORPAY_THEME,
} from "@/lib/razorpay";

type Props = {
  plans: CoachCatalogPlan[];
  promo?: CoachSuggestedPromo | null;
  initialCoachId?: number;
  initialCoachCode?: string;
  /** Session display name. The code stays internal and is never edited. */
  displayName?: string;
  /** Plan id to start on, from the Pay Now link older app versions open. */
  initialPlanId?: string;
};

type ResolvedCoach = {
  coachId: number;
  coachCode: string;
  coachName: string;
  photo: string;
};

/**
 * Resolve coach for checkout display.
 * Prefer coachId (older app Pay Now links) so a mismatched/stale code cannot swap coaches.
 * profile-by-id hides non-public profiles: callers must still allow checkout
 * via deep-link coachId / coachCode when enrichment fails.
 */
async function lookupCoach(params: {
  coachId?: number;
  coachCode?: string;
}): Promise<{ coach?: ResolvedCoach; error?: string }> {
  const coachId =
    params.coachId && params.coachId > 0 ? params.coachId : undefined;
  const coachCode = params.coachCode?.trim() || undefined;
  if (!coachId && !coachCode) {
    return { error: "Coach account is missing." };
  }

  async function tryFetch(query: {
    coachId?: number;
    coachCode?: string;
  }): Promise<ResolvedCoach | undefined> {
    const profileRes = await fetchCoachProfile(query);
    const profile = profileRes.responseObj;
    if (!isApiSuccess(profileRes) || !profile?.coachId) return undefined;
    return {
      coachId: profile.coachId,
      coachCode: profile.coachCode || query.coachCode || "",
      coachName: profile.coachName || "Coach",
      photo: resolveCoachPhotoUrl(profile),
    };
  }

  try {
    // One key at a time: API prefers code when both are sent, which can
    // resolve the wrong coach if id/code are mismatched.
    if (coachId) {
      const byId = await tryFetch({ coachId });
      if (byId) {
        if (coachCode && byId.coachCode && byId.coachCode !== coachCode) {
          // Trust the numeric id from the link; ignore a stale code for display.
        }
        return { coach: byId };
      }
    }
    if (coachCode) {
      const byCode = await tryFetch({ coachCode });
      if (byCode) return { coach: byCode };
    }
    return {
      error:
        "Could not load that coach profile. Payment can still continue for the account that opened this page.",
    };
  } catch (error) {
    return {
      error:
        error instanceof Error ? error.message : "Could not look up coach.",
    };
  }
}

function fallbackCoachLabel(): string {
  return "Your coach account";
}

export function PremiumCheckout({
  plans,
  promo,
  initialCoachId = 0,
  initialCoachCode = "",
  displayName = "",
  initialPlanId = "",
}: Props) {
  const router = useRouter();
  const identified = initialCoachId > 0 || Boolean(initialCoachCode.trim());
  const suggestedPromo = promo?.code?.trim() ? promo : null;
  const checkoutLock = useRef(false);
  const seededName = displayName.trim();

  const [coachId, setCoachId] = useState(
    initialCoachId > 0 ? initialCoachId : 0,
  );
  const [coachCode, setCoachCode] = useState(initialCoachCode.trim());
  const [resolvedCoach, setResolvedCoach] = useState<ResolvedCoach | null>(
    seededName ?
      {
        coachId: initialCoachId > 0 ? initialCoachId : 0,
        coachCode: initialCoachCode.trim(),
        coachName: seededName,
        photo: "",
      }
    : null,
  );
  const [coachLoading, setCoachLoading] = useState(identified);
  // An older app link can open checkout on a chosen plan; anything that is not a live plan is ignored.
  const [planId, setPlanId] = useState(() =>
    plans.some((plan) => String(plan.planId) === initialPlanId) ? initialPlanId
    : defaultPlanId(plans),
  );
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

  useEffect(() => {
    if (!identified) return;
    let cancelled = false;

    void lookupCoach({
      coachId: initialCoachId > 0 ? initialCoachId : undefined,
      coachCode: initialCoachCode.trim() || undefined,
    }).then((result) => {
      if (cancelled) return;
      setCoachLoading(false);
      if (result.coach) {
        setResolvedCoach(result.coach);
        setCoachId(result.coach.coachId);
        setCoachCode(result.coach.coachCode);
        return;
      }

      const code = initialCoachCode.trim();
      setResolvedCoach({
        coachId: initialCoachId > 0 ? initialCoachId : 0,
        coachCode: code,
        coachName: seededName || fallbackCoachLabel(),
        photo: "",
      });
      setMessage(null);
      setStatus("idle");
    });
    return () => {
      cancelled = true;
    };
  }, [identified, initialCoachId, initialCoachCode, seededName]);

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
      if (paidCoachId > 0) setCoachId(paidCoachId);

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
            if (paidCoachId > 0) qs.set("coachId", String(paidCoachId));
            if (resolvedCode) qs.set("coachCode", resolvedCode);
            const coachName = resolvedCoach?.coachName || displayName;
            if (coachName && coachName !== "Coach") {
              qs.set("coachName", coachName);
            }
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

  const busy = status === "loading" || coachLoading;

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

      {resolvedCoach ?
        <div className="flex min-w-0 items-center gap-3 rounded-[var(--radius-md)] border border-line bg-surface p-3 sm:p-4">
          <div className="relative size-12 shrink-0 overflow-hidden rounded-full ring-1 ring-[color:var(--mc-secondary)]/20">
            <CoachPhoto
              src={resolvedCoach.photo}
              alt={resolvedCoach.coachName}
              name={resolvedCoach.coachName}
              className="object-cover"
              sizes="48px"
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-mc-secondary">
              Paying for
            </p>
            <p className="truncate font-display text-lg font-bold text-ink">
              {resolvedCoach.coachName}
            </p>
          </div>
        </div>
      : identified && coachLoading ?
        <p className="text-sm text-ink-muted">Loading your coach profile…</p>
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
