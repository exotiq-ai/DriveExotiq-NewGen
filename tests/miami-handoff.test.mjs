import assert from "node:assert/strict";
import { register } from "node:module";
import test from "node:test";
register("./preview-loader.mjs", import.meta.url);

const { handoffUrl, handoffLink } = await import("@/lib/miami/handoff");
const { setMiamiListingIds, safeAnalyticsProps } = await import("@/lib/analytics-privacy");

const rent = "https://book.exotiq.rent/";
const miami = rent + "miami/ferrari-purosangue-2/book";
const tampa = rent + "exotics-by-the-bay/2021-lamborghini-urus-2/book";
const storefront = rent + "exotics-by-the-bay";
const dates = "?start=2027-01-15&end=2027-01-17";

function browser(t) {
  const state = {
    location: {
      origin: "https://driveexotiq.com",
      pathname: "/florida",
      search: "?utm_campaign=private&utm_content=guest@example.test&phone=123&token=abc",
    },
    navigator: {},
    consent: true,
  };
  globalThis.window = state;
  globalThis.localStorage = {
    getItem: () => JSON.stringify({ functional: true, analytics: state.consent, timestamp: "sample" }),
  };
  t.after(() => {
    delete globalThis.window;
    delete globalThis.localStorage;
  });
  return state;
}

test("consented handoffs match each placement, preserve dates and keep incoming data out", (t) => {
  const state = browser(t);
  setMiamiListingIds(new Set(["ferrari-purosangue-2"]));
  for (const mode of ["assisted", "connected"]) {
    if (mode === "connected") state.location.origin = "https://www.driveexotiq.com";
    for (const [base, placement, campaign, content, market, event] of [
      [miami, "miami-detail", "miami", "detail", "miami", "Miami Marketplace"],
      [miami, "florida-card", "florida", "card", "miami", "Florida Marketplace"],
      [tampa, "florida-card", "florida", "card", "tampa", "Florida Marketplace"],
      [storefront, "tampa-hero", "tampa", "hero", "tampa", "Tampa Marketplace"],
    ]) {
      for (const query of ["", dates]) {
        const calls = [];
        const tagged = new URL(handoffUrl(base + query, mode, placement, (...args) => calls.push(args)));
        assert.equal(tagged.origin + tagged.pathname, base);
        assert.deepEqual(Object.fromEntries(tagged.searchParams), {
          ...Object.fromEntries(new URLSearchParams(query)),
          utm_source: "driveexotiq",
          utm_medium: "referral",
          utm_campaign: campaign,
          utm_content: content,
        });
        assert.deepEqual(calls, [[event, {
          action: base === storefront ? "search_submitted" : "booking_handoff",
          dated: query ? "yes" : "no",
          outbound_campaign: campaign,
          outbound_content: content,
          outbound_market: market,
          ...(base === miami ? { car_id: "ferrari-purosangue-2" } : {}),
        }]]);
        assert.deepEqual(safeAnalyticsProps(calls[0][1]), calls[0][1]);
      }
    }
  }
  assert.deepEqual(safeAnalyticsProps({ outbound_market: "Orlando, FL", utm_source: "untrusted" }), {});
});

test("no handoff attribution outside production, with denied or missing consent, GPC or DNT", (t) => {
  const capture = t.mock.fn();
  const check = (mode = "assisted") => {
    assert.equal(handoffUrl(tampa + dates, mode, "florida-card", capture), tampa + dates);
    assert.equal(capture.mock.callCount(), 0);
  };
  check(); // Server render.
  const state = browser(t);
  check("off");
  check("preview");
  for (const signal of [{ globalPrivacyControl: true }, { doNotTrack: "1" }]) {
    state.navigator = signal;
    check();
  }
  state.navigator = {};
  for (const value of [false, undefined, "true"]) {
    state.consent = value;
    check("connected");
  }
  state.consent = true;
  for (const origin of ["http://localhost:4318", "https://review.netlify.app", "https://driveexotiq.com.test"]) {
    state.location.origin = origin;
    check();
  }
});

test("only native activations get current consent and restore a clean copyable link", async (t) => {
  const state = browser(t);
  const handlers = handoffLink(miami, "assisted", "miami-detail");
  const link = { href: miami };
  const click = { currentTarget: link, type: "click", button: 0 };
  handlers.onClick({ ...click, defaultPrevented: true });
  handlers.onAuxClick({ ...click, type: "auxclick", button: 2 });
  assert.equal(link.href, miami);
  state.consent = false;
  handlers.onClick(click);
  assert.equal(link.href, miami);
  state.consent = true;
  handlers.onClick(click);
  assert.match(link.href, /utm_content=detail/);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(link.href, miami);
  handlers.onAuxClick({ ...click, type: "auxclick", button: 1 });
  assert.match(link.href, /utm_content=detail/);
  link.href = miami + dates;
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(link.href, miami + dates);
});
