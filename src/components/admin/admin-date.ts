const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * The one date format used across the admin console: `8 Mar 2026` (no leading
 * zero, same month names everywhere). Takes a date-only string
 * (`2026-03-08`, read as that calendar day regardless of time zone) or a full
 * timestamp. Returns an empty string for anything that is not a date.
 */
export function formatAdminDate(value: string | null | undefined): string {
  const text = (value ?? "").trim();
  if (!text) return "";
  const dateOnly = DATE_ONLY.exec(text);
  const date =
    dateOnly ?
      new Date(
        Number(dateOnly[1]),
        Number(dateOnly[2]) - 1,
        Number(dateOnly[3]),
      )
    : new Date(text);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}
