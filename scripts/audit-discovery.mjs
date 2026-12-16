// GET-only audit of the published marketplace build. No scripts, assets, links
// or redirects are followed. Output uses sitemap positions, never page contents.
// node scripts/audit-discovery.mjs [--port 4333] [--expect-cars 215]
// node scripts/audit-discovery.mjs --public    # two manifests + at most eight pages
import { parseArgs } from "node:util";

const site = "https://driveexotiq.com";
const fields = ["title", "description", "h1", "canonical", "og:title", "twitter:title"];
const errors = new Map();
const warnings = new Map();

function report(bucket, message, ref) {
  const hit = bucket.get(message) ?? { count: 0, examples: [] };
  hit.count++;
  if (hit.examples.length < 4) hit.examples.push(ref);
  bucket.set(message, hit);
}

function family(path) {
  if (path === "/") return "home";
  if (/^\/(miami|florida)$/.test(path)) return "collection";
  if (/^\/miami\/journal\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(path)) return "journal";
  if (/^\/miami\/(?!garage$|concierge$|journal$|request-city$)[a-z0-9]+(?:-[a-z0-9]+)*$/.test(path)) return "vehicle";
  if (/^\/blog\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(path)) return "article";
  if (/^\/(tour|drives|sponsor|blog|apply)$/.test(path)) return "community";
  if (/^\/(privacy|terms|cookies|sms|dmca)$/.test(path)) return "policy";
}

function decode(text) {
  const entities = { amp: "&", quot: '"', apos: "'", "#x27": "'", "#39": "'", lt: "<", gt: ">" };
  return text.replace(/&(amp|quot|apos|#x27|#39|lt|gt);/g, (_, key) => entities[key]).trim();
}

function validImage(value) {
  if (!value || !URL.canParse(value)) return false;
  const url = new URL(value);
  return !url.search && !url.hash && !url.username && !url.password &&
    (url.href.startsWith(site + "/media/") || url.href === site + "/og-image.jpg" ||
      url.href.startsWith("https://qdvevfplstxatlqchezx.supabase.co/storage/v1/object/public/vehicle-photos/"));
}

function sitemap(xml, expectedCars) {
  if (!/<urlset\s[^>]*xmlns="http:\/\/www.sitemaps.org\/schemas\/sitemap\/0.9"/.test(xml) ||
      !/<\/urlset>\s*$/.test(xml) || /<!DOCTYPE|&(?!amp;|apos;|quot;|gt;|lt;|#\d+;|#x[\da-f]+;)/i.test(xml))
    throw new Error("invalid sitemap envelope or escaping");
  const entries = [...xml.matchAll(/<url>\s*([\s\S]*?)<\/url>/g)];
  if (!entries.length || entries.length !== (xml.match(/<loc>/g) ?? []).length ||
      entries.length !== (xml.match(/<url>/g) ?? []).length || entries.length > 50000)
    throw new Error("invalid sitemap URL count");
  const routes = new Map();
  let images = 0;
  for (const [i, [, item]] of entries.entries()) {
    const loc = decode(item.match(/<loc>([^<]+)<\/loc>/)?.[1] ?? "");
    const path = loc === site ? "/" : loc.slice(site.length);
    const group = family(path);
    // Only known, canonical public routes can become requests, even on localhost.
    if (!group || (loc !== site && loc !== site + path)) throw new Error("invalid/private URL at entry " + (i + 1));
    if (routes.has(path)) throw new Error("duplicate sitemap URL at entry " + (i + 1));
    const ref = group + "#" + (i + 1);
    const photos = [...item.matchAll(/<image:loc>([^<]+)<\/image:loc>/g)].map((m) => decode(m[1]));
    if (photos.length !== (item.match(/<image:image>/g) ?? []).length ||
        photos.some((src) => !validImage(src)) || new Set(photos).size !== photos.length ||
        (group === "vehicle" && !photos.length)) report(errors, "invalid sitemap image set", ref);
    images += photos.length;
    routes.set(path, { path, group, ref });
  }
  for (const path of ["/", "/miami", "/florida", "/tour", "/drives", "/sponsor", "/blog", "/apply",
    "/privacy", "/terms", "/cookies", "/sms", "/dmca"])
    if (!routes.has(path)) report(errors, "missing required route", path);
  const pages = [...routes.values()];
  const counts = Object.fromEntries(["vehicle", "journal", "article"].map((name) =>
    [name, pages.filter(({ group }) => group === name).length]));
  for (const [name, count] of Object.entries(counts)) if (!count) report(errors, "missing family", name);
  if (expectedCars !== undefined && counts.vehicle !== expectedCars) report(errors, "unexpected vehicle count", "sitemap");
  console.log({ sitemapPages: pages.length, sitemapImages: images, ...counts });
  return pages;
}

function robots(text, pages) {
  const source = text.replace(/#.*$/gm, "").trim();
  if (!source.split(/\r?\n/).some((line) => line.replace(/\s/g, "") === "Sitemap:" + site + "/sitemap.xml"))
    report(errors, "missing sitemap directive", "robots.txt");
  const agents = new Map();
  let active = [];
  for (const line of source.split(/\r?\n/)) {
    const directive = line.match(/^(user-agent|disallow|allow):\s*(.*)$/i);
    if (!directive) continue;
    const key = directive[1].toLowerCase();
    const value = directive[2].trim();
    if (key === "user-agent") {
      if (active.length) active = [];
      agents.set(value.toLowerCase(), active);
    } else if (value) {
      if (/[*$]/.test(value)) report(errors, "unsupported robots pattern", "robots.txt");
      active.push({ value, allow: key === "allow" });
    }
  }
  if (!agents.has("*")) report(errors, "missing wildcard policy", "robots.txt");
  // The CDN adds independent disallows for model-training crawlers. Test
  // public search and retrieval only, including their wildcard fallback.
  const search = ["*", "googlebot", "googlebot-image", "bingbot", "oai-searchbot", "chatgpt-user",
    "claude-searchbot", "claude-user", "perplexitybot", "perplexity-user"];
  for (const rules of new Set(search.map((agent) => agents.get(agent) ?? agents.get("*") ?? []))) {
    const allowed = (path) => rules.filter((rule) => path.startsWith(rule.value))
      .sort((a, b) => b.value.length - a.value.length || Number(b.allow) - Number(a.allow))[0]?.allow ?? true;
    if (allowed("/admin") || allowed("/api/")) report(errors, "private robots exclusion missing", "robots.txt");
    for (const { path, ref } of pages) if (!allowed(path)) report(errors, "blocked by robots.txt", ref);
  }
}

function attrs(tag) {
  return Object.fromEntries([...tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)]
    .map(([, key, a, b]) => [key.toLowerCase(), decode(a ?? b)]));
}

function inspect({ path, group, ref }, html, headers, live) {
  const fail = (message) => report(errors, message, ref);
  const schema = [];
  // Inspect real server tags, excluding serialized RSC payloads and SVG titles.
  const markup = html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (_, raw, body) => {
    if (attrs(raw).type === "application/ld+json") {
      try {
        const parsed = JSON.parse(body);
        const docs = Array.isArray(parsed) ? parsed : [parsed];
        if (!docs.length || docs.some((doc) => doc?.["@context"] !== "https://schema.org" || !doc["@type"]))
          fail("incomplete JSON-LD");
        schema.push(...docs);
      } catch { fail("invalid JSON-LD"); }
    }
    return "";
  }).replace(/<(svg|style|template)\b[^>]*>[\s\S]*?<\/\1>|<!--[\s\S]*?-->/gi, "");
  const metas = (markup.match(/<meta\b[^>]*>/gi) ?? []).map(attrs);
  const meta = (key) => metas.filter((m) => (m.name ?? m.property)?.toLowerCase() === key).map((m) => m.content);
  const one = (name, values) => {
    if (values.length !== 1 || !values[0]?.trim()) fail("missing or duplicate " + name);
    return values[0] ?? "";
  };
  const content = (tag) => one(tag, [...markup.matchAll(new RegExp("<" + tag + "\\b[^>]*>([\\s\\S]*?)</" + tag + ">", "gi"))]
    .map((m) => decode(m[1].replace(/<[^>]+>/g, "")).replace(/\s+/g, " ")));
  const canonical = one("canonical", (markup.match(/<link\b[^>]*>/gi) ?? []).map(attrs)
    .filter((link) => link.rel === "canonical").map((link) => link.href));
  const matches = (url) => url === site + path || (path === "/" && url === site);
  if (!matches(canonical)) fail("canonical mismatch");
  // middleware.ts deliberately marks every document on a non-production
  // review host noindex. Only that exact header is expected, only on loopback.
  const header = headers.get("x-robots-tag");
  const protectedLocal = !live && header === "noindex, nofollow";
  const directives = [protectedLocal ? "" : header, ...meta("robots"), ...meta("googlebot"), ...meta("bingbot")];
  if (/\b(noindex|nofollow|none)\b/i.test(directives.join(" "))) fail("indexing or following blocked");
  const row = { title: content("title"), h1: content("h1"), canonical, description: one("description", meta("description")) };
  for (const name of ["og:title", "og:description", "og:type", "og:url", "og:image", "twitter:card",
    "twitter:title", "twitter:description", "twitter:image"]) {
    row[name] = one(name, meta(name));
    if (name.endsWith(":image") && !validImage(row[name])) fail("invalid " + name);
  }
  if (!matches(row["og:url"])) fail("OG URL mismatch");
  const has = (type) => schema.find((doc) => doc?.["@type"] === type);
  if (!has("Organization") || !has("WebSite")) fail("missing site schema");
  if (group === "article" && (!has("BlogPosting") || !has("BreadcrumbList"))) fail("missing article schema");
  const expected = { home: "WebPage", journal: "WebPage", collection: "CollectionPage", vehicle: "ItemPage" }[group];
  if (expected) {
    const page = has(expected);
    const entity = { vehicle: "Car", journal: "Article", collection: "ItemList" }[group];
    if (!matches(page?.url) || (entity && page?.mainEntity?.["@type"] !== entity) ||
        (path !== "/" && page?.breadcrumb?.["@type"] !== "BreadcrumbList")) fail("invalid page schema");
  }
  return { ...row, protectedLocal };
}

function summarize(rows) {
  const groups = [...new Set(rows.map((row) => row.group))].sort();
  const protectedPages = rows.filter((row) => row.protectedLocal).length;
  if (protectedPages) console.log("Expected loopback noindex header on", protectedPages, "pages");
  for (const field of ["title", "description"]) {
    const seen = new Set();
    for (const row of rows) {
      const value = row[field].toLowerCase();
      if (value && seen.has(value)) report(warnings, "repeated " + field, row.ref);
      seen.add(value);
    }
  }
  console.log("Decoded HTML bytes and repeated metadata values beyond the first occurrence");
  console.table([...groups, "total"].map((family) => {
    const group = rows.filter((row) => family === "total" || row.group === family);
    const sizes = group.map((row) => row.bytes).sort((a, b) => a - b);
    // Counts represent extra pages beyond the first occurrence of each value.
    const duplicates = fields.map((field) => {
      const values = group.map((row) => row[field]?.toLowerCase()).filter(Boolean);
      return [field + " repeats", values.length - new Set(values).size];
    });
    const middle = Math.floor(sizes.length / 2);
    const median = sizes.length % 2 ? sizes[middle] : Math.round((sizes[middle - 1] + sizes[middle]) / 2);
    return { family, pages: sizes.length, htmlBytes: sizes.reduce((total, n) => total + n, 0),
      medianBytes: median || 0, maxBytes: sizes.at(-1) ?? 0,
      ...Object.fromEntries(duplicates) };
  }));
  for (const [label, bucket] of [["warning", warnings], ["error", errors]]) {
    for (const [issue, { count, examples }] of bucket) console.log(label, issue, count, examples.join(", "));
  }
  console.log(errors.size ? "FAIL" : "PASS", "with", warnings.size, "warning categories");
  if (errors.size) process.exitCode = 1;
}

async function audit(options) {
  const live = Boolean(options.public);
  const port = Number(options.port ?? 4333);
  const expected = options["expect-cars"] === undefined ? undefined : Number(options["expect-cars"]);
  if ((live && options.port) || !Number.isInteger(port) || port < 1 || port > 65535 ||
      (expected !== undefined && (!Number.isInteger(expected) || expected < 1))) throw new Error("invalid arguments");
  const base = live ? site : "http://127.0.0.1:" + port;
  console.log(live ? "Limited public sample" : "Full loopback audit", base);
  async function read(path, type) {
    const response = await fetch(base + path, {
      redirect: "manual", signal: AbortSignal.timeout(20000),
      headers: { "user-agent": "DriveExotiqDiscoveryAudit/1.0" },
    });
    if (response.status !== 200 || !type.test(response.headers.get("content-type") ?? "")) {
      await response.body?.cancel();
      throw new Error(response.status === 200 ? "incorrect content type" : "HTTP " + response.status);
    }
    const body = await response.text();
    return { body, headers: response.headers };
  }
  const pages = sitemap((await read("/sitemap.xml", /xml/i)).body, expected);
  robots((await read("/robots.txt", /text\/plain/i)).body, pages);
  // On production inspect only one representative per family and both collections.
  const sample = ["/", "/miami", "/florida"].map((path) => pages.find((page) => page.path === path));
  for (const group of ["vehicle", "journal", "article", "community", "policy"])
    sample.push(pages.find((page) => page.group === group));
  const queue = live ? sample.filter(Boolean).slice(0, 8) : pages;
  const rows = [];
  let next = 0;
  async function worker() {
    while (next < queue.length) {
      const index = next++;
      const page = queue[index];
      try {
        const { body, headers } = await read(page.path, /text\/html/i);
        const data = inspect(page, body, headers, live);
        rows[index] = { group: page.group, ref: page.ref, bytes: Buffer.byteLength(body), ...data };
      } catch (err) {
        const issue = /^HTTP \d{3}$|^incorrect content type$/.test(err.message) ? err.message : "page audit failed";
        report(errors, issue, page.ref);
      }
    }
  }
  await Promise.all(Array.from({ length: live ? 1 : 4 }, worker));
  summarize(rows.filter(Boolean));
}

try {
  const { values } = parseArgs({ options: {
    public: { type: "boolean" }, port: { type: "string" }, "expect-cars": { type: "string" },
  } });
  await audit(values);
} catch (err) {
  // Fetch/JSON errors can echo arbitrary URLs or response snippets.
  const issue = /^(invalid sitemap (envelope or escaping|URL count)|invalid arguments|(duplicate sitemap URL|invalid\/private URL) at entry \d+|HTTP \d{3}|incorrect content type)$/.test(err.message)
    ? err.message : "check the arguments, server and discovery files";
  console.error("Discovery audit failed —", issue);
  process.exitCode = 1;
}
