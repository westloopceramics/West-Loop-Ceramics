import { settings } from "@/lib/platform/settings";
import { PageShell } from "@/components/westloop/PageShell";
import { pageMetadata } from "@/lib/seo";
export const dynamic = "force-dynamic";
export const metadata = pageMetadata({
  title: "Website Partner",
  description: "West Loop Ceramics' website is managed and developed by Webjectiv, a web design and development studio.",
  path: "/website-partner",
});
export default async function Page() {
  const b = await settings();
  return (
    <PageShell business={b} showBookingCTA={false}>
      <article className="legal wrap website-partner">
        <p className="eyebrow">WEBSITE PARTNER</p>
        <h1>Webjectiv.</h1>
        <p>
          Webjectiv is a web design and development studio that builds and
          maintains custom websites for founders and growing businesses.
        </p>
        <p>
          Webjectiv manages westloopceramics.com, keeps it running, and develops
          new features for the studio. If you are planning a website of your
          own, you can see their work and get in touch on their site.
        </p>
        <p className="website-partner-actions">
          <a className="button" href="https://www.webjectiv.com" target="_blank" rel="noopener noreferrer">
            Visit Webjectiv ↗
          </a>
        </p>
      </article>
    </PageShell>
  );
}
