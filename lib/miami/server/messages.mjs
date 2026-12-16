import { routing } from "./routing.mjs";
import { validRequestedCity } from "../requested-city.mjs";
import { z } from "zod";

// Also used for preview-only links. Only live, opaque keys may enter email.
export const garagePath = (token) => `/miami/garage#garage=${token}`;

const site = "https://driveexotiq.com";
const address = z.string().email().max(254);
const day = z.string().date();
const dayFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });
const channelLabels = { email: "Email", sms: "Text message", phone: "Phone call" };

function requireValid(condition) {
  // Never include request data or private links in a delivery error.
  if (!condition) throw new Error("Invalid Miami notification");
}

function tripDates({ start, end }) {
  requireValid(day.safeParse(start).success && day.safeParse(end).success && start < end);
  const format = (date) => dayFormat.format(new Date(date + "T00:00:00Z"));
  return `${format(start)} – ${format(end)}`;
}

// Use the catalog identifier saved at intake, never a typed preference. Keep
// numbered variants distinct even after the original listing leaves the fleet.
function carTitle(slug) {
  if (!slug) return "Custom car request";
  requireValid(typeof slug === "string" && slug.length <= 80 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug));
  const words = slug.split("-").map((part) => {
    if (part === "mclaren") return "McLaren";
    if (/\d|^(amg|bmw|gt|gts|evo|svj|rs|suv|lc|gtc)$/.test(part)) return part.toUpperCase();
    return part[0].toUpperCase() + part.slice(1);
  });
  const variant = words.length > 2 && /^\d{1,2}$/.test(words.at(-1)) ? ` · #${words.pop()}` : "";
  return (
    words
      .join(" ")
      .replace(/^Rolls Royce /, "Rolls-Royce ")
      .replace(/^Mercedes Benz /, "Mercedes-Benz ") + variant
  );
}

function inquiryContent({ id, payload, listing_slug }, staff) {
  requireValid(typeof payload.channel === "string" && Object.hasOwn(channelLabels, payload.channel));
  const cityRequest = payload.source === "city-request";
  if (cityRequest) requireValid(!listing_slug && !payload.carId && validRequestedCity(payload.requestedCity));
  const brand = cityRequest ? "DRIVE EXOTIQ · CONCIERGE" : "DRIVE EXOTIQ · MIAMI";
  const details = [
    cityRequest
      ? ["Requested city", payload.requestedCity.trim()]
      : ["Requested car", carTitle(listing_slug ?? payload.carId)],
    [cityRequest ? "Requested dates" : "Miami dates", tripDates(payload)],
    ["Preferred reply", channelLabels[payload.channel]],
    ["Similar cars", payload.flexible === true ? "Welcome" : "Exact choice only"],
  ];
  if (staff) {
    return {
      brand,
      subject: cityRequest ? "City request · Check coverage" : "Miami trip request · Review needed",
      preheader: "Open the request for pickup details and the guest’s preferred contact.",
      body: cityRequest
        ? "Aim to reply within 15 minutes during staffed hours. Check local coverage, dates and the full rental total before offering a car."
        : "Aim to reply within 15 minutes during staffed hours using the guest’s preferred channel. Check availability and the full rental total with the operator.",
      details,
      action: { label: "Review request", url: `${site}/admin/miami?request=${id}` },
      note: "Open the staff queue for contact details and notes. Confirm any requested delivery and its fee with the operator before offering it to the guest.",
    };
  }
  const method = { email: "email", sms: "text", phone: "phone" }[payload.channel];
  return {
    brand,
    subject: cityRequest ? "Your city request" : "Your Miami concierge inquiry",
    preheader: cityRequest
      ? "We’ll check whether we can arrange a rental in your requested city."
      : "We received your inquiry and will check availability for your dates.",
    body: cityRequest
      ? `Our concierge team will check whether we can arrange a car in your requested city and follow up by ${method}. Availability is unconfirmed. If your plans change, reply to this email.`
      : `Our concierge team will check availability and the full rental total for your dates, then follow up by ${method}. If your plans change, reply to this email.`,
    details,
    note: "No car has been reserved and no payment has been taken.",
  };
}

function garageContent({ payload, garage_key }) {
  requireValid(typeof garage_key === "string" && /^[A-Za-z0-9_-]{43}$/.test(garage_key));
  requireValid(Array.isArray(payload.carIds) && payload.carIds.length > 0);
  const count = payload.carIds.length;
  const details = [["Saved selection", count === 1 ? "1 car" : `${count} cars`]];
  if (payload.start || payload.end) details.push(["Miami dates", tripDates(payload)]);
  return {
    subject: "Your private Miami Garage",
    preheader: "Revisit your saved cars on any device.",
    body: "Your Miami shortlist is ready. Open your Garage to revisit your cars. Prices and availability may change.",
    details,
    action: { label: "Open my Garage", url: site + garagePath(garage_key) },
    note: "Anyone with this link can view your Garage. Keep it private. The link expires 30 days after you saved your cars.",
  };
}

const escapeHtml = (value) =>
  value.replace(
    /[&<>"']/g,
    (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char],
  );

// The queue retry command runs under plain Node, outside the Next.js loader.
// Both versions render the same allowlisted fields without a live catalog read.
function render({ brand = "DRIVE EXOTIQ · MIAMI", subject, preheader, body, details, action, note }, id) {
  const reference = `Request reference · ${id}`;
  const text = [
    brand,
    subject,
    body,
    details.map(([label, value]) => `${label} · ${value}`).join("\n"),
    action && `${action.label}\n${action.url}`,
    note,
    reference,
  ]
    .filter(Boolean)
    .join("\n\n");
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="color-scheme" content="dark">
  <title>${escapeHtml(subject)}</title>
  <style>@media only screen and (max-width:480px){.card{padding:24px 20px!important}h1{font-size:30px!important}}</style>
</head>
<body style="margin:0;padding:0;background-color:#0B0B0C">
  <div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${escapeHtml(preheader)}</div>
  <table role="presentation" width="100%" bgcolor="#0B0B0C" cellpadding="0" cellspacing="0">
    <tr><td align="center" style="padding:28px 12px">
      <table role="presentation" width="600" bgcolor="#161618" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px">
        <tr><td class="card" style="padding:40px;font:16px/1.6 Arial,sans-serif;color:#F7F4EB;text-align:left">
          <p style="margin:0 0 22px;color:#A6D2E9;font-size:11px;letter-spacing:3px">${escapeHtml(brand)}</p>
          <h1 style="margin:0 0 16px;font:normal 36px/1.15 Georgia,serif;color:#F7F4EB">${escapeHtml(subject)}</h1>
          <p style="margin:0 0 24px;color:#D1D0CB">${escapeHtml(body)}</p>
          ${details
            .map(
              ([label, value]) => `
          <p style="margin:0;padding:12px 0;border-top:1px solid #333438;overflow-wrap:anywhere">
            <span style="font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#A6D2E9">${escapeHtml(label)}</span><br>
            ${escapeHtml(value)}
          </p>`,
            )
            .join("")}
          ${
            action
              ? `
          <table role="presentation" cellspacing="0" cellpadding="0" style="margin-top:16px">
            <tr><td bgcolor="#A6D2E9" style="border-radius:4px;mso-padding-alt:13px 23px">
              <a href="${escapeHtml(action.url)}" style="display:inline-block;padding:13px 23px;color:#0B0B0C;font:bold 15px/1.5 Arial,sans-serif;text-decoration:none">${escapeHtml(action.label)}</a>
            </td></tr>
          </table>`
              : ""
          }
          <p style="margin:22px 0;font-size:14px;color:#D1D0CB">${escapeHtml(note)}</p>
          <p style="margin:0;padding-top:16px;border-top:1px solid #333438;font-size:12px;color:#ABA8A1;overflow-wrap:anywhere">${escapeHtml(reference)}</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
  return { subject, text, html };
}

export function message(row, target) {
  const staff = target === "staff";
  requireValid(staff || target === "guest");
  requireValid(row.kind === "inquiry" || (row.kind === "garage" && !staff));
  requireValid(z.string().uuid().safeParse(row.id).success);
  const { from, replyTo, alert, validSender } = routing();
  const to = staff ? alert : row.payload.email;
  requireValid(validSender && address.safeParse(to).success);
  const content = row.kind === "garage" ? garageContent(row) : inquiryContent(row, staff);
  return { from, replyTo, to, ...render(content, row.id) };
}

// Render the same two inquiry templates without a mail client or a live action.
// The local viewer handles the staff link inside its own page.
export function previewInquiryMail(row, staff) {
  const content = inquiryContent(row, staff);
  if (content.action) content.action.url = "#desk";
  const { html, subject } = render(content, row.id);
  return { html, subject };
}
