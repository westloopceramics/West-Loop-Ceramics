import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { workAsyncStorage, type WorkStore } from "next/dist/server/app-render/work-async-storage.external";
import { POST } from "../app/api/book/route";
import { closeDatabase, query } from "../lib/platform/db";

process.env.PGLITE_PATH = "memory://pay-first-booking";
Object.assign(process.env, {
  NODE_ENV: "test",
  SQUARE_ACCESS_TOKEN: "test-only-token",
  SQUARE_LOCATION_ID: "test-location",
  SQUARE_WEBHOOK_SIGNATURE_KEY: "test-only-signature",
  SQUARE_ENVIRONMENT: "sandbox",
  SQUARE_APPLICATION_ID: "sandbox-sq0idb-test",
  BOOKING_DEPOSIT_PERCENT: "25",
  BOOKING_TOKEN_SECRET: "test-only-booking-token-secret-0123456789",
});
for (const name of ["DATABASE_URL", "RAILWAY_ENVIRONMENT", "STRIPE_SECRET_KEY", "RESEND_API_KEY", "EMAIL_PROVIDER_API_KEY", "TELEGRAM_BOT_TOKEN", "TWILIO_AUTH_TOKEN", "SMS_PROVIDER_AUTH_TOKEN", "META_ACCESS_TOKEN"])
  delete process.env[name];

type SquareCall = { path: string; body: Record<string, unknown> };

function squareMock(options: { decline?: boolean; failComplete?: boolean } = {}) {
  const calls: SquareCall[] = [];
  const payments = new Map<string, Record<string, unknown>>();
  const fetchMock = async (url: string | URL | Request, init?: RequestInit) => {
    const path = new URL(String(url)).pathname;
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    calls.push({ path, body });
    const json = (status: number, value: unknown) => new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json" } });
    if (path === "/v2/payments") {
      if (options.decline) return json(400, { errors: [{ code: "GENERIC_DECLINE", category: "PAYMENT_METHOD_ERROR" }] });
      const payment = {
        id: "sq-pay-" + randomUUID(), status: "APPROVED", location_id: body.location_id, reference_id: body.reference_id,
        amount_money: body.amount_money, total_money: body.amount_money, created_at: new Date().toISOString(),
        card_details: { card: { card_brand: "VISA", last_4: "1111" } },
      };
      payments.set(payment.id, payment);
      return json(200, { payment });
    }
    const match = path.match(/^\/v2\/payments\/([^/]+)\/(complete|cancel)$/);
    if (match) {
      const payment = payments.get(decodeURIComponent(match[1]));
      if (!payment) return json(404, { errors: [{ code: "NOT_FOUND" }] });
      if (match[2] === "complete" && options.failComplete) return json(500, { errors: [{ code: "INTERNAL_SERVER_ERROR" }] });
      payment.status = match[2] === "complete" ? "COMPLETED" : "CANCELED";
      payment.updated_at = new Date().toISOString();
      return json(200, { payment });
    }
    throw new Error("Unexpected external request: " + path);
  };
  return { calls, fetchMock };
}

test("pay-first bookings charge the deposit before an appointment exists", async (t) => {
  const store = { afterContext: { after() {} } } as unknown as WorkStore;
  t.mock.method(workAsyncStorage, "getStore", () => store);
  const service = (await query<{ id: string }>("SELECT id FROM wl.services WHERE slug='exterior-detail'"))[0];
  const day = new Date(Date.now() + 21 * 86_400_000);
  while (day.getUTCDay() === 0) day.setUTCDate(day.getUTCDate() + 1);
  let minute = 480;
  const booking = (extra: Record<string, unknown> = {}) => ({
    request_key: randomUUID(), service_id: service.id, session_id: randomUUID(),
    first_name: "Pay", last_name: "First", email: "payfirst@example.test", phone: "+13125550123",
    make: "Test", model: "Car", year: 2026, vehicle_type: "Sedan",
    date: day.toISOString().slice(0, 10), start_minute: (minute += 60), terms: true, ...extra,
  });
  const post = (input: unknown) => POST(new Request("https://example.test/api/book", {
    method: "POST", headers: { Origin: "https://example.test", "Content-Type": "application/json" }, body: JSON.stringify(input),
  }));
  try {
    await t.test("a booking that needs a deposit cannot be made without a card", async (t) => {
      const square = squareMock();
      t.mock.method(globalThis, "fetch", square.fetchMock);
      const before = (await query("SELECT id FROM wl.bookings")).length;
      const response = await post(booking());
      assert.equal(response.status, 402);
      assert.match((await response.json()).error, /add your card/i);
      assert.equal((await query("SELECT id FROM wl.bookings")).length, before);
      assert.equal(square.calls.length, 0);
    });

    await t.test("a paid deposit confirms the booking and notifies once", async (t) => {
      const square = squareMock();
      t.mock.method(globalThis, "fetch", square.fetchMock);
      const input = booking({ payment: { source_id: "cnon:card-nonce-ok" } });
      const response = await post(input);
      assert.equal(response.status, 201);
      const saved = await response.json();
      assert.equal(saved.deposit_paid, true);
      assert.equal(saved.deposit_cents, 6250);
      const authorize = square.calls.find((call) => call.path === "/v2/payments")!;
      assert.deepEqual(authorize.body.amount_money, { amount: 6250, currency: "USD" });
      assert.equal(authorize.body.autocomplete, false);
      assert.ok(square.calls.some((call) => call.path.endsWith("/complete")));
      const [row] = await query<{ status: string; deposit_cents: number }>("SELECT status,deposit_cents FROM wl.bookings WHERE id=$1", [saved.booking_id]);
      assert.equal(row.status, "confirmed");
      const [payment] = await query<{ status: string; kind: string; external_id: string }>("SELECT status,kind,external_id FROM wl.payments WHERE booking_id=$1", [saved.booking_id]);
      assert.equal(payment.status, "paid");
      assert.equal(payment.kind, "deposit");
      const messages = await query<{ dedupe_key: string; channel: string }>("SELECT dedupe_key,channel FROM wl.messages WHERE booking_id=$1", [saved.booking_id]);
      const keys = messages.map((message) => message.dedupe_key);
      assert.ok(keys.some((key) => key.includes(":booking_confirmation:") && key.endsWith(":sms")), "customer gets a confirmation text");
      assert.ok(!keys.some((key) => key.includes(":booking_request:") && (key.endsWith(":sms") || key.endsWith(":email") && !key.includes(":business:"))), "customer never gets a pay-your-deposit request");
      assert.ok(keys.some((key) => key.includes(":booking_request:") && key.includes(":business:")), "studio is alerted");
      // A retry of the same request never charges again.
      const callsBefore = square.calls.length;
      const retry = await post({ ...input, payment: { source_id: "cnon:card-nonce-retry" } });
      assert.equal(retry.status, 201);
      assert.equal((await retry.json()).booking_id, saved.booking_id);
      assert.equal(square.calls.length, callsBefore);
    });

    await t.test("a declined card creates nothing", async (t) => {
      const square = squareMock({ decline: true });
      t.mock.method(globalThis, "fetch", square.fetchMock);
      const before = (await query("SELECT id FROM wl.bookings")).length;
      const response = await post(booking({ payment: { source_id: "cnon:card-nonce-declined" } }));
      assert.equal(response.status, 402);
      assert.match((await response.json()).error, /declined/i);
      assert.equal((await query("SELECT id FROM wl.bookings")).length, before);
    });

    await t.test("a failed capture releases the card hold and the time", async (t) => {
      const square = squareMock({ failComplete: true });
      t.mock.method(globalThis, "fetch", square.fetchMock);
      const input = booking({ payment: { source_id: "cnon:card-nonce-ok" } });
      const response = await post(input);
      const failed = await response.json();
      assert.equal(response.status, 402, JSON.stringify(failed));
      assert.match(failed.error, /not charged/i);
      assert.ok(square.calls.some((call) => call.path.endsWith("/cancel")));
      const [row] = await query<{ id: string; status: string }>("SELECT id,status FROM wl.bookings WHERE request_key=$1", [input.request_key]);
      assert.equal(row.status, "cancelled");
      const [payment] = await query<{ status: string }>("SELECT status FROM wl.payments WHERE booking_id=$1", [row.id]);
      assert.equal(payment.status, "expired");
      assert.equal((await query("SELECT id FROM wl.messages WHERE booking_id=$1 AND channel IN ('sms','email')", [row.id])).length, 0);
    });

    await t.test("a by-quote upgrade still charges the deposit on the priced service", async (t) => {
      const square = squareMock();
      t.mock.method(globalThis, "fetch", square.fetchMock);
      const input = booking({ addons: ["tar-removal"], payment: { source_id: "cnon:quote-upgrade" } });
      const response = await post(input);
      const saved = await response.json();
      assert.equal(response.status, 201, JSON.stringify(saved));
      assert.equal(saved.deposit_cents, 6250);
      assert.equal(saved.deposit_paid, true);
      const [row] = await query<{ status: string; price_cents: number | null }>("SELECT status,price_cents FROM wl.bookings WHERE id=$1", [saved.booking_id]);
      assert.equal(row.status, "confirmed");
      assert.equal(row.price_cents, null, "the by-quote item is still priced later");
    });

    await t.test("a by-quote upgrade cannot be used to skip the deposit", async (t) => {
      const square = squareMock();
      t.mock.method(globalThis, "fetch", square.fetchMock);
      const response = await post(booking({ addons: ["iron-removal"] }));
      assert.equal(response.status, 402);
    });

    await t.test("a consultation-only service books without a card", async (t) => {
      const square = squareMock();
      t.mock.method(globalThis, "fetch", square.fetchMock);
      const ceramic = (await query<{ id: string }>("SELECT id FROM wl.services WHERE slug='maintenance-detail'"))[0];
      const nextDay = new Date(day.getTime() + 86_400_000);
      while (nextDay.getUTCDay() === 0) nextDay.setUTCDate(nextDay.getUTCDate() + 1);
      const response = await post(booking({ service_id: ceramic.id, date: nextDay.toISOString().slice(0, 10), start_minute: 480 }));
      const saved = await response.json();
      assert.equal(response.status, 201, JSON.stringify(saved));
      assert.equal(saved.deposit_cents, 0);
      assert.equal(square.calls.length, 0);
    });

    await t.test("a time taken while paying releases the card hold", async (t) => {
      const square = squareMock();
      t.mock.method(globalThis, "fetch", square.fetchMock);
      const first = booking({ payment: { source_id: "cnon:first" } });
      assert.equal((await post(first)).status, 201);
      await query("UPDATE wl.settings SET value=jsonb_set(value,'{booking_capacity}','1'::jsonb) WHERE key='business'");
      const clash = { ...booking({ payment: { source_id: "cnon:second" } }), start_minute: first.start_minute };
      const response = await post(clash);
      assert.notEqual(response.status, 201);
      assert.equal((await query("SELECT id FROM wl.bookings WHERE request_key=$1", [clash.request_key])).length, 0);
    });
  } finally {
    await closeDatabase();
  }
});
