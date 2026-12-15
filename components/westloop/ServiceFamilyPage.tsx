import Image from "next/image";
import Link from "next/link";
import type { Service } from "@/lib/platform/types";
import { CeramicFilm } from "./CeramicFilm";
import { ServiceCards } from "./ServiceCards";
import { careStages, serviceContent, serviceDuration } from "@/lib/service-content";
import { familyFromPrice, familyPath, inPersonConsultation, serviceFamily, type ServiceFamily } from "@/lib/service-families";
import styles from "./ServiceDetails.module.css";

type Question = { question: string; answer: string };
type FamilyCopy = {
  eyebrow: string;
  headline: string;
  introduction: string;
  overview: string;
  image: string;
  imageAlt: string;
  process: { title: string; body: string }[];
  faqs: Question[];
};

const detailingCopy: FamilyCopy = {
  eyebrow: "CAR DETAILING IN CHICAGO",
  headline: "From a hand wash\nto a full detail.",
  introduction: "Every detail starts with a careful hand wash. Choose a Mini Detail to stay fresh between visits, an Interior Detail for the cabin you touch every day, an Exterior Detail for the paint, glass, and wheels, or a Full Detail to bring everything together in one visit.",
  overview: "Each detail is built around the part of the car that needs attention. Compare what each option includes, then choose the one that fits your vehicle today. If you are unsure, tell us what bothers you most and we will guide you.",
  image: "/brand/photos/hand-wash.webp",
  imageAlt: "Detailer hand washing a black car with a sponge",
  process: [
    { title: "Choose your detail", body: "Pick the option that matches what your car needs, from a quick refresh to a full interior and exterior reset." },
    { title: "Reserve your time", body: "Select your vehicle size and an appointment time. Your price and any deposit are shown before you confirm." },
    { title: "Drop off and collect", body: "We complete the agreed work and walk you through the result when you collect your car." },
  ],
  faqs: [
    { question: "Which detail should I choose?", answer: "Choose a Mini Detail for a hand wash with a quick interior and exterior refresh between full details, Interior Detail for the cabin, Exterior Detail for the body, wheels, and glass, or Full Detail when both need care in one visit. Extensive Interior Detail is the better fit for embedded dirt, pet hair or heavier condition work, and a Maintenance Detail keeps a freshly detailed car on a regular care routine." },
    { question: "Will detailing remove scratches?", answer: "Detailing removes contamination and restores a clean finish, but it does not erase scratches. Paint correction uses measured machine polishing to reduce suitable swirls, haze, and fine marks." },
  ],
};

function familyCopy(family: ServiceFamily): FamilyCopy {
  if (family.key === "detailing") return detailingCopy;
  const content = serviceContent[family.key];
  return {
    eyebrow: content.eyebrow,
    headline: content.headline,
    introduction: content.introduction,
    overview: content.overview,
    image: content.image,
    imageAlt: content.imageAlt,
    process: content.process,
    faqs: content.faqs,
  };
}

export function familyMetadataDescription(family: ServiceFamily, options: Service[]) {
  const names = options.map((service) => service.name).join(", ");
  return `${family.name} in Chicago's West Loop${names ? `: ${names}` : ""}. Compare options and prices, then book online.`;
}

/** Price and timing answers built from the live options, so they never drift from the admin. */
function optionFaqs(family: ServiceFamily, options: Service[]): Question[] {
  if (!options.length) return [];
  const priced = options.map((service) => service.pricing_mode === "quote"
    ? inPersonConsultation(service) ? `${service.name} is priced after an in-person consultation` : `${service.name} is priced by consultation`
    : `${service.name} ${service.pricing_mode === "starting" ? "starts at" : "is"} ${familyFromPrice([service]).replace("From ", "")}`);
  return [{
    question: `How much does ${family.name.toLowerCase()} cost?`,
    answer: `${priced.join("; ")}. Prices shown are for sedans; vehicle size and condition can change the total, and we confirm the scope before work begins.`,
  }];
}

export function ServiceFamilyPage({ family, options, allServices }: { family: ServiceFamily; options: Service[]; allServices: Service[] }) {
  const copy = familyCopy(family);
  const from = familyFromPrice(options);
  const durations = options.map((service) => service.duration_minutes).filter((minutes) => minutes > 0);
  const shortest = durations.length ? Math.min(...durations) : 0;
  const longest = durations.length ? Math.max(...durations) : 0;
  const timing = !durations.length ? "Confirmed on booking" : shortest === longest ? serviceDuration(shortest) : `${serviceDuration(shortest)} – ${serviceDuration(longest)}`;
  const isCoating = family.key === "ceramic-coating";
  const questions = [...optionFaqs(family, options), ...copy.faqs];

  return (
    <div className={styles.page}>
      <nav className={styles.breadcrumbs} aria-label="Breadcrumb"><Link href="/services">Services</Link><span aria-hidden="true">/</span><span aria-current="page">{family.name}</span></nav>
      <section className={styles.detailHero}>
        <div className={styles.detailHeroCopy}>
          <p className={styles.eyebrow}>{copy.eyebrow}</p><p className={styles.serviceName}>{family.name}</p>
          <h1>{copy.headline.split("\n").map((line, index) => <span key={line}>{index ? <em>{line}</em> : line}</span>)}</h1>
          <p className={styles.lead}>{copy.introduction}</p>
          <div className={styles.actions}><a className="button" href="#options">{family.cta}</a><Link className={styles.textLink} href="/contact">Ask about your vehicle</Link></div>
        </div>
        <figure className={styles.detailHeroImage}><Image src={family.image} alt={family.imageAlt} fill priority sizes="(max-width: 800px) 100vw, 45vw" /><figcaption>FINISH & FORM <span>Editorial imagery</span></figcaption></figure>
      </section>
      <div className={styles.appointmentStrip}>
        <div><span>YOUR INVESTMENT</span><strong>{from}</strong></div><div><span>APPOINTMENT ESTIMATE</span><strong>{timing}</strong></div><p>{options.length} {options.length === 1 ? "option" : "options"} below.<br />{isCoating ? "Cure and collection timing discussed before application." : "Scope confirmed for your vehicle before we begin."}</p>
      </div>

      <section className={styles.section} id="options" aria-labelledby="options-heading">
        <div className={styles.sectionHeading}><div><p className={styles.eyebrow}>{family.purpose.toUpperCase()}</p><h2 id="options-heading">Your {family.name.toLowerCase()} options.</h2></div><p>Sedan prices shown. Open an option to see everything it includes, or book it directly.</p></div>
        {options.length
          ? <ServiceCards services={options} options />
          : <p className={styles.sectionNote}>Options are being updated. <Link href="/contact">Contact us to discuss your vehicle.</Link></p>}
      </section>

      <section className={`${styles.section} ${styles.treatmentLayout}`} aria-labelledby="overview-heading">
        <div><p className={styles.eyebrow}>THE APPROACH</p><h2 id="overview-heading">Care that earns a closer look.</h2><p className={styles.bodyCopy}>{copy.overview}</p></div>
        <aside className={styles.fitPanel}><p className={styles.eyebrow}>NOT SURE WHICH?</p><h3>We’ll help you choose</h3><p>Tell us what you drive, its current condition, and what you want to improve. We’ll point you toward the right option without overselling the work.</p><Link className={styles.textLink} href="/contact">Ask about your vehicle</Link></aside>
      </section>

      <section className={styles.processSection} aria-labelledby="process-heading"><div className={styles.sectionHeading}><div><p className={styles.eyebrow}>A CONSIDERED PROCESS</p><h2 id="process-heading">Care, from start to finish.</h2></div><p>Every vehicle has a different starting point. The agreed scope guides the work.</p></div><ol className={styles.processGrid}>{copy.process.map((step, index) => <li key={step.title}><span className={styles.stepNumber}>{String(index + 1).padStart(2, "0")}</span><h3>{step.title}</h3><p>{step.body}</p></li>)}</ol></section>

      {isCoating && <>
        <section className={`${styles.section} ${styles.filmLayout}`} aria-labelledby="film-heading"><CeramicFilm /><div><p className={styles.eyebrow}>BEYOND THE REFLECTION</p><h2 id="film-heading">Preparation is part<br /><em>of the finish.</em></h2><p className={styles.bodyCopy}>The coating is one part of the process. The surface beneath it, careful application, and the first days of aftercare all deserve attention.</p><p className={styles.bodyCopy}>We discuss your paint, your priorities, and any additional correction before confirming the work. You leave with guidance for looking after the finish.</p><Link className={styles.textLink} href="/contact">Discuss your coating options</Link></div></section>
        <section className={styles.section} aria-labelledby="coating-comparison-heading"><div className={styles.sectionHeading}><div><p className={styles.eyebrow}>THE RIGHT FOUNDATION</p><h2 id="coating-comparison-heading">Clean. Refine. Protect.</h2></div><p>A coating protects the prepared finish. It does not replace the steps that come before it.</p></div><div className={styles.comparison}>{careStages.map((stage) => {
          const available = stage.slug !== family.key && allServices.some((item) => item.slug === stage.slug || serviceFamily(item.slug) === stage.slug);
          const href = stage.slug === "paint-correction" ? familyPath("paint-correction") : `/services/${stage.slug}`;
          return <article className={styles.comparisonCard} key={stage.slug}><span className={styles.stepNumber}>{stage.number}</span><h3>{stage.title}</h3><p>{stage.detail}</p><p className={styles.comparisonNote}>{stage.boundary}</p>{available && <Link className={styles.textLink} href={href}>View {stage.service.toLowerCase()}</Link>}</article>;
        })}</div></section>
      </>}

      <section className={`${styles.section} ${styles.faqSection}`} aria-labelledby="faq-heading"><div className={styles.faqLayout}><div><p className={styles.eyebrow}>GOOD QUESTIONS</p><h2 id="faq-heading">Know what<br /><em>to expect.</em></h2><p className={styles.bodyCopy}>A clear understanding of the service is part of a good result.</p></div><div className={styles.faqs}>{questions.map((faq) => <details key={faq.question}><summary>{faq.question}<span aria-hidden="true">+</span></summary><p>{faq.answer}</p></details>)}</div></div></section>

      <section className={styles.consultation}><p className={styles.eyebrow}>{family.name.toUpperCase()}</p><h2>Ready to get started?</h2><p>Choose an option and a time, and tell us about your car. We will confirm the details that matter before the work begins.</p><div className={styles.actions}><a className="button" href="#options">{family.cta}</a><Link className={styles.textLink} href="/contact">Ask a question</Link></div></section>
    </div>
  );
}

export function familyFaqs(family: ServiceFamily, options: Service[]) {
  return [...optionFaqs(family, options), ...familyCopy(family).faqs];
}
