"use client";

import type { CoachCatalogPlan } from "@/types/premium";

import { AlertBanner } from "@/components/ui/alert-banner";
import {
  formatInr,
  planDiscountOffPercent,
  planPayableMonthly,
  planShowsDiscount,
} from "@/lib/premium-pricing";
import { cn } from "@/lib/utils";

export type AppliedRegisterPromo = {
  code: string;
  planId: number;
  discountAmount: number;
  payableAmount: number;
};

export function RegisterPlanPicker({
  plans,
  selected,
  promoCode,
  appliedPromo,
  promoError,
  promoBusy,
  busy,
  onPlanId,
  onPromoCode,
  onApplyPromo,
  onClearPromo,
}: {
  plans: CoachCatalogPlan[];
  selected: CoachCatalogPlan | undefined;
  promoCode: string;
  appliedPromo: AppliedRegisterPromo | null;
  promoError: string | null;
  promoBusy: boolean;
  busy: boolean;
  onPlanId: (planId: string) => void;
  onPromoCode: (code: string) => void;
  onApplyPromo: () => void;
  onClearPromo: () => void;
}) {
  const originalAmount =
    selected ?
      selected.basePrice > 0 ?
        selected.basePrice
      : selected.finalPrice
    : 0;
  const planAmount = selected?.finalPrice ?? 0;
  const planDiscountAmount = Math.max(0, originalAmount - planAmount);
  const planDiscountPercent =
    selected ? planDiscountOffPercent(selected) : null;
  const promoApplies =
    appliedPromo != null &&
    selected != null &&
    appliedPromo.planId === selected.planId;
  const payableAmount =
    promoApplies ? Math.max(0, appliedPromo.payableAmount) : planAmount;
  const locked = busy || promoBusy;

  return (
    <>
      {plans.length === 0 ?
        <AlertBanner tone="info">
          No premium plans are available right now. Please try again later.
        </AlertBanner>
      : <div
          className="flex min-w-0 flex-col gap-2.5"
          role="radiogroup"
          aria-label="Subscription plans"
          onKeyDown={(event) => {
            const forward =
              event.key === "ArrowRight" || event.key === "ArrowDown";
            const backward =
              event.key === "ArrowLeft" || event.key === "ArrowUp";
            if ((!forward && !backward) || locked) return;
            event.preventDefault();
            const index = plans.findIndex(
              (plan) => String(plan.planId) === String(selected?.planId),
            );
            const delta = forward ? 1 : -1;
            const next =
              plans[(Math.max(index, 0) + delta + plans.length) % plans.length];
            if (!next) return;
            onPlanId(String(next.planId));
            const group = event.currentTarget;
            requestAnimationFrame(() => {
              group
                .querySelector<HTMLInputElement>(
                  `input[name="register-plan"][value="${next.planId}"]`,
                )
                ?.focus();
            });
          }}
        >
          {plans.map((plan) => {
            const active = String(plan.planId) === String(selected?.planId);
            const monthly = planPayableMonthly(plan);
            const discounted = planShowsDiscount(plan);
            const off = planDiscountOffPercent(plan);
            return (
              <label
                key={plan.planId}
                className={cn(
                  "flex min-h-14 w-full min-w-0 cursor-pointer items-start gap-3 rounded-[14px] border px-3.5 py-3 transition sm:items-center sm:px-4",
                  "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-[3px] has-[:focus-visible]:outline-[#d05c26]",
                  active ?
                    "border-[#1b4332] bg-[#eef6ef] shadow-[0_8px_20px_rgba(27,67,50,0.08)]"
                  : "border-[#eadfce] bg-[#fffdf9] hover:border-[#1b4332]/35",
                  locked && "cursor-not-allowed opacity-70",
                )}
              >
                <input
                  type="radio"
                  name="register-plan"
                  value={String(plan.planId)}
                  checked={active}
                  disabled={locked}
                  onChange={() => onPlanId(String(plan.planId))}
                  className="sr-only"
                />
                <span
                  aria-hidden
                  className={cn(
                    "mt-1 grid size-[18px] shrink-0 place-items-center rounded-full border-2 sm:mt-0",
                    active ?
                      "border-[#1b4332] bg-[#1b4332]"
                    : "border-[#cbbba8] bg-white",
                  )}
                >
                  {active ?
                    <span className="size-1.5 rounded-full bg-white" />
                  : null}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3 sm:gap-y-1">
                  <span className="flex min-w-0 items-baseline justify-between gap-2 sm:contents">
                    <span className="min-w-0 font-display text-[15px] font-bold text-[#2c1810] sm:text-base">
                      {plan.planName}
                    </span>
                    <span className="shrink-0 text-right sm:order-last sm:ml-auto">
                      <span className="font-display text-[15px] font-bold whitespace-nowrap text-[#d05c26] tabular-nums sm:text-lg">
                        {formatInr(monthly)}
                      </span>
                      <span className="ml-1 text-xs font-semibold whitespace-nowrap text-[#d05c26]">
                        / month
                      </span>
                    </span>
                  </span>
                  <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                    {discounted ?
                      <span className="whitespace-nowrap text-[#8a7464] tabular-nums line-through">
                        {formatInr(plan.basePrice)}
                      </span>
                    : null}
                    <span className="font-semibold whitespace-nowrap text-[#1b4332] tabular-nums">
                      {formatInr(plan.finalPrice)}
                    </span>
                    {off != null ?
                      <span className="inline-flex rounded-full bg-[#fdf3e0] px-2 py-0.5 text-[11px] font-bold whitespace-nowrap text-[#9a6a12]">
                        {off}% off
                      </span>
                    : null}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      }

      {selected ?
        <div className="min-w-0 rounded-[16px] border border-[#eadfce] bg-[#fffdf9] p-3.5 sm:p-5">
          <p className="font-display text-sm font-bold text-[#1b4332]">
            Price Breakdown
          </p>
          <dl className="mt-3 space-y-2.5 text-sm">
            <div className="flex items-start justify-between gap-3">
              <dt className="min-w-0 text-[#6f5b4c]">Original amount</dt>
              <dd className="shrink-0 whitespace-nowrap text-[#2c1810] tabular-nums">
                {formatInr(originalAmount)}
              </dd>
            </div>
            <div className="flex items-start justify-between gap-3">
              <dt className="min-w-0 text-[#6f5b4c]">
                Plan discount
                {planDiscountPercent != null ?
                  <span className="whitespace-nowrap">
                    {` (${planDiscountPercent}% off)`}
                  </span>
                : null}
              </dt>
              <dd className="shrink-0 font-medium whitespace-nowrap text-[#178676] tabular-nums">
                {planDiscountAmount > 0.009 ?
                  `-${formatInr(planDiscountAmount)}`
                : formatInr(0)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-[10px] bg-[#e7f4f1] px-3 py-2">
              <dt className="min-w-0 font-semibold text-[#178676]">
                Plan Amount
              </dt>
              <dd className="shrink-0 font-display text-base font-bold whitespace-nowrap text-[#178676] tabular-nums">
                {formatInr(planAmount)}
              </dd>
            </div>
            <div className="pt-1">
              <label
                htmlFor="rgPromoCode"
                className="mb-1.5 block text-sm font-medium text-[#2c1810]"
              >
                Enter Promo Code if any
              </label>
              <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-stretch">
                <input
                  id="rgPromoCode"
                  value={promoCode}
                  onChange={(event) => onPromoCode(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter") return;
                    event.preventDefault();
                    if (!locked && promoCode.trim()) onApplyPromo();
                  }}
                  placeholder="Enter code"
                  autoComplete="off"
                  spellCheck={false}
                  disabled={locked}
                  aria-invalid={promoError ? true : undefined}
                  aria-describedby={promoError ? "rgPromoError" : undefined}
                  className="min-h-11 min-w-0 flex-1 rounded-[10px] border border-[#eadfce] bg-white px-3 text-sm text-[#2c1810] outline-none focus-visible:border-[#d05c26] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d05c26]"
                />
                {promoApplies ?
                  <button
                    type="button"
                    className="btn min-h-11 w-full justify-center rounded-[10px] border border-[#1b4332]/20 bg-white px-4 text-sm font-semibold text-[#1b4332] sm:w-auto"
                    disabled={locked}
                    onClick={onClearPromo}
                  >
                    Remove
                  </button>
                : <button
                    type="button"
                    className="btn min-h-11 w-full justify-center rounded-[10px] bg-[#1b4332] px-4 text-sm font-semibold text-white disabled:opacity-60 sm:w-auto"
                    disabled={locked || !promoCode.trim()}
                    onClick={onApplyPromo}
                  >
                    {promoBusy ? "Checking…" : "Apply"}
                  </button>
                }
              </div>
              {promoError ?
                <p
                  id="rgPromoError"
                  className="mt-1.5 text-sm text-[#b42318]"
                  role="alert"
                >
                  {promoError}
                </p>
              : null}
              {promoApplies ?
                <div className="mt-2 flex items-start justify-between gap-3">
                  <span className="min-w-0 text-[#6f5b4c]">
                    Promo Code Discount
                    <span className="mt-0.5 block text-xs tracking-wide break-all text-[#6f5b4c]">
                      {appliedPromo.code}
                    </span>
                  </span>
                  <span className="shrink-0 font-medium whitespace-nowrap text-[#178676] tabular-nums">
                    -{formatInr(appliedPromo.discountAmount)}
                  </span>
                </div>
              : null}
            </div>
            <div className="flex items-center justify-between gap-3 rounded-[10px] bg-[#fdf0e8] px-3 py-2.5">
              <dt className="min-w-0 font-semibold text-[#d05c26]">
                Amount Payable
              </dt>
              <dd className="shrink-0 font-display text-xl font-bold whitespace-nowrap text-[#d05c26] tabular-nums">
                {formatInr(payableAmount)}
              </dd>
            </div>
          </dl>
        </div>
      : null}
    </>
  );
}
