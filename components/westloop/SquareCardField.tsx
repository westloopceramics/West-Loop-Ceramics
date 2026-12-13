"use client";
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";

export type SquareCardConfig = {
  applicationId: string;
  locationId: string;
  environment: "production" | "sandbox";
};
export type CardVerification = {
  amount: string;
  givenName: string;
  familyName: string;
  email: string;
  phone: string;
};
export type SquareCardHandle = {
  /** Returns a single-use card token, or throws an Error with a customer-safe message. */
  tokenize(details: CardVerification): Promise<string>;
};

type SquareTokenResult = { status: string; token?: string; errors?: Array<{ message?: string }> };
type SquareCard = {
  attach(selector: string): Promise<void>;
  tokenize(verificationDetails?: unknown): Promise<SquareTokenResult>;
  destroy(): Promise<boolean>;
};
type SquarePayments = { card(options?: unknown): Promise<SquareCard> };
declare global {
  interface Window {
    Square?: { payments(applicationId: string, locationId: string): SquarePayments };
  }
}

const scriptUrl = (environment: SquareCardConfig["environment"]) =>
  environment === "sandbox" ? "https://sandbox.web.squarecdn.com/v1/square.js" : "https://web.squarecdn.com/v1/square.js";

let loading: Promise<void> | null = null;
function loadSquare(environment: SquareCardConfig["environment"]) {
  if (window.Square) return Promise.resolve();
  if (!loading)
    loading = new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = scriptUrl(environment);
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        loading = null;
        reject(new Error("Square payments failed to load."));
      };
      document.head.appendChild(script);
    });
  return loading;
}

/** Square's hosted card fields. Card numbers never touch West Loop's servers. */
export function SquareCardField({ config, ref }: { config: SquareCardConfig; ref: Ref<SquareCardHandle> }) {
  const card = useRef<SquareCard | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await loadSquare(config.environment);
        if (cancelled || !window.Square) return;
        const payments = window.Square.payments(config.applicationId, config.locationId);
        const instance = await payments.card();
        if (cancelled) {
          await instance.destroy().catch(() => false);
          return;
        }
        await instance.attach("#wl-square-card");
        card.current = instance;
        setState("ready");
      } catch {
        if (!cancelled) setState("failed");
      }
    })();
    return () => {
      cancelled = true;
      card.current?.destroy().catch(() => false);
      card.current = null;
    };
  }, [config.applicationId, config.locationId, config.environment]);
  useImperativeHandle(ref, () => ({
    async tokenize(details) {
      if (!card.current) throw new Error("The card form is still loading. Please wait a moment and try again.");
      const result = await card.current.tokenize({
        amount: details.amount,
        currencyCode: "USD",
        intent: "CHARGE",
        customerInitiated: true,
        sellerKeyedIn: false,
        billingContact: {
          givenName: details.givenName,
          familyName: details.familyName,
          email: details.email,
          phone: details.phone,
        },
      });
      if (result.status !== "OK" || !result.token)
        throw new Error(result.errors?.[0]?.message || "Check your card details and try again.");
      return result.token;
    },
  }), []);
  return (
    <div className="booking-card-payment" style={{ display: "grid", gap: 8, marginTop: 4 }}>
      <span className="booking-card-label" style={{ fontSize: 10, letterSpacing: ".1em", textTransform: "uppercase", opacity: 0.75 }}>Card details</span>
      <div id="wl-square-card" aria-busy={state === "loading"} style={{ minHeight: 90 }} />
      {state === "loading" && <p className="small-note">Loading secure card form…</p>}
      {state === "failed" && (
        <p role="alert" className="error-message">
          The secure card form couldn&apos;t load. Refresh the page, or call us to book.
        </p>
      )}
      <p className="small-note">Payments are processed securely by Square. Your card details never touch our servers.</p>
    </div>
  );
}
