import { appointmentMinutes, consultationService, serviceFamily } from "./service-families";
import { priceFor, type Service } from "./platform/types";

export type BookingAddOn = {
  id: string;
  name: string;
  priceCents: number | null;
  description: string;
};

export type ServicePackage = {
  id: string;
  name: string;
  priceCents: number | null;
  description: string;
};

export type BookingServiceChoice = {
  service_id: string;
  service_package?: string;
  addons?: string[];
};

const addOns: Record<string, BookingAddOn> = {
  "engine-bay": { id: "engine-bay", name: "Engine Bay", priceCents: 6000, description: "A careful clean and finish for accessible engine-bay surfaces." },
  "ceramic-sealant": { id: "ceramic-sealant", name: "Ceramic Sealant", priceCents: 15000, description: "Gloss and water-repellent protection that lasts up to 6 months." },
  "tar-removal": { id: "tar-removal", name: "Tar Removal", priceCents: null, description: "Targets bonded road tar that a routine hand wash cannot safely lift." },
  "iron-removal": { id: "iron-removal", name: "Iron Removal", priceCents: null, description: "Targeted treatment for embedded iron particles. Priced after checking the paint condition." },
  "trim-restoration": { id: "trim-restoration", name: "Trim Restoration", priceCents: 4500, description: "Revives faded exterior trim for a darker, more even appearance." },
  "overspray-removal": { id: "overspray-removal", name: "Overspray Removal", priceCents: 17500, description: "Condition-based removal of suitable bonded paint mist and contamination." },
  "interior-trim-polish": { id: "interior-trim-polish", name: "Interior Trim Polish", priceCents: 8000, description: "Refines suitable gloss trim to reduce light haze and improve clarity." },
  "headlight-restoration-single": { id: "headlight-restoration-single", name: "Headlight Restoration · One headlight", priceCents: 7500, description: "Restore clarity and add protection to one headlight. $75 per headlight." },
  "headlight-restoration": { id: "headlight-restoration", name: "Headlight Restoration · Both headlights", priceCents: 15000, description: "Restore clarity and add protection to both headlights. $75 per headlight." },
  "window-polish": { id: "window-polish", name: "Window Polish", priceCents: 22500, description: "Deep glass refinement for suitable mineral deposits and bonded contamination." },
  "chrome-polish": { id: "chrome-polish", name: "Chrome Polish", priceCents: 12500, description: "Restores clarity and shine to suitable exterior chrome surfaces." },
  "exhaust-tip-polish": { id: "exhaust-tip-polish", name: "Exhaust Tip Polish", priceCents: 2500, description: "Cleans and refines accessible exhaust tips for a crisp finishing detail." },
  "hair-removal": { id: "hair-removal", name: "Hair Removal", priceCents: 7500, description: "Additional time and tools for embedded pet hair throughout the cabin." },
  "heavy-soil": { id: "heavy-soil", name: "Heavy Soil / Stains", priceCents: 7500, description: "Extra treatment for heavily soiled areas and suitable stubborn stains." },
  "bio-clean": { id: "bio-clean", name: "Bio Clean", priceCents: 15000, description: "A deeper condition-based interior cleaning for biological contamination." },
  ozone: { id: "ozone", name: "Ozone Odor Treatment", priceCents: null, description: "An odor-treatment cycle after the source has been cleaned and removed." },
  "car-seat": { id: "car-seat", name: "Car Seat", priceCents: 1000, description: "Surface cleaning for one removable child car seat, when appropriate." },
};

const headlights = ["headlight-restoration-single", "headlight-restoration"];

const serviceAddOns: Record<string, string[]> = {
  "mini-detail": [...headlights],
  "interior-detail": ["hair-removal", "heavy-soil", "bio-clean", "ozone", "car-seat", "interior-trim-polish"],
  "deep-interior-cleaning": ["bio-clean", "ozone", "car-seat", "interior-trim-polish"],
  "exterior-detail": ["ceramic-sealant", "tar-removal", "iron-removal", "trim-restoration", "engine-bay", ...headlights, "exhaust-tip-polish"],
  "full-detail": ["ceramic-sealant", "engine-bay", ...headlights, "hair-removal", "heavy-soil", "ozone", "tar-removal", "iron-removal"],
  "ceramic-coating": ["trim-restoration", "window-polish", "chrome-polish", "exhaust-tip-polish", ...headlights],
  "paint-correction": ["ceramic-sealant", "trim-restoration", ...headlights, "window-polish", "chrome-polish", "exhaust-tip-polish"],
  "headlight-restoration": ["ceramic-sealant"],
  // Glass, wheel and interior coatings are their own packages, without the paint-coating upgrades.
  "glass-coating": [],
  "wheel-coating": [],
  "interior-coating": [],
};

/** Upgrades that are versions of one another (e.g. one or both headlights): only one can be chosen. */
export function addOnGroup(id: string): string {
  return headlights.includes(id) ? "headlight-restoration" : id;
}

/** Vehicle sizes offered at booking. Mini vans are quoted on request, from a base price. */
export const vehicleTypes = ["Sedan", "SUV", "Truck", "Minivan"] as const;
export const MINIVAN_BASE_CENTS = 27500;
/** Owner-set deposit for a mini van: 25% of the base price, whatever the general deposit setting. */
export const MINIVAN_DEPOSIT_CENTS = Math.round(MINIVAN_BASE_CENTS * 0.25);
export const MINIVAN_PRICE_NOTE = "Base price $275, exact quote upon inspection";
export function quotedVehicle(vehicleType: string) {
  return vehicleType === "Minivan";
}

const packages: Record<string, ServicePackage[]> = {
  "ceramic-coating": [
    { id: "ceramic-2-year", name: "2 Year", priceCents: 55000, description: "Our entry protection package, starting at $550 after paint assessment." },
    { id: "ceramic-5-year", name: "5 Year", priceCents: 125000, description: "Longer-term protection, starting at $1,250 after paint assessment." },
    { id: "ceramic-10-year", name: "10 Year", priceCents: 175000, description: "Our longest-term package, starting at $1,750 after paint assessment." },
  ],
  "paint-correction": [
    { id: "correction-level-1", name: "Level 1 · 60% Correction", priceCents: 52500, description: "A focused refinement for lighter swirls, haze, and improved gloss." },
    { id: "correction-level-2", name: "Level 2 · 75% Correction", priceCents: 75000, description: "A more involved correction for stronger defect reduction and clarity." },
    { id: "correction-level-3", name: "Level 3 · By Quote", priceCents: null, description: "A custom plan for demanding paintwork after an in-person assessment." },
  ],
};

export function bookingAddOns(slug?: string): BookingAddOn[] {
  // Options added in the admin (e.g. "2-Step Paint Correction") share their family's add-ons.
  const family = serviceFamily(slug);
  return (slug ? serviceAddOns[slug] || (family ? serviceAddOns[family] : undefined) || [] : []).map((id) => addOns[id]).filter(Boolean);
}

export function servicePackages(slug?: string): ServicePackage[] {
  return slug ? packages[slug] || [] : [];
}

export function defaultServicePackage(slug?: string): string {
  return servicePackages(slug)[0]?.id || "";
}

export function bookingSelection(
  service: Service,
  vehicleType: string,
  packageId = "",
  addOnIds: string[] = [],
) {
  const availablePackages = servicePackages(service.slug);
  const selectedPackage = availablePackages.length
    ? availablePackages.find((item) => item.id === (packageId || availablePackages[0].id))
    : undefined;
  if (availablePackages.length && !selectedPackage) throw new Error("Choose a valid service package.");
  if (!availablePackages.length && packageId) throw new Error("Choose a valid service package.");

  const availableAddOns = bookingAddOns(service.slug);
  const uniqueIds = [...new Set(addOnIds)];
  const selectedAddOns = uniqueIds.map((id) => availableAddOns.find((item) => item.id === id));
  if (selectedAddOns.some((item) => !item)) throw new Error("Choose valid upgrades for this service.");
  if (new Set(uniqueIds.map(addOnGroup)).size !== uniqueIds.length) throw new Error("Choose one headlight restoration option.");

  // Mini vans are quoted on request, so the service itself has no online price.
  const baseCents = quotedVehicle(vehicleType) ? null : selectedPackage ? selectedPackage.priceCents : priceFor(service, vehicleType);
  const addOnCents = selectedAddOns.reduce((sum, item) => sum + (item?.priceCents || 0), 0);
  return {
    selectedPackage,
    selectedAddOns: selectedAddOns as BookingAddOn[],
    baseCents,
    addOnCents,
    knownCents: (baseCents ?? 0) + addOnCents,
    totalCents: baseCents === null || selectedAddOns.some((item) => item?.priceCents === null) ? null : baseCents + addOnCents,
  };
}

/** Price every selected service from the catalogue; never trust a client total. */
export function bookingCartSelection(
  services: Service[],
  vehicleType: string,
  choices: BookingServiceChoice[],
) {
  if (!choices.length || choices.length > 12)
    throw new Error("Choose between one and twelve services.");
  if (new Set(choices.map((choice) => choice.service_id)).size !== choices.length)
    throw new Error("Choose each service only once.");
  const selectedServices = choices.map((choice) => {
    const service = services.find((item) => item.id === choice.service_id && item.active);
    if (!service) throw new Error("One of your selected services is no longer available.");
    return service;
  });
  const upgradeIds = new Set<string>();
  const items = choices.map((choice, index) => {
    const service = selectedServices[index];
    const selection = bookingSelection(service, vehicleType, choice.service_package, choice.addons);
    for (const addOn of selection.selectedAddOns) {
      const group = addOnGroup(addOn.id);
      if (upgradeIds.has(group))
        throw new Error(`${addOn.name} is already included as an upgrade. Choose it only once.`);
      if (selectedServices.some((item) => item.slug === group))
        throw new Error(`${addOn.name} is already selected as a service. Remove the duplicate upgrade.`);
      upgradeIds.add(group);
    }
    return { service, ...selection };
  });
  return {
    items,
    totalCents: items.some((item) => item.totalCents === null)
      ? null
      : items.reduce((sum, item) => sum + item.totalCents!, 0),
    knownCents: items.reduce((sum, item) => sum + item.knownCents, 0),
    durationMinutes: items.reduce((sum, item) => sum + appointmentMinutes(item.service), 0),
    requiresQuote: items.some((item) => item.totalCents === null || consultationService(item.service)),
    vehicleDepositCents: quotedVehicle(vehicleType) ? MINIVAN_DEPOSIT_CENTS : 0,
  };
}

/**
 * The part of a booking a deposit is charged on: priced services and their priced upgrades.
 * Consultation-only services (quote pricing, ceramic coating) and by-quote packages count as $0.
 * A by-quote upgrade counts as $0, while the priced service it belongs to still counts.
 */
export function depositBaseCents(items: Array<{ service: Service; baseCents: number | null; knownCents: number }>) {
  return items.reduce(
    (sum, item) =>
      consultationService(item.service) || item.baseCents === null
        ? sum
        : sum + item.knownCents,
    0,
  );
}

/**
 * Deposit for a self-service booking. A booking with by-quote items only carries a deposit
 * (on its priced part) when the card is taken on the booking page.
 */
export function selfServiceDepositCents(
  selection: { items: Array<{ service: Service; baseCents: number | null; knownCents: number }>; requiresQuote: boolean; vehicleDepositCents?: number },
  percent: number,
  payFirst: boolean,
) {
  // A mini van carries its own fixed deposit, taken with the card form on the booking page like other quoted bookings.
  if (selection.vehicleDepositCents) return payFirst ? selection.vehicleDepositCents : 0;
  if (percent <= 0 || (selection.requiresQuote && !payFirst)) return 0;
  return Math.round((depositBaseCents(selection.items) * percent) / 100);
}

export function vehicleSizeLabel(slug: string | undefined, value: string): string {
  if (!value) return "Choose a size";
  if (value === "Minivan") return "Mini Van";
  return value === "SUV" ? "Mid Size" : value === "Truck" ? "Full Size" : "Sedan";
}
