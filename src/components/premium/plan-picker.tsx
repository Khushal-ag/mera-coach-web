import type { quoteCheckout } from "@/lib/premium-pricing";
import type { CoachCatalogPlan, CoachSuggestedPromo } from "@/types/premium";

import { AlertBanner } from "@/components/ui/alert-banner";
import { TextField } from "@/components/ui/field";
import {
  formatInr,
  planDiscountOffPercent,
  planPayableMonthly,
  planShowsDiscount,
} from "@/lib/premium-pricing";

/** The shortest active plan, until the coach picks another. */
export function defaultPlanId(plans: CoachCatalogPlan[]): string {
  const shortest = plans.reduce<CoachCatalogPlan | undefined>((best, plan) => {
    if (!best || plan.durationMonths < best.durationMonths) return plan;
    return best;
  }, undefined);
  return shortest ? String(shortest.planId) : "";
}

/** Plan cards, promo code and the price breakdown. Used by renewal and by registration so both show the same prices. */
export function PlanPicker({
  plans,
  selected,
  quote,
  promo,
  promoCode,
  busy,
  onPlanId,
  onPromoCode,
}: {
  plans: CoachCatalogPlan[];
  selected: CoachCatalogPlan | undefined;
  quote: ReturnType<typeof quoteCheckout>;
  promo: CoachSuggestedPromo | null;
  promoCode: string;
  busy: boolean;
  onPlanId: (planId: string) => void;
  onPromoCode: (code: string) => void;
}) {
  return (
    <>
      {plans.length === 0 ?
        <AlertBanner tone="info">
          No premium plans are available right now. Please try again later.
        </AlertBanner>
      : <div
          className="grid min-w-0 gap-4 md:grid-cols-2"
          role="radiogroup"
          aria-label="Premium plans"
        >
          {plans.map((plan) => {
            const active = String(plan.planId) === String(selected?.planId);
            const monthly = planPayableMonthly(plan);
            const discounted = planShowsDiscount(plan);
            const off = planDiscountOffPercent(plan);
            return (
              <button
                key={plan.planId}
                type="button"
                role="radio"
                aria-checked={active}
                tabIndex={active ? 0 : -1}
                onClick={() => onPlanId(String(plan.planId))}
                onKeyDown={(event) => {
                  const forward =
                    event.key === "ArrowRight" || event.key === "ArrowDown";
                  const backward =
                    event.key === "ArrowLeft" || event.key === "ArrowUp";
                  if (!forward && !backward) return;
                  event.preventDefault();
                  const index = plans.findIndex(
                    (item) => String(item.planId) === String(selected?.planId),
                  );
                  const delta = forward ? 1 : -1;
                  const next =
                    plans[(index + delta + plans.length) % plans.length];
                  if (!next) return;
                  onPlanId(String(next.planId));
                  const group = event.currentTarget.parentElement;
                  const target = group?.querySelector<HTMLButtonElement>(
                    `[data-plan-id="${next.planId}"]`,
                  );
                  target?.focus();
                }}
                data-plan-id={plan.planId}
                className={`relative min-h-11 min-w-0 cursor-pointer rounded-[var(--radius-md)] border-2 p-4 text-left transition focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-mc-primary active:scale-[0.99] sm:p-5 ${
                  active ?
                    "border-mc-secondary bg-[#d6ede5] shadow-[0_10px_24px_rgba(27,67,50,0.14)] ring-2 ring-mc-secondary"
                  : "border-line bg-white hover:border-mc-secondary/35"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold text-mc-secondary">
                    {plan.durationMonths}{" "}
                    {plan.durationMonths === 1 ? "month" : "months"}
                  </p>
                  {active ?
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-mc-secondary px-2 py-0.5 text-[11px] font-bold tracking-wide text-white">
                      <i
                        className="fas fa-check"
                        style={{ fontSize: 14 }}
                        aria-hidden
                      />
                      Selected
                    </span>
                  : null}
                </div>
                <h3 className="mt-1 truncate font-display text-xl font-bold text-ink">
                  {plan.planName}
                </h3>
                <p className="mt-3 flex flex-wrap items-baseline gap-x-1 font-display text-2xl font-bold sm:text-3xl">
                  <span className="tabular-nums">{formatInr(monthly)}</span>
                  <span className="text-base font-semibold text-mc-primary">
                    / month
                  </span>
                </p>
                {discounted ?
                  <p className="mt-1 text-sm text-ink-muted">
                    <span className="whitespace-nowrap tabular-nums line-through">
                      {formatInr(plan.basePrice)}
                    </span>{" "}
                    <span className="whitespace-nowrap tabular-nums">
                      {formatInr(plan.finalPrice)}
                    </span>
                    {off != null ?
                      <span className="ml-2 inline-flex rounded-full bg-[color:var(--mc-primary-light)] px-2 py-0.5 text-xs font-bold whitespace-nowrap text-mc-primary">
                        {off}% off
                      </span>
                    : null}
                  </p>
                : <p className="mt-1 text-sm text-ink-muted">
                    <span className="whitespace-nowrap tabular-nums">
                      {formatInr(plan.finalPrice)}
                    </span>{" "}
                    total
                  </p>
                }
              </button>
            );
          })}
        </div>
      }

      {promo ?
        <AlertBanner tone="info" className="min-w-0 break-words">
          Use promo code <strong className="break-all">{promo.code}</strong> to
          get early access discount. Limited period offer.
        </AlertBanner>
      : null}

      <TextField
        label="Promo code"
        value={promoCode}
        onChange={(e) => onPromoCode(e.target.value)}
        placeholder="Optional"
        disabled={busy}
        className="min-w-0"
      />

      {quote && selected ?
        <div className="min-w-0 rounded-[var(--radius-md)] border border-line bg-surface p-4 sm:p-5">
          <p className="text-xs font-semibold text-mc-secondary">
            Price breakdown
          </p>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex items-start justify-between gap-3">
              <dt className="min-w-0 text-ink-muted">Original amount</dt>
              <dd
                className={
                  quote.planDiscountAmount > 0.009 || quote.promoApplied ?
                    "shrink-0 whitespace-nowrap text-ink-muted tabular-nums line-through"
                  : "shrink-0 font-semibold whitespace-nowrap text-ink tabular-nums"
                }
              >
                {formatInr(quote.originalAmount)}
              </dd>
            </div>
            {quote.planDiscountAmount > 0.009 ?
              <div className="flex items-start justify-between gap-3">
                <dt className="min-w-0 text-ink-muted">
                  Plan discount
                  {quote.planDiscountPercent != null ?
                    <span className="whitespace-nowrap">
                      {` (${quote.planDiscountPercent}% off)`}
                    </span>
                  : null}
                </dt>
                <dd className="shrink-0 font-medium whitespace-nowrap text-mc-secondary tabular-nums">
                  -{formatInr(quote.planDiscountAmount)}
                </dd>
              </div>
            : null}
            {quote.promoApplied ?
              <>
                {quote.planDiscountAmount > 0.009 ?
                  <div className="flex items-start justify-between gap-3">
                    <dt className="min-w-0 text-ink-muted">Plan price</dt>
                    <dd className="shrink-0 whitespace-nowrap text-ink-muted tabular-nums line-through">
                      {formatInr(quote.planAmount)}
                    </dd>
                  </div>
                : null}
                <div className="flex items-start justify-between gap-3">
                  <dt className="min-w-0 text-ink-muted">
                    <span>
                      Promo
                      {quote.promoDiscountPercent != null ?
                        <span className="whitespace-nowrap">
                          {` · ${quote.promoDiscountPercent}% off`}
                        </span>
                      : null}
                    </span>
                    {quote.promoCode ?
                      <span className="mt-0.5 block text-xs tracking-wide break-all text-ink-muted/90 uppercase">
                        {quote.promoCode}
                      </span>
                    : null}
                  </dt>
                  <dd className="shrink-0 font-medium whitespace-nowrap text-mc-secondary tabular-nums">
                    -{formatInr(quote.promoDiscountAmount)}
                  </dd>
                </div>
              </>
            : null}
            <div className="flex items-start justify-between gap-3 border-t border-line pt-2">
              <dt className="min-w-0 font-semibold text-ink">Amount to pay</dt>
              <dd className="shrink-0 font-display text-xl font-bold whitespace-nowrap text-ink tabular-nums">
                {formatInr(quote.payableAmount)}
              </dd>
            </div>
          </dl>
        </div>
      : null}
    </>
  );
}
