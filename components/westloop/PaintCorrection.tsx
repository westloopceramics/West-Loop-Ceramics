"use client";

import Link from "next/link";
import Image from "next/image";
import { serviceDuration, servicePrice } from "@/lib/service-content";
import { bookingActionLabel, familyFromPrice, inPersonConsultation } from "@/lib/service-families";
import type { Service } from "@/lib/platform/types";
import styles from "./PaintCorrection.module.css";
import serviceStyles from "./ServiceDetails.module.css";

const benefits = [
  { title: "Less visible swirling", text: "Refine the fine wash marks that catch the light, even when your car is clean." },
  { title: "Clearer reflections", text: "Reduce surface haze for a crisper, more defined reflection across the panels." },
  { title: "Deeper gloss", text: "Bring out the richness of the paint and the lines that made you love the car." },
];

const stages = [
  { title: "Assess the finish", subtitle: "Understand the paint. Agree the plan.", text: "We review visible marks, previous polishing or repairs, and the areas you care about most. We discuss what can improve, what should remain, and the scope of work before starting." },
  { title: "Prepare the surface", subtitle: "A clean foundation for careful polishing.", text: "Washing and decontamination remove dirt and bonded contamination as required. This lets us assess the surface clearly and prepare it for machine polishing." },
  { title: "Refine the paint", subtitle: "The right approach, panel by panel.", text: "We select the polishing approach around the paint and agreed scope, inspecting the finish as the work progresses. The aim is a worthwhile improvement while respecting the limits of the surface." },
  { title: "Review & plan the care", subtitle: "Know your finish. Know what comes next.", text: "We review the finish, discuss any remaining marks, and explain the care it needs next. Any additional protection is agreed for your vehicle, so you know how to look after the result." },
];

/** The paint correction category page: every correction option set in the admin, cheapest first. */
export function PaintCorrection({ options, questions }: { options: Service[]; questions: { question: string; answer: string }[] }) {
  const booking = "#your-correction";
  const durations = options.map((option) => option.duration_minutes).filter((minutes) => minutes > 0);
  const timing = !durations.length ? "Confirmed on booking"
    : Math.min(...durations) === Math.max(...durations) ? serviceDuration(durations[0])
    : `${serviceDuration(Math.min(...durations))} – ${serviceDuration(Math.max(...durations))}`;


  return <div className={`${serviceStyles.page} ${styles.page}`}>
    <section className={styles.hero} aria-labelledby="paint-title">
      <div className={styles.heroFilm}><Image src="/brand/photos/paint-beading.webp" alt="Water beading on black paint beside a microfiber towel" fill sizes="100vw" priority style={{ objectFit: "cover" }} /></div>
      <div className={styles.heroShade} aria-hidden="true" />
      <div className={styles.heroHeading}>
        <p className={styles.heroEyebrow}>WEST LOOP CERAMICS / CHICAGO</p>
        <h1 id="paint-title">Paint correction.</h1>
      </div>
      <div className={styles.heroBottom}>
        <div className={styles.heroCopy}>
          <p className={styles.heroLead}>Bring back the finish<br /><em>you fell for.</em></p>
          <p className={styles.heroDescription}>Still swirled or hazy after a wash?<br />Precision polishing brings back clarity and gloss.</p>
          <div className={styles.heroActions}><a className="button light" href={booking}>Choose your correction</a><a className="button outline on-dark" href="#the-craft">Discover the difference</a></div>
        </div>
        <div className={styles.heroControls}><span>YOUR FINISH, REFINED</span></div>
      </div>
    </section>
    <div className={serviceStyles.appointmentStrip}>
      <div><span>YOUR INVESTMENT</span><strong>{familyFromPrice(options)}</strong></div><div><span>APPOINTMENT ESTIMATE</span><strong>{timing}</strong></div><p>Scope confirmed for your vehicle.<br />Additional work discussed before we begin.</p>
    </div>

    <nav className={styles.sectionNav} aria-label="Paint correction guide"><span>YOUR GUIDE TO A BETTER FINISH</span><a href="#the-craft">The difference</a><a href="#your-correction">Options & pricing</a><a href="#your-visit">The process</a><a href="#paint-questions">Questions</a></nav>

    <section className={styles.craft} id="the-craft" aria-labelledby="craft-title">
      <div className={styles.craftHeading}><p className={styles.eyebrow}>01 / THE DIFFERENCE</p><h2 id="craft-title">Clean is the starting point.<br /><span>Clarity is the next step.</span></h2></div>
      <div className={styles.craftGrid}>
        <figure className={styles.processShowcase}>
          <div className={styles.processFilm}><Image src="/brand/photos/hand-wash.webp" alt="Careful hand washing of a black vehicle" fill sizes="(max-width: 760px) 100vw, 55vw" style={{ objectFit: "cover" }} /></div>
          <figcaption className={styles.processCaption}><span className={styles.processLabel}>CARE STARTS WITH A CLEAN SURFACE</span></figcaption>
        </figure>
        <div className={styles.craftCopy}><h3>More than a wash.{" "}<br />A refinement of the paint.</h3><p>A wash removes dirt. Paint correction addresses suitable imperfections in the clear coat through carefully selected machine polishing. Light reflects more clearly, revealing depth that washing alone can’t restore.</p></div>
        <div className={styles.concerns}>{benefits.map((benefit, index) => <article key={benefit.title}><small>0{index + 1}</small><div><h4>{benefit.title}</h4><p>{benefit.text}</p></div></article>)}</div>
      </div>
      <div className={styles.suitability}><p className={styles.eyebrow}>IS IT RIGHT FOR YOUR CAR?</p><p>A daily driver with wash marks. A used car ready for a refresh. Paint you want to refine before ceramic coating.</p><p>Deep damage may need repair. Matte finishes, wraps, and paint protection film need a different care approach—tell us about them before booking.</p></div>
    </section>

    <section className={styles.service} id="your-correction" aria-labelledby="service-title">
      <div className={styles.serviceIntro}>
        <p className={styles.eyebrow}>02 / OPTIONS & PRICING</p>
        <h2 id="service-title">Your paint.<br /><span>The right correction.</span></h2>
        <p>Choose the level that best matches what you see. We inspect the paint before work and confirm the safe, realistic scope.</p>
        <div className={styles.approaches}>
          {options.map((option) => (
            <article key={option.id}>
              <span>{option.name.toUpperCase()}</span>
              <h3>{option.pricing_mode === "quote" ? "Custom assessment" : servicePrice(option)}</h3>
              <p>{option.description}</p>
              <p><Link href={`/services/${option.slug}`}>See what’s included</Link></p>
              <Link href={`/booking?service=${encodeURIComponent(option.id)}`}>{bookingActionLabel(option, `Book ${option.name.toLowerCase()}`)}</Link>
            </article>
          ))}
        </div>
        <p className={styles.approachNote}>Results depend on the paint. Paint thickness, previous repairs, and defect depth determine the safe result.</p>
      </div>
      <aside className={styles.bookingCard} aria-label="Help choosing a paint correction"><span className={styles.cardTag}>PAINT CORRECTION</span><div className={styles.price}>{familyFromPrice(options)}</div><p className={styles.duration}>Estimated appointment <strong>{timing}</strong></p><ul>{options.map((option) => <li key={option.id}>{option.name}: {inPersonConsultation(option) ? "in-person consultation" : option.pricing_mode === "quote" ? "by consultation" : servicePrice(option)}</li>)}</ul><Link href="/contact" className="button">Not sure? Ask us</Link><p className={styles.cardNote}>Sedan pricing shown. Vehicle size and paint condition guide your final quote. Scope agreed before work begins.</p></aside>
    </section>

    <section className={styles.journey} id="your-visit" aria-labelledby="journey-title">
      <div className={styles.journeyIntro}><p className={styles.eyebrow}>03 / THE PROCESS</p><h2 id="journey-title">Care in every step.<br /><span>Clarity at every stage.</span></h2><p>From the first inspection to the final reflection, here’s what your car’s visit involves.</p></div>
      <div className={styles.stages}>{stages.map((stage, index) => <details key={stage.title} open={index === 0}><summary><span className={styles.stageNumber}>0{index + 1}</span><span><strong>{stage.title}</strong><small>{stage.subtitle}</small></span><i aria-hidden="true">+</i></summary><p>{stage.text}</p></details>)}</div>
      <aside className={styles.aftercare}><span className={styles.aftercareMark} aria-hidden="true">+</span><h3>Keep the clarity.</h3><p>Careful washing helps preserve the finish. Use clean, suitable wash materials and avoid introducing new marks. For easier ongoing maintenance, ask about ceramic coating after correction.</p><Link href="/services/ceramic-coating">Explore ceramic protection</Link><small>A separate service. Ceramic coating does not make paint scratch-proof.</small></aside>
    </section>

    <section className={styles.finish} id="paint-questions" aria-labelledby="finish-title">
      <div className={styles.faqs}><p className={styles.eyebrow}>04 / GOOD TO KNOW</p>{questions.map(item => <details key={item.question}><summary>{item.question}<span aria-hidden="true">+</span></summary><p>{item.answer}</p></details>)}</div>
      <div className={styles.finalAction}><p className={styles.eyebrow}>LET’S GET YOUR FINISH BACK.</p><h2 id="finish-title">See your paint<br /><span>differently.</span></h2><p>Choose a time and tell us about your car.<br />We’ll help you find the right correction.</p><div><a className="button" href={booking}>Choose your correction</a><Link className="button outline" href="/contact">Ask about your vehicle</Link></div></div>
    </section>
  </div>;
}
