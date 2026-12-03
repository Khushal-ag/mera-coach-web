import { AdsPage } from "@/components/admin/ads-page";

/** Browser admin session: not eligible for instant navigations. */
export const instant = false;

export default function AdminAdsRoute() {
  return <AdsPage />;
}
