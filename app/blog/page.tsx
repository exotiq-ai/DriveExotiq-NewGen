import { pageMetadata } from "@/lib/site-metadata";
import "@/app/styles/pages.css";
import type { Metadata } from "next";
import EditorialImage from "@/components/EditorialImage";
import Link from "next/link";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { getMiamiMode } from "@/lib/miami/config";
import { getAllPosts } from "@/lib/blog";

export const metadata: Metadata = pageMetadata({
  title: "The Journal · Car stories and driving routes",
  description:
    "Drive Lookout Mountain above Golden, follow the causeway to Key Biscayne and meet the Audi S8 that took us from Denver to Miami.",
  alternates: { canonical: "/blog" },
}, "/media/s8-desert-vista.webp");
export default function BlogIndex() {
  const posts = getAllPosts();
  const featured =
    posts.find((post) => post.slug === "the-car-sleeper-thesis") || posts[0];
  const remaining = posts.filter((post) => post.slug !== featured?.slug);
  return (
    <>
      <Header />
      <main id="main-content" className="ed-page">
        <section className="ed-wrap ed-journal-hero">
          <h1 className="ed-journal-title">The Journal.</h1>
          <div className="ed-journal-deck">
            <p className="ed-lead">A morning in the Rockies, a day in Miami and the Audi that took us between them.</p>
            {getMiamiMode() !== "off" && (
              <Link href="/#journal" className="ed-link">
                A day in Miami <span aria-hidden="true">↗</span>
              </Link>
            )}
          </div>
        </section>
        <div className="ed-wrap">
          {featured ? (
            <article className="ed-feature-story">
              <Link
                href={`/blog/${featured.slug}`}
                className="ed-photo ed-feature-photo"
                aria-label={`Read ${featured.title}`}
              >
                <EditorialImage
                  src="/media/s8-desert-vista.webp"
                  alt="Audi S8 at a sunlit desert overlook"
                  fill
                  priority
                  sizes="(max-width: 680px) 100vw, 55vw"
                />
              </Link>
              <div>
                <p className="ed-story-meta">
                  {featured.category} · {featured.readTime}
                </p>
                <h2 className="ed-heading">
                  <Link href={`/blog/${featured.slug}`}>{featured.title}</Link>
                </h2>
                <p className="ed-body">{featured.dek}</p>
                <Link href={`/blog/${featured.slug}`} className="ed-link">
                  Read the story <span aria-hidden="true">↗</span>
                </Link>
              </div>
            </article>
          ) : (
            <div className="ed-section">
              <p className="ed-lead">
                Join us for a sunrise drive.
              </p>
              <Link className="ed-link" href="/apply?interest=drives">
                Request your invite <span aria-hidden="true">↗</span>
              </Link>
            </div>
          )}
        </div>
        {remaining.length > 0 && (
          <section className="ed-paper ed-section">
            <div className="ed-wrap">
              <div className="ed-section-top">
                <p className="ed-kicker">Weekend drives</p>
              </div>
              <div>
                {remaining.map((post, i) => (
                  <article key={post.slug}>
                    <Link className="ed-story-row" href={`/blog/${post.slug}`}>
                      <span className="ed-section-number">0{i + 1}</span>
                      <div>
                        <p className="ed-story-meta">
                          {post.readTime}
                        </p>
                        <h2>{post.title}</h2>
                      </div>
                      <p className="ed-body">{post.dek}</p>
                      <span aria-hidden="true">↗</span>
                    </Link>
                  </article>
                ))}
              </div>
            </div>
          </section>
        )}
        <section className="ed-close">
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
