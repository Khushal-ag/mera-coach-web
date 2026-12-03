"use client";

import { useEffect, useRef, useState } from "react";

import type { CoachAd } from "@/lib/api/admin";

import { AdminStatusChip } from "@/components/admin/admin-status-chip";
import { resolveMediaUrl } from "@/lib/media/media-url";

type FrameProps = {
  /** Raw image URL as stored (uploaded path or https URL). */
  imageUrl: string;
  alt: string;
  /** Shown when there is no image yet (create form). */
  emptyLabel?: string;
  /** Wraps the loaded image in a link that opens the full image in a new tab. */
  openable?: boolean;
};

/**
 * The creative as visitors see it on the coach profile: the whole image,
 * never cropped or stretched. The frame has a fixed ratio so the grid does
 * not jump while images load, and odd shapes (tall, square) are letterboxed
 * on cream rather than cut off.
 */
export function CreativePreviewFrame({
  imageUrl,
  alt,
  emptyLabel = "Preview appears after upload",
  openable = false,
}: FrameProps) {
  const src = imageUrl.trim() ? resolveMediaUrl(imageUrl) || imageUrl : "";
  // Keyed by src so a new image starts from the loading state again.
  return src ?
      <FrameImage key={src} src={src} alt={alt} openable={openable} />
    : <div className="cl-creative-frame">
        <div className="cl-creative-fallback">
          <i className="fas fa-image" aria-hidden />
          <span>{emptyLabel}</span>
        </div>
      </div>;
}

function FrameImage({
  src,
  alt,
  openable,
}: {
  src: string;
  alt: string;
  openable: boolean;
}) {
  const [state, setState] = useState<"loading" | "ready" | "broken">("loading");
  const imgRef = useRef<HTMLImageElement>(null);

  // A cached image can finish before React attaches onLoad.
  useEffect(() => {
    const img = imgRef.current;
    if (img?.complete && img.naturalWidth > 0) setState("ready");
  }, []);

  if (state === "broken") {
    return (
      <div className="cl-creative-frame">
        <div
          className="cl-creative-fallback"
          role="img"
          aria-label={`Image unavailable: ${alt}`}
        >
          <i className="fas fa-image" aria-hidden />
          <span>Image unavailable</span>
        </div>
      </div>
    );
  }

  const frame = (
    <div className="cl-creative-frame" data-loading={state === "loading"}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        className="cl-creative-img"
        decoding="async"
        onLoad={() => setState("ready")}
        onError={() => setState("broken")}
      />
    </div>
  );

  return openable ?
      <a
        href={src}
        target="_blank"
        rel="noopener noreferrer"
        className="cl-creative-open"
        aria-label={`View full image: ${alt} (opens in a new tab)`}
      >
        {frame}
        <span className="cl-creative-open-hint" aria-hidden>
          <i className="fas fa-expand-alt" /> View full image
        </span>
      </a>
    : frame;
}

function creativeName(ad: CoachAd): string {
  return ad.title.trim() || `creative #${ad.adId}`;
}

/** "https://www.example.com/a/b/" → "example.com/a/b" */
function displayLink(url: string): string {
  return url
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/\/$/, "");
}

export function CreativeCard({
  ad,
  scopeLabel,
  onEdit,
  onToggleActive,
  onDelete,
}: {
  ad: CoachAd;
  scopeLabel: string;
  onEdit: () => void;
  onToggleActive: () => void;
  onDelete: () => void;
}) {
  const name = creativeName(ad);
  const titleId = `creative-title-${ad.adId}`;
  return (
    <li
      className="cl-creative-card"
      data-inactive={ad.isActive ? undefined : "true"}
      aria-labelledby={titleId}
    >
      <CreativePreviewFrame
        imageUrl={ad.imageUrl}
        alt={ad.altText || ad.title || `Creative ${ad.adId}`}
        openable
      />
      <div className="cl-creative-body">
        <div className="flex flex-wrap items-center gap-2">
          <AdminStatusChip
            tone={ad.isActive ? "ok" : "muted"}
            icon={ad.isActive ? "fa-circle-check" : "fa-pause"}
            className={ad.isActive ? undefined : "cl-creative-chip-off"}
          >
            {ad.isActive ? "Active" : "Inactive"}
          </AdminStatusChip>
          <AdminStatusChip
            tone={ad.coachCode ? "accent" : "muted"}
            icon={ad.coachCode ? "fa-user" : "fa-globe"}
            className="min-w-0"
          >
            <span className="truncate">{scopeLabel}</span>
          </AdminStatusChip>
          <span className="cl-creative-sort ml-auto">Sort {ad.sortOrder}</span>
        </div>

        <h3 id={titleId} className="cl-creative-title">
          {ad.title || `Creative #${ad.adId}`}
        </h3>

        {ad.linkUrl ?
          <a
            href={ad.linkUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="cl-creative-link"
            title={ad.linkUrl}
          >
            <i className="fas fa-link" aria-hidden />
            <span className="truncate">{displayLink(ad.linkUrl)}</span>
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        : <p className="cl-creative-link cl-creative-link-none">
            <i className="fas fa-link-slash" aria-hidden />
            <span>No destination link</span>
          </p>
        }

        <div className="cl-creative-actions">
          <button
            type="button"
            className="clt-btn clt-btn-secondary cl-admin-sm"
            aria-label={`Edit ${name}`}
            onClick={onEdit}
          >
            <i className="fas fa-pen" aria-hidden /> Edit
          </button>
          <button
            type="button"
            className="clt-btn clt-btn-secondary cl-admin-sm"
            aria-label={`${ad.isActive ? "Deactivate" : "Activate"} ${name}`}
            onClick={onToggleActive}
          >
            <i
              className={ad.isActive ? "fas fa-pause" : "fas fa-play"}
              aria-hidden
            />
            {ad.isActive ? "Deactivate" : "Activate"}
          </button>
          <button
            type="button"
            className="clt-btn cl-admin-sm !border !border-red-200 !bg-red-50 !text-red-700 hover:!bg-red-100"
            aria-label={`Delete ${name}`}
            onClick={onDelete}
          >
            <i className="fas fa-trash" aria-hidden /> Delete
          </button>
        </div>
      </div>
    </li>
  );
}
