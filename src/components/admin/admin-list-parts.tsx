import { useId } from "react";

import type { AdminSectionKey } from "@/components/admin/admin-sections";

import { adminSection } from "@/components/admin/admin-sections";
import { PracticePageHeader } from "@/components/practice/page-header";
import { AlertBanner } from "@/components/ui/alert-banner";
import { cn } from "@/lib/utils";

/**
 * Page title block shared by every admin page. Icon, H1 and description come
 * from the section config. There is no breadcrumb here: the top bar already
 * shows "Admin › Section", so the page does not repeat it.
 */
export function AdminPageHeader({
  section,
  action,
}: {
  section: AdminSectionKey;
  action?: React.ReactNode;
}) {
  const { title, description, icon } = adminSection(section);
  return (
    <PracticePageHeader
      title={title}
      // Own paragraph so the muted colour is the admin token (the default ink-muted is 4.4:1 on cream).
      description={
        <p className="max-w-[62ch] text-[14px] leading-relaxed text-[var(--cl-text-lt)]">
          {description}
        </p>
      }
      icon={<i className={`fas ${icon} text-lg`} aria-hidden />}
      action={action}
    />
  );
}

/** Confirmation toast for a finished save/activate/deactivate. The live region stays mounted so it is announced. */
export function AdminToast({ message }: { message: string }) {
  return (
    <div role="status" aria-live="polite">
      {message ?
        <div className="cl-toast">
          <i className="fas fa-check-circle cl-toast-icon" aria-hidden />
          {message}
        </div>
      : null}
    </div>
  );
}

/** Page-level load/action error. */
export function AdminErrorBanner({ message }: { message: string }) {
  return message ?
      <AlertBanner tone="error" className="mb-4">
        {message}
      </AlertBanner>
    : null;
}

/** Small "+ Add …" button: secondary in a card header, primary inside an empty state. */
export function AdminAddButton({
  label,
  onClick,
  primary,
}: {
  label: string;
  onClick: () => void;
  primary?: boolean;
}) {
  return (
    <button
      type="button"
      className={
        primary ?
          "clt-btn clt-btn-primary"
        : "clt-btn clt-btn-secondary cl-admin-sm"
      }
      onClick={onClick}
    >
      <i className="fas fa-plus" aria-hidden /> {label}
    </button>
  );
}

/** Card with a title bar (and optional count badge / add button) around a list or table. */
export function AdminListCard({
  icon,
  title,
  badge,
  addLabel,
  onAdd,
  children,
}: {
  icon: string;
  title: string;
  badge?: string;
  /** Header button; pass `onAdd` as undefined to hide it (e.g. while the form is open). */
  addLabel: string;
  onAdd?: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="clt-card">
      <div className="clt-card-header">
        <h2>
          <i className={`fas ${icon}`} aria-hidden /> {title}
          {badge ?
            <span className="clt-total-badge ml-1">{badge}</span>
          : null}
        </h2>
        {onAdd ?
          <AdminAddButton label={addLabel} onClick={onAdd} />
        : null}
      </div>
      <div className="clt-card-body !p-0">{children}</div>
    </div>
  );
}

/** Borderless table that fills an `AdminListCard`. The last column is an unlabelled actions column. */
export function AdminTable({
  columns,
  className,
  children,
}: {
  columns: string[];
  /** Static min-width class, e.g. `!min-w-[900px]`. */
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="clt-table-wrap !rounded-none !border-0">
      <table className={cn("clt-table", className)}>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column} scope="col">
                {column}
              </th>
            ))}
            <th scope="col" className="clt-th-actions">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

/** Add/edit form card: title bar, body, error banner and the one Save / Cancel row. */
export function AdminForm({
  title,
  isEditing,
  saving,
  busy,
  error,
  submitLabel,
  submitIcon = "fa-save",
  onSubmit,
  onCancel,
  formRef,
  children,
}: {
  title: string;
  isEditing: boolean;
  saving: boolean;
  /** Extra work in flight (e.g. an upload) that should also block Save and Cancel. */
  busy?: boolean;
  error: string;
  submitLabel: React.ReactNode;
  submitIcon?: string;
  onSubmit: (event: React.FormEvent) => void;
  onCancel: () => void;
  formRef?: React.Ref<HTMLFormElement>;
  children: React.ReactNode;
}) {
  const errorId = useId();
  const blocked = saving || !!busy;
  return (
    <form
      onSubmit={onSubmit}
      ref={formRef}
      className="clt-card mb-5"
      aria-describedby={error ? errorId : undefined}
    >
      <div className="clt-card-header">
        <h2>
          <i className={isEditing ? "fas fa-pen" : "fas fa-plus"} aria-hidden />{" "}
          {title}
        </h2>
      </div>
      <div className="clt-card-body space-y-5">
        {children}
        {error ?
          <AlertBanner tone="error">
            <span id={errorId}>{error}</span>
          </AlertBanner>
        : null}
        <div className="clt-btn-row">
          <button
            type="submit"
            disabled={blocked}
            className="clt-btn clt-btn-primary"
          >
            {saving ?
              <>
                <i className="fas fa-spinner fa-spin" aria-hidden /> Saving…
              </>
            : <>
                <i className={`fas ${submitIcon}`} aria-hidden /> {submitLabel}
              </>
            }
          </button>
          <button
            type="button"
            className="clt-btn clt-btn-secondary"
            onClick={onCancel}
            disabled={blocked}
          >
            Cancel
          </button>
        </div>
      </div>
    </form>
  );
}

/** Right-hand "Coaches will see" column of a plan/promo form; shows `emptyText` until there is something to preview. */
export function AdminPreviewPanel({
  icon,
  emptyText,
  children,
}: {
  icon: string;
  emptyText: string;
  /** The preview card, or null while the draft is incomplete. */
  children: React.ReactNode;
}) {
  return (
    <div>
      <p className="mb-2 font-[family-name:var(--font-poppins)] text-xs font-semibold tracking-wide text-[var(--cl-text)] uppercase">
        Coaches will see
      </p>
      {children ?? (
        <div className="rounded-[14px] border border-dashed border-[var(--cl-border)] bg-[#fdfaf7] px-4 py-6 text-center text-xs text-[var(--cl-text-lt)]">
          <i
            className={`fas ${icon} mb-2 block text-xl opacity-40`}
            aria-hidden
          />
          {emptyText}
        </div>
      )}
    </div>
  );
}

/** Full-width divider row that labels a group of rows inside a `clt-table`. */
export function AdminGroupRow({
  colSpan,
  icon,
  title,
  hint,
  count,
}: {
  colSpan: number;
  icon: string;
  title: string;
  hint?: string;
  count: number;
}) {
  return (
    <tr className="!bg-[#f8f4ef] hover:!bg-[#f8f4ef]">
      <td colSpan={colSpan} className="!py-2">
        <span className="inline-flex items-center gap-2 font-[family-name:var(--font-poppins)] text-xs font-bold tracking-wide text-[var(--cl-text-lt)] uppercase">
          <i className={`fas ${icon}`} aria-hidden /> {title}
          <span className="rounded-full bg-white px-2 py-0.5 text-xs text-[var(--cl-text)] tabular-nums">
            {count}
          </span>
        </span>
        {hint ?
          <span className="ml-3 text-xs font-normal tracking-normal text-[var(--cl-text-lt)] normal-case">
            {hint}
          </span>
        : null}
      </td>
    </tr>
  );
}

/** Edit + Deactivate/Activate, styled like the Creatives page. */
export function AdminRowActions({
  label,
  isActive,
  onEdit,
  onToggle,
  toggleDisabled,
  toggleTitle,
}: {
  /** Names the row for assistive tech, e.g. a plan name or promo code. */
  label: string;
  isActive: boolean;
  onEdit: () => void;
  onToggle: () => void;
  toggleDisabled?: boolean;
  toggleTitle?: string;
}) {
  return (
    <div className="flex justify-end gap-2">
      <button
        type="button"
        className="clt-btn clt-btn-secondary cl-admin-sm"
        aria-label={`Edit ${label}`}
        onClick={onEdit}
      >
        <i className="fas fa-pen" aria-hidden /> Edit
      </button>
      <button
        type="button"
        disabled={toggleDisabled}
        title={toggleTitle}
        aria-label={`${isActive ? "Deactivate" : "Activate"} ${label}`}
        className={cn(
          "clt-btn cl-admin-sm disabled:cursor-not-allowed disabled:opacity-50",
          isActive ?
            "clt-btn-secondary hover:!border-red-200 hover:!bg-red-50 hover:!text-red-700"
          : "clt-btn-primary",
        )}
        onClick={onToggle}
      >
        <i className={isActive ? "fas fa-pause" : "fas fa-play"} aria-hidden />
        {isActive ? "Deactivate" : "Activate"}
      </button>
    </div>
  );
}

/** Checkbox presented as a labelled card, used for form flags. */
export function AdminToggleField({
  checked,
  onChange,
  title,
  hint,
  className,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  title: string;
  hint?: string;
  className?: string;
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-start gap-3 rounded-[12px] border border-[var(--cl-border)] bg-[#fdfaf7] px-4 py-3 text-sm font-semibold text-[var(--cl-text)] transition hover:border-[var(--cl-primary)]",
        className,
      )}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 size-4 accent-[var(--cl-primary)]"
      />
      <span>
        {title}
        {hint ?
          <span className="mt-0.5 block text-xs font-normal text-[var(--cl-text-lt)]">
            {hint}
          </span>
        : null}
      </span>
    </label>
  );
}

export function AdminLoadingState({ label }: { label: string }) {
  return (
    <p
      role="status"
      className="px-5 py-10 text-center text-[var(--cl-text-lt)]"
    >
      <i className="fas fa-spinner fa-spin mr-2" aria-hidden />
      {label}
    </p>
  );
}

export function AdminEmptyState({
  icon,
  title,
  children,
  action,
}: {
  icon: string;
  title: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="px-5 py-12 text-center">
      <div className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-mc-secondary-light text-mc-secondary">
        <i className={`fas ${icon}`} aria-hidden />
      </div>
      <p className="font-[family-name:var(--font-poppins)] text-sm font-bold text-[var(--cl-text)]">
        {title}
      </p>
      <p className="mx-auto mt-1 max-w-sm text-sm text-[var(--cl-text-lt)]">
        {children}
      </p>
      {action ?
        <div className="mt-4">{action}</div>
      : null}
    </div>
  );
}
