import { NextResponse, after } from "next/server";
import { z } from "zod";
import { createBooking, bookingDepositQuote } from "@/lib/platform/bookings";
import { createPrepaidBooking, payFirstAvailable } from "@/lib/platform/prepaid-booking";
import { AppError } from "@/lib/platform/auth";
import { rateLimit, assertOrigin, requestIP } from "@/lib/platform/auth";
import { apiError, readJson } from "@/lib/platform/http";
import { processOutbox } from "@/lib/platform/worker";
import { metaClient } from "@/lib/integrations/meta-client";
export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    assertOrigin(request);
    let bookingSaved = false;
    after(async () => {
      if (bookingSaved) await processOutbox(10).catch(() => {});
    });
    await rateLimit("booking:" + requestIP(request), 15, 900);
    const body = (await readJson(request)) as Record<string, unknown>;
    const card = z.object({
      source_id: z.string().min(8).max(512),
      verification_token: z.string().max(4096).optional(),
    }).optional().parse(body?.payment);
    const attribution = (body?.attribution || {}) as { fbclid?: unknown };
    const meta = metaClient(request, typeof attribution.fbclid === "string" ? attribution.fbclid : "");
    let depositPaid = false;
    let result: Awaited<ReturnType<typeof createBooking>>;
    if (card) {
      const prepaid = await createPrepaidBooking(body, card, meta);
      depositPaid = prepaid.deposit_paid;
      result = prepaid;
    } else {
      // When the in-page card form is live, a deposit must be paid to book.
      if (await payFirstAvailable()) {
        const quote = await bookingDepositQuote(body);
        if (!quote.existing && quote.deposit_cents > 0)
          throw new AppError("Add your card to pay the deposit and confirm this appointment.", 402);
      }
      result = await createBooking(body, false, { meta });
    }
    bookingSaved = true;
    const b = result.booking;
    return NextResponse.json(
      {
        ok: true,
        booking_id: b.id,
        reference: b.reference,
        value_cents: b.price_cents,
        deposit_cents: b.deposit_cents,
        deposit_paid: depositPaid,
        currency: "USD",
        event_id: result.event_id,
        confirmation_url:
          "/booking/confirmation?id=" + b.id + "&token=" + result.token,
      },
      { status: 201 },
    );
  } catch (e) {
    console.error(
      "Public booking request failed",
      e instanceof Error ? e.message : "Unknown error",
    );
    return apiError(e);
  }
}
