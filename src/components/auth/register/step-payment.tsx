"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Script from "next/script";

import type { AppliedRegisterPromo } from "./register-plan-picker";
import type { RegisterFormController } from "./use-register-form";

import type { RazorpaySuccess } from "@/lib/razorpay";
import type { CoachCatalogPlan } from "@/types/premium";

import { defaultPlanId } from "@/components/premium/plan-picker";
import { AlertBanner } from "@/components/ui/alert-banner";
import { confirmRegistration } from "@/lib/api/coach";
import { firstApiError, isApiSuccess } from "@/lib/api/normalize";
import {
  createRegistrationOrder,
  fetchPremiumPlans,
  quoteRegistrationPromo,
} from "@/lib/api/premium";
import {
  amountToPaise,
  RAZORPAY_SCRIPT_URL,
  RAZORPAY_THEME,
} from "@/lib/razorpay";
import { cn } from "@/lib/utils";

import { RegisterPlanPicker } from "./register-plan-picker";

const PAID_BUT_NOT_CONFIRMED =
  "Your payment was received, but we could not finish creating your account just now. It will be created automatically within a few minutes and your password will be emailed to you. If it does not arrive, contact support.";

function planAmountOf(plan: CoachCatalogPlan | undefined) {
  return plan ? Math.max(0, plan.finalPrice) : 0;
}

/** Pay first: the account is created once the payment is confirmed, or immediately when the payable amount is 0. */
export function RegisterPaymentStep({
  form,
  plans,
}: {
  form: RegisterFormController;
  plans: CoachCatalogPlan[];
  promo?: unknown;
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
    setCompletedWithoutPayment,
  } = form;
  const lock = useRef(false);
  const [catalogPlans, setCatalogPlans] = useState(plans);
  const [planId, setPlanId] = useState(() => defaultPlanId(plans));
  const [promoCode, setPromoCode] = useState("");
  const [appliedPromo, setAppliedPromo] = useState<AppliedRegisterPromo | null>(
    null,
  );
  const [promoError, setPromoError] = useState<string | null>(null);
  const [promoBusy, setPromoBusy] = useState(false);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [scriptReady, setScriptReady] = useState(false);
  const [paid, setPaid] = useState(false);
  const receipt = useRef<Parameters<typeof confirmRegistration>[0] | null>(
    null,
  );
  const applySeq = useRef(0);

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
        setPlanId((current) =>
          nextPlans.some((plan) => String(plan.planId) === current) ? current
          : defaultPlanId(nextPlans),
        );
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
  const busy = status === "loading";

  function fail(text: string) {
    lock.current = false;
    setStatus("error");
    setMessage(text);
  }

  function finishAccount(
    account: {
      coachId: number;
      coachCode: string;
      uploadToken?: string | null;
    },
    withoutPayment = false,
  ) {
    setAccount({
      coachId: account.coachId,
      coachCode: account.coachCode,
      uploadToken: account.uploadToken ?? undefined,
    });
    setCompletedWithoutPayment(withoutPayment);
    setStatus("idle");
    setMessage(null);
    showStep(3);
  }

  async function applyPromo(code: string, plan: CoachCatalogPlan) {
    const trimmed = code.trim();
    if (!trimmed) {
      setPromoError("Enter a promo code.");
      return null;
    }
    const seq = ++applySeq.current;
    setPromoBusy(true);
    setPromoError(null);
    try {
      const response = await quoteRegistrationPromo(plan.planId, trimmed);
      if (seq !== applySeq.current) return null;
      if (!isApiSuccess(response) || !response.responseObj?.promoApplied) {
        setPromoError(
          firstApiError(response) ?? "This promo code is not valid.",
        );
        return null;
      }
      const quote = response.responseObj;
      const next: AppliedRegisterPromo = {
        code: quote.promoCode?.trim() || trimmed,
        planId: plan.planId,
        discountAmount: Math.max(0, quote.promoDiscountAmount),
        payableAmount: Math.max(0, quote.payableAmount),
      };
      setAppliedPromo(next);
      setPromoCode(next.code);
      setPromoError(null);
      return next;
    } catch (error) {
      if (seq !== applySeq.current) return null;
      setPromoError(
        error instanceof Error ?
          error.message
        : "This promo code could not be checked.",
      );
      return null;
    } finally {
      if (seq === applySeq.current) setPromoBusy(false);
    }
  }

  async function selectPlan(nextId: string) {
    setPlanId(nextId);
    setPromoError(null);
    const nextPlan = catalogPlans.find(
      (plan) => String(plan.planId) === nextId,
    );
    if (!appliedPromo || !nextPlan) return;
    const code = appliedPromo.code;
    setAppliedPromo(null);
    await applyPromo(code, nextPlan);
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
          finishAccount(confirmed.responseObj);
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

  async function proceed() {
    if (lock.current || !selected) return;
    lock.current = true;
    setStatus("loading");
    setMessage(null);
    try {
      let promo = appliedPromo;
      const typed = promoCode.trim();
      if (
        typed &&
        (!promo ||
          promo.planId !== selected.planId ||
          promo.code.toUpperCase() !== typed.toUpperCase())
      ) {
        promo = await applyPromo(typed, selected);
        if (!promo) {
          lock.current = false;
          setStatus("idle");
          return;
        }
      }
      if (!typed) promo = null;

      const amount =
        promo && promo.planId === selected.planId ?
          Math.max(0, promo.payableAmount)
        : planAmountOf(selected);

      const orderRes = await createRegistrationOrder({
        coachName: name.trim(),
        coachTypeCode: category.trim(),
        mobile: mobile.trim(),
        email: email.trim(),
        referrerMobile: referrerMobile.trim() || undefined,
        planId: selected.planId,
        promoCode: promo?.code || undefined,
        amount,
      });
      const order = orderRes.responseObj;
      if (!isApiSuccess(orderRes) || !order) {
        return fail(firstApiError(orderRes) ?? "Could not start the payment.");
      }
      if (order.error) return fail(order.error);
      if (order.completedWithoutPayment) {
        if (order.coachId <= 0 || !order.coachCode) {
          return fail("The account could not be created. Please try again.");
        }
        finishAccount(
          {
            coachId: order.coachId,
            coachCode: order.coachCode,
            uploadToken: order.uploadToken,
          },
          true,
        );
        return;
      }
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

      <ol
        className="mb-5 grid min-w-0 grid-cols-3 gap-1 sm:flex sm:items-center sm:gap-2"
        aria-label="Registration steps"
      >
        <li className="flex min-w-0 flex-col items-center gap-1 text-center sm:flex-row sm:items-center sm:gap-2 sm:text-left">
          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#1b4332] text-xs font-bold text-white">
            <span aria-hidden>✓</span>
          </span>
          <span className="text-[11px] leading-tight font-semibold text-[#1b4332] sm:truncate sm:text-sm">
            Register
          </span>
        </li>
        <li
          className="hidden h-px min-w-3 flex-1 bg-[#1b4332]/25 sm:block"
          aria-hidden
        />
        <li className="flex min-w-0 flex-col items-center gap-1 text-center sm:flex-row sm:items-center sm:gap-2 sm:text-left">
          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#e8a317] text-xs font-bold text-white">
            2
          </span>
          <span className="text-[11px] leading-tight font-semibold text-[#2c1810] sm:truncate sm:text-sm">
            <span className="sm:hidden">Plan & Pay</span>
            <span className="hidden sm:inline">Choose Plan & Pay</span>
          </span>
        </li>
        <li
          className="hidden h-px min-w-3 flex-1 bg-[#eadfce] sm:block"
          aria-hidden
        />
        <li className="flex min-w-0 flex-col items-center gap-1 text-center sm:flex-row sm:items-center sm:gap-2 sm:text-left">
          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#f3ebe1] text-xs font-bold text-[#8a7464]">
            3
          </span>
          <span className="text-[11px] leading-tight font-semibold text-[#8a7464] sm:truncate sm:text-sm">
            Get Started
          </span>
        </li>
      </ol>

      <div className="rg-section-head">
        <div className="rg-sh-icon rg-sh-gold">
          <i className="fas fa-credit-card" />
        </div>
        <div>
          <h2>Choose a Plan & Pay</h2>
          <p>Select a subscription plan that works best for you.</p>
        </div>
      </div>

      <div className="min-w-0 space-y-6">
        <RegisterPlanPicker
          plans={catalogPlans}
          selected={selected}
          promoCode={promoCode}
          appliedPromo={appliedPromo}
          promoError={promoError}
          promoBusy={promoBusy}
          busy={busy || paid}
          onPlanId={(id) => void selectPlan(id)}
          onPromoCode={(code) => {
            setPromoCode(code);
            setPromoError(null);
            if (
              appliedPromo &&
              code.trim().toUpperCase() !== appliedPromo.code.toUpperCase()
            ) {
              setAppliedPromo(null);
            }
          }}
          onApplyPromo={() => {
            if (selected) void applyPromo(promoCode, selected);
          }}
          onClearPromo={() => {
            setAppliedPromo(null);
            setPromoCode("");
            setPromoError(null);
          }}
        />
        {message ?
          <AlertBanner tone={status === "error" ? "error" : "info"}>
            {message}
          </AlertBanner>
        : null}
      </div>

      <div className="rg-nav rg-nav-pay">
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
          disabled={busy || promoBusy || catalogPlans.length === 0}
          aria-busy={busy}
          onClick={() => void (paid ? confirm() : proceed())}
        >
          {busy ?
            "Please wait…"
          : paid ?
            "Check again"
          : "Proceed"}
        </button>
      </div>
    </div>
  );
}
