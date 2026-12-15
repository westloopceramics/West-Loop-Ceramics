import test from "node:test";
import assert from "node:assert/strict";
import { bookingAddOns, bookingCartSelection, selfServiceDepositCents } from "../lib/booking-options";
import { appointmentMinutes, bookingActionLabel, consultationService, familyFromPrice, familyOptions, getFamily, inPersonConsultation, legacyConsultationSlug, serviceFamily } from "../lib/service-families";
import { getServiceContent } from "../lib/service-content";
import type { Service } from "../lib/platform/types";

let next = 1;
function service(slug: string, price: number, mode: Service["pricing_mode"] = "fixed", active = true): Service {
  return {
    id: `00000000-0000-4000-8000-${String(next++).padStart(12, "0")}`,
    name: slug, slug, category: "Essential care", description: "Studio description", includes: [],
    price_cents: price, suv_extra_cents: 0, truck_extra_cents: 0, pricing_mode: mode,
    duration_minutes: 120, active, sort_order: 0, image_url: "",
  } as Service;
}

// The live catalogue after the studio split paint correction and ceramic coating (Dec 14, 2026).
const catalogue = [
  service("exterior-detail", 25000), service("interior-detail", 25000), service("full-detail", 45000, "starting"),
  service("deep-interior-cleaning", 35000, "starting"), service("maintenance-detail", 0, "quote"), service("mini-detail", 9500),
  service("1-step-paint-correction", 52500, "starting"), service("2-step-paint-correction", 75000), service("3-step-paint-correction", 0, "quote"),
  service("2-year-ceramic-coating", 55000, "starting"), service("5-year-ceramic-coating", 125000), service("10-year-ceramic-coating", 175000),
  service("headlight-restoration", 15000, "fixed", false),
];

test("services land in their category by slug, whatever category label the admin gave them", () => {
  assert.equal(serviceFamily("10-year-ceramic-coating"), "ceramic-coating");
  assert.equal(serviceFamily("ceramic-coating"), "ceramic-coating");
  assert.equal(serviceFamily("2-step-paint-correction"), "paint-correction");
  assert.equal(serviceFamily("mini-detail"), "detailing");
  assert.equal(serviceFamily("deep-interior-cleaning"), "detailing");
  assert.equal(serviceFamily("headlight-restoration"), null);
  assert.equal(getFamily("paint-correction")?.name, "Paint Correction");
  assert.equal(getFamily("1-step-paint-correction"), undefined);
});

test("each category lists its active options cheapest first, consultation last", () => {
  assert.deepEqual(familyOptions(catalogue, "detailing").map((s) => s.slug),
    ["mini-detail", "interior-detail", "exterior-detail", "deep-interior-cleaning", "full-detail", "maintenance-detail"]);
  assert.deepEqual(familyOptions(catalogue, "paint-correction").map((s) => s.slug),
    ["1-step-paint-correction", "2-step-paint-correction", "3-step-paint-correction"]);
  assert.deepEqual(familyOptions(catalogue, "ceramic-coating").map((s) => s.slug),
    ["2-year-ceramic-coating", "5-year-ceramic-coating", "10-year-ceramic-coating"]);
  const hidden = catalogue.map((s) => s.slug === "5-year-ceramic-coating" ? { ...s, active: false } : s);
  assert.deepEqual(familyOptions(hidden, "ceramic-coating").map((s) => s.slug), ["2-year-ceramic-coating", "10-year-ceramic-coating"]);
});

test("homepage From prices come from each category's lowest priced option", () => {
  assert.equal(familyFromPrice(familyOptions(catalogue, "detailing")), "From $95");
  assert.equal(familyFromPrice(familyOptions(catalogue, "paint-correction")), "From $525");
  assert.equal(familyFromPrice(familyOptions(catalogue, "ceramic-coating")), "From $550");
  assert.equal(familyFromPrice([service("x", 0, "quote")]), "By consultation");
});

test("coatings and 1-/2-step correction take the 25% deposit; 3-step is an in-person consultation with no card", () => {
  const cart = (slug: string) => {
    const option = catalogue.find((s) => s.slug === slug)!;
    return { option, selection: bookingCartSelection([option], "Sedan", [{ service_id: option.id, addons: [] }]) };
  };
  for (const [slug, deposit] of [["2-year-ceramic-coating", 13750], ["5-year-ceramic-coating", 31250], ["10-year-ceramic-coating", 43750], ["1-step-paint-correction", 13125], ["2-step-paint-correction", 18750]] as const) {
    const { option, selection } = cart(slug);
    assert.equal(consultationService(option), false, slug);
    assert.equal(inPersonConsultation(option), false, slug);
    assert.equal(selfServiceDepositCents(selection, 25, true), deposit, slug);
    assert.equal(selection.durationMinutes, option.duration_minutes, slug);
    assert.equal(bookingActionLabel(option), "Book", slug);
  }
  const { option: threeStep, selection } = cart("3-step-paint-correction");
  assert.equal(inPersonConsultation(threeStep), true);
  assert.equal(selection.requiresQuote, true);
  assert.equal(selfServiceDepositCents(selection, 25, true), 0);
  assert.equal(selection.durationMinutes, 30, "reserves a consultation visit, not the 12-hour job");
  assert.equal(appointmentMinutes(threeStep), 30);
  assert.equal(bookingActionLabel(threeStep), "Book an in-person consultation");
  // Maintenance Detail is quote-only but is booked as the service itself.
  const maintenance = catalogue.find((s) => s.slug === "maintenance-detail")!;
  assert.equal(inPersonConsultation(maintenance), false);
  assert.equal(appointmentMinutes(maintenance), 120);
  assert.equal(bookingActionLabel(maintenance), "Request a quote");
  // A 3-step booked alongside a priced service still takes the deposit on the priced part.
  const mini = catalogue.find((s) => s.slug === "mini-detail")!;
  const both = bookingCartSelection([threeStep, mini], "Sedan", [{ service_id: threeStep.id, addons: [] }, { service_id: mini.id, addons: [] }]);
  assert.equal(selfServiceDepositCents(both, 25, true), 2375);
  assert.equal(both.durationMinutes, 30 + 120);
});

test("bookings made under the old ceramic-coating slug are still treated as consultations", () => {
  assert.equal(legacyConsultationSlug("ceramic-coating"), true);
  assert.equal(legacyConsultationSlug("2-year-ceramic-coating"), false);
});

test("new options inherit their category's add-ons and page content", () => {
  assert.deepEqual(bookingAddOns("2-step-paint-correction").map((a) => a.id), bookingAddOns("paint-correction").map((a) => a.id));
  assert.deepEqual(bookingAddOns("5-year-ceramic-coating").map((a) => a.id), bookingAddOns("ceramic-coating").map((a) => a.id));
  assert.deepEqual(bookingAddOns("headlight-restoration").map((a) => a.id), ["ceramic-sealant"]);
  const content = getServiceContent({ ...catalogue.find((s) => s.slug === "5-year-ceramic-coating")!, name: "5-Year Ceramic Coating" });
  assert.equal(content.headline, "Ceramic coating.\nA better care routine.");
  assert.equal(content.introduction, "Studio description");
  assert.match(content.eyebrow, /CERAMIC COATING/);
  assert.equal(content.guide, undefined);
});
