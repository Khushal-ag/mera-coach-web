"use client";

import { useEffect, useMemo } from "react";

import type { AdminPlan } from "@/lib/api/admin";
import type { CoachCatalogPlan } from "@/types/premium";

import {
  AdminAddButton,
  AdminEmptyState,
  AdminErrorBanner,
  AdminForm,
  AdminGroupRow,
  AdminListCard,
  AdminLoadingState,
  AdminPreviewPanel,
  AdminRowActions,
  AdminTable,
  AdminToast,
  AdminToggleField,
} from "@/components/admin/admin-list-parts";
import { AdminStatusChip } from "@/components/admin/admin-status-chip";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import {
  useAdminEditor,
  useAdminList,
} from "@/components/admin/use-admin-list";
import {
  fetchAdminPlans,
  saveAdminPlan,
  setAdminPlanActive,
} from "@/lib/api/admin";
import {
  formatInr,
  planDiscountOffPercent,
  planPayableMonthly,
  planShowsDiscount,
} from "@/lib/premium-pricing";

type Draft = {
  planId: number;
  planName: string;
  durationMonths: string;
  /** Per month, before the plan discount. */
  listMonthly: string;
  /** Per month, what the coach pays. */
  payMonthly: string;
  isActive: boolean;
};

const emptyDraft = (): Draft => ({
  planId: 0,
  planName: "",
  durationMonths: "",
  listMonthly: "",
  payMonthly: "",
  isActive: true,
});

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

function toDraft(plan: AdminPlan): Draft {
  const months = plan.durationMonths > 0 ? plan.durationMonths : 1;
  return {
    planId: plan.planId,
    planName: plan.planName,
    durationMonths: String(plan.durationMonths),
    listMonthly: String(round2(plan.basePrice / months)),
    payMonthly: String(round2(plan.finalPrice / months)),
    isActive: plan.isActive,
  };
}

/** Same shape the public pay page builds its plan cards from. */
function draftAsCatalogPlan(draft: Draft): CoachCatalogPlan | null {
  const months = Number(draft.durationMonths);
  const list = Number(draft.listMonthly);
  const pay = Number(draft.payMonthly);
  if (!(months >= 1) || !(list > 0) || !(pay > 0)) return null;
  const basePrice = round2(list * months);
  const finalPrice = round2(pay * months);
  return {
    planId: draft.planId,
    planName: draft.planName.trim() || "Plan name",
    durationMonths: months,
    basePrice,
    finalPrice,
    discountPercent: round2(((basePrice - finalPrice) / basePrice) * 100),
  };
}

function monthsLabel(months: number) {
  return months === 1 ? "1 month" : `${months} months`;
}

/** The plan card as a coach sees it on the register page. Shown once, in the form. */
function PlanPreview({ plan }: { plan: CoachCatalogPlan }) {
  const discount = planShowsDiscount(plan);
  const off = planDiscountOffPercent(plan);
  return (
    <div className="rounded-[14px] border border-[var(--cl-border)] bg-white px-4 py-3 shadow-sm">
      <p className="text-xs text-[var(--cl-text-lt)]">
        {monthsLabel(plan.durationMonths)}
      </p>
      <p className="font-[family-name:var(--font-poppins)] text-sm font-bold text-[var(--cl-text)]">
        {plan.planName}
      </p>
      <p className="mt-1 font-[family-name:var(--font-poppins)] text-xl font-bold text-[var(--cl-text)]">
        {formatInr(planPayableMonthly(plan))}
        <span className="text-xs font-semibold text-[var(--cl-primary)]">
          {" "}
          / month
        </span>
      </p>
      <p className="mt-0.5 text-xs text-[var(--cl-text-lt)]">
        {discount ?
          <>
            <s>{formatInr(plan.basePrice)}</s> {formatInr(plan.finalPrice)}
            {off ?
              <span className="ml-1.5 rounded-full bg-[var(--cl-gold-lt)] px-1.5 py-0.5 text-xs font-bold text-[var(--cl-gold)]">
                {off}% off
              </span>
            : null}
          </>
        : <>{formatInr(plan.finalPrice)} total</>}
      </p>
    </div>
  );
}

const COLUMNS = 7;

export function PlansSection({
  onCount,
}: {
  onCount?: (count: number) => void;
}) {
  const list = useAdminList(fetchAdminPlans, "Could not load plans.");
  const plans = list.rows;
  const editor = useAdminEditor(emptyDraft, (d) => d.planId);
  const { draft, setDraft, saving } = editor;

  useEffect(() => {
    if (list.loadedAt > 0) onCount?.(plans.length);
  }, [list.loadedAt, plans.length, onCount]);

  function onSave(event: React.FormEvent) {
    event.preventDefault();
    const months = Number(draft.durationMonths);
    const listMonthly = Number(draft.listMonthly);
    const payMonthly = Number(draft.payMonthly);
    if (!draft.planName.trim()) {
      editor.setFormError("Give the plan a name.");
      return;
    }
    if (!Number.isInteger(months) || months < 1 || months > 60) {
      editor.setFormError(
        "Length must be a whole number of months, from 1 to 60.",
      );
      return;
    }
    if (!(listMonthly > 0) || !(payMonthly > 0)) {
      editor.setFormError("Enter both monthly prices.");
      return;
    }
    if (payMonthly > listMonthly) {
      editor.setFormError(
        "What coaches pay per month can’t be higher than the full price.",
      );
      return;
    }
    const adding = !draft.planId;
    void editor.submit(async () => {
      await saveAdminPlan({
        planId: draft.planId || undefined,
        planName: draft.planName,
        durationMonths: months,
        basePrice: round2(listMonthly * months),
        finalPrice: round2(payMonthly * months),
        isActive: draft.isActive,
      });
      list.setNotice(adding ? "Plan added." : "Plan updated.");
      list.reload();
    }, "Could not save plan.");
  }

  function setActive(plan: AdminPlan, isActive: boolean) {
    void list.runAction(() => setAdminPlanActive(plan.planId, isActive), {
      confirm:
        isActive ? undefined : (
          {
            title: `Deactivate ${plan.planName}?`,
            message:
              "Coaches won’t see it on the register page. Existing purchases are unaffected.",
            confirmLabel: "Deactivate",
            busyLabel: "Deactivating…",
          }
        ),
      failure: "Could not update plan.",
      success: isActive ? "Plan activated." : "Plan deactivated.",
    });
  }

  const preview = draftAsCatalogPlan(draft);

  const { active, inactive } = useMemo(() => {
    const byLength = (a: AdminPlan, b: AdminPlan) =>
      a.durationMonths - b.durationMonths ||
      a.planName.localeCompare(b.planName);
    return {
      active: plans.filter((p) => p.isActive).sort(byLength),
      inactive: plans.filter((p) => !p.isActive).sort(byLength),
    };
  }, [plans]);

  function renderRow(plan: AdminPlan) {
    const card: CoachCatalogPlan = { ...plan };
    const discount = planShowsDiscount(card);
    const off = planDiscountOffPercent(card);
    const lastActive = plan.isActive && active.length <= 1;
    // Inactive rows mute with a colour (not opacity) so text contrast stays measurable.
    const ink =
      plan.isActive ? "text-[var(--cl-text)]" : "text-[var(--cl-text-lt)]";
    return (
      <tr
        key={plan.planId}
        className={plan.isActive ? undefined : "cl-admin-row-inactive"}
      >
        <td>
          <div
            className={`font-[family-name:var(--font-poppins)] text-[13.5px] font-bold ${ink}`}
          >
            {plan.planName}
          </div>
          <div className="mt-0.5 text-xs text-[var(--cl-text-lt)]">
            <i className="far fa-clock mr-1" aria-hidden />
            {monthsLabel(plan.durationMonths)}
          </div>
        </td>
        <td>
          <div
            className={`font-[family-name:var(--font-poppins)] font-bold ${ink}`}
          >
            {formatInr(planPayableMonthly(card))}
            <span className="text-xs font-semibold text-[var(--cl-text-lt)]">
              {" "}
              / month
            </span>
          </div>
          {discount ?
            <div className="mt-0.5 text-xs text-[var(--cl-text-lt)]">
              <s>{formatInr(plan.basePrice / (plan.durationMonths || 1))}</s>{" "}
              full price
            </div>
          : null}
        </td>
        <td>
          <div
            className={`font-[family-name:var(--font-poppins)] font-bold ${ink}`}
          >
            {formatInr(plan.finalPrice)}
          </div>
          <div className="mt-0.5 text-xs text-[var(--cl-text-lt)]">
            {discount ?
              <>
                <s>{formatInr(plan.basePrice)}</s> before discount
              </>
            : "for the full term"}
          </div>
        </td>
        <td>
          {off ?
            <AdminStatusChip tone="accent" icon="fa-percent">
              {off}% off
            </AdminStatusChip>
          : <span className="text-xs text-[var(--cl-text-lt)]">None</span>}
        </td>
        <td>
          <AdminStatusChip
            tone={plan.isActive ? "ok" : "muted"}
            icon={plan.isActive ? "fa-circle-check" : "fa-pause"}
          >
            {plan.isActive ? "Active" : "Inactive"}
          </AdminStatusChip>
        </td>
        <td className="tabular-nums">
          <span
            className={
              plan.subscriptionCount > 0 ?
                "font-semibold"
              : "text-[var(--cl-text-lt)]"
            }
          >
            {plan.subscriptionCount}
          </span>
        </td>
        <td className="clt-td-actions">
          <AdminRowActions
            label={plan.planName}
            isActive={plan.isActive}
            onEdit={() => editor.startEdit(toDraft(plan))}
            onToggle={() => setActive(plan, !plan.isActive)}
            toggleDisabled={lastActive}
            toggleTitle={
              lastActive ? "Keep at least one plan active" : undefined
            }
          />
        </td>
      </tr>
    );
  }

  return (
    <div>
      <AdminErrorBanner message={list.error} />

      {editor.open ?
        <AdminForm
          title={
            editor.isEditing ? `Edit ${draft.planName || "plan"}` : "New plan"
          }
          isEditing={editor.isEditing}
          saving={saving}
          error={editor.formError}
          submitLabel={editor.isEditing ? "Update plan" : "Add plan"}
          onSubmit={onSave}
          onCancel={editor.close}
          formRef={editor.formRef}
        >
          <div className="grid gap-5 lg:grid-cols-[1fr_minmax(0,240px)]">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="clt-form-group">
                <label htmlFor="planName">Plan name</label>
                <input
                  id="planName"
                  maxLength={30}
                  autoComplete="off"
                  value={draft.planName}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, planName: e.target.value }))
                  }
                  className="clt-form-control"
                  placeholder="Quarterly"
                />
              </div>
              <div className="clt-form-group">
                <label htmlFor="planMonths">Length (months)</label>
                <input
                  id="planMonths"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={60}
                  step={1}
                  value={draft.durationMonths}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      durationMonths: e.target.value,
                    }))
                  }
                  className="clt-form-control"
                  placeholder="3"
                />
              </div>
              <div className="clt-form-group">
                <label htmlFor="planList">Full price per month (₹)</label>
                <input
                  id="planList"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.01"
                  value={draft.listMonthly}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, listMonthly: e.target.value }))
                  }
                  className="clt-form-control"
                  placeholder="499"
                  aria-describedby="planListHint"
                />
                <p
                  id="planListHint"
                  className="text-xs text-[var(--cl-text-lt)]"
                >
                  Shown struck through when there’s a discount.
                </p>
              </div>
              <div className="clt-form-group">
                <label htmlFor="planPay">Coach pays per month (₹)</label>
                <input
                  id="planPay"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.01"
                  value={draft.payMonthly}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, payMonthly: e.target.value }))
                  }
                  className="clt-form-control"
                  placeholder="399"
                  aria-describedby="planPayHint"
                />
                <p
                  id="planPayHint"
                  className="text-xs text-[var(--cl-text-lt)]"
                >
                  The discount % is worked out from the two prices.
                </p>
              </div>
              <AdminToggleField
                className="sm:col-span-2"
                checked={draft.isActive}
                onChange={(isActive) => setDraft((d) => ({ ...d, isActive }))}
                title="Active — offer on the register page"
                hint="Turn off to hide it from new coaches. Coaches who already have it keep it."
              />
            </div>
            <AdminPreviewPanel
              icon="fa-id-card"
              emptyText="Fill in the length and prices to preview the card."
            >
              {preview ?
                <PlanPreview plan={preview} />
              : null}
            </AdminPreviewPanel>
          </div>
        </AdminForm>
      : null}

      <AdminListCard
        icon="fa-layer-group"
        title="Plans"
        badge={
          !list.loading && plans.length > 0 ?
            `${active.length} active${inactive.length > 0 ? ` · ${inactive.length} inactive` : ""}`
          : undefined
        }
        addLabel="Add plan"
        onAdd={
          editor.open || (!list.loading && plans.length === 0) ?
            undefined
          : editor.openCreate
        }
      >
        {list.loading ?
          <AdminLoadingState label="Loading plans…" />
        : plans.length === 0 ?
          <AdminEmptyState
            icon="fa-layer-group"
            title="No plans yet"
            action={
              editor.open ? null : (
                <AdminAddButton
                  primary
                  label="Add plan"
                  onClick={editor.openCreate}
                />
              )
            }
          >
            Add a plan so coaches can pay and register.
          </AdminEmptyState>
        : <AdminTable
            className="!min-w-[900px]"
            columns={[
              "Plan",
              "Monthly rate",
              "Total",
              "Discount",
              "Status",
              "Purchases",
            ]}
          >
            {active.length > 0 ?
              <>
                <AdminGroupRow
                  colSpan={COLUMNS}
                  icon="fa-circle-check"
                  title="Offered to coaches"
                  hint="Shown on the register and pay page."
                  count={active.length}
                />
                {active.map(renderRow)}
              </>
            : null}
            {inactive.length > 0 ?
              <>
                <AdminGroupRow
                  colSpan={COLUMNS}
                  icon="fa-pause"
                  title="Inactive"
                  hint="Hidden from new coaches."
                  count={inactive.length}
                />
                {inactive.map(renderRow)}
              </>
            : null}
          </AdminTable>
        }
      </AdminListCard>
      <AdminToast message={list.notice} />
      <ConfirmDialog {...list.confirmDialog} />
    </div>
  );
}
