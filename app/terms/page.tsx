import { pageMetadata } from "@/lib/site-metadata";
import { getMiamiMode, miamiExperience } from "@/lib/miami/config";
import type { Metadata } from "next";
import LegalLayout from "@/components/layout/LegalLayout";

export const metadata: Metadata = pageMetadata({
  alternates: { canonical: "/terms" },
  title: "Website Terms of Service",
  description:
    "Terms for the Drive Exotiq website, applications, waitlist and partnership inquiries.",
});

export default function TermsPage() {
  const mode = getMiamiMode();
  const bookingEnabled = mode !== "off" && !miamiExperience(mode).sample;
  return (
    <LegalLayout
      title="Website Terms of Service"
      subtitle="Use of the Drive Exotiq Website"
      lastUpdated={mode === "off" ? "September 8, 2026" : "December 16, 2026"}
    >
      <p>
        These Terms govern your use of the Drive Exotiq website at
        driveexotiq.com, operated by Exotiq Inc., doing business as Drive Exotiq
        (&ldquo;Drive Exotiq,&rdquo; &ldquo;we,&rdquo; &ldquo;us,&rdquo; or
        &ldquo;our&rdquo;).
      </p>

      <h2>Article I: Current Website Services</h2>
      {mode !== "off" ? (
        <p>
          You can explore Miami rental cars, save favorites and plan a trip alongside our community events,
          stories and partnership opportunities.{" "}
          {mode === "preview"
            ? "This Miami preview simulates concierge requests and Garage emails." +
              (bookingEnabled ? " Booking links open the live Drive Exotiq Miami site on book.exotiq.rent." : " Checkout is disabled.")
            : "Drive Exotiq coordinates inquiries with rental partners. The partner confirms availability, pricing, eligibility and rental terms before booking."}
        </p>
      ) : (
        <p>
          The current website provides community and event information, stories, applications for
          invitations, marketplace waitlist registration and partnership inquiries. The exotiq.rent
          marketplace is upcoming. This website does not currently provide rental bookings, payment
          checkout, renter accounts or the Rari concierge service.
        </p>
      )}

      <h2>Article II: Applications and Inquiries</h2>
      <p>
        Submitting an application, joining the waitlist or sending an inquiry
        records your interest. It is not a confirmed event invitation, vehicle
        reservation or rental agreement. Confirmed drive details are shared
        directly with invited participants.
      </p>

      <h2>Article III: Bookings and Payments</h2>
      <p>
        {bookingEnabled
          ? "Continuing to book.exotiq.rent opens the selected vehicle. Review dates, pickup time, current pricing and rental terms there before requesting a booking. Leaving Drive Exotiq does not reserve a car or collect a payment."
          : "No rental payment or marketplace service fee is collected through the current public website. Rental eligibility, pricing, operator terms and cancellation policies are not part of the current application or waitlist process."}
      </p>

      <h2>Article IV: Disclaimers</h2>
      <p className="uppercase text-sm">
        THE WEBSITE IS PROVIDED &ldquo;AS IS.&rdquo; DRIVE EXOTIQ DISCLAIMS
        ALL WARRANTIES INCLUDING MERCHANTABILITY AND FITNESS FOR PURPOSE. DRIVE
        EXOTIQ DOES NOT WARRANT VEHICLE ACCURACY, CONDITION, SAFETY, OR
        AVAILABILITY.
      </p>

      <h2>Article V: Limitation of Liability</h2>
      <p className="uppercase text-sm">
        DRIVE EXOTIQ&rsquo;S LIABILITY SHALL NOT EXCEED THE RENTER SERVICE FEES
        PAID IN THE SIX (6) MONTHS PRECEDING THE CLAIM, OR $100, WHICHEVER IS
        GREATER. NO LIABILITY FOR INDIRECT, CONSEQUENTIAL, OR PUNITIVE DAMAGES.
      </p>

      <h2>Article VI: Dispute Resolution</h2>
      <p>
        Disputes with Drive Exotiq: informal resolution (30 days), then binding
        AAA arbitration in Delaware.
      </p>
      <p className="uppercase text-sm">
        CLASS ACTION WAIVER: CLAIMS MAY ONLY BE BROUGHT IN INDIVIDUAL CAPACITY.
      </p>

      <h2>Article VII: SMS/Text Messaging</h2>
      <p>
        The application form offers separate transactional and marketing SMS
        consent choices. See our full <a href="/sms">SMS/Text Messaging Policy</a>{" "}
        for consent details, opt-out instructions, and your rights. SMS consent
        is not required to submit an application.
      </p>

      <h2>Article VIII: General Provisions</h2>
      <p>
        Governed by Delaware law. Amendments with 30 days notice. You may not
        assign these Terms. This agreement, with the Privacy Policy and Cookie
        Policy, constitutes the entire agreement.
      </p>

      <h2>Contact</h2>
      <p>
        <strong>General:</strong>{" "}
        <a href="mailto:support@driveexotiq.com">support@driveexotiq.com</a>
      </p>
      <p>
        <strong>Legal:</strong>{" "}
        <a href="mailto:legal@driveexotiq.com">legal@driveexotiq.com</a>
      </p>
      <p>
        <strong>Address:</strong> Exotiq Inc., 1001 S Main St #6709, Kalispell,
        MT 59901
      </p>
    </LegalLayout>
  );
}
