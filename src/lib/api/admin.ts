import type { GenericResponse } from "@/lib/api/types";
import type { AdminSession } from "@/lib/auth/admin-types";

import { assertApiBaseUrl } from "@/config/env";
import {
  firstApiError,
  isApiSuccess,
  normalizeApiBody,
  num,
  pick,
  text,
} from "@/lib/api/normalize";
import { ApiRequestError } from "@/lib/api/types";
import {
  clearAdminSession,
  getAdminToken,
  saveAdminSession,
} from "@/lib/auth/admin-session";

export type CoachStatsRow = {
  coachCode: string;
  coachName: string;
  email: string;
  mobile: string;
  registeredOn: string;
  emailVerified: string;
  isProfileVisible: number;
  validUpto: string;
  validityExpired: string;
  clients: number;
  checkups: number;
  leads: number;
  packageCount: number;
  coachEvent: number;
};

export type CoachAd = {
  adId: number;
  coachCode: string;
  imageUrl: string;
  linkUrl: string;
  title: string;
  altText: string;
  sortOrder: number;
  isActive: boolean;
};

export type SaveCoachAdInput = {
  adId?: number;
  coachCode?: string;
  imageUrl: string;
  linkUrl?: string;
  title?: string;
  altText?: string;
  sortOrder?: number;
  isActive?: boolean;
};

export type AdminPlan = {
  planId: number;
  planName: string;
  durationMonths: number;
  /** List price for the whole period, before the plan discount. */
  basePrice: number;
  discountPercent: number;
  /** What a coach pays for the whole period. */
  finalPrice: number;
  isActive: boolean;
  subscriptionCount: number;
};

export type SaveAdminPlanInput = {
  planId?: number;
  planName: string;
  durationMonths: number;
  basePrice: number;
  finalPrice: number;
  isActive: boolean;
};

export type AdminPromoType = "percent" | "amount";

export type AdminPromo = {
  promoId: number;
  code: string;
  description: string;
  discountType: AdminPromoType;
  discountValue: number;
  isSuggested: boolean;
  isActive: boolean;
  /** yyyy-MM-dd or "" */
  validFrom: string;
  validUpto: string;
};

export type SaveAdminPromoInput = Omit<AdminPromo, "promoId"> & {
  promoId?: number;
};

function adminUrl(path: string) {
  const base = assertApiBaseUrl();
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${base}${normalized}`;
}

async function adminFetch<T>(
  path: string,
  init?: RequestInit & { skipAuth?: boolean },
): Promise<GenericResponse<T>> {
  const { skipAuth, headers, ...rest } = init ?? {};
  const token = skipAuth ? null : getAdminToken();

  let res: Response;
  try {
    res = await fetch(adminUrl(path), {
      ...rest,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(headers ?? {}),
      },
      cache: "no-store",
    });
  } catch {
    throw new ApiRequestError(
      "Could not reach the server. Check your connection and try again.",
      0,
      [],
    );
  }

  let body: GenericResponse<T> | null;
  try {
    body = normalizeApiBody<T>(await res.json());
  } catch {
    body = null;
  }

  if (res.status === 401 && typeof window !== "undefined" && token) {
    clearAdminSession();
  }

  if (!res.ok) {
    const errors = body?.errorObj ?? [];
    const message =
      errors[0]?.errorMessage ??
      (res.status === 401 ?
        "Admin session expired. Please sign in again."
      : "The request could not be completed.");
    throw new ApiRequestError(message, res.status, errors);
  }

  return body ?? { errorObj: [], responseObj: null };
}

function requireOk(envelope: GenericResponse<unknown>, fallback: string) {
  if (!isApiSuccess(envelope)) {
    throw new ApiRequestError(
      firstApiError(envelope) ?? fallback,
      0,
      envelope.errorObj,
    );
  }
}

function asRecord(raw: unknown): Record<string, unknown> | null {
  return raw && typeof raw === "object" ?
      (raw as Record<string, unknown>)
    : null;
}

/** Normalises a list envelope, dropping rows the normaliser rejects. */
function listOf<T>(
  envelope: GenericResponse<unknown[]>,
  normalize: (raw: unknown) => T | null,
): T[] {
  const rows = Array.isArray(envelope.responseObj) ? envelope.responseObj : [];
  return rows.map(normalize).filter((row): row is T => row != null);
}

function normalizeStatsRow(raw: unknown): CoachStatsRow | null {
  const r = asRecord(raw);
  if (!r) return null;
  const coachCode = text(pick(r, "coachCode", "CoachCode"));
  if (!coachCode) return null;
  return {
    coachCode,
    coachName: text(pick(r, "coachName", "CoachName")),
    email: text(pick(r, "email", "Email")),
    mobile: text(pick(r, "mobile", "Mobile")),
    registeredOn: text(
      pick(r, "registered_On", "Registered_On", "registeredOn"),
    ),
    emailVerified: text(
      pick(r, "email_Verified", "Email_Verified", "emailVerified"),
    ),
    isProfileVisible: num(pick(r, "isProfileVisible", "IsProfileVisible")),
    validUpto: text(pick(r, "validUpto", "ValidUpto")),
    validityExpired: text(pick(r, "validityExpired", "ValidityExpired") ?? ""),
    clients: num(pick(r, "clients", "Clients")),
    checkups: num(pick(r, "checkups", "Checkups")),
    leads: num(pick(r, "leads", "Leads")),
    packageCount: num(pick(r, "package", "Package")),
    coachEvent: num(pick(r, "coachEvent", "CoachEvent")),
  };
}

function flag(value: unknown): boolean {
  return typeof value === "boolean" ? value : Number(value) === 1;
}

function normalizeAd(raw: unknown): CoachAd | null {
  const r = asRecord(raw);
  if (!r) return null;
  const adId = num(pick(r, "adId", "AdId"));
  const imageUrl = text(pick(r, "imageUrl", "ImageUrl"));
  if (adId <= 0 || !imageUrl) return null;
  return {
    adId,
    coachCode: text(pick(r, "coachCode", "CoachCode")),
    imageUrl,
    linkUrl: text(pick(r, "linkUrl", "LinkUrl")),
    title: text(pick(r, "title", "Title")),
    altText: text(pick(r, "altText", "AltText")),
    sortOrder: num(pick(r, "sortOrder", "SortOrder")),
    isActive: flag(pick(r, "isActive", "IsActive")),
  };
}

function dateOnly(value: unknown): string {
  const raw = text(value);
  return raw ? raw.slice(0, 10) : "";
}

function normalizePlan(raw: unknown): AdminPlan | null {
  const r = asRecord(raw);
  if (!r) return null;
  const planId = num(pick(r, "planId", "PlanId"));
  if (planId <= 0) return null;
  return {
    planId,
    planName: text(pick(r, "planName", "PlanName")),
    durationMonths: num(pick(r, "durationMonths", "DurationMonths")),
    basePrice: num(pick(r, "basePrice", "BasePrice")),
    discountPercent: num(pick(r, "discountPercent", "DiscountPercent")),
    finalPrice: num(pick(r, "finalPrice", "FinalPrice")),
    isActive: flag(pick(r, "isActive", "IsActive")),
    subscriptionCount: num(pick(r, "subscriptionCount", "SubscriptionCount")),
  };
}

function normalizePromo(raw: unknown): AdminPromo | null {
  const r = asRecord(raw);
  if (!r) return null;
  const promoId = num(pick(r, "promoId", "PromoId"));
  if (promoId <= 0) return null;
  const type = text(pick(r, "discountType", "DiscountType")).toLowerCase();
  return {
    promoId,
    code: text(pick(r, "code", "Code")),
    description: text(pick(r, "description", "Description")),
    discountType: type === "amount" ? "amount" : "percent",
    discountValue: num(pick(r, "discountValue", "DiscountValue")),
    isSuggested: flag(pick(r, "isSuggested", "IsSuggested")),
    isActive: flag(pick(r, "isActive", "IsActive")),
    validFrom: dateOnly(pick(r, "validFrom", "ValidFrom")),
    validUpto: dateOnly(pick(r, "validUpto", "ValidUpto")),
  };
}

export async function loginAdmin(input: {
  userName: string;
  password: string;
}): Promise<{ error: string | null; session: AdminSession | null }> {
  const userName = input.userName.trim();
  const password = input.password;
  if (!userName || !password) {
    return {
      error: "Username and password are required.",
      session: null,
    };
  }

  try {
    const envelope = await adminFetch<Record<string, unknown>>("/Auth/login", {
      method: "POST",
      skipAuth: true,
      body: JSON.stringify({
        userName,
        password,
        userType: "ADMIN",
      }),
    });

    if (!isApiSuccess(envelope) || !envelope.responseObj) {
      return {
        error: firstApiError(envelope) ?? "Login failed.",
        session: null,
      };
    }

    const r = envelope.responseObj;
    const token = text(pick(r, "token", "Token"));
    const role = text(pick(r, "role", "Role")).toUpperCase();
    if (!token || role !== "ADMIN") {
      return {
        error: "Login succeeded but no admin token was returned.",
        session: null,
      };
    }

    const session: AdminSession = {
      token,
      role: "ADMIN",
      fullName: text(pick(r, "fullName", "FullName")) || "Admin",
      email: text(pick(r, "email", "Email")) || userName,
    };
    saveAdminSession(session);
    return { error: null, session };
  } catch (error) {
    if (error instanceof ApiRequestError) {
      return { error: error.message, session: null };
    }
    return {
      error: error instanceof Error ? error.message : "Login failed.",
      session: null,
    };
  }
}

export async function fetchCoachStats(): Promise<CoachStatsRow[]> {
  const envelope = await adminFetch<unknown[]>("/Admin/coach-stats");
  return listOf(envelope, normalizeStatsRow);
}

export async function fetchAdminAds(): Promise<CoachAd[]> {
  const envelope = await adminFetch<unknown[]>("/Admin/ads");
  return listOf(envelope, normalizeAd);
}

export async function fetchPublicAds(coachCode: string): Promise<CoachAd[]> {
  const qs = new URLSearchParams();
  if (coachCode.trim()) qs.set("coachCode", coachCode.trim());
  const envelope = await adminFetch<unknown[]>(
    `/Admin/ads/public?${qs.toString()}`,
    { skipAuth: true },
  );
  return listOf(envelope, normalizeAd);
}

export async function saveCoachAd(input: SaveCoachAdInput): Promise<CoachAd> {
  const envelope = await adminFetch<unknown>("/Admin/ads", {
    method: "POST",
    body: JSON.stringify({
      adId: input.adId ?? 0,
      coachCode: input.coachCode?.trim() || null,
      imageUrl: input.imageUrl.trim(),
      linkUrl: input.linkUrl?.trim() || null,
      title: input.title?.trim() || null,
      altText: input.altText?.trim() || null,
      sortOrder: input.sortOrder ?? 0,
      isActive: input.isActive ?? true,
    }),
  });
  requireOk(envelope, "Could not save creative.");
  const ad = normalizeAd(envelope.responseObj);
  if (!ad) {
    throw new ApiRequestError(
      "Save succeeded but no creative was returned.",
      0,
    );
  }
  return ad;
}

export async function setCoachAdActive(
  adId: number,
  isActive: boolean,
): Promise<void> {
  const envelope = await adminFetch<unknown>(`/Admin/ads/${adId}/active`, {
    method: "POST",
    body: JSON.stringify({ isActive }),
  });
  requireOk(envelope, "Could not update creative.");
}

export async function deleteCoachAd(adId: number): Promise<void> {
  const envelope = await adminFetch<unknown>(`/Admin/ads/${adId}`, {
    method: "DELETE",
  });
  requireOk(envelope, "Could not delete creative.");
}

/** The preview image a website publishes for link sharing, so a creative can be made from a link alone. */
export async function fetchLinkPreview(url: string): Promise<string> {
  const envelope = await adminFetch<Record<string, unknown>>(
    `/Admin/ads/link-preview?url=${encodeURIComponent(url.trim())}`,
  );
  const image =
    isApiSuccess(envelope) && envelope.responseObj ?
      text(pick(envelope.responseObj, "imageUrl", "ImageUrl"))
    : "";
  if (!image) {
    throw new ApiRequestError(
      firstApiError(envelope) ?? "Could not get a preview from that link.",
      0,
      envelope.errorObj,
    );
  }
  return image;
}

export async function uploadCoachAdImage(
  base64DataUrl: string,
): Promise<string> {
  const envelope = await adminFetch<Record<string, unknown>>(
    "/Admin/ads/upload",
    {
      method: "POST",
      body: JSON.stringify({ base64DataUrl }),
    },
  );
  if (!isApiSuccess(envelope) || !envelope.responseObj) {
    throw new ApiRequestError(
      firstApiError(envelope) ?? "Image upload failed.",
      0,
      envelope.errorObj,
    );
  }
  const url = text(pick(envelope.responseObj, "url", "Url"));
  if (!url)
    throw new ApiRequestError("Upload succeeded but no URL returned.", 0);
  return url;
}

export async function fetchAdminPlans(): Promise<AdminPlan[]> {
  const envelope = await adminFetch<unknown[]>("/Admin/plans");
  return listOf(envelope, normalizePlan);
}

export async function saveAdminPlan(
  input: SaveAdminPlanInput,
): Promise<AdminPlan> {
  const envelope = await adminFetch<unknown>("/Admin/plans", {
    method: "POST",
    body: JSON.stringify({
      planId: input.planId ?? 0,
      planName: input.planName.trim(),
      durationMonths: input.durationMonths,
      basePrice: input.basePrice,
      finalPrice: input.finalPrice,
      isActive: input.isActive,
    }),
  });
  requireOk(envelope, "Could not save plan.");
  const plan = normalizePlan(envelope.responseObj);
  if (!plan) {
    throw new ApiRequestError("Save succeeded but no plan was returned.", 0);
  }
  return plan;
}

export async function setAdminPlanActive(
  planId: number,
  isActive: boolean,
): Promise<void> {
  const envelope = await adminFetch<unknown>(`/Admin/plans/${planId}/active`, {
    method: "POST",
    body: JSON.stringify({ isActive }),
  });
  requireOk(envelope, "Could not update plan.");
}

export async function fetchAdminPromos(): Promise<AdminPromo[]> {
  const envelope = await adminFetch<unknown[]>("/Admin/promos");
  return listOf(envelope, normalizePromo);
}

export async function saveAdminPromo(
  input: SaveAdminPromoInput,
): Promise<AdminPromo> {
  const envelope = await adminFetch<unknown>("/Admin/promos", {
    method: "POST",
    body: JSON.stringify({
      promoId: input.promoId ?? 0,
      code: input.code.trim(),
      description: input.description.trim() || null,
      discountType: input.discountType,
      discountValue: input.discountValue,
      isSuggested: input.isSuggested,
      isActive: input.isActive,
      validFrom: input.validFrom || null,
      validUpto: input.validUpto || null,
    }),
  });
  requireOk(envelope, "Could not save promo.");
  const promo = normalizePromo(envelope.responseObj);
  if (!promo) {
    throw new ApiRequestError("Save succeeded but no promo was returned.", 0);
  }
  return promo;
}

export async function setAdminPromoActive(
  promoId: number,
  isActive: boolean,
): Promise<void> {
  const envelope = await adminFetch<unknown>(
    `/Admin/promos/${promoId}/active`,
    {
      method: "POST",
      body: JSON.stringify({ isActive }),
    },
  );
  requireOk(envelope, "Could not update promo.");
}
