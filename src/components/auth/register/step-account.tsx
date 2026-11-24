"use client";

import type { RegisterFormController } from "./use-register-form";

import { MenuSelect } from "@/components/ui/menu-select";
import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";

export function RegisterAccountStep({
  form,
}: {
  form: RegisterFormController;
}) {
  const {
    categories,
    step,
    invalid,
    name,
    setName,
    category,
    setCategory,
    mobile,
    setMobile,
    email,
    setEmail,
    referrerMobile,
    setReferrerMobile,
    agreed,
    setAgreed,
    termsShake,
    fieldClass,
    clearInvalid,
    paymentRequired,
    busy,
    continueFromForm,
  } = form;
  return (
    <div
      className={cn("rg-panel", step === 1 ? "" : "rg-hidden")}
      id="rgPanel1"
    >
      <div className="rg-section-head">
        <div className="rg-sh-icon rg-sh-green">
          <i className="fas fa-user-check" />
        </div>
        <div>
          <h2>Create Your Account</h2>
          <p>
            {paymentRequired ?
              "One short form, then choose a plan and pay"
            : "One short form and your account is ready"}
          </p>
        </div>
        <span className="rg-required-note">* Required</span>
      </div>
      <div className="rg-info-note">
        <i className="fas fa-envelope-open-text" />
        <div>
          {paymentRequired ?
            <>
              <strong>
                Your account is created once your payment goes through.
              </strong>{" "}
              We&apos;ll then email your login password. The rest of your
              profile is optional and can be filled in any time.
            </>
          : <>
              <strong>We&apos;ll email your login password.</strong> The rest of
              your profile is optional and can be filled in any time.
            </>
          }
        </div>
      </div>
      <div className="rg-grid">
        <div className="rg-field rg-col-2">
          <label htmlFor="rgCoachName">
            <i className="fas fa-user" /> Coach Name{" "}
            <span className="rg-req">*</span>
          </label>
          <input
            id="rgCoachName"
            className={fieldClass("rgCoachName")}
            placeholder="Your full name"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              clearInvalid("rgCoachName");
            }}
          />
        </div>
        <div className="rg-field rg-col-2">
          <label htmlFor="rgCategory">
            <i className="fas fa-layer-group" /> Coach Category{" "}
            <span className="rg-req">*</span>
          </label>
          <MenuSelect
            id="rgCategory"
            skin="public"
            className="ui-select"
            value={category}
            placeholder="-- Select a category --"
            invalid={invalid === "rgCategory"}
            options={[
              { value: "", label: "-- Select a category --" },
              ...categories.map((item) => ({
                value: item.code,
                label: item.label,
              })),
            ]}
            onChange={(event) => {
              setCategory(event.target.value);
              clearInvalid("rgCategory");
            }}
          />
        </div>
        <div className="rg-field rg-col-2">
          <label htmlFor="rgMobile">
            <i className="fas fa-mobile-alt" /> Mobile Number{" "}
            <span className="rg-req">*</span>
          </label>
          <input
            id="rgMobile"
            className={fieldClass("rgMobile")}
            placeholder="10-digit mobile number"
            maxLength={10}
            value={mobile}
            onChange={(event) => {
              setMobile(event.target.value);
              clearInvalid("rgMobile");
            }}
          />
        </div>
        <div className="rg-field rg-col-2">
          <label htmlFor="rgEmail">
            <i className="fas fa-envelope" /> Email Address{" "}
            <span className="rg-req">*</span>
          </label>
          <input
            id="rgEmail"
            className={fieldClass("rgEmail")}
            placeholder="you@example.com"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              clearInvalid("rgEmail");
            }}
          />
          <span className="rg-field-note">
            <i className="fas fa-info-circle" /> Password will be sent to this
            email
          </span>
        </div>
        <div className="rg-field rg-col-2">
          <label htmlFor="rgReferrerMobile">
            <i className="fas fa-users" /> Referred by (mobile){" "}
            <span className="rg-opt">(optional)</span>
          </label>
          <input
            id="rgReferrerMobile"
            className={fieldClass("rgReferrerMobile")}
            placeholder="Optional 10-digit mobile"
            maxLength={10}
            value={referrerMobile}
            onChange={(event) => {
              setReferrerMobile(event.target.value);
              clearInvalid("rgReferrerMobile");
            }}
          />
          <span className="rg-field-note">
            <i className="fas fa-info-circle" /> If someone recommended Mera
            Coach, enter their mobile
          </span>
        </div>
        <div className="rg-field rg-col-full">
          <label
            className={cn("rg-check-label", termsShake ? "rg-shake" : "")}
            id="rgTermsLabel"
          >
            <input
              type="checkbox"
              id="rgTerms"
              checked={agreed}
              onChange={(event) => setAgreed(event.target.checked)}
            />
            <span className="rg-checkbox" />
            <span>
              I agree to the{" "}
              <a href={siteConfig.links.terms}>Terms of Service</a> and{" "}
              <a href={siteConfig.links.privacy}>Privacy Policy</a> of Mera
              Coach.
            </span>
          </label>
        </div>
      </div>
      <div className="rg-nav rg-nav-right">
        <button
          type="button"
          className="btn rg-btn-register"
          id="rgRegisterBtn"
          disabled={busy}
          aria-busy={busy}
          onClick={() => void continueFromForm()}
        >
          <i
            className={
              paymentRequired ? "fas fa-credit-card" : "fas fa-user-plus"
            }
          />{" "}
          {busy ?
            "Please wait…"
          : paymentRequired ?
            "Continue to Payment"
          : "Create Account"}{" "}
          <i className="fas fa-arrow-right" />
        </button>
      </div>
    </div>
  );
}
