import { randomUUID } from "node:crypto";
import { AppError, hash } from "./auth";
import { query } from "./db";
import { bookingDepositQuote, bookingInput, createBooking } from "./bookings";
import type { MetaClient } from "../integrations/meta-client";
import { paymentProvider, secret } from "./settings";
import {
  abandonPrepaidBooking,
  authorizeSquareDeposit,
  cancelSquarePayment,
  completeSquarePayment,
  settleSquareDeposit,
} from "../integrations/payments";

export type CardPayment = { source_id: string; verification_token?: string };

/** Square's in-page card form is available when Square is connected and the app ID is set. */
export async function payFirstAvailable() {
  return Boolean(process.env.SQUARE_APPLICATION_ID) && (await paymentProvider()) === "square";
}

export async function squareCardConfig() {
  if (!(await payFirstAvailable())) return null;
  const locationId = await secret("square_location_id");
  if (!locationId) return null;
  return {
    applicationId: process.env.SQUARE_APPLICATION_ID!,
    locationId,
    environment: process.env.SQUARE_ENVIRONMENT?.toLowerCase() === "sandbox" ? "sandbox" as const : "production" as const,
  };
}

/**
 * Pay-first booking: authorize the deposit, create the booking, then capture.
 * A customer is only charged for an appointment that was actually reserved.
 */
export async function createPrepaidBooking(value: unknown, card: CardPayment, meta?: MetaClient) {
  const quote = await bookingDepositQuote(value);
  // Retries of an already-saved request, and bookings with no deposit, never touch the card.
  if (quote.existing || quote.deposit_cents <= 0) return { ...(await createBooking(value, false, { meta })), deposit_paid: false };
  const input = bookingInput.parse(value);
  const paymentRowId = randomUUID();
  const authorization = await authorizeSquareDeposit({
    sourceId: card.source_id,
    verificationToken: card.verification_token,
    amountCents: quote.deposit_cents,
    paymentRowId,
    // Card tokens are single use: a retry with a new card gets a new key.
    idempotencyKey: hash(input.request_key + ":" + card.source_id).slice(0, 45),
    note: `Deposit · ${input.first_name} ${input.last_name} · ${input.date}`,
    email: input.email,
  });
  let created: Awaited<ReturnType<typeof createBooking>>;
  try {
    created = await createBooking(value, false, {
      meta,
      prepaid: { payment_row_id: paymentRowId, square_payment_id: authorization.id, amount_cents: quote.deposit_cents },
    });
  } catch (error) {
    await cancelSquarePayment(authorization.id).catch(() => {});
    throw error;
  }
  // A duplicate submit returned an earlier booking: release this second hold.
  const linked = await query<{ id: string }>("SELECT id FROM wl.payments WHERE id=$1 AND booking_id=$2", [paymentRowId, created.booking.id]);
  if (!linked.length) {
    await cancelSquarePayment(authorization.id).catch(() => {});
    return { ...created, deposit_paid: false };
  }
  let completed;
  try {
    completed = await completeSquarePayment(authorization.id);
  } catch {
    await cancelSquarePayment(authorization.id).catch(() => {});
    await abandonPrepaidBooking(created.booking.id, paymentRowId);
    throw new AppError("We couldn't complete your payment, and your card was not charged. Please try again.", 402);
  }
  // The money is captured. If recording it fails here, Square's webhook records it.
  await settleSquareDeposit(completed).catch((error) => {
    console.error("Pay-first deposit settle deferred to webhook", error instanceof Error ? error.message : "Unknown error");
  });
  return { ...created, deposit_paid: true };
}
