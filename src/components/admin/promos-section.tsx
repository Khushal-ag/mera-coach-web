"use client";

import { useEffect, useMemo } from "react";

import type { AdminPromo, AdminPromoType } from "@/lib/api/admin";

import { formatAdminDate } from "@/components/admin/admin-date";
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
import { MenuSelect } from "@/components/ui/menu-select";
import {
  fetchAdminPromos,
  saveAdminPromo,
  setAdminPromoActive,
} from "@/lib/api/admin";
import { formatInr } from "@/lib/premium-pricing";

type Draft = {
  promoId: number;
  code: string;
  description: string;
  discountType: AdminPromoType;
  discountValue: string;
  validFrom: string;
  validUpto: string;
  isSuggested: boolean;
  isActive: boolean;
};

const emptyDraft = (): Draft => ({
  promoId: 0,
  code: "",
  description: "",
  discountType: "percent",
  discountValue: "",
  validFrom: "",
  validUpto: "",
  isSuggested: true,
  isActive: true,
});

function toDraft(promo: AdminPromo): Draft {
  return {
    promoId: promo.promoId,
    code: promo.code,
    description: promo.description,
    discountType: promo.discountType,
    discountValue: String(promo.discountValue),
    validFrom: promo.validFrom,
    validUpto: promo.validUpto,
    isSuggested: promo.isSuggested,
    isActive: promo.isActive,
  };
}

function todayIso() {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function offLabel(type: AdminPromoType, value: number) {
  return type === "percent" ? `${value}% off` : `${formatInr(value)} off`;
}

function validityLabel(promo: AdminPromo) {
  if (!promo.validFrom && !promo.validUpto) return "No date limit";
  if (promo.validFrom && promo.validUpto) {
    return `${formatAdminDate(promo.validFrom)} → ${formatAdminDate(promo.validUpto)}`;
  }
  return promo.validFrom ?
      `From ${formatAdminDate(promo.validFrom)}, no end`
    : `Until ${formatAdminDate(promo.validUpto)}`;
}

/** Active, and not already past its last day. */
function isCurrent(promo: AdminPromo) {
  return promo.isActive && !(promo.validUpto && promo.validUpto < todayIso());
}

/** What a coach would actually get today. Mirrors the API's rule for the offered code. */
function promoStatus(promo: AdminPromo): {
  tone: "ok" | "warn" | "muted";
  icon: string;
  label: string;
} {
  if (!promo.isActive) {
    return { tone: "muted", icon: "fa-pause", label: "Inactive" };
  }
  const today = todayIso();
  if (promo.validFrom && promo.validFrom > today) {
    return { tone: "warn", icon: "fa-clock", label: "Starts later" };
  }
  if (promo.validUpto && promo.validUpto < today) {
    return { tone: "warn", icon: "fa-hourglass-end", label: "Expired" };
  }
  if (!promo.isSuggested) {
    return { tone: "warn", icon: "fa-eye-slash", label: "Not offered" };
  }
  return {
    tone: "ok",
    icon: "fa-circle-check",
    label: "Live on register page",
  };
}

const COLUMNS = 5;

export function PromosSection({
  onCount,
}: {
  onCount?: (count: number) => void;
}) {
  const list = useAdminList(fetchAdminPromos, "Could not load promo codes.");
  const promos = list.rows;
  const editor = useAdminEditor(emptyDraft, (d) => d.promoId);
  const { draft, setDraft, saving } = editor;

  useEffect(() => {
    if (list.loadedAt > 0) onCount?.(promos.length);
  }, [list.loadedAt, promos.length, onCount]);

  function onSave(event: React.FormEvent) {
    event.preventDefault();
    const code = draft.code.trim().toUpperCase();
    const value = Number(draft.discountValue);
    if (code.length < 3 || !/^[A-Z0-9_-]+$/.test(code)) {
      editor.setFormError(
        "Code needs at least 3 letters or numbers, with no spaces.",
      );
      return;
    }
    if (!(value > 0) || (draft.discountType === "percent" && value > 100)) {
      editor.setFormError(
        draft.discountType === "percent" ?
          "Percent off must be between 1 and 100."
        : "Enter how many rupees come off.",
      );
      return;
    }
    if (
      draft.validFrom &&
      draft.validUpto &&
      draft.validUpto < draft.validFrom
    ) {
      editor.setFormError("The last day can’t be before the first day.");
      return;
    }
    const adding = !draft.promoId;
    void editor.submit(async () => {
      await saveAdminPromo({
        promoId: draft.promoId || undefined,
        code,
        description: draft.description,
        discountType: draft.discountType,
        discountValue: value,
        validFrom: draft.validFrom,
        validUpto: draft.validUpto,
        isSuggested: draft.isSuggested,
        isActive: draft.isActive,
      });
      list.setNotice(adding ? "Promo code added." : "Promo code updated.");
      list.reload();
    }, "Could not save promo code.");
  }

  function setActive(promo: AdminPromo, isActive: boolean) {
    void list.runAction(() => setAdminPromoActive(promo.promoId, isActive), {
      confirm:
        isActive ? undefined : (
          {
            title: `Deactivate ${promo.code}?`,
            message:
              "Coaches won’t be able to use it at checkout. You can activate it again any time.",
            confirmLabel: "Deactivate",
            busyLabel: "Deactivating…",
          }
        ),
      failure: "Could not update promo code.",
      success: isActive ? "Promo code activated." : "Promo code deactivated.",
    });
  }

  const previewValue = Number(draft.discountValue);

  const { current, past } = useMemo(() => {
    // The offered code first, then the rest by code.
    const rank = (p: AdminPromo) => (p.isSuggested ? 0 : 1);
    const order = (a: AdminPromo, b: AdminPromo) =>
      rank(a) - rank(b) || a.code.localeCompare(b.code);
    return {
      current: promos.filter(isCurrent).sort(order),
      past: promos.filter((p) => !isCurrent(p)).sort(order),
    };
  }, [promos]);

  function renderRow(promo: AdminPromo) {
    const status = promoStatus(promo);
    // Inactive rows mute with a colour (not opacity) so text contrast stays measurable.
    const ink =
      isCurrent(promo) ? "text-[var(--cl-text)]" : "text-[var(--cl-text-lt)]";
    return (
      <tr
        key={promo.promoId}
        className={isCurrent(promo) ? undefined : "cl-admin-row-inactive"}
      >
        <td>
          <div className="flex items-center gap-2">
            <span
              className={`rounded-md bg-[var(--cl-bg)] px-2 py-0.5 font-mono text-[13px] font-bold tracking-wide ${ink}`}
            >
              {promo.code}
            </span>
            {promo.isSuggested ?
              <AdminStatusChip tone="accent" icon="fa-star">
                Suggested
              </AdminStatusChip>
            : null}
          </div>
          {promo.description ?
            <div className="mt-1 max-w-[300px] truncate text-xs text-[var(--cl-text-lt)]">
              {promo.description.replace(/\s+/g, " ")}
            </div>
          : null}
        </td>
        <td>
          <span
            className={`font-[family-name:var(--font-poppins)] font-bold ${ink}`}
          >
            {offLabel(promo.discountType, promo.discountValue)}
          </span>
        </td>
        <td className="text-[13px]">
          <i
            className="far fa-calendar mr-1.5 text-[var(--cl-text-lt)]"
            aria-hidden
          />
          {validityLabel(promo)}
        </td>
        <td>
          <AdminStatusChip tone={status.tone} icon={status.icon}>
            {status.label}
          </AdminStatusChip>
        </td>
        <td className="clt-td-actions">
          <AdminRowActions
            label={promo.code}
            isActive={promo.isActive}
            onEdit={() => editor.startEdit(toDraft(promo))}
            onToggle={() => setActive(promo, !promo.isActive)}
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
            editor.isEditing ?
              `Edit ${draft.code || "promo code"}`
            : "New promo code"
          }
          isEditing={editor.isEditing}
          saving={saving}
          error={editor.formError}
          submitLabel={
            editor.isEditing ? "Update promo code" : "Add promo code"
          }
          onSubmit={onSave}
          onCancel={editor.close}
          formRef={editor.formRef}
        >
          <div className="grid gap-5 lg:grid-cols-[1fr_minmax(0,240px)]">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="clt-form-group">
                <label htmlFor="promoCode">Code</label>
                <input
                  id="promoCode"
                  maxLength={50}
                  value={draft.code}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      code: e.target.value.toUpperCase(),
                    }))
                  }
                  className="clt-form-control font-mono"
                  placeholder="MERACOACH20"
                  autoCapitalize="characters"
                  autoComplete="off"
                  spellCheck={false}
                />
              </div>
              <div className="clt-form-group">
                <label htmlFor="promoType">Discount type</label>
                <MenuSelect
                  id="promoType"
                  skin="public"
                  className="ui-select"
                  value={draft.discountType}
                  options={[
                    { value: "percent", label: "Percent off the plan price" },
                    { value: "amount", label: "Fixed ₹ off the plan price" },
                  ]}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      discountType: e.target.value as AdminPromoType,
                    }))
                  }
                />
              </div>
              <div className="clt-form-group">
                <label htmlFor="promoValue">
                  {draft.discountType === "percent" ?
                    "Percent off (%)"
                  : "Amount off (₹)"}
                </label>
                <input
                  id="promoValue"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={draft.discountType === "percent" ? 100 : undefined}
                  step="0.01"
                  value={draft.discountValue}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, discountValue: e.target.value }))
                  }
                  className="clt-form-control"
                  placeholder={draft.discountType === "percent" ? "20" : "100"}
                />
              </div>
              <div className="clt-form-group">
                <label htmlFor="promoMessage">
                  Message on the register page
                </label>
                <input
                  id="promoMessage"
                  maxLength={200}
                  autoComplete="off"
                  value={draft.description}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, description: e.target.value }))
                  }
                  className="clt-form-control"
                  placeholder="Use this code for early access pricing."
                />
              </div>
              <div className="clt-form-group">
                <label htmlFor="promoFrom">First day (optional)</label>
                <input
                  id="promoFrom"
                  type="date"
                  value={draft.validFrom}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, validFrom: e.target.value }))
                  }
                  className="clt-form-control"
                />
              </div>
              <div className="clt-form-group">
                <label htmlFor="promoUpto">Last day (optional)</label>
                <input
                  id="promoUpto"
                  type="date"
                  value={draft.validUpto}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, validUpto: e.target.value }))
                  }
                  className="clt-form-control"
                />
              </div>
              <AdminToggleField
                className="sm:col-span-2"
                checked={draft.isSuggested}
                onChange={(isSuggested) =>
                  setDraft((d) => ({ ...d, isSuggested }))
                }
                title="Offer this code on the register page"
                hint="Only one code is offered at a time. Turning this on switches the current one off."
              />
              <AdminToggleField
                className="sm:col-span-2"
                checked={draft.isActive}
                onChange={(isActive) => setDraft((d) => ({ ...d, isActive }))}
                title="Active"
                hint="Inactive codes can’t be used at checkout."
              />
            </div>
            <AdminPreviewPanel
              icon="fa-ticket-alt"
              emptyText="Enter a code and discount to preview it."
            >
              {draft.code.trim() && previewValue > 0 ?
                <div className="rounded-[14px] border border-[var(--cl-border)] bg-white px-4 py-3 shadow-sm">
                  <p className="text-xs text-[var(--cl-text-lt)]">
                    {draft.isSuggested ?
                      "Offered on the register page"
                    : "Not offered — coaches type it in"}
                  </p>
                  <p className="mt-1 font-mono text-sm font-bold tracking-wide text-[var(--cl-text)]">
                    {draft.code.trim().toUpperCase()}
                  </p>
                  <p className="mt-1 font-[family-name:var(--font-poppins)] text-xl font-bold text-[var(--cl-text)]">
                    {offLabel(draft.discountType, previewValue)}
                  </p>
                  {draft.description.trim() ?
                    <p className="mt-1 text-xs text-[var(--cl-text-lt)]">
                      {draft.description.trim()}
                    </p>
                  : null}
                </div>
              : null}
            </AdminPreviewPanel>
          </div>
        </AdminForm>
      : null}

      <AdminListCard
        icon="fa-ticket-alt"
        title="Promo codes"
        badge={
          !list.loading && promos.length > 0 ?
            `${current.length} in use${past.length > 0 ? ` · ${past.length} inactive or expired` : ""}`
          : undefined
        }
        addLabel="Add promo code"
        onAdd={
          editor.open || (!list.loading && promos.length === 0) ?
            undefined
          : editor.openCreate
        }
      >
        {list.loading ?
          <AdminLoadingState label="Loading promo codes…" />
        : promos.length === 0 ?
          <AdminEmptyState
            icon="fa-ticket-alt"
            title="No promo codes yet"
            action={
              editor.open ? null : (
                <AdminAddButton
                  primary
                  label="Add promo code"
                  onClick={editor.openCreate}
                />
              )
            }
          >
            Add a code to give coaches a discount at checkout.
          </AdminEmptyState>
        : <AdminTable
            className="!min-w-[820px]"
            columns={["Code", "Discount", "Valid", "Status"]}
          >
            {current.length > 0 ?
              <>
                <AdminGroupRow
                  colSpan={COLUMNS}
                  icon="fa-circle-check"
                  title="In use"
                  hint="Active and not past their last day."
                  count={current.length}
                />
                {current.map(renderRow)}
              </>
            : null}
            {past.length > 0 ?
              <>
                <AdminGroupRow
                  colSpan={COLUMNS}
                  icon="fa-pause"
                  title="Inactive or expired"
                  hint="Can’t be used at checkout."
                  count={past.length}
                />
                {past.map(renderRow)}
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
