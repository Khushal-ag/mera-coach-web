"use client";

import { useId, useMemo, useState } from "react";

import type { CoachOption } from "@/components/admin/coach-picker";
import type { CoachAd } from "@/lib/api/admin";

import {
  AdminAddButton,
  AdminEmptyState,
  AdminErrorBanner,
  AdminForm,
  AdminLoadingState,
  AdminPageHeader,
  AdminToast,
  AdminToggleField,
} from "@/components/admin/admin-list-parts";
import { CoachPicker } from "@/components/admin/coach-picker";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import {
  CreativeCard,
  CreativePreviewFrame,
} from "@/components/admin/creative-card";
import {
  useAdminEditor,
  useAdminList,
} from "@/components/admin/use-admin-list";
import { CltPager, usePagedRows } from "@/components/practice/clt-list";
import { MenuSelect } from "@/components/ui/menu-select";
import {
  deleteCoachAd,
  fetchAdminAds,
  fetchCoachStats,
  fetchLinkPreview,
  saveCoachAd,
  setCoachAdActive,
  uploadCoachAdImage,
} from "@/lib/api/admin";

type Draft = {
  adId: number;
  /** Empty = Global. Create may hold multiple codes → one row per coach. */
  coachCodes: string[];
  imageUrl: string;
  linkUrl: string;
  title: string;
  altText: string;
  sortOrder: number;
  isActive: boolean;
};

/** Divisible by 1, 2 and 3 so the card grid never ends on a ragged row. */
const ADS_PER_PAGE = 12;

type ScopeFilter = "all" | "global" | "coach";
type StatusFilter = "all" | "active" | "inactive";

const emptyDraft = (): Draft => ({
  adId: 0,
  coachCodes: [],
  imageUrl: "",
  linkUrl: "",
  title: "",
  altText: "",
  sortOrder: 0,
  isActive: true,
});

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Could not read file."));
    reader.readAsDataURL(file);
  });
}

/** Same rule as the API: these URLs go into the public page, so only web schemes or site paths. */
function isWebUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value.trim());
    return protocol === "https:" || protocol === "http:";
  } catch {
    return false;
  }
}

function isSitePath(value: string): boolean {
  const path = value.trim();
  return path.startsWith("/") && !path.startsWith("//");
}

function creativeName(ad: CoachAd): string {
  return ad.title.trim() || `creative #${ad.adId}`;
}

function coachLabel(code: string, options: CoachOption[]): string {
  if (!code) return "Global";
  const hit = options.find((o) => o.coachCode === code);
  if (!hit) return code;
  return hit.coachName.trim() || code;
}

export function AdsPage() {
  const list = useAdminList(
    fetchAdminAds,
    "Could not load recommended creatives.",
  );
  const ads = list.rows;
  const coaches = useAdminList(fetchCoachStats, "Could not load coach list.");
  const coachOptions = useMemo<CoachOption[]>(
    () =>
      coaches.rows
        .map((r) => ({ coachCode: r.coachCode, coachName: r.coachName }))
        .sort((a, b) =>
          (a.coachName || a.coachCode).localeCompare(
            b.coachName || b.coachCode,
            "en",
            { sensitivity: "base" },
          ),
        ),
    [coaches.rows],
  );
  const editor = useAdminEditor(emptyDraft, (d) => d.adId, "top");
  const { draft, setDraft, saving } = editor;
  const [uploading, setUploading] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const imageBusy = uploading || previewing;
  const [query, setQuery] = useState("");
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [coachFilter, setCoachFilter] = useState("");
  const fileInputId = useId();
  const formError = editor.formError;
  const setFormError = editor.setFormError;

  function startEdit(ad: CoachAd) {
    editor.startEdit({
      adId: ad.adId,
      coachCodes: ad.coachCode ? [ad.coachCode] : [],
      imageUrl: ad.imageUrl,
      linkUrl: ad.linkUrl,
      title: ad.title,
      altText: ad.altText,
      sortOrder: ad.sortOrder,
      isActive: ad.isActive,
    });
  }

  async function onUpload(file: File | null) {
    if (!file) return;
    setUploading(true);
    setFormError("");
    try {
      const dataUrl = await fileToDataUrl(file);
      const url = await uploadCoachAdImage(dataUrl);
      setDraft((d) => ({ ...d, imageUrl: url }));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Image upload failed.");
    } finally {
      setUploading(false);
    }
  }

  /** A pasted website link with no image yet: use the preview image that website publishes. */
  async function onLinkBlur() {
    if (draft.imageUrl.trim() || !isWebUrl(draft.linkUrl)) return;
    setPreviewing(true);
    setFormError("");
    try {
      const url = await fetchLinkPreview(draft.linkUrl);
      setDraft((d) => (d.imageUrl.trim() ? d : { ...d, imageUrl: url }));
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Could not get a preview.",
      );
    } finally {
      setPreviewing(false);
    }
  }

  function onSave(event: React.FormEvent) {
    event.preventDefault();
    if (!draft.imageUrl.trim()) {
      setFormError(
        "Upload an image, or paste the website link to use its preview.",
      );
      return;
    }
    if (
      !isWebUrl(draft.imageUrl) &&
      !draft.imageUrl.trim().startsWith("/document/ads/")
    ) {
      setFormError(
        "Image URL must start with https:// or be an uploaded image.",
      );
      return;
    }
    if (
      draft.linkUrl.trim() &&
      !isWebUrl(draft.linkUrl) &&
      !isSitePath(draft.linkUrl)
    ) {
      setFormError("Link must start with https://, http:// or /.");
      return;
    }
    const base = {
      imageUrl: draft.imageUrl.trim(),
      linkUrl: draft.linkUrl.trim() || undefined,
      title: draft.title.trim() || undefined,
      altText: draft.altText.trim() || undefined,
      sortOrder: Number(draft.sortOrder) || 0,
      isActive: draft.isActive,
    };
    void editor.submit(async () => {
      if (draft.adId) {
        await saveCoachAd({
          ...base,
          adId: draft.adId,
          coachCode: draft.coachCodes[0]?.trim() || undefined,
        });
        list.setNotice("Creative updated.");
      } else if (draft.coachCodes.length === 0) {
        await saveCoachAd({ ...base, coachCode: undefined });
        list.setNotice("Creative added.");
      } else {
        // One creative row per selected coach (schema: single CoachCode).
        for (const code of draft.coachCodes) {
          await saveCoachAd({
            ...base,
            coachCode: code.trim() || undefined,
          });
        }
        list.setNotice(
          draft.coachCodes.length > 1 ?
            `${draft.coachCodes.length} creatives added.`
          : "Creative added.",
        );
      }
      list.reload();
    }, "Could not save creative.");
  }

  function toggleActive(ad: CoachAd) {
    void list.runAction(() => setCoachAdActive(ad.adId, !ad.isActive), {
      failure: "Could not update creative.",
      success: ad.isActive ? "Creative deactivated." : "Creative activated.",
    });
  }

  async function removeAd(ad: CoachAd) {
    const ran = await list.runAction(() => deleteCoachAd(ad.adId), {
      confirm: {
        title: `Delete ${creativeName(ad)}?`,
        message:
          "It will disappear from the library and from every coach profile it appears on. This can’t be undone.",
        confirmLabel: "Delete creative",
        busyLabel: "Deleting…",
      },
      failure: "Could not delete creative.",
      success: "Creative deleted.",
    });
    if (ran && draft.adId === ad.adId) editor.close();
  }

  const filteredAds = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ads.filter((ad) => {
      if (statusFilter === "active" && !ad.isActive) return false;
      if (statusFilter === "inactive" && ad.isActive) return false;
      if (scopeFilter === "global" && ad.coachCode) return false;
      if (scopeFilter === "coach" && !ad.coachCode) return false;
      if (coachFilter && ad.coachCode !== coachFilter) return false;
      if (!q) return true;
      const hay = [ad.title, ad.altText, ad.coachCode, ad.linkUrl]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [ads, query, scopeFilter, statusFilter, coachFilter]);

  // View order only: active first, then Global before coach-specific, then sort order.
  const orderedAds = useMemo(
    () =>
      [...filteredAds].sort(
        (a, b) =>
          Number(b.isActive) - Number(a.isActive) ||
          Number(Boolean(a.coachCode)) - Number(Boolean(b.coachCode)) ||
          a.sortOrder - b.sortOrder ||
          a.adId - b.adId,
      ),
    [filteredAds],
  );
  const paged = usePagedRows(orderedAds, ADS_PER_PAGE);
  const isEditing = editor.isEditing;

  // With no creatives yet, the empty state carries the one "New creative" button.
  const libraryEmpty = !list.loading && ads.length === 0;

  return (
    <div>
      <AdminPageHeader
        section="ads"
        action={
          editor.open || libraryEmpty ?
            null
          : <button
              type="button"
              className="clt-btn clt-btn-primary"
              onClick={editor.openCreate}
            >
              <i className="fas fa-plus" aria-hidden /> New creative
            </button>
        }
      />

      <AdminErrorBanner message={list.error} />

      {editor.open ?
        <AdminForm
          title={isEditing ? `Edit creative #${draft.adId}` : "New creative"}
          isEditing={isEditing}
          saving={saving}
          busy={imageBusy}
          error={formError}
          submitIcon={isEditing ? "fa-save" : "fa-plus"}
          submitLabel={
            isEditing ? "Update creative"
            : draft.coachCodes.length > 1 ?
              `Add ${draft.coachCodes.length} creatives`
            : "Add creative"
          }
          onSubmit={onSave}
          onCancel={editor.close}
        >
          <div className="grid gap-5 lg:grid-cols-[minmax(0,340px)_1fr]">
            <div className="space-y-3">
              <p className="font-[family-name:var(--font-poppins)] text-xs font-semibold tracking-wide text-[var(--cl-text)] uppercase">
                Preview
              </p>
              <CreativePreviewFrame
                imageUrl={draft.imageUrl}
                alt={draft.altText || draft.title || "Creative preview"}
              />
              <label
                htmlFor={fileInputId}
                className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-[14px] border-2 border-dashed border-[var(--cl-border)] bg-[#fdfaf7] px-4 py-5 text-center transition focus-within:border-[var(--cl-primary)] focus-within:ring-2 focus-within:ring-[var(--cl-primary)]/20 hover:border-[var(--cl-primary)] hover:bg-white"
              >
                <span className="inline-flex size-10 items-center justify-center rounded-full bg-mc-secondary-light text-mc-secondary">
                  <i
                    className={
                      uploading ?
                        "fas fa-spinner fa-spin"
                      : "fas fa-cloud-upload-alt"
                    }
                    aria-hidden
                  />
                </span>
                <span className="font-[family-name:var(--font-poppins)] text-sm font-semibold text-[var(--cl-text)]">
                  {uploading ? "Uploading…" : "Upload image"}
                </span>
                <span className="text-xs text-[var(--cl-text-lt)]">
                  JPEG, PNG, or WebP
                </span>
                <input
                  id={fileInputId}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  disabled={imageBusy || saving}
                  onChange={(e) => void onUpload(e.target.files?.[0] ?? null)}
                />
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="clt-form-group sm:col-span-2">
                <label htmlFor="creativeTitle">Title (optional)</label>
                <input
                  id="creativeTitle"
                  autoComplete="off"
                  value={draft.title}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, title: e.target.value }))
                  }
                  className="clt-form-control"
                  placeholder="IT tools for coaches"
                />
              </div>
              <div className="clt-form-group">
                <label htmlFor="creativeAlt">Alt text</label>
                <input
                  id="creativeAlt"
                  autoComplete="off"
                  value={draft.altText}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, altText: e.target.value }))
                  }
                  className="clt-form-control"
                  placeholder="Describe the image"
                />
              </div>
              <div className="clt-form-group">
                <label htmlFor="creativeLink">Website link (optional)</label>
                <input
                  id="creativeLink"
                  inputMode="url"
                  autoComplete="off"
                  spellCheck={false}
                  value={draft.linkUrl}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, linkUrl: e.target.value }))
                  }
                  onBlur={() => void onLinkBlur()}
                  className="clt-form-control"
                  placeholder="https://…"
                />
                <p className="mt-1 text-xs text-[var(--cl-text-lt)]">
                  {previewing ?
                    "Getting the website’s preview…"
                  : "Used for the image if none is added."}
                </p>
              </div>

              <div className="sm:col-span-2">
                {isEditing ?
                  <CoachPicker
                    mode="single"
                    id="creativeCoach"
                    label="Show on"
                    hint="Global shows on every profile, or pick one coach."
                    options={coachOptions}
                    value={draft.coachCodes[0] ?? ""}
                    onChange={(code) =>
                      setDraft((d) => ({
                        ...d,
                        coachCodes: code ? [code] : [],
                      }))
                    }
                    allowGlobal
                    globalLabel="Global — all coach profiles"
                    disabled={saving || imageBusy}
                    loading={coaches.loading}
                    error={coaches.error}
                  />
                : <CoachPicker
                    id="creativeCoach"
                    label="Assign to coaches"
                    hint="Leave empty for Global. Pick several coaches to add one copy each."
                    options={coachOptions}
                    selectedCodes={draft.coachCodes}
                    onChange={(codes) =>
                      setDraft((d) => ({ ...d, coachCodes: codes }))
                    }
                    selectAllMeansGlobal
                    disabled={saving || imageBusy}
                    loading={coaches.loading}
                    error={coaches.error}
                  />
                }
              </div>

              <div className="clt-form-group">
                <label htmlFor="creativeSort">Sort order</label>
                <input
                  id="creativeSort"
                  type="number"
                  inputMode="numeric"
                  value={draft.sortOrder}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      sortOrder: Number(e.target.value) || 0,
                    }))
                  }
                  className="clt-form-control"
                />
              </div>
              <div className="clt-form-group">
                <label htmlFor="creativeImageUrl">Image URL</label>
                <input
                  id="creativeImageUrl"
                  inputMode="url"
                  autoComplete="off"
                  spellCheck={false}
                  value={draft.imageUrl}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, imageUrl: e.target.value }))
                  }
                  className="clt-form-control font-mono text-xs"
                  placeholder="/document/ads/… or https://…"
                />
              </div>
              <AdminToggleField
                className="sm:col-span-2"
                checked={draft.isActive}
                onChange={(isActive) => setDraft((d) => ({ ...d, isActive }))}
                title="Active — show on coach profiles"
              />
            </div>
          </div>
        </AdminForm>
      : null}

      <div className="clt-card">
        <div className="clt-card-header">
          <h2>
            <i className="fas fa-images" aria-hidden /> Library
          </h2>
        </div>
        <div className="clt-card-body space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="clt-form-group !mb-0">
              <label htmlFor="creativeSearch">Search</label>
              <input
                id="creativeSearch"
                type="search"
                className="clt-form-control"
                placeholder="Title, coach, link…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <div className="clt-form-group !mb-0">
              <label htmlFor="creativeStatus">Status</label>
              <MenuSelect
                id="creativeStatus"
                skin="public"
                className="ui-select"
                value={statusFilter}
                options={[
                  { value: "all", label: "All statuses" },
                  { value: "active", label: "Active" },
                  { value: "inactive", label: "Inactive" },
                ]}
                onChange={(e) =>
                  setStatusFilter(e.target.value as StatusFilter)
                }
              />
            </div>
            <div className="clt-form-group !mb-0">
              <label htmlFor="creativeScope">Scope</label>
              <MenuSelect
                id="creativeScope"
                skin="public"
                className="ui-select"
                value={scopeFilter}
                options={[
                  { value: "all", label: "All scopes" },
                  { value: "global", label: "Global only" },
                  { value: "coach", label: "Coach-specific" },
                ]}
                onChange={(e) => {
                  const next = e.target.value as ScopeFilter;
                  setScopeFilter(next);
                  if (next !== "coach") setCoachFilter("");
                }}
              />
            </div>
            <CoachPicker
              mode="single"
              id="creativeCoachFilter"
              label="Coach"
              options={coachOptions}
              value={coachFilter}
              onChange={(code) => {
                setCoachFilter(code);
                if (code) setScopeFilter("coach");
              }}
              allowGlobal
              globalLabel="Any coach"
              loading={coaches.loading}
              error={coaches.error}
              disabled={scopeFilter === "global"}
            />
          </div>

          {(query ||
            statusFilter !== "all" ||
            scopeFilter !== "all" ||
            coachFilter) && (
            <button
              type="button"
              className="clt-btn clt-btn-secondary cl-admin-sm"
              onClick={() => {
                setQuery("");
                setStatusFilter("all");
                setScopeFilter("all");
                setCoachFilter("");
              }}
            >
              <i className="fas fa-undo-alt" aria-hidden /> Clear filters
            </button>
          )}
        </div>
        <div className="clt-card-body !border-t !border-[var(--cl-border)] !p-0">
          {list.loading ?
            <AdminLoadingState label="Loading creatives…" />
          : ads.length === 0 ?
            <AdminEmptyState
              icon="fa-thumbs-up"
              title="No creatives yet"
              action={
                editor.open ? null : (
                  <AdminAddButton
                    primary
                    label="New creative"
                    onClick={editor.openCreate}
                  />
                )
              }
            >
              Add 2–4 global creatives to show on every coach profile.
            </AdminEmptyState>
          : filteredAds.length === 0 ?
            <p className="px-5 py-10 text-center text-[var(--cl-text-lt)]">
              No creatives match your filters.
            </p>
          : <div className="p-5">
              <p className="mb-4 text-xs text-[var(--cl-text-lt)]">
                Shown as visitors see them on a coach profile. Active first,
                then Global before coach-specific, by sort order.
              </p>
              <ul className="cl-creative-grid">
                {paged.slice.map((ad) => (
                  <CreativeCard
                    key={ad.adId}
                    ad={ad}
                    scopeLabel={
                      ad.coachCode ?
                        coachLabel(ad.coachCode, coachOptions)
                      : "Global"
                    }
                    onEdit={() => startEdit(ad)}
                    onToggleActive={() => toggleActive(ad)}
                    onDelete={() => void removeAd(ad)}
                  />
                ))}
              </ul>
            </div>
          }
          {!list.loading && filteredAds.length > 0 ?
            <div className="px-5 pb-4">
              <CltPager
                page={paged.page}
                pages={paged.pages}
                start={paged.start}
                end={paged.end}
                total={paged.total}
                onPage={paged.setPage}
              />
            </div>
          : null}
        </div>
      </div>
      <AdminToast message={list.notice} />
      <ConfirmDialog {...list.confirmDialog} />
    </div>
  );
}
