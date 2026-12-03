import { CoachStatsPage } from "@/components/admin/coach-stats-page";

/** Browser admin session: not eligible for instant navigations. */
export const instant = false;

export default function AdminCoachesPage() {
  return <CoachStatsPage />;
}
