"use client";

import { useCallback, useState } from "react";

import { AdminPageHeader } from "@/components/admin/admin-list-parts";
import { PlansSection } from "@/components/admin/plans-section";
import { PromosSection } from "@/components/admin/promos-section";
import { cn } from "@/lib/utils";

type Tab = "plans" | "promos";

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: "plans", label: "Plans", icon: "fa-layer-group" },
  { id: "promos", label: "Promo codes", icon: "fa-ticket-alt" },
];

export function PlansPromosPage() {
  const [tab, setTab] = useState<Tab>("plans");
  const [counts, setCounts] = useState<Partial<Record<Tab, number>>>({});
  const setPlanCount = useCallback(
    (plans: number) => setCounts((c) => ({ ...c, plans })),
    [],
  );
  const setPromoCount = useCallback(
    (promos: number) => setCounts((c) => ({ ...c, promos })),
    [],
  );

  /** Arrow keys / Home / End move between tabs, per the tabs pattern. */
  function onTabKeyDown(event: React.KeyboardEvent) {
    const index = TABS.findIndex((t) => t.id === tab);
    const last = TABS.length - 1;
    const next =
      event.key === "ArrowRight" ? (index + 1) % TABS.length
      : event.key === "ArrowLeft" ? (index - 1 + TABS.length) % TABS.length
      : event.key === "Home" ? 0
      : event.key === "End" ? last
      : null;
    if (next === null) return;
    event.preventDefault();
    const id = TABS[next]!.id;
    setTab(id);
    document.getElementById(`plans-tab-${id}`)?.focus();
  }

  return (
    <div>
      <AdminPageHeader section="plans" />

      <div
        role="tablist"
        aria-label="Plans and promo codes"
        className="mb-4 flex flex-wrap gap-2"
        onKeyDown={onTabKeyDown}
      >
        {TABS.map(({ id, label, icon }) => {
          const selected = tab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              id={`plans-tab-${id}`}
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              aria-controls={`plans-panel-${id}`}
              onClick={() => setTab(id)}
              className={cn(
                "inline-flex min-h-10 items-center gap-2 rounded-full border px-4 py-2 font-[family-name:var(--font-poppins)] text-[13px] font-semibold transition pointer-coarse:min-h-11",
                selected ?
                  "border-[var(--cl-primary)] bg-[var(--cl-primary)] text-white shadow-sm"
                : "border-[var(--cl-border)] bg-white text-[var(--cl-text-lt)] hover:border-[var(--cl-primary)] hover:text-[var(--cl-text)]",
              )}
            >
              <i className={`fas ${icon}`} aria-hidden />
              {label}
              {counts[id] != null ?
                <span
                  className={cn(
                    "rounded-full px-1.5 text-xs tabular-nums",
                    selected ? "bg-white/20" : "bg-black/5",
                  )}
                >
                  {counts[id]}
                </span>
              : null}
            </button>
          );
        })}
      </div>

      {/* Both stay mounted so an open form survives switching tabs. */}
      <div
        role="tabpanel"
        id="plans-panel-plans"
        aria-labelledby="plans-tab-plans"
        hidden={tab !== "plans"}
      >
        <PlansSection onCount={setPlanCount} />
      </div>
      <div
        role="tabpanel"
        id="plans-panel-promos"
        aria-labelledby="plans-tab-promos"
        hidden={tab !== "promos"}
      >
        <PromosSection onCount={setPromoCount} />
      </div>
    </div>
  );
}
