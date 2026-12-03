"use client";

import { useEffect, useId, useRef } from "react";

/** What the dialog asks: say what will happen, then name the action on the button. */
export type ConfirmRequest = {
  title: string;
  /** The consequence, in one or two sentences. */
  message: string;
  /** Verb on the confirm button, e.g. "Deactivate". */
  confirmLabel: string;
  /** Label while the action runs, e.g. "Deactivating…". */
  busyLabel?: string;
};

export type ConfirmDialogProps = {
  /** The open request, or null when the dialog is closed. */
  request: ConfirmRequest | null;
  /** The confirmed action is running: both buttons are held and Escape/backdrop do nothing. */
  busy: boolean;
  /** Failure from the last attempt; the dialog stays open so the admin can retry or cancel. */
  error: string;
  onConfirm: () => void;
  onCancel: () => void;
};

/**
 * Modal confirmation for destructive admin actions (deactivate, delete).
 * Built on the native `<dialog>` — the same primitive as the coach support
 * dialog — so the page behind is inert and Escape works; focus is also kept
 * inside, starts on Cancel (the safe default) and goes back to the control
 * that opened it.
 */
export function ConfirmDialog(props: ConfirmDialogProps) {
  const { request } = props;
  if (!request) return null;
  return <OpenConfirmDialog {...props} request={request} />;
}

function OpenConfirmDialog({
  request,
  busy,
  error,
  onConfirm,
  onCancel,
}: ConfirmDialogProps & { request: ConfirmRequest }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const messageId = useId();
  const errorId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const opener =
      document.activeElement instanceof HTMLElement ?
        document.activeElement
      : null;
    if (!dialog.open) dialog.showModal();
    cancelRef.current?.focus();
    return () => {
      if (dialog.open) dialog.close();
      // The row that opened the dialog may be gone (a deleted item): fall back to the page.
      if (opener?.isConnected) opener.focus();
      else document.getElementById("main-content")?.focus();
    };
  }, []);

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      cancel();
      return;
    }
    if (event.key !== "Tab") return;
    const first = cancelRef.current;
    const last = confirmRef.current;
    if (!first || !last) return;
    const active = document.activeElement;
    if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function cancel() {
    if (!busy) onCancel();
  }

  return (
    <dialog
      ref={dialogRef}
      role="alertdialog"
      className="mc-dialog"
      aria-labelledby={titleId}
      aria-describedby={error ? `${messageId} ${errorId}` : messageId}
      onCancel={(event) => {
        // Handle Escape ourselves so state, not the browser, decides whether it closes.
        event.preventDefault();
        cancel();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) cancel();
      }}
      onKeyDown={onKeyDown}
    >
      <div className="mc-dialog-body">
        <h2 id={titleId} className="mc-dialog-title">
          {request.title}
        </h2>
        <p id={messageId} className="mc-dialog-text">
          {request.message}
        </p>
        {error ?
          <p id={errorId} role="alert" className="mc-banner mc-banner-error">
            {error}
          </p>
        : null}
        <div className="mc-dialog-actions">
          <button
            ref={cancelRef}
            type="button"
            className="mc-dialog-secondary"
            disabled={busy}
            onClick={cancel}
          >
            Cancel
          </button>
          <button
            ref={confirmRef}
            type="button"
            className="mc-dialog-danger"
            // aria-disabled (not disabled) so focus stays here while the action runs.
            aria-disabled={busy}
            onClick={() => {
              if (!busy) onConfirm();
            }}
          >
            {busy ?
              <>
                <i className="fas fa-spinner fa-spin mr-2" aria-hidden />
                {request.busyLabel ?? "Working…"}
              </>
            : request.confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
