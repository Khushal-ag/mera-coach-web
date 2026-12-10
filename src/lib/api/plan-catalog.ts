import { cacheLife } from "next/cache";

import type { CoachPremiumCatalog } from "@/types/premium";

import { isApiSuccess } from "@/lib/api/normalize";
import { fetchPremiumPlans } from "@/lib/api/premium";

const fallback: CoachPremiumCatalog = {
  plans: [],
  promo: null,
  subscriptionRequired: true,
};

async function readCachedPlanCatalog(): Promise<CoachPremiumCatalog> {
  "use cache";
  cacheLife("minutes");
  const response = await fetchPremiumPlans();
  // Failed loads must throw so they are not stored as an empty catalog.
  if (!isApiSuccess(response) || !response.responseObj) {
    throw new Error("Plan catalog unavailable.");
  }
  return response.responseObj;
}

async function readFreshPlanCatalog(): Promise<CoachPremiumCatalog | null> {
  try {
    const response = await fetchPremiumPlans(true);
    if (!isApiSuccess(response) || !response.responseObj) return null;
    return response.responseObj;
  } catch {
    return null;
  }
}

/**
 * Public plans plus the API's own subscription switch, cached for pages and the shell.
 * A failed load is retried against the live catalog. An empty cached list is checked
 * again so active plans are not hidden after a stale or failed read.
 */
export async function loadPlanCatalog(): Promise<CoachPremiumCatalog> {
  try {
    const catalog = await readCachedPlanCatalog();
    if (catalog.plans.length > 0) return catalog;
    return (await readFreshPlanCatalog()) ?? catalog;
  } catch {
    return (await readFreshPlanCatalog()) ?? fallback;
  }
}
