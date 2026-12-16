# Miami concierge and Garage operations

## Soft launch decisions · December 16, 2026

- **Continue to booking** opens the selected listing on Exotiq under `miami` or `exotics-by-the-bay`, with dates when valid. Tampa homepage search opens its operator storefront. Concierge help is optional. See the [handoff and price rules](phase-1.md#walk-the-customer-journey).
- New inquiries are assigned to **Drive Exotiq**. The founder covers as backup. During staffed hours aim for a first personal response within 15 minutes of submission. If the operator needs longer, acknowledge the guest and give a time for the next update. Hand over open requests explicitly when the on-duty team is unavailable. Reassignment is manual.
- For hotel and airport delivery, ask the operator about location, timing, eligibility and any fee. Confirm the full total with the guest before proceeding. A delivery request does not guarantee delivery. Ask privately for the exact pickup point when following up.
- Keep all email tests local. Run `npm run test:mail-local` on the development machine alongside `npm test` before each release. The concierge mail suites use synthetic recipients and captured or mocked delivery. No production test rows or live inbox tests are authorized.
- The founder set up `help@driveexotiq.com` as the main inbox. Use it for guest replies and initially for staff alerts. Add aliases later if needed. Google MX records were visible on December 16. Staff access, delivery and production routing still need verification. Keep the approved outbound sender separate.

## Staff rehearsal

Start the [local concierge rehearsal](phase-1.md#local-concierge-rehearsal). Use the tabs in that walkthrough to keep the same request reference. For a quick tour, [Staff alert](http://127.0.0.1:4318/miami/concierge?demo=staff) and [the staff inbox](http://127.0.0.1:4318/miami/concierge?demo=desk) each open a fresh example.

1. Compare **Guest receipt** and **Staff alert**. Both drafts are captured locally. Contact details and pickup notes stay out of the alert.
2. Choose **Open staff inbox**. Check the listing, dates, delivery request, preferred channel and initial owner **Drive Exotiq**. Move the status to **Checking** and save. The inquiry still needs a personal reply.
3. Choose **Preview email** for the sample guest. Practice recording a manual response with **I’ve replied to the guest**, then save. Check the first reply time. Change the owner to rehearse backup coverage.

The exercise needs no staff password. Contact actions only preview a draft. No message is sent, no booking is created and changes disappear on refresh. Use the [protected production inbox](#work-the-inbox) for actual inquiries after launch.

## Database installation

Applied [001-intake.sql](001-intake.sql) to DriveExotiqWeb on December 16, 2026. Do not rerun this one-time migration there. The production site mapping and empty namespace were verified first. The transaction and a separate readback verified three RLS-protected tables, the invoker-rights staff queue, two enabled triggers, two private functions, the rate-limit index, scoped service grants, no anonymous or authenticated access, no public policies and zero rows. This did not activate public forms or send any email.

Migration SHA-256 `9dc4ce474480ba1ea6c1cd5afe79ac38c261b7c4240689cca711e45d5acb8cf3`.

## Before accepting requests

1. Confirm coverage hours and monitored inbox access for the team and backup. Keep the response target internal until staffing is confirmed.
2. Arrange retention and deletion with the database owner. The first five lines of [the isolated verifier](../../scripts/verify-miami-database.mjs) describe the disposable local PostgreSQL rehearsal. The rental platform stays separate.
3. Scope settings to the Drive production site. Keep build and runtime aligned because some pages check the mode during the build. Make the live mode flags and mail settings available to Netlify Functions as well. Keep secrets out of the browser, preview, source control and chat.
4. Verify the sender domain, monitored replies and bounce handling in Resend. Disable link tracking on private Garage and staff links. Verify that the production password is distributed only to the on-duty team. Check edge rate limits for the inbox and public intake. The database caps new submissions at five per email per hour across both forms.
5. Capture one guest receipt and one staff alert with the same reference locally. Verify the reply destination, open the alert on a local test host and record the first manual response. Test failed delivery only with isolated services. Actual inbox and reply testing requires separate authorization before the public launch. Verify the scheduled function appears in the production function list when deployed.
6. Start with `assisted` after the release checks. Use `connected` for on-site trip totals only once [the live quote checks](phase-1.md#walk-the-customer-journey) pass. Both modes can open Exotiq booking. A receipt confirms intake only. Drive does not reserve a car, charge a card, send an automatic text or start a phone call.

| Setting | Purpose |
| --- | --- |
| `MIAMI_ALERT_EMAIL` | Required for live Miami intake. Set to `help@driveexotiq.com` and confirm the team and the backup both see alerts. General site inboxes are excluded. |
| `MIAMI_REPLY_TO_EMAIL` | Set to `help@driveexotiq.com` for guest replies. If omitted, replies go to the Miami alert inbox. |
| `FROM_EMAIL`, `RESEND_API_KEY` | Approved sender and server-only sending key. Default sender is `Drive Exotiq <hello@mail.driveexotiq.com>`. |
| `MIAMI_DESK_PASSWORD` | Dedicated random staff password of at least 20 characters stored in the team password manager. Rotate on staffing changes. It only opens the Miami desk. |
| `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Private Drive intake project URL and server-only service credential. |
| `MIAMI_PUBLISHABLE_KEY` | Required for an enabled production build. Use the rental project's public read key, separate from the private Drive credential. |
| `MIAMI_PAUSED_CARS` | Optional comma-separated Miami listing slugs. Pause any listing the team cannot fulfill reliably. An editorial exclusion alone leaves the car searchable. |
| `MIAMI_PAUSED_MARKETS` | Optional. Set to `miami`, `tampa` or `miami,tampa` to withhold those markets from Drive. Blank enables both. An invalid list blocks production builds and withholds both markets at runtime. |
| `NEXT_PUBLIC_SITE_MODE=production`, `NEXT_PUBLIC_FORM_MODE=live`, `MIAMI_MODE=assisted` | Enable hosted booking links and optional staff follow-up. Rebuild when changing modes. |

With `NEXT_PUBLIC_SITE_MODE=preview` and `MIAMI_MODE=preview`, forms validate without database writes or email. The inbox and admin API stay closed. Real fleet links still open the live booking site. Stop at the first screen without entering details or submitting anything. Preview Garage links contain only sample car IDs, dates and a nonce. Live Garage links use an opaque token and expire after 30 days. Expiry does not delete stored records.

## Check the assisted candidate

Use [the release sequence](../../README.md#build-verify-and-publish) after authorization. Confirm the current production deploy is locked before merging. Save its ID and revision for rollback. Keep the protected branch and required Verify Astra check in place.

1. Set `MIAMI_MODE=assisted` for production only. Verify the values reach both build and Functions. Keep walkthrough flags disabled. The [deployment guard](../../scripts/verify-deployment-source.mjs) checks configuration names and basic validity without contacting providers. It cannot verify permissions, project ownership, staff access or delivery. Confirm the Drive database and the rental catalog are separate.
2. For a two-market release, run `npm run test:miami-candidate -- https://DEPLOY-ID--driveexotiq-newgen.netlify.app` with the locked build's actual 24-character deploy ID. This uses GET only. It verifies the homepage, dated Tampa search, Florida market labels, daily rates, booking URLs with and without dates, per-vehicle pickup, city request, Garage, indexing headers and closed staff routes. If a test car is retired, supply a currently published numbered `CHECK_MIAMI_SLUG` and `CHECK_TAMPA_SLUG`. Reconcile counts against each active feed after exclusions and minimum days. Run the image checks in the README and repeat on mobile. Stop at the first hosted screen.
3. The deploy URL uses production settings. Middleware excludes it from indexing and rejects admin access and form writes outside the public Drive hosts. Do not enter details. Inspect analytics only with the appropriate consent. A successful local check cannot verify the Netlify adapter.
4. After approval, publish only that verified deploy. Confirm the homepage, collection, a numbered listing, the direct booking link, optional concierge and Garage on the public domain. Verify the staff sign-in screen and scheduled job. Have the Drive Exotiq team monitor the first real requests against the queue and the provider with the founder available for backup. Check that each inquiry produces a single guest receipt and one staff alert. An inquiry creates no payment or automatic booking. Monitor actual reservations separately in Command Center.
5. If the listing changes, the wrong person is notified, intake fails or the desk is unstaffed, pause affected traffic. Restore and lock the previous verified deploy for a site-wide incident. Restoring a version from before Miami removes the staff UI. Preserve the Drive database and have the database owner account for pending work using the restricted queue below. An `off` rebuild of this version retains the desk. Avoid replaying mail until provider history is checked.

**Message ownership.** A concierge request and a Garage save never enroll a guest in updates. An explicit Miami Updates signup uses the existing marketplace list, sends the new-car confirmation once per new address and directs replies to the Miami inbox. The list's internal admin notice still uses the established site admin address. Community membership emails are separate from rental decisions. Command Center remains responsible for booking events.

## Hold a market

Coordinate any pause with the operator. Set the approved list in both production build and Functions settings and rebuild under the same lock and review procedure. Keep the other market open only if individually cleared. The two-market candidate test expects both feeds. For a partial release check the following on the immutable candidate before publishing.

- Select the held market on the homepage with dates. Expect concierge help for the requested location. Verify that Florida contains no cars from that market and the other market still opens its own inventory.
- Check a direct Miami listing, Garage and saved dates during a Miami hold. A held car cannot open booking through a fresh Drive visit. Garage favorites remain stored. A Tampa hold removes the outbound Tampa search and offers a prefilled city request.
- With both paused, Florida should offer help only. General inquiries, the staff queue and recovery continue. If the team cannot cover inquiries, use the full `off` rollback below.
- Already open pages, saved Rent URLs and operator inventory remain outside this control. Confirm exclusions in Rent and recheck both products before restoring traffic.

## Work the inbox

Open [the Miami staff inbox](https://driveexotiq.com/admin/miami) at the start of every shift and refresh it regularly even if alerts are quiet. An alert links to the matching request. Sign in with the Miami staff password. The browser keeps the password in memory until sign-out or reload. The inbox lists unanswered trips first and excludes Garage saves.

1. Compare **Listed pickup at inquiry** with **Requested pickup or delivery**. A different city or an unknown pickup needs operator confirmation. Review dates, exact listing, flexibility and notes. Set the owner and move to **Checking**. Confirm availability, mandatory fees and the full rental total with the operator.
2. Use the guest’s chosen contact action. The link opens the device's email, phone or messaging app. After personally replying, select **I’ve replied to the guest** and save. An automated receipt never sets the first reply time.
3. Record a quote, handoff, unfilled request or closure. Save the outcome or booking reference without payment, identity document or other sensitive details. Refresh if another team member changed the record. Status, first reply and assignment are recorded in `de_miami_history`.
4. Hand outstanding requests to the backup when switching shifts. Sign out. A shared password cannot identify which individual made an edit, so keep ownership accurate.

## Recover a notice

**Accepted** means the provider accepted a submission. Check Resend for bounces, suppression or spam placement. If an alert is missing, work the saved request directly from the inbox.

The scheduled [mail recovery function](../../netlify/functions/miami-mail.mjs) checks the published production site every five minutes. It processes up to ten eligible notices per run, allowing five minutes for a new request or an in-progress claim. It skips accepted mail, stops automatic retries at four claims per notice, and excludes requests aged 23 hours or more. Retries use the original provider idempotency key. Check function errors and provider history before using **Retry pending emails**. Once the 23-hour window closes, follow up manually.

For a restricted database review, this query includes failed private Garage emails without revealing tokens or contact details.

```sql
select * from public.de_miami_queue
where unanswered or guest_notice <> 'sent' or staff_notice <> 'sent'
order by created_at;
```

Garage mail is transactional. Optional marketing consent is recorded separately. Never paste a Garage link into support messages or analytics. After correcting a mail issue, the operator can retry a single request or Garage notice from the controlled production shell.

```sh
node lib/miami/server/retry.mjs REQUEST_UUID
```

If coverage or intake fails, switch Miami off and rebuild. New requests, scheduled recovery and Garage redemption pause. The staff inbox remains available with its dedicated credentials and database access. Continue working existing requests and check for pending mail before re-enabling.
