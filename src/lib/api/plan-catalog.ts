import { cacheLife } from "next/cache";

import type { CoachPremiumCatalog } from "@/types/premium";

import { fetchPremiumPlans } from "@/lib/api/premium";

/**
 * Public plans plus the API's own subscription switch, cached for pages and the shell.
 * A failed load is read as "payment required", the safe side; the short cache lets a later request try again.
 */
export async function loadPlanCatalog(): Promise<CoachPremiumCatalog> {
  "use cache";
  cacheLife("minutes");
  try {
    return (await fetchPremiumPlans()).responseObj;
  } catch {
    return { plans: [], promo: null, subscriptionRequired: true };
  }
}
