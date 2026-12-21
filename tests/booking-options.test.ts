import test from "node:test";
import assert from "node:assert/strict";
import {
  bookingAddOns,
  bookingSelection,
  bookingCartSelection,
  defaultServicePackage,
  servicePackages,
  vehicleSizeLabel,
  vehicleTypes,
  MINIVAN_BASE_CENTS,
  depositBaseCents,
  selfServiceDepositCents,
} from "../lib/booking-options";
import { serviceFamily } from "../lib/service-families";
import { money, type Service } from "../lib/platform/types";

function service(slug: string, price = 25000): Service {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    name: slug,
    slug,
    category: "Detailing",
    description: "",
    includes: [],
    price_cents: price,
    suv_extra_cents: 2500,
    truck_extra_cents: 5000,
    pricing_mode: "fixed",
    duration_minutes: 120,
    active: true,
    sort_order: 0,
    image_url: "",
  };
}

test("booking options use the approved service packages and relevant upgrades", () => {
  assert.equal(defaultServicePackage("ceramic-coating"), "ceramic-2-year");
  assert.deepEqual(servicePackages("paint-correction").map((item) => item.priceCents), [52500, 75000, null]);
  assert.ok(bookingAddOns("interior-detail").some((item) => item.id === "hair-removal"));
  assert.ok(!bookingAddOns("interior-detail").some((item) => item.id === "engine-bay"));
});

test("booking estimate includes vehicle size and validated upgrades", () => {
  const selected = bookingSelection(service("exterior-detail"), "SUV", "", ["ceramic-sealant", "engine-bay"]);
  assert.equal(selected.baseCents, 27500);
  assert.equal(selected.addOnCents, 21000);
  assert.equal(selected.totalCents, 48500);
  assert.throws(() => bookingSelection(service("interior-detail"), "Sedan", "", ["engine-bay"]), /valid upgrades/i);
});

test("package selection can remain quote-based without inventing a total", () => {
  const correction = { ...service("paint-correction", 52500), pricing_mode: "starting" as const };
  assert.equal(bookingSelection(correction, "Sedan", "correction-level-2").totalCents, 75000);
  assert.equal(bookingSelection(correction, "Sedan", "correction-level-3").totalCents, null);
  assert.equal(vehicleSizeLabel("interior-detail", "SUV"), "Mid Size");
  assert.equal(vehicleSizeLabel("full-detail", "Truck"), "Full Size");
  assert.equal(vehicleSizeLabel("mini-detail", "SUV"), "Mid Size");
  assert.equal(vehicleSizeLabel(undefined, "Sedan"), "Sedan");
  assert.equal(vehicleSizeLabel("full-detail", ""), "Choose a size");
});

test("currency formatting preserves real cents without adding unnecessary zeros", () => {
  assert.equal(money(56500), "$565");
  assert.equal(money(28250), "$282.50");
});

test("multiple services combine server prices, size adjustments and duration", () => {
  const full = { ...service("full-detail", 50000), duration_minutes: 240 };
  const interior = { ...service("interior-detail", 30000), id: "00000000-0000-4000-8000-000000000002", duration_minutes: 180 };
  const cart = bookingCartSelection([full, interior], "SUV", [
    { service_id: full.id, addons: ["engine-bay"] },
    { service_id: interior.id, addons: ["car-seat"] },
  ]);
  assert.equal(cart.items.length, 2);
  assert.equal(cart.totalCents, 92000);
  assert.equal(cart.durationMinutes, 420);
  assert.equal(cart.requiresQuote, false);
});

test("a priced coating in a cart books like any priced service, and unknown quotes keep the total unknown", () => {
  const full = service("full-detail", 50000);
  const ceramic = { ...service("ceramic-coating"), id: "00000000-0000-4000-8000-000000000002" };
  for (const order of [[full, ceramic], [ceramic, full]]) {
    const cart = bookingCartSelection(order, "Sedan", order.map((item) => ({ service_id: item.id })));
    assert.equal(cart.totalCents, 105000);
    assert.equal(cart.requiresQuote, false, "coatings take the deposit since Dec 2026");
  }
  const correction = { ...service("paint-correction"), id: ceramic.id };
  const cart = bookingCartSelection([full, correction], "Sedan", [
    { service_id: full.id }, { service_id: correction.id, service_package: "correction-level-3" },
  ]);
  assert.equal(cart.totalCents, null);
  assert.equal(cart.requiresQuote, true);
});

test("cart rejects duplicate services, duplicate upgrades, unavailable services and double charged service upgrades", () => {
  const exterior = service("exterior-detail");
  const correction = { ...service("paint-correction"), id: "00000000-0000-4000-8000-000000000002" };
  assert.throws(() => bookingCartSelection([exterior], "Sedan", [{ service_id: exterior.id }, { service_id: exterior.id }]), /each service only once/);
  assert.throws(() => bookingCartSelection([exterior, correction], "Sedan", [
    { service_id: exterior.id, addons: ["trim-restoration"] }, { service_id: correction.id, addons: ["trim-restoration"] },
  ]), /only once/);
  assert.throws(() => bookingCartSelection([{ ...exterior, active: false }], "Sedan", [{ service_id: exterior.id }]), /no longer available/);
  const headlight = { ...correction, slug: "headlight-restoration" };
  assert.throws(() => bookingCartSelection([exterior, headlight], "Sedan", [
    { service_id: exterior.id, addons: ["headlight-restoration"] }, { service_id: headlight.id },
  ]), /already selected as a service/);
  assert.throws(() => bookingCartSelection([exterior], "Sedan", [{ service_id: exterior.id, service_package: "invalid" }]), /valid service package/);
});


test("approved upgrades show pair pricing, six-month sealant and explicit quotes", () => {
  const full = bookingAddOns("full-detail");
  assert.equal(full.find((item) => item.id === "ceramic-sealant")?.priceCents, 15000);
  assert.match(full.find((item) => item.id === "ceramic-sealant")!.description, /up to 6 months/);
  assert.equal(full.find((item) => item.id === "engine-bay")?.priceCents, 6000);
  assert.equal(full.find((item) => item.id === "headlight-restoration")?.priceCents, 15000);
  assert.match(full.find((item) => item.id === "headlight-restoration")!.description, /both headlights/i);
  assert.equal(full.find((item) => item.id === "headlight-restoration-single")?.priceCents, 7500);
  for (const id of ["ozone", "tar-removal", "iron-removal"]) {
    assert.equal(full.find((item) => item.id === id)?.priceCents, null);
    const selected = bookingCartSelection([service("full-detail")], "Sedan", [{ service_id: service("full-detail").id, addons: [id, "engine-bay"] }]);
    assert.equal(selected.totalCents, null);
    assert.equal(selected.requiresQuote, true);
    assert.equal(selected.knownCents, 31000);
  }
  for (const slug of ["full-detail", "exterior-detail", "interior-detail", "ceramic-coating", "paint-correction"]) {
    assert.ok(bookingAddOns(slug).every((item) => !["decontamination", "scratch-removal"].includes(item.id)));
  }
  assert.throws(() => bookingSelection(service("full-detail"), "Sedan", "", ["decontamination"]), /valid upgrades/);
  assert.throws(() => bookingSelection(service("exterior-detail"), "Sedan", "", ["scratch-removal"]), /valid upgrades/);
});

test("deposits are charged on the priced part of a booking", () => {
  const exterior = service("exterior-detail");
  const ceramic = { ...service("ceramic-coating", 55000), id: "00000000-0000-4000-8000-000000000002" };
  const correction = { ...service("paint-correction", 52500), id: "00000000-0000-4000-8000-000000000003" };
  const withQuoteUpgrade = bookingCartSelection([exterior], "Sedan", [{ service_id: exterior.id, addons: ["tar-removal", "trim-restoration"] }]);
  assert.equal(withQuoteUpgrade.requiresQuote, true);
  assert.equal(depositBaseCents(withQuoteUpgrade.items), 25000 + 4500);
  assert.equal(selfServiceDepositCents(withQuoteUpgrade, 25, true), 7375);
  assert.equal(selfServiceDepositCents(withQuoteUpgrade, 25, false), 0, "no partial deposits without the in-page card form");
  const ceramicOnly = bookingCartSelection([ceramic], "Sedan", [{ service_id: ceramic.id }]);
  assert.equal(selfServiceDepositCents(ceramicOnly, 25, true), 13750, "a priced coating takes the 25% deposit");
  const consultation = { ...service("3-step-paint-correction", 0), pricing_mode: "quote" as const, id: "00000000-0000-4000-8000-000000000004" };
  const mixed = bookingCartSelection([exterior, consultation], "Sedan", [{ service_id: exterior.id }, { service_id: consultation.id }]);
  assert.equal(selfServiceDepositCents(mixed, 25, true), 6250, "deposit only on the priced service");
  const consultationOnly = bookingCartSelection([consultation], "Sedan", [{ service_id: consultation.id }]);
  assert.equal(selfServiceDepositCents(consultationOnly, 25, true), 0);
  const levelThree = bookingCartSelection([correction], "Sedan", [{ service_id: correction.id, service_package: "correction-level-3", addons: ["trim-restoration"] }]);
  assert.equal(selfServiceDepositCents(levelThree, 25, true), 0, "a by-quote package carries no deposit");
  const priced = bookingCartSelection([exterior], "Sedan", [{ service_id: exterior.id }]);
  assert.equal(selfServiceDepositCents(priced, 25, false), 6250);
});

test("headlight restoration is $75 per headlight and one option can be chosen per booking", () => {
  const exterior = service("exterior-detail");
  assert.equal(bookingSelection(exterior, "Sedan", "", ["headlight-restoration-single"]).addOnCents, 7500);
  assert.equal(bookingSelection(exterior, "Sedan", "", ["headlight-restoration"]).addOnCents, 15000);
  assert.throws(() => bookingSelection(exterior, "Sedan", "", ["headlight-restoration-single", "headlight-restoration"]), /one headlight/i);
  const full = { ...service("full-detail"), id: "00000000-0000-4000-8000-000000000002" };
  assert.throws(() => bookingCartSelection([exterior, full], "Sedan", [
    { service_id: exterior.id, addons: ["headlight-restoration-single"] },
    { service_id: full.id, addons: ["headlight-restoration"] },
  ]), /only once/);
});

test("mini vans are quoted on inspection with a deposit of 25% of the $275 base", () => {
  assert.ok((vehicleTypes as readonly string[]).includes("Minivan"));
  assert.equal(MINIVAN_BASE_CENTS, 27500);
  assert.equal(vehicleSizeLabel(undefined, "Minivan"), "Mini Van");
  const exterior = service("exterior-detail");
  const cart = bookingCartSelection([exterior], "Minivan", [{ service_id: exterior.id, addons: ["engine-bay"] }]);
  assert.equal(cart.totalCents, null);
  assert.equal(cart.requiresQuote, true);
  assert.equal(depositBaseCents(cart.items), 0);
  // 25% of the $275 base, taken with the booking-page card form and regardless of the general deposit setting.
  assert.equal(cart.vehicleDepositCents, 6875);
  assert.equal(selfServiceDepositCents(cart, 0, true), 6875);
  assert.equal(selfServiceDepositCents(cart, 50, true), 6875);
  assert.equal(selfServiceDepositCents(cart, 50, false), 0);
  assert.equal(bookingCartSelection([exterior], "Sedan", [{ service_id: exterior.id }]).vehicleDepositCents, 0);
});

test("glass, wheel and interior coatings join the coating family without paint-coating upgrades", () => {
  for (const slug of ["glass-coating", "wheel-coating", "interior-coating"]) {
    assert.equal(serviceFamily(slug), "ceramic-coating");
    assert.deepEqual(bookingAddOns(slug), []);
  }
  assert.ok(bookingAddOns("5-year-ceramic-coating").some((item) => item.id === "window-polish"));
});
