import { PlansPromosPage } from "@/components/admin/plans-promos-page";

/** Browser admin session: not eligible for instant navigations. */
export const instant = false;

export default function AdminPlansRoute() {
  return <PlansPromosPage />;
}
