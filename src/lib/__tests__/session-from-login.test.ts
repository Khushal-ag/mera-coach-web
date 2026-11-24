import { describe, expect, test } from "bun:test";

import { sessionFromLoginResult } from "@/lib/auth/session-from-login";

const login = { token: "t", coachId: 7, coachCode: "C7", fullName: "Anjali" };

describe("sessionFromLoginResult subscriptionRequired", () => {
  test("follows the API flag in either casing", () => {
    expect(
      sessionFromLoginResult({ ...login, subscriptionRequired: true })
        ?.subscriptionRequired,
    ).toBe(true);
    expect(
      sessionFromLoginResult({ ...login, SubscriptionRequired: true })
        ?.subscriptionRequired,
    ).toBe(true);
  });

  test("is off when the API says so or sends nothing", () => {
    expect(
      sessionFromLoginResult({ ...login, subscriptionRequired: false })
        ?.subscriptionRequired,
    ).toBe(false);
    expect(sessionFromLoginResult(login)?.subscriptionRequired).toBe(false);
  });
});
