"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Script from "next/script";

import type { RegisterFormController } from "./use-register-form";

import type { RazorpaySuccess } from "@/lib/razorpay";
import type { CoachCatalogPlan, CoachSuggestedPromo } from "@/types/premium";

import { defaultPlanId, PlanPicker } from "@/components/premium/plan-picker";
import { AlertBanner } from "@/components/ui/alert-banner";
import { confirmRegistration } from "@/lib/api/coach";
import { firstApiError, isApiSuccess } from "@/lib/api/normalize";
import { createRegistrationOrder, fetchPremiumPlans } from "@/lib/api/premium";
import { quoteCheckout } from "@/lib/premium-pricing";
import {
  amountToPaise,
  RAZORPAY_SCRIPT_URL,
  RAZORPAY_THEME,
} from "@/lib/razorpay";
import { cn } from "@/lib/utils";

const PAID_BUT_NOT_CONFIRMED =
  "Your payment was received, but we could not finish creating your account just now. It will be created automatically within a few minutes and your password will be emailed to you. If it does not arrive, contact support.";

/** Pay first: the account is created only once the payment is confirmed. */
export function RegisterPaymentStep({
  form,
  plans,
  promo,
}: {
  form: RegisterFormController;
  plans: CoachCatalogPlan[];
  promo?: CoachSuggestedPromo | null;
}) {
  const {
    step,
    name,
    category,
    mobile,
    email,
    referrerMobile,
    showStep,
    setAccount,
  } = form;
  const lock = useRef(false);
  const [catalogPlans, setCatalogPlans] = useState(plans);
  const [catalogPromo, setCatalogPromo] = useState(promo);
  const suggestedPromo = catalogPromo?.code?.trim() ? catalogPromo : null;
  const [planId, setPlanId] = useState(() => defaultPlanId(plans));
  const [promoCode, setPromoCode] = useState(
    promo?.code?.trim() ? promo.code : "",
  );
  const promoTouched = useRef(false);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [scriptReady, setScriptReady] = useState(false);
  const [paid, setPaid] = useState(false);
  const receipt = useRef<Parameters<typeof confirmRegistration>[0] | null>(
    null,
  );

  useEffect(() => {
    let cancelled = false;
    void fetchPremiumPlans(true)
      .then((response) => {
        if (cancelled || !isApiSuccess(response) || !response.responseObj) {
          return;
        }
        const nextPlans = response.responseObj.plans;
        if (nextPlans.length === 0) return;
        setCatalogPlans(nextPlans);
        setCatalogPromo(response.responseObj.promo ?? null);
        setPlanId((current) =>
          nextPlans.some((plan) => String(plan.planId) === current) ? current
          : defaultPlanId(nextPlans),
        );
        const nextCode = response.responseObj.promo?.code?.trim() ?? "";
        if (!promoTouched.current && nextCode) setPromoCode(nextCode);
      })
      .catch(() => {
        // Keep the plans rendered with the page if the live refresh fails.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const selected = useMemo(
    () =>
      catalogPlans.find((plan) => String(plan.planId) === planId) ??
      catalogPlans[0],
    [catalogPlans, planId],
  );
  const quote = useMemo(
    () => quoteCheckout(selected, suggestedPromo, promoCode),
    [selected, suggestedPromo, promoCode],
  );
  const busy = status === "loading";

  function fail(text: string) {
    lock.current = false;
    setStatus("error");
    setMessage(text);
  }

  /** The payment is done; ask the server to create the account. Safe to repeat: the server creates it only once. */
  async function confirm() {
    const payload = receipt.current;
    if (!payload) return;
    setStatus("loading");
    setMessage("Payment received. Creating your account…");
    let reason = PAID_BUT_NOT_CONFIRMED;
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt > 0) await new Promise((done) => setTimeout(done, 2000));
      try {
        const confirmed = await confirmRegistration(payload);
        if (isApiSuccess(confirmed) && confirmed.responseObj) {
          setAccount(confirmed.responseObj);
          setStatus("idle");
          setMessage(null);
          showStep(3);
          return;
        }
        reason = firstApiError(confirmed) ?? PAID_BUT_NOT_CONFIRMED;
      } catch {
        reason = PAID_BUT_NOT_CONFIRMED;
      }
    }
    setPaid(true);
    fail(reason);
  }

  async function pay() {
    if (lock.current || !selected) return;
    lock.current = true;
    setStatus("loading");
    setMessage(null);
    try {
      const orderRes = await createRegistrationOrder({
        coachName: name.trim(),
        coachTypeCode: category.trim(),
        mobile: mobile.trim(),
        email: email.trim(),
        referrerMobile: referrerMobile.trim() || undefined,
        planId: selected.planId,
        promoCode: promoCode.trim() || undefined,
      });
      const order = orderRes.responseObj;
      if (!isApiSuccess(orderRes) || !order) {
        return fail(firstApiError(orderRes) ?? "Could not start the payment.");
      }
      if (order.error) return fail(order.error);
      if (!order.razorpayOrderId || !order.keyId) {
        return fail(
          "Payment could not start right now. Please try again in a moment.",
        );
      }
      if (!window.Razorpay || !scriptReady) {
        return fail("Payment checkout failed to load. Refresh and try again.");
      }
      const amountPaise = amountToPaise(order.amount);
      if (amountPaise === null) {
        return fail("Invalid payment amount. Please try again.");
      }

      const checkout = new window.Razorpay({
        key: order.keyId,
        amount: amountPaise,
        currency: order.currency || "INR",
        name: "Mera Coach",
        description: `${order.planName} · ${order.durationMonths} months`,
        order_id: order.razorpayOrderId,
        prefill: { name: name.trim(), email: email.trim(), contact: mobile },
        handler: (raw: unknown) => {
          const response = raw as RazorpaySuccess;
          receipt.current = {
            orderId: order.orderId,
            razorpayOrderId: response.razorpay_order_id,
            razorpayPaymentId: response.razorpay_payment_id,
            razorpaySignature: response.razorpay_signature,
          };
          void confirm();
        },
        theme: RAZORPAY_THEME,
        modal: {
          ondismiss: () =>
            fail("Checkout was closed before payment completed."),
        },
      });
      checkout.on("payment.failed", () =>
        fail("Payment was not completed. You can try again when ready."),
      );
      checkout.open();
      setMessage("Complete payment in the secure checkout window.");
    } catch (error) {
      fail(
        error instanceof Error ? error.message : "Checkout could not start.",
      );
    }
  }

  return (
    <div
      className={cn("rg-panel", step === 2 ? "" : "rg-hidden")}
      id="rgPanelPayment"
    >
      <Script
        src={RAZORPAY_SCRIPT_URL}
        strategy="afterInteractive"
        onLoad={() => setScriptReady(true)}
        onError={() =>
          fail("Could not load payment checkout. Refresh and try again.")
        }
      />
      <div className="rg-section-head">
        <div className="rg-sh-icon rg-sh-gold">
          <i className="fas fa-credit-card" />
        </div>
        <div>
          <h2>Choose a Plan & Pay</h2>
          <p>Your account is created as soon as the payment goes through</p>
        </div>
      </div>

      <div className="min-w-0 space-y-6">
        <PlanPicker
          plans={catalogPlans}
          selected={selected}
          quote={quote}
          promo={suggestedPromo}
          promoCode={promoCode}
          busy={busy || paid}
          onPlanId={setPlanId}
          onPromoCode={(code) => {
            promoTouched.current = true;
            setPromoCode(code);
          }}
        />
        {message ?
          <AlertBanner tone={status === "error" ? "error" : "info"}>
            {message}
          </AlertBanner>
        : null}
      </div>

      <div className="rg-nav">
        <button
          type="button"
          className="btn rg-btn-back"
          disabled={busy || paid}
          onClick={() => showStep(1)}
        >
          <i className="fas fa-arrow-left" /> Back
        </button>
        <button
          type="button"
          className="btn rg-btn-submit"
          disabled={busy || catalogPlans.length === 0}
          aria-busy={busy}
          onClick={() => void (paid ? confirm() : pay())}
        >
          <i className={paid ? "fas fa-sync-alt" : "fas fa-lock"} />{" "}
          {busy ?
            "Please wait…"
          : paid ?
            "Check again"
          : "Pay & Create Account"}
        </button>
      </div>
    </div>
  );
}
