import { pageMetadata } from "@/lib/site-metadata";
import type { Metadata } from "next";
import LegalLayout from "@/components/layout/LegalLayout";
import { getMiamiMode } from "@/lib/miami/config";

export const metadata: Metadata = pageMetadata({
  alternates: { canonical: "/cookies" },
  title: "Cookie Policy",
  description:
    "How Drive Exotiq uses cookies, browser storage and consented analytics, and how to manage your choices.",
});

export default function CookiesPage() {
  const miami = getMiamiMode() !== "off";
  return (
    <LegalLayout
      title="Cookie Policy"
      subtitle="Cookies and Browser Storage on driveexotiq.com"
      lastUpdated="December 22, 2026"
    >
      <p>
        This Cookie Policy explains how Drive Exotiq uses cookies and browser storage on
        driveexotiq.com.
      </p>

      <h2>Article I: Cookies We Use</h2>

      <h3>Cookie Choices</h3>
      <p>
        We save your analytics and marketing choices and the time you chose them
        on this device, in local storage under driveexotiq_cookie_consent.
        Your choices stay in place until you change them or clear site data.
        If storage is unavailable, your choices last until you reload or leave the site.
      </p>
      {miami ? <p>
        When you save or reopen cars, My Garage keeps vehicle identifiers in
        local storage on this device until you remove them or clear site data.
        Miami forms use a temporary identifier in session storage to avoid
        duplicate requests if the connection drops. These features work independently
        of optional cookies. Neither storage entry contains your contact details.
      </p> : <p>
        The current site does not offer renter login, vehicle-search preferences,
        recently viewed vehicle storage, or payment checkout. No optional
        functional storage is currently used.
      </p>}

      <h3>Analytics (require consent)</h3>
      <p>
        When enabled and you consent, PostHog records page views and selected
        interaction events, such as button clicks and form completion. It does
        not record your screen, collect heatmaps or automatically capture page
        interactions. Events exclude form-field contents. Its identifier stays in memory for the current visit; this
        integration does not set a persistent PostHog cookie. Cookie Settings
        lets you stop future PostHog capture. PostHog also respects Global Privacy
        Control and Do Not Track signals as a refusal, even if you previously
        accepted analytics.
      </p>
      <p>
        With analytics consent, approved campaign labels (such as Linktree and
        profile_hub) are kept in this tab for up to 30 minutes to measure which
        links lead to completed forms. This stores no visitor identifier or
        form content, and is cleared when analytics consent is withdrawn.
      </p>
      <div role="region" aria-label="Cookie purposes and durations" tabIndex={0} className="legal-table">
        <table>
          <thead>
            <tr>
              <th>Storage or identifier</th>
              <th>Purpose</th>
              <th>Duration</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>PostHog in-memory identifier</td>
              <td>Connects consented interactions within a visit</td>
              <td>Current page session; cleared on withdrawal</td>
            </tr>
            <tr>
              <td>driveexotiq_campaign_v1 (session storage)</td>
              <td>Approved source, medium, campaign and audience labels</td>
              <td>Up to 30 minutes in this tab; cleared on withdrawal</td>
            </tr>
          </tbody>
        </table>
      </div>

      <h3>Google Analytics (when enabled, requires analytics consent)</h3>
      <p>
        Google Analytics measures page visits and form starts. After a successful
        form save, our server may send a generate_lead event using the consented
        browser&rsquo;s Google client and session identifiers and approved campaign
        labels. We do not send names, emails, phone numbers or free-text responses
        in these events. Google receives browser connection information such as IP
        address when its tag loads. Google advertising signals and personalization
        are disabled in this integration.
      </p>
      <p>
        Google uses first-party _ga and _ga_* cookies for browser and session
        measurement, configured to expire after 90 days. Withdrawing analytics
        consent stops future collection by this integration; existing cookies can
        be removed through your browser settings. Data already sent is not deleted
        by changing the consent choice.
      </p>

      <h3>Cookieless Aggregate Reporting</h3>
      <p>
        When configured, Cloudflare Web Analytics reports aggregate page-load
        performance and Core Web Vitals on the public production domain. This
        service does not set analytics cookies and runs separately from the
        PostHog consent choice. Cloudflare reporting does not provide session
        replay; automatic tracking of client-side page changes is disabled.
      </p>

      <h3>Marketing (requires separate consent)</h3>
      <p>
        If you enable marketing cookies, Meta Pixel records page views and
        successful applications, waitlist entries and partnership inquiries to
        measure advertising performance and potentially support personalized
        ads on Meta services. Meta may receive page URLs, browser and device
        information, IP address and advertising identifiers, and may set cookies
        such as _fbp and _fbc. We do not send your form-field values as Pixel
        event parameters.
      </p>
      <p>
        Existing analytics choices do not enable marketing. Change this choice
        in Cookie Settings; withdrawing marketing consent stops future Pixel
        events from this integration. It does not delete data already received
        by Meta. You can remove existing cookies through your browser settings.
      </p>

      <h2>Article II: Your Choices</h2>
      <p>
        Analytics and marketing cookies are off until you allow them. You can accept
        or reject both, or manage them separately. To change your mind, open Cookie
        Settings in the footer. Global Privacy Control and Do Not Track signals
        keep both off while active.
      </p>

      <h2>Article III: State Disclosures</h2>
      <p>
        You can decline analytics and marketing independently in Cookie Settings.
        For privacy rights and contact details, see our Privacy Policy.
        EEA/UK: non-essential cookies placed only with consent.
      </p>

      <h2>Contact</h2>
      <p>
        <strong>Email:</strong>{" "}
        <a href="mailto:privacy@driveexotiq.com">privacy@driveexotiq.com</a>
      </p>
      <p>
        <strong>Address:</strong> Exotiq Inc., 1001 S Main St #6709, Kalispell,
        MT 59901
      </p>
    </LegalLayout>
  );
}
