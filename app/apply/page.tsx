import { pageMetadata } from "@/lib/site-metadata";
import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import ApplicationForm from "@/components/forms/ApplicationForm";
import { normalizeApplyInterest } from "@/lib/interest";
import { getMiamiMode } from "@/lib/miami/config";
import { miamiDestination } from "@/lib/miami/legacy";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata({
  title: "Join the driving community",
  description:
    getMiamiMode() === "off"
      ? "Find your people. Join the list for Drive Exotiq sunrise drives and the upcoming exotiq.rent marketplace."
      : "Join the Drive Exotiq community for sunrise drives, Cars & Coffee and Miami rental updates.",
  alternates: { canonical: "/apply" },
}, "/media/s8-alpine-drive.webp");

export default async function ApplyPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = (await searchParams) || {};
  const raw = typeof query.interest === "string" ? query.interest : "drives";
  const miami = getMiamiMode() !== "off";
  if (miami) {
    const intent = raw.trim().toLowerCase();
    if (intent === "rent" || intent === "access") redirect(miamiDestination(query));
    if (intent === "waitlist") redirect("/#waitlist");
  }
  const defaultInterest = normalizeApplyInterest(raw);
  if (defaultInterest === "title-wrap") {
    redirect(raw ? `/sponsor?interest=${encodeURIComponent(raw)}` : "/sponsor");
  }
  return (
    <>
      <Header />
      <main id="main-content" className="site-form-layout site-apply-page">
        <section className="site-form-story" aria-labelledby="apply-title">
          <picture>
            <source
              media="(max-width: 900px), (max-width: 1024px) and (max-height: 500px)"
              srcSet="data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%221%22%20height%3D%221%22%2F%3E"
            />
            <Image
              src="/media/s8-alpine-drive.webp"
              alt="An Audi S8 on a winding mountain road"
              fill
              loading="lazy"
              sizes="50vw"
              className="site-form-story-image"
            />
          </picture>
          <div className="site-form-story-copy">
            <span className="site-eyebrow">THE BEST PART IS WHO YOU MEET.</span>
            <p id="apply-title" className="site-apply-display">
              Find your
              <br />
              <em>people.</em>
            </p>
            <p>
              Early starts. Open roads. Conversations that last longer than the
              drive. There’s a place for you here.
            </p>
          </div>
        </section>
        <section className="site-form-panel" aria-labelledby="form-title">
          <span className="site-eyebrow">
            <span className="site-live-dot" />
            YOUR NEXT CHAPTER
          </span>
          <h1 id="form-title">Get on the list.</h1>
          <p>
            Tell us a little about yourself and the drives you’re interested in.
          </p>
          <ApplicationForm defaultInterest={defaultInterest} miami={miami} />
        </section>
      </main>
      <Footer />
    </>
  );
}
