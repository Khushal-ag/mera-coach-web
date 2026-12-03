import { describe, expect, it } from "bun:test";

import { formatAdminDate } from "@/components/admin/admin-date";

describe("formatAdminDate", () => {
  it("formats a date-only string as that calendar day, without a leading zero", () => {
    expect(formatAdminDate("2026-03-08")).toBe("8 Mar 2026");
    expect(formatAdminDate("2026-09-30")).toBe("30 Sep 2026");
  });

  it("formats a full timestamp the same way", () => {
    expect(formatAdminDate("2026-03-08T03:05:14.257")).toBe("8 Mar 2026");
    expect(formatAdminDate("2026-12-01T10:00:00")).toBe("1 Dec 2026");
  });

  it("returns an empty string for blank or invalid values", () => {
    expect(formatAdminDate("")).toBe("");
    expect(formatAdminDate(null)).toBe("");
    expect(formatAdminDate("not a date")).toBe("");
  });
});
