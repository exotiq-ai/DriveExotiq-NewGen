import { pageMetadata } from "@/lib/site-metadata";
import "@/app/styles/pages.css";
import type { Metadata } from "next";
import Image from "next/image";
import EditorialImage from "@/components/EditorialImage";
import Link from "next/link";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";

export const metadata: Metadata = pageMetadata({
  title: "Sunrise drives and Cars & Coffee invitations",
  description:
    "Small, invite-only sunrise drives and good company over coffee. Request your Drive Exotiq invite. The next date and route are being planned.",
  alternates: { canonical: "/drives" },
}, "/media/s8-alpine-drive.webp");
const FAQ = [
  {
    q: "Who are the drives for?",
    a: "Anyone who enjoys driving can request an invite. Tell us where you live and what you drive.",
  },
  {
    q: "When is the next drive?",
    a: "We aim for sunrise on the last Sunday of the month. Your invitation will confirm the date and route.",
  },
  {
    q: "What kind of car do I need?",
    a: "There’s no required make or model. Let us know what you plan to bring.",
  },
  {
    q: "Is there a membership fee?",
    a: "No. There’s no membership fee.",
  },
  {
    q: "Where do we meet?",
    a: "We send the meeting point and route directly to invited drivers.",
  },
];
export default function DrivesPage() {
  return (
    <>
      <Header />
      <main id="main-content" className="ed-page ed-drives-page">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "FAQPage",
              "@id": "https://driveexotiq.com/drives#faq",
              isPartOf: { "@id": "https://driveexotiq.com/#website" },
              mainEntity: FAQ.map((item) => ({
                "@type": "Question",
                name: item.q,
                acceptedAnswer: { "@type": "Answer", text: item.a },
              })),
            }),
          }}
        />
        <section className="ed-drives-hero">
          <div className="ed-wrap ed-drives-type">
            <h1 className="ed-title">
              The last Sunday.
              <br />
              <em>The first light.</em>
            </h1>
          </div>
          <div className="ed-wrap ed-invitation">
            <div className="ed-invitation-main">
              <div>
                <h2>A good road. A small group.</h2>
                <p className="ed-caption">
                  Meet at sunrise. We’ll stop for coffee after the drive.
                </p>
              </div>
              <div className="ed-invitation-action">
                <Link className="ed-button" href="/apply?interest=drives">
                  Request your invite <span aria-hidden="true">↗</span>
                </Link>
                <p className="ed-invitation-status">
                  We’re planning the next route.
                </p>
              </div>
            </div>
          </div>
          <div className="ed-photo ed-drives-image">
            <EditorialImage
              src="/media/s8-alpine-drive.webp"
              alt="An Audi S8 driving an open alpine road"
              fill
              priority
              sizes="100vw"
            />
            <span className="ed-image-label">From the road / Colorado</span>
          </div>
        </section>
        <section className="ed-section">
          <div className="ed-wrap">
            <div className="ed-split">
              <h2 className="ed-heading">
                Why <em>sunrise?</em>
              </h2>
              <div className="ed-stack">
                <p className="ed-lead">
                  The roads are quiet, and you’re back in time for the rest of your Sunday.
                </p>
                <p className="ed-body">
                  We keep the group small so we can park together and get to know the other drivers over coffee.
                </p>
              </div>
            </div>
          </div>
        </section>
        <section className="ed-paper ed-section">
          <div className="ed-wrap">
            <h2 className="ed-heading">
              Joining <em>a drive.</em>
            </h2>
            <ol className="ed-three">
              {[
                [
                  "Introduce yourself.",
                  "Send your name, city and the car you’ll bring.",
                ],
                [
                  "Look out for your invite.",
                  "Your invitation includes the date, meeting point and route.",
                ],
                [
                  "Meet the group.",
                  "We leave at sunrise and finish at a coffee stop.",
                ],
              ].map(([title, body], i) => (
                <li className="ed-step" key={title}>
                  <span>0{i + 1}</span>
                  <h3>{title}</h3>
                  <p className="ed-body">{body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>
        <section className="ed-section">
          <div className="ed-wrap ed-split">
            <figure>
              <div className="ed-photo ed-tall-photo">
                <Image
                  src="/media/ferrari-r8-lakeside.webp"
                  alt="Ferrari 458 and Audi R8 beside a mountain lake in Telluride"
                  fill
                  sizes="(max-width: 680px) 100vw, 50vw"
                />
              </div>
              <figcaption className="ed-caption">
                Ferrari 458 and Audi R8 · Telluride, Colorado
              </figcaption>
            </figure>
            <div className="ed-stack">
              <h2 className="ed-heading">
                From <em>Telluride.</em>
              </h2>
              <p className="ed-body">
                A Ferrari 458 and an Audi R8, parked by the lake. Read about the cars and routes behind our drives.
              </p>
              <Link href="/blog" className="ed-link">
                Read the stories <span aria-hidden="true">↗</span>
              </Link>
            </div>
          </div>
        </section>
        <section className="ed-paper ed-section">
          <div className="ed-wrap ed-split">
            <div>
              <h2 className="ed-heading">
                Before <em>you go.</em>
              </h2>
            </div>
            <div className="ed-faq">
              {FAQ.map((item) => (
                <details key={item.q}>
                  <summary>{item.q}</summary>
                  <p className="ed-body">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
        <section className="ed-close">
          <div className="ed-wrap">
            <h2 className="ed-heading">
              Join <em>the next drive.</em>
            </h2>
            <Link className="ed-button" href="/apply?interest=drives">
              Request your invite <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
