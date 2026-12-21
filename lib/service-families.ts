import type { Service } from "./platform/types";

/**
 * Services are grouped into families by their slug, so options added or renamed
 * in the admin (e.g. "2-Step Paint Correction", "5-Year Ceramic Coating") land in
 * the right place without code changes.
 */
export type FamilyKey = "detailing" | "paint-correction" | "ceramic-coating";

export type ServiceFamily = {
  key: FamilyKey;
  name: string;
  purpose: string;
  copy: string;
  cta: string;
  image: string;
  imageAlt: string;
};

// Detailing services, in the order customers usually compare them.
const detailingOrder = ["mini-detail", "interior-detail", "exterior-detail", "deep-interior-cleaning", "full-detail", "maintenance-detail"];

export const serviceFamilies: ServiceFamily[] = [
  {
    key: "detailing",
    name: "Detailing",
    purpose: "Choose your detail",
    copy: "A hand wash, mini detail, interior detail, exterior detail or full detail, built around what your vehicle needs today.",
    cta: "Choose your detail",
    image: "/brand/photos/green-car-foam.webp",
    imageAlt: "Green sports car covered in hand wash foam",
  },
  {
    key: "paint-correction",
    name: "Paint Correction",
    purpose: "Improve the paint",
    copy: "Measured machine polishing for swirls, haze, and fine marks, from a single step to a full multi-step correction.",
    cta: "Choose your correction",
    image: "/brand/photos/paint-beading.webp",
    imageAlt: "Water beading on black paint beside a microfiber towel",
  },
  {
    key: "ceramic-coating",
    name: "Ceramic Coating",
    purpose: "Protect the finish",
    copy: "Prepared paint, richer gloss, and easier maintenance, with coverage options to match how long you plan to keep the car, plus glass, wheel, and interior coating packages.",
    cta: "Choose your coating",
    image: "/brand/photos/mercedes-foam.webp",
    imageAlt: "Black Mercedes covered in foam during coating preparation",
  },
];

export function serviceFamily(slug?: string | null): FamilyKey | null {
  if (!slug) return null;
  if (slug === "ceramic-coating" || slug.endsWith("-coating")) return "ceramic-coating";
  if (slug === "paint-correction" || slug.endsWith("-paint-correction")) return "paint-correction";
  if (detailingOrder.includes(slug) || slug.endsWith("-detail")) return "detailing";
  return null;
}

export function isCeramicCoating(slug?: string | null) {
  return serviceFamily(slug) === "ceramic-coating";
}

/** Paint coatings (e.g. "5-Year Ceramic Coating"), as opposed to glass, wheel or interior coating packages. */
export function isPaintCoating(slug?: string | null) {
  return slug === "ceramic-coating" || Boolean(slug?.endsWith("-ceramic-coating"));
}

/**
 * Quote-only services: priced after the studio sees the car, so no deposit is taken online.
 * Every priced option (detailing, 1- and 2-step correction, every coating) takes the deposit.
 */
export function consultationService(service: { pricing_mode?: string | null; slug?: string | null }) {
  return service.pricing_mode === "quote";
}

/** Bookings made before Dec 2026, when "ceramic-coating" was always a consultation. */
export function legacyConsultationSlug(slug?: string | null) {
  return slug === "ceramic-coating";
}

/**
 * Paint and coating work that can't be priced without seeing the car (e.g. 3-Step Paint Correction)
 * is booked online as a short in-person consultation; the job itself is booked at the shop.
 */
export const inPersonConsultationMinutes = 30;

export function inPersonConsultation(service: { pricing_mode?: string | null; slug?: string | null }) {
  const family = serviceFamily(service.slug);
  return service.pricing_mode === "quote" && (family === "paint-correction" || family === "ceramic-coating");
}

/** Calendar time an online booking reserves. */
export function appointmentMinutes(service: { pricing_mode?: string | null; slug?: string | null; duration_minutes: number }) {
  return inPersonConsultation(service) ? inPersonConsultationMinutes : service.duration_minutes;
}

/** Button wording for booking a service online. */
export function bookingActionLabel(service: { pricing_mode?: string | null; slug?: string | null }, fallback = "Book") {
  if (inPersonConsultation(service)) return "Book an in-person consultation";
  return consultationService(service) ? "Request a quote" : fallback;
}

export function getFamily(key?: string | null): ServiceFamily | undefined {
  return serviceFamilies.find((family) => family.key === key);
}

export function familyPath(key: FamilyKey) {
  return `/services/${key}`;
}

/** Active options in a family: lowest price first, by-consultation options last. */
export function familyOptions(services: Service[], key: FamilyKey): Service[] {
  const rank = (service: Service) => {
    const position = detailingOrder.indexOf(service.slug);
    return position < 0 ? detailingOrder.length : position;
  };
  return services
    .filter((service) => service.active !== false && serviceFamily(service.slug) === key)
    .sort((a, b) =>
      Number(a.pricing_mode === "quote") - Number(b.pricing_mode === "quote")
      || a.price_cents - b.price_cents
      || rank(a) - rank(b)
      || a.sort_order - b.sort_order);
}

/** "From $95" for the lowest listed price in a set of options, or "By consultation" if none is priced. */
export function familyFromPrice(options: Service[]): string {
  const prices = options.filter((service) => service.pricing_mode !== "quote").map((service) => service.price_cents);
  if (!prices.length) return "By consultation";
  const lowest = Math.min(...prices);
  return "From " + new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: lowest % 100 ? 2 : 0 }).format(lowest / 100);
}
