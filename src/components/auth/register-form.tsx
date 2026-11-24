"use client";

import type { MasterOption } from "@/lib/api/master";
import type { CoachCatalogPlan, CoachSuggestedPromo } from "@/types/premium";

import { siteConfig } from "@/config/site";
import { COACH_COUNT_TEXT } from "@/constants/home";
import { cn } from "@/lib/utils";

import { CropDialog } from "./register/crop-dialog";
import { RegisterAccountStep } from "./register/step-account";
import { RegisterContactStep } from "./register/step-contact";
import { RegisterDetailsStep } from "./register/step-details";
import { RegisterPaymentStep } from "./register/step-payment";
import { RegisterProfileStep } from "./register/step-profile";
import { RegisterSuccessStep } from "./register/step-success";
import { useRegisterForm } from "./register/use-register-form";

export function RegisterForm({
  categories,
  plans,
  promo,
  paymentRequired,
}: {
  categories: MasterOption[];
  plans: CoachCatalogPlan[];
  promo?: CoachSuggestedPromo | null;
  paymentRequired: boolean;
}) {
  const form = useRegisterForm(categories, paymentRequired);
  const { step, alert, stepClass, busy, completeRegistration } = form;
  // The steps after the account exists are all optional, so they are the only ones shown as steps.
  const optionalPhase = step >= 3 && step <= 5;

  return (
    <div className="mc-public">
      <div className="rg-page">
        <div className="rg-card">
          <div className="rg-card-head">
            <div className="rg-head-blobs">
              <div className="rg-hb rg-hb-1" />
              <div className="rg-hb rg-hb-2" />
            </div>
            <div className="rg-head-inner">
              <div className="rg-head-icon">
                <i className="fas fa-chalkboard-teacher" />
              </div>
              <div>
                <h1>
                  {optionalPhase ?
                    "Your account is ready"
                  : "Register as a Coach"}
                </h1>
                <p>
                  {optionalPhase ?
                    "Tell us more about you now, or skip: everything here is optional"
                  : `Join ${COACH_COUNT_TEXT} verified coaches on India's leading wellness platform`
                  }
                </p>
              </div>
            </div>
            <div
              className="rg-steps"
              id="rgSteps"
              style={{ display: optionalPhase ? "flex" : "none" }}
            >
              <div className={stepClass(3)} id="rgs-3">
                <div className="rg-step-circle">
                  <span className="rg-step-num">1</span>
                  <i className="fas fa-check rg-step-done" />
                </div>
                <span>Details</span>
              </div>
              <div className="rg-step-line" />
              <div className={stepClass(4)} id="rgs-4">
                <div className="rg-step-circle">
                  <span className="rg-step-num">2</span>
                  <i className="fas fa-check rg-step-done" />
                </div>
                <span>Contact</span>
              </div>
              <div className="rg-step-line" />
              <div className={stepClass(5)} id="rgs-5">
                <div className="rg-step-circle">
                  <span className="rg-step-num">3</span>
                  <i className="fas fa-check rg-step-done" />
                </div>
                <span>Profile</span>
              </div>
            </div>
          </div>

          <div className="rg-card-body">
            <div
              className={cn("rg-alert", alert ? "" : "rg-hidden")}
              id="rgAlert"
            >
              <i className="fas fa-exclamation-circle" />
              <span id="rgAlertMsg">
                {alert || "Please fill all required fields."}
              </span>
            </div>

            {optionalPhase ?
              <div className="rg-skip-note">
                <i className="fas fa-check-circle" />
                <span>
                  Your account is created. These steps are optional; you can
                  also finish your profile after signing in.
                </span>
                <button
                  type="button"
                  className="btn rg-btn-back ml-auto"
                  disabled={busy}
                  onClick={() => void completeRegistration()}
                >
                  Skip the rest
                </button>
              </div>
            : null}
            <RegisterAccountStep form={form} />
            <RegisterPaymentStep form={form} plans={plans} promo={promo} />
            <RegisterDetailsStep form={form} />
            <RegisterContactStep form={form} />
            <RegisterProfileStep form={form} />
            <RegisterSuccessStep form={form} />
          </div>

          <CropDialog form={form} />

          <div className="rg-card-foot">
            Already registered?{" "}
            <a href={siteConfig.links.coachLogin}>
              Sign in to your account <i className="fas fa-arrow-right" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
