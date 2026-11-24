"use client";

import { useEffect } from "react";

import { useAuth } from "@/components/auth-provider";
import { refreshPremiumStatus } from "@/lib/auth/premium-status";

/** Reload GET /Coach/premium into the session when Profile or Premium opens. */
export function RefreshPremiumStatus() {
  const { session, ready } = useAuth();
  const token = session?.token;
  const required = session?.subscriptionRequired;

  useEffect(() => {
    if (!required || !ready || !token) return;
    void refreshPremiumStatus().catch(() => undefined);
  }, [ready, token, required]);

  return null;
}
