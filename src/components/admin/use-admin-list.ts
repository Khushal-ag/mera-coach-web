"use client";

import { useEffect, useRef, useState } from "react";

import type {
  ConfirmDialogProps,
  ConfirmRequest,
} from "@/components/admin/confirm-dialog";

const NOTICE_MS = 4000;

type ActionOptions = {
  /** Ask first, in the shared ConfirmDialog (render it with `<ConfirmDialog {...list.confirmDialog} />`). */
  confirm?: ConfirmRequest;
  failure: string;
  success: string;
};

type PendingAction = {
  request: ConfirmRequest;
  action: () => Promise<void>;
  options: ActionOptions;
  resolve: (ran: boolean) => void;
};

/**
 * Fetch + loading + error for an admin list, plus a short-lived success
 * notice. `loading` is only true until the first response, so a reload keeps
 * the rows (and the layout) in place; `refreshing` covers later reloads.
 * Pass a module-level fetcher so it stays referentially stable.
 */
export function useAdminList<T>(
  fetcher: () => Promise<T[]>,
  loadErrorMessage: string,
) {
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loadedAt, setLoadedAt] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [confirmError, setConfirmError] = useState("");

  useEffect(() => {
    let cancelled = false;
    void fetcher()
      .then((data) => {
        if (cancelled) return;
        setRows(data);
        setLoadedAt(Date.now());
        setError("");
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : loadErrorMessage);
      })
      .finally(() => {
        if (cancelled) return;
        setLoading(false);
        setRefreshing(false);
        // A reload can remove the row that held focus (a deleted item): park focus on the page instead of <body>.
        if (reloadKey > 0) {
          requestAnimationFrame(() => {
            if (document.activeElement === document.body) {
              document
                .getElementById("main-content")
                ?.focus({ preventScroll: true });
            }
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [fetcher, loadErrorMessage, reloadKey]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function reload() {
    setRefreshing(true);
    setReloadKey((key) => key + 1);
  }

  /** Runs the call, then reloads with a success notice. Reports the failure instead of throwing. */
  async function execute(
    action: () => Promise<void>,
    options: ActionOptions,
  ): Promise<{ ok: true } | { ok: false; message: string }> {
    try {
      await action();
      setError("");
      setNotice(options.success);
      reload();
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : options.failure,
      };
    }
  }

  /**
   * A row action (activate, deactivate, delete). With `confirm` it opens the
   * ConfirmDialog first; a failure then stays in the dialog so the admin can
   * retry or cancel, otherwise it goes to the page error banner. Resolves to
   * whether the action ran (false when cancelled or failed).
   */
  async function runAction(
    action: () => Promise<void>,
    options: ActionOptions,
  ): Promise<boolean> {
    if (options.confirm) {
      const request = options.confirm;
      return new Promise<boolean>((resolve) => {
        setConfirmError("");
        setPending({ request, action, options, resolve });
      });
    }
    const result = await execute(action, options);
    if (!result.ok) setError(result.message);
    return result.ok;
  }

  const confirmDialog: ConfirmDialogProps = {
    request: pending?.request ?? null,
    busy: confirming,
    error: confirmError,
    onCancel() {
      pending?.resolve(false);
      setPending(null);
      setConfirmError("");
    },
    async onConfirm() {
      if (!pending || confirming) return;
      setConfirming(true);
      setConfirmError("");
      const result = await execute(pending.action, pending.options);
      setConfirming(false);
      if (result.ok) {
        pending.resolve(true);
        setPending(null);
      } else {
        setConfirmError(result.message);
      }
    },
  };

  return {
    rows,
    loading,
    refreshing,
    error,
    notice,
    setNotice,
    loadedAt,
    reload,
    runAction,
    confirmDialog,
  };
}

/** Open/close + draft + save state for an add/edit form above an admin list. */
export function useAdminEditor<D>(
  emptyDraft: () => D,
  draftId: (draft: D) => number,
  scrollTo: "form" | "top" = "form",
) {
  const [draft, setDraft] = useState<D>(emptyDraft);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const id = draftId(draft);

  useEffect(() => {
    if (!open) return;
    if (scrollTo === "top") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [open, id, scrollTo]);

  function openCreate() {
    setDraft(emptyDraft());
    setFormError("");
    setOpen(true);
  }

  function startEdit(next: D) {
    setDraft(next);
    setFormError("");
    setOpen(true);
  }

  function close() {
    setDraft(emptyDraft());
    setFormError("");
    setOpen(false);
  }

  /** Runs `save`, closes the form on success, shows the error in the form otherwise. */
  async function submit(save: () => Promise<void>, fallbackMessage: string) {
    setSaving(true);
    setFormError("");
    try {
      await save();
      close();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : fallbackMessage);
    } finally {
      setSaving(false);
    }
  }

  return {
    draft,
    setDraft,
    open,
    saving,
    formError,
    setFormError,
    formRef,
    isEditing: id > 0,
    openCreate,
    startEdit,
    close,
    submit,
  };
}
