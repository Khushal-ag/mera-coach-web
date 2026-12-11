"use client";

import type { RegisterFormController } from "./use-register-form";

import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";

export function RegisterSuccessStep({
  form,
}: {
  form: RegisterFormController;
}) {
  const { step, email, followUp, paymentRequired, completedWithoutPayment } =
    form;
  const showPaymentConfirmation = paymentRequired && !completedWithoutPayment;
  return (
    <div
      className={cn("rg-panel", step === 6 ? "" : "rg-hidden")}
      id="rgSuccess"
    >
      <div className="rg-success">
        <div className="rg-success-icon">
          <i className="fas fa-check-circle" />
        </div>
        <h2>
          {showPaymentConfirmation ?
            "Payment Received. Welcome!"
          : completedWithoutPayment ?
            "Account created successfully!"
          : "Welcome to Mera Coach!"}
        </h2>
        <p>
          {completedWithoutPayment ?
            <>
              Your Mera Coach account was created successfully. We have emailed
              your login password to <strong>{email}</strong>. Your public
              profile goes live once our team has reviewed it.
            </>
          : <>
              Your Mera Coach account is ready. We have emailed your login
              password to <strong>{email}</strong>. Your public profile goes
              live once our team has reviewed it.
            </>
          }
        </p>
        {followUp ?
          <p className="rg-field-note">{followUp}</p>
        : null}
        <div className="rg-success-btns">
          <a href={siteConfig.links.coachLogin} className="btn rg-btn-next">
            <i className="fas fa-sign-in-alt" /> Sign In
          </a>
          <a href="/" className="btn rg-btn-back">
            <i className="fas fa-home" /> Go to Home
          </a>
        </div>
      </div>
    </div>
  );
}
