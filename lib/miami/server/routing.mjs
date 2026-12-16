import { z } from "zod";

const address = z.string().email().max(254);

export const inquiryOwner = "Drive Exotiq";

export function routing(env = process.env) {
  // General site inboxes may belong to a different team. A missing Miami
  // mailbox keeps intake closed instead of silently handing off the trip.
  const alert = env.MIAMI_ALERT_EMAIL?.trim() || "";
  const replyTo = env.MIAMI_REPLY_TO_EMAIL?.trim() || alert;
  const from = env.FROM_EMAIL?.trim() || "Drive Exotiq <hello@mail.driveexotiq.com>";
  const mailbox = from.match(/^[^<>\r\n,]+<([^<>]+)>$/)?.[1] || from;
  const validSender = address.safeParse(mailbox).success && address.safeParse(replyTo).success;
  return { alert, replyTo, from, validSender, valid: validSender && address.safeParse(alert).success };
}

export function staffPassword(env = process.env) {
  const password = env.MIAMI_DESK_PASSWORD?.trim();
  return password && password.length >= 20 ? password : null;
}
