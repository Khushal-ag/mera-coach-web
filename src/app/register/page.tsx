import { Suspense } from "react";
import { cacheLife } from "next/cache";

import { RegisterForm } from "@/components/auth/register-form";
import { siteConfig } from "@/config/site";
import { fetchCoachCategories } from "@/lib/api/master";
import { loadPlanCatalog } from "@/lib/api/plan-catalog";
import { publicPageMetadata } from "@/lib/seo";

export const metadata = publicPageMetadata({
  title: "Register as a Coach | Mera Coach",
  description:
    "Create your coach account on Mera Coach in a few minutes: one short form, pick a plan and pay. Get a public profile, manage clients and receive enquiries from people looking for a coach.",
  path: siteConfig.links.register,
  absolute: true,
});

async function loadCategories() {
  "use cache";
  cacheLife("minutes");
  try {
    return await fetchCoachCategories();
  } catch {
    return [];
  }
}

export default function RegisterPage() {
  return (
    <Suspense fallback={null}>
      <RegisterBody />
    </Suspense>
  );
}

async function RegisterBody() {
  const [categories, catalog] = await Promise.all([
    loadCategories(),
    loadPlanCatalog(),
  ]);
  return (
    <RegisterForm
      categories={categories}
      plans={catalog.plans}
      promo={catalog.promo}
      paymentRequired={catalog.subscriptionRequired}
    />
  );
}
