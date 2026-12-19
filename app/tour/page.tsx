import { pageMetadata } from "@/lib/site-metadata";
import "@/app/styles/pages.css";
import type { Metadata } from "next";
import EditorialImage from "@/components/EditorialImage";
import Link from "next/link";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";

export const metadata: Metadata = pageMetadata({
  title: "The Denver to Miami driving tour",
  description:
    "Drive Exotiq’s Denver-to-Miami roadbook, with two weekend drives and a closer look at Gregory’s 2017 Audi S8 Plus.",
  alternates: { canonical: "/tour" },
}, "/media/s8-desert-vista.webp");
export default function TourPage() {
  return (
    <>
      <Header />
      <main id="main-content" className="ed-page">
        <section className="ed-hero ed-tour-hero ed-wrap">
          <h1 className="ed-title">
            Denver to <em>Miami.</em>
          </h1>
          <div className="ed-hero-bottom">
            <p className="ed-lead">
              Our roadbook from the driver’s seat of a 2017 Audi S8 Plus.
            </p>
            <a className="ed-link" href="#roadbook">
              Open the roadbook <span aria-hidden="true">↓</span>
            </a>
          </div>
        </section>
        <div
          className="ed-wrap ed-route-line"
          aria-label="Journey endpoints: Denver to Miami"
        >
          <span>Denver, CO</span>
          <i aria-hidden="true" />
          <span>Miami, FL</span>
        </div>
        <figure>
          <div className="ed-photo ed-tour-wide">
            <EditorialImage
              src="/media/s8-desert-vista.webp"
              alt="A dark Audi S8 at a sunlit desert overlook"
              fill
              priority
              sizes="100vw"
            />
          </div>
          <figcaption className="ed-wrap ed-caption">
            Gregory’s S8 Plus. Drive Exotiq archive.
          </figcaption>
        </figure>
        <section id="roadbook" className="ed-section">
          <div className="ed-wrap">
            <div className="ed-split">
              <h2 className="ed-quote">
                Which car would you take across the country?
              </h2>
              <div className="ed-stack">
                <p className="ed-lead">
                  We took a four-door Audi from Denver to Miami.
                </p>
                <p className="ed-body">
                  Here’s what our founder Gregory changed on his S8, along with a morning drive we’d recommend at each end of the trip.
                </p>
                <Link href="/blog" className="ed-link">
                  Read the Journal <span aria-hidden="true">↗</span>
                </Link>
              </div>
            </div>
          </div>
        </section>
        <section className="ed-paper ed-section">
          <div className="ed-wrap">
            <div className="ed-split">
              <h2 className="ed-heading">
                Inside <em>the S8.</em>
              </h2>
              <div>
                <p className="ed-lead">
                  The V8 can run on four cylinders. The stereo helps keep it a secret.
                </p>
                <p className="ed-body">
                  At cruising speed, the speakers cancel the low drone that comes with shutting down half the engine. Open the throttle and you get all eight cylinders and Gregory’s choice of exhaust.
                </p>
                <Link className="ed-link" href="/blog/the-car-sleeper-thesis">
                  Why we chose the Audi <span aria-hidden="true">↗</span>
                </Link>
              </div>
            </div>
            <div className="ed-gallery">
              <figure>
                <div className="ed-photo">
                  <EditorialImage
                    src="/media/s8-alpine-drive.webp"
                    alt="Audi S8 moving through a Colorado alpine pass"
                    fill
                    sizes="(max-width: 680px) 100vw, 58vw"
                  />
                </div>
                <figcaption className="ed-caption">
                  Audi S8 on a Colorado mountain pass.
                </figcaption>
              </figure>
              <figure>
                <div className="ed-photo">
                  <EditorialImage
                    src="/media/r8-rain-detail.webp"
                    alt="Rain droplets on the hood and headlight of an Audi R8"
                    fill
                    sizes="(max-width: 680px) 100vw, 40vw"
                  />
                </div>
                <figcaption className="ed-caption">
                  Rain on an Audi R8 in Telluride, Colorado.
                </figcaption>
              </figure>
            </div>
          </div>
        </section>
        <section className="ed-section">
          <div className="ed-wrap">
            <div className="ed-split">
              <div className="ed-stack">
                <h2 className="ed-heading">
                  Denver.
                  <br />
                  <em>Lookout Mountain.</em>
                </h2>
                <p className="ed-body">
                  Start between two stone pillars above Golden. Follow the hairpins up Lookout Mountain, then take the long way back through Bear Creek Canyon.
                </p>
                <Link href="/blog/tour-denver" className="ed-link">
                  Drive the Lariat Loop <span aria-hidden="true">↗</span>
                </Link>
              </div>
              <div className="ed-stack">
                <h2 className="ed-heading">
                  Miami.
                  <br />
                  <em>Key Biscayne.</em>
                </h2>
                <p className="ed-body">
                  Begin where Audi raced in 1989. Head south through Brickell, then cross Biscayne Bay on the way to the lighthouse at Cape Florida.
                </p>
                <Link href="/blog/tour-miami" className="ed-link">
                  Follow the causeway <span aria-hidden="true">↗</span>
                </Link>
              </div>
            </div>
          </div>
        </section>
        <section className="ed-close ed-paper">
          <div className="ed-wrap">
            <h2 className="ed-heading">
              Join a <em>sunrise drive.</em>
            </h2>
            <Link href="/apply?interest=drives" className="ed-button">
              Request your invite <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
