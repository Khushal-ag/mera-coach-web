import { describe, expect, test } from "bun:test";

import { genderLabel, initials } from "../format";

describe("initials", () => {
  test("uses first and last word", () => {
    expect(initials("Khushal Agarwal")).toBe("KA");
    expect(initials("  Mary Ann  Smith ")).toBe("MS");
  });
  test("single word length is configurable", () => {
    expect(initials("Rekha")).toBe("R");
    expect(initials("Rekha", { singleWordLength: 2 })).toBe("RE");
  });
  test("falls back when there are no letters", () => {
    expect(initials("")).toBe("?");
    expect(initials(null, { fallback: "C" })).toBe("C");
    expect(initials("...", { fallback: "" })).toBe("");
  });
});

describe("genderLabel", () => {
  test("expands the API codes", () => {
    expect(genderLabel("M")).toBe("Male");
    expect(genderLabel("F")).toBe("Female");
    expect(genderLabel("Other")).toBe("Other");
    expect(genderLabel(undefined)).toBe("");
  });
});
