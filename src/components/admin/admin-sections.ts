import { siteConfig } from "@/config/site";

/**
 * The admin sections. One list drives the sidebar, the top-bar crumb and every
 * page header: `label` is the short name (nav + crumb), `title` the page H1
 * and `description` the line under it.
 */
export const ADMIN_SECTIONS = [
  {
    key: "coaches",
    href: siteConfig.links.adminCoaches,
    label: "Coaches",
    icon: "fa-chart-bar",
    title: "Coach activity",
    description:
      "Plan status and usage for every registered coach. Select a tile to filter the list.",
  },
  {
    key: "ads",
    href: siteConfig.links.adminAds,
    label: "Creatives",
    icon: "fa-thumbs-up",
    title: "Recommended creatives",
    description: "Shown on coach profiles under “Recommended by …”.",
  },
  {
    key: "plans",
    href: siteConfig.links.adminPlans,
    label: "Plans & promos",
    icon: "fa-tags",
    title: "Plans & promos",
    description:
      "What coaches see on the register and pay page. Changes show up there within a few minutes.",
  },
] as const;

export type AdminSectionKey = (typeof ADMIN_SECTIONS)[number]["key"];

export function adminSection(key: AdminSectionKey) {
  return ADMIN_SECTIONS.find((section) => section.key === key)!;
}
