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
type SquareWallet = {
  attach?(selector: string, options?: unknown): Promise<void>;
  tokenize(): Promise<SquareTokenResult>;
  destroy?(): Promise<boolean>;
};
type SquarePaymentRequest = unknown;
type SquarePayments = {
  card(options?: unknown): Promise<SquareCard>;
  paymentRequest(options: unknown): SquarePaymentRequest;
  googlePay(request: SquarePaymentRequest): Promise<SquareWallet>;
  applePay(request: SquarePaymentRequest): Promise<SquareWallet>;
};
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

// Apple's own button styling; only Safari draws it, and the button only shows when Apple Pay is available.
const applePayStyle = `
#wl-apple-pay { display:block; width:100%; max-width:240px; height:40px; margin:0 auto; border:0; border-radius:4px; cursor:pointer;
  -webkit-appearance:-apple-pay-button; -apple-pay-button-type:book; -apple-pay-button-style:black; }`;

/**
 * Square's hosted payment fields: Apple Pay (Safari), Google Pay and card.
 * Card numbers and wallet details never touch West Loop's servers.
 */
export function SquareCardField({
  config,
  amountCents,
  beforeWallet,
  onWalletToken,
  ref,
}: {
  config: SquareCardConfig;
  /** The deposit shown in the Apple Pay / Google Pay sheet. */
  amountCents: number;
  /** Runs the booking form's own checks before a wallet sheet opens. Must not await. */
  beforeWallet: () => boolean;
  /** Called with a single-use wallet token once the buyer approves the sheet. */
  onWalletToken: (token: string) => void;
  ref: Ref<SquareCardHandle>;
}) {
  const card = useRef<SquareCard | null>(null);
  const googlePay = useRef<SquareWallet | null>(null);
  const applePay = useRef<SquareWallet | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [wallets, setWallets] = useState({ apple: false, google: false });
  const [walletError, setWalletError] = useState("");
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
        // Wallets are optional: any browser, device or account that can't use one simply hides it.
        const request = () => payments.paymentRequest({
          countryCode: "US",
          currencyCode: "USD",
          total: { amount: (amountCents / 100).toFixed(2), label: "West Loop Ceramics deposit" },
        });
        try {
          const apple = await payments.applePay(request());
          if (!cancelled) {
            applePay.current = apple;
            setWallets((current) => ({ ...current, apple: true }));
          }
        } catch {
          /* Apple Pay unavailable here */
        }
        try {
          const google = await payments.googlePay(request());
          if (cancelled) return;
          await google.attach?.("#wl-google-pay", { buttonColor: "black", buttonType: "long" });
          googlePay.current = google;
          setWallets((current) => ({ ...current, google: true }));
        } catch {
          /* Google Pay unavailable here */
        }
      } catch {
        if (!cancelled) setState("failed");
      }
    })();
    return () => {
      cancelled = true;
      card.current?.destroy().catch(() => false);
      googlePay.current?.destroy?.().catch(() => false);
      applePay.current?.destroy?.().catch(() => false);
      card.current = googlePay.current = applePay.current = null;
    };
  }, [config.applicationId, config.locationId, config.environment, amountCents]);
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
  // Wallet sheets must open straight from the tap: check the form, then tokenize with nothing awaited before it.
  function payWith(wallet: SquareWallet | null) {
    setWalletError("");
    if (!wallet || !beforeWallet()) return;
    wallet.tokenize().then((result) => {
      if (result.status === "OK" && result.token) onWalletToken(result.token);
      else if (result.status !== "Cancel")
        setWalletError(result.errors?.[0]?.message || "That payment didn’t go through. Please try again or use a card.");
    }, () => setWalletError("That payment didn’t go through. Please try again or use a card."));
  }
  const anyWallet = wallets.apple || wallets.google;
  return (
    <div className="booking-card-payment" style={{ display: "grid", gap: 8, marginTop: 4 }}>
      <style>{applePayStyle}</style>
      {wallets.apple && (
        <button type="button" id="wl-apple-pay" aria-label="Book with Apple Pay" onClick={() => payWith(applePay.current)} />
      )}
      <div
        id="wl-google-pay"
        role="presentation"
        onClick={() => payWith(googlePay.current)}
        style={{ minHeight: wallets.google ? 40 : 0, display: "flex", justifyContent: "center" }}
      />
      {walletError && <p role="alert" className="error-message">{walletError}</p>}
      {anyWallet && (
        <span className="booking-card-label" style={{ fontSize: 10, letterSpacing: ".1em", textTransform: "uppercase", opacity: 0.75, textAlign: "center", margin: "4px 0" }}>
          or pay with card
        </span>
      )}
      {!anyWallet && (
        <span className="booking-card-label" style={{ fontSize: 10, letterSpacing: ".1em", textTransform: "uppercase", opacity: 0.75 }}>Card details</span>
      )}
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
