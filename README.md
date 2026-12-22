# Drive Exotiq

The Astra Next.js website for driving invitations, road stories and the upcoming rental marketplace. Local and preview builds default to isolated forms; the dedicated production context serves the live site.

## Develop

For the [local Miami concierge rehearsal](docs/miami/phase-1.md#local-concierge-rehearsal), run `npm run dev:concierge` after installing dependencies. Follow a sample request from the guest’s car selection to [the Drive Exotiq staff inbox](docs/miami/operations.md#staff-rehearsal). Miami stays off by default. Real fleet links in this rehearsal and the [booking preview](docs/miami/phase-1.md#run-the-preview) open live Exotiq. Stop on the first booking screen. Keep all email tests local.

Use Node.js 22, run `npm ci`, and create `.env.local`:

```dotenv
NEXT_PUBLIC_SITE_MODE=preview
NEXT_PUBLIC_SITE_URL=http://127.0.0.1:4317
```

```sh
npm run dev -- --hostname 127.0.0.1 --port 4317
```

## Project layout

- `app/`: routes, global base styles and shared site/editorial styles.
- `components/home/`: current homepage, garage, films and homepage-only CSS.
- `components/layout/`, `components/forms/`, `components/ui/`: shared components.
- `public/media/`: optimized assets delivered to visitors.
- `legacy/cinematic/`: preserved original cinematic experience and restoration instructions; excluded from the active build.
- `docs/archive/build-notes/`: historical build diaries and setup notes. Their dates, deployment records and original paths describe past builds; use this README for current commands.
- `tests/`: service isolation and browser end-to-end coverage.
- `output/playwright/`: ignored local QA captures.

## Verify

Stop the development server before building so it cannot modify `.next` during verification. Build and run the preview with the environment above:

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run start -- --hostname 127.0.0.1 --port 4317
```

In another terminal:

```sh
npm run test:http -- http://127.0.0.1:4317
npm run test:e2e
```

Browser tests use Playwright-managed Chromium for desktop/mobile and WebKit for mobile Safari coverage. Install them with `npx playwright install chromium webkit` if missing. The managed Chromium keeps tests independent of the system Chrome updater. Set `E2E_BASE_URL` to test another preview, and `E2E_FIREFOX=1` to include an installed Playwright Firefox browser. Browser emulation does not replace checks on physical phones.

For a local Miami preview in assisted mode with the public catalog connected, run `node tests/miami-browse.mjs http://127.0.0.1:4317`. It checks make and model search, dated links, listing changes, retries, deposit questions and Back in WebKit and Chromium. The browser allows only local reads and simulated pickup responses. The test expects a numbered F8 listing and a missing Ferrari 458. Use `CHECK_F8_SLUG` for another numbered F8 if the catalog changes.

## Media

Versioned delivery files live in `public/media/v2/`; original masters and generation references stay outside this application. `scripts/encode-media.mjs` rebuilds camera videos (`--camera`), the portrait canvas (`--portrait-master`), hero deliveries (`--hero`) and responsive images (`--posters`). See [the media plan](docs/plans/2026-09-08-media-resolution.md) for sources and [media QA](docs/media-qa.md) for measured results.

## Preview deployment

The feature branch, preview project name and review URL retain their historical identifiers. `netlify.toml` defaults to preview mode and explicitly overrides production. Old `/astra/...` media URLs redirect to `/media/...`.

The preview project is `driveexotiq-astra`, site ID `f499ad01-b775-4c7d-901f-98f879c83d94`; its review alias is `astra-review`. Deployment is a separate operation from local verification. Do not promote this preview configuration to the production site unchanged.

## Production releases

The release branch is `production-astra`, based on the verified Astra experience. GitHub's default branch and Netlify's production branch must both use that branch. `main` and `newgen-main` are not production release sources. Feature work can continue independently, including in other agents' checkouts.

Require the stable GitHub check **Verify Astra** on pull requests into `production-astra`, prohibit force pushes and deletion, and apply the restrictions to administrators. The workflow runs source validation, lint, TypeScript, unit tests and a preview build without production secrets. Configure required status checks only after GitHub has produced the first successful run. A dedicated release branch prevents unrelated pushes to `main` from replacing a manually published Astra deployment.

`npm run build` runs `scripts/verify-deployment-source.mjs` before Next.js. The guard validates the actual homepage's deliberate `data-site-experience="astra"` marker through rendered local JSX imports, so component renames are supported and a disconnected file or comment cannot certify another homepage. For `CONTEXT=production`, it also requires:

- Site `a9dc6785-ca82-407f-8899-edc4ebf23fd0`; conflicting `SITE_ID` and `NETLIFY_SITE_ID` values are rejected.
- `BRANCH=production-astra`; an attached Git checkout must agree. Detached provider checkouts use the provider's branch identity.
- `NEXT_PUBLIC_SITE_MODE=production`, `NEXT_PUBLIC_SITE_URL=https://driveexotiq.com` and `NEXT_PUBLIC_FORM_MODE=live`.
- If Miami is enabled, require the [Miami production settings](docs/miami/operations.md#before-accepting-requests) in the build as well as the runtime. An explicitly enabled build with missing settings stops before Next can render the older homepage. Unset or `off` keeps the existing site.

Automatic Netlify builds must provide a recognized context. Other Netlify contexts retain preview mode. Local builds without a Netlify context, including production-mode QA, validate the Astra source without requiring a deployment identity. There is no skip/bypass environment variable. The guard is an accidental-deployment control; it cannot prevent an administrator deliberately changing the guard or directly publishing other prebuilt artifacts. Branch protection, exact project targeting and the production lock provide the other controls.

### Build, verify and publish

Production is `driveexotiq-newgen` (`a9dc6785-ca82-407f-8899-edc4ebf23fd0`), serving `https://driveexotiq.com`. Keep the published deploy locked while promoting a release. Merge the verified pull request into `production-astra`, then let the Git-connected Netlify build use that branch and its production context. Confirm its site ID, branch, commit SHA, successful build and source marker before using its immutable deploy URL for verification. The lock permits builds while preventing automatic publication.

For Miami direct booking links with optional concierge help, first follow the [assisted candidate checks](docs/miami/operations.md#check-the-assisted-candidate). Production permalinks are read-only for forms and staff actions. They remain publicly readable. Never use them as a team sandbox.

```sh
npm run test:images -- https://DEPLOY-ID--driveexotiq-newgen.netlify.app
```

During recovery, publish only that verified deployment through Netlify, then run `npm run test:images -- https://driveexotiq.com` and the production analytics checks. The image check is read-only: it loads every sitemap page and requests every emitted image size, including images below the fold; it never submits forms. Once the branch/default alignment, required checks and verified candidate are confirmed, remove the temporary recovery lock. Routine releases then publish automatically only from the protected `production-astra` branch after its pull-request checks pass.

Direct CLI production builds must satisfy the same branch, site and context contract; a local CLI does not necessarily supply the provider's `BRANCH` value. They are not the documented routine release path. Do not disable the guard or upload already-built artifacts to work around a rejected deployment.

Avoid standalone `--no-build` uploads: selecting `.netlify/static` preserves files but can lose adapter-generated routing. The explicit `/_next/image` rewrite in `netlify.toml` also preserves local photo delivery when generated redirects are absent. Local Next.js checks alone cannot verify Netlify routing.

### Recovery and settings changes

For an incident, restore an already verified production deploy with Netlify `restoreSiteDeploy({site_id, deploy_id})`, then pin it with `lockDeploy({deploy_id})`. Both IDs must belong to the production project above. This atomic rollback does not rebuild source and does not require disabling the guard. Keep the restored deploy locked while repairing and verifying the release branch; automatic builds can continue without becoming the published site.

Change only the intended Netlify settings and retain a sanitized before-state. The production branch updates through `updateSite` with `body.repo`, including the existing `provider`, `repo_path` and `installation_id` alongside the new `repo_branch`; a branch-only repository payload is rejected. Repository updates can reset omitted build command and publish directory settings, so restore their previous values with a narrow `body.build_settings` patch and verify the complete readback. This project uses `cmd: "npm run build"` and `dir: ".next"`. The API can accept `body.build_settings.repo_branch` without changing the production branch. Verify `build_settings.repo_branch`, repository connection, build command, publish directory, allowlist and current publish lock after any update. Branch-deploy allowlists use `body.build_settings.allowed_branches`. Never send a whole site response back as the update body. Environment variables use their dedicated API; `updateEnvVar` replaces all contextual values, whereas `setEnvVarValue` changes one value. Avoid broad `env:import` operations that overwrite production/preview contexts. Preserve PostHog, forms and other existing secrets without printing them.

### Marketplace search and campaign checks

Run `node scripts/audit-discovery.mjs --port 4333` against a production-mode loopback build with the local fleet fixture. It walks the whole sitemap and checks canonical URLs, private exclusions, titles, headings, descriptions, sharing cards, JSON-LD and robots rules. Use `--expect-cars 215` only when testing that specific fixture. The `--public` mode samples a maximum of eight pages plus robots and the sitemap on the canonical domain. It does not render JavaScript, request every image, send forms or follow redirects.

Use [Drive's PostHog dashboard](https://us.posthog.com/project/703303/dashboard/2518200) for the rolling 30 days since the marketplace launched. Use [Search Console](https://search.google.com/search-console?resource_id=sc-domain%3Adriveexotiq.com) for Google impressions, clicks, sitemap processing and indexing. Cloudflare measures document loads independently. Do not combine those numbers into a conversion rate.

- Drive analytics requires consent on a production host. Anonymous IDs can reset on reload. No replay, free-text searches, contact details, raw referrers or arbitrary advertising identifiers belong in the event stream.
- Count `car_view` and `booking_handoff` with the pair `market` and `car_id`. The same slug can occur in both cities. The rate table counts one view per anonymous ID, market and listing and requires a subsequent click on that same car. The Tampa hero action is a storefront search. Command Center confirms reservation requests and their outcome.
- Use the campaign labels in `lib/analytics-attribution.ts`. For example, attach `?utm_source=instagram&utm_medium=paid_social&utm_campaign=miami_launch&utm_content=reel` to the Miami collection. The last approved set survives internal navigation for up to 30 minutes with analytics consent. The outbound booking host gets separate Drive referral tags and no inbound ad identifiers.
- Exercise the isolated real SDK with `POSTHOG_E2E_LOCAL_URL=http://127.0.0.1:4333 POSTHOG_E2E_FLEET=1 npx playwright test tests/browser/posthog-consent.spec.ts --trace=off` on the local production-mode build with synthetic credentials. The harness intercepts analytics and booking requests. Never point it at a customer-facing deployment.
