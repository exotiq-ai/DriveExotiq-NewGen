import type { PostHog, PostHogConfig, CaptureResult } from "posthog-js";
import { analyticsAdminPath, analyticsEvents, analyticsPath, safeAnalyticsProps } from "@/lib/analytics-privacy";
import { acquisition, createCampaignAttribution } from "@/lib/analytics-attribution";

type Config = { key: string; host: string; environment: "production" | "preview" };
type State = { consent: boolean; ready: boolean; pathname: string; origin: string; privacySignal?: boolean; search?: string; referrer?: string };
type Client = Pick<PostHog, "init" | "capture" | "set_config" | "opt_in_capturing" | "opt_out_capturing" | "reset" | "stopSessionRecording">;

/** Browser privacy signals override a previously saved analytics choice. */
export function analyticsPrivacyBlocked(signal?: { globalPrivacyControl?: boolean; doNotTrack?: string | null }): boolean {
  return signal?.globalPrivacyControl === true || signal?.doNotTrack === "1";
}

export function productionAnalyticsOrigin(origin: string): boolean {
  return origin === "https://driveexotiq.com" || origin === "https://www.driveexotiq.com";
}

export function analyticsConfig(input: { preview: boolean; production: boolean; key?: string; previewKey?: string; region?: string }): Config | null {
  const key = input.preview ? input.previewKey : input.key;
  if (!key || !/^phc_[A-Za-z0-9_-]+$/.test(key) || (!input.preview && !input.production)) return null;
  if (input.region !== "us" && input.region !== "eu") return null;
  return { key, host: `https://${input.region}.i.posthog.com`, environment: input.preview ? "preview" : "production" };
}

/** Owns one SDK instance. Loading itself is behind consent and initial-page work. */
export function createAnalyticsRuntime(config: Config | null, state: () => State, load: () => Promise<Client> = async () => (await import("posthog-js")).default) {
  let client: Client | undefined;
  let pending: Promise<void> | undefined;
  let active = false;
  let lastPage: string | undefined;
  let loadFailed = false;
  let entryPage: string | undefined;
  const observers = new Set<() => void>();
  const campaign = createCampaignAttribution();
  const allowed = (current: State) => {
    return Boolean(config && current.consent && !current.privacySignal && !analyticsAdminPath(current.pathname) &&
      (config.environment === "preview" || productionAnalyticsOrigin(current.origin)));
  };
  const eligible = (current = state()) => current.ready && allowed(current);
  const safeUrl = (raw: string) => {
    try {
      const { origin } = state();
      const url = new URL(raw, origin);
      return url.origin === origin ? `${url.origin}${analyticsPath(url.pathname)}` : "";
    } catch { return ""; }
  };
  const beforeSend = (event: CaptureResult | null): CaptureResult | null => {
    const current = state();
    if (!event || !active || !eligible(current)) return null;
    if (!analyticsEvents.has(event.event) && !["$pageview", "$pageleave"].includes(event.event)) return null;
    const raw = event.properties || {};
    const currentUrl = typeof raw.$current_url === "string" && safeUrl(raw.$current_url) || `${current.origin}${analyticsPath(current.pathname)}`;
    const tags = campaign.properties();
    const properties: Record<string, unknown> = {
      ...safeAnalyticsProps(raw), ...tags, environment: config!.environment,
      ...acquisition(current.origin, current.referrer || "", tags),
      entry_page: entryPage,
      ...(event.event === "$pageview" && raw.is_entry === "yes" ? { is_entry: "yes" } : {}),
      // Required SDK ingestion metadata, sourced from config rather than event input.
      token: config!.key,
      $process_person_profile: false,
      $current_url: currentUrl,
      $pathname: new URL(currentUrl).pathname,
    };
    // Keep only known SDK metadata and anonymous SDK-generated IDs, not $set/person data.
    for (const key of ["$browser", "$browser_version", "$os", "$os_version", "$device_type", "$lib", "$lib_version", "$event_type"]) {
      if (typeof raw[key] === "string" && /^[a-zA-Z0-9 ._-]{1,60}$/.test(raw[key])) properties[key] = raw[key];
    }
    for (const key of ["distinct_id", "$device_id", "$session_id", "$window_id", "$pageview_id"]) {
      if (typeof raw[key] === "string" && /^[a-f0-9-]{16,64}$/i.test(raw[key])) properties[key] = raw[key];
    }
    for (const key of ["$viewport_height", "$viewport_width", "$screen_height", "$screen_width", "$time",
      "$session_duration", "$prev_pageview_duration", "$prev_pageview_max_scroll", "$prev_pageview_max_scroll_percentage",
      "$prev_pageview_last_scroll", "$prev_pageview_last_scroll_percentage"]) {
      if (typeof raw[key] === "number" && Number.isFinite(raw[key])) properties[key] = raw[key];
    }
    // CaptureResult can also include top-level $set/$set_once and $unset.
    return { uuid: event.uuid, event: event.event, timestamp: event.timestamp, properties };
  };

  const options: Partial<PostHogConfig> = {
    api_host: config?.host,
    defaults: "2026-08-30",
    capture_pageview: false,
    capture_pageleave: true,
    capture_heatmaps: false,
    autocapture: false,
    mask_all_text: true,
    mask_all_element_attributes: true,
    persistence: "memory",
    disable_persistence: true,
    opt_out_capturing_by_default: true,
    opt_out_persistence_by_default: true,
    cross_subdomain_cookie: false,
    person_profiles: "never",
    respect_dnt: true,
    ip: false,
    save_referrer: false,
    store_google: false,
    disable_capture_url_hashes: true,
    get_current_url: safeUrl,
    disable_surveys: true,
    capture_exceptions: false,
    capture_performance: false,
    capture_dead_clicks: false,
    enable_recording_console_log: false,
    disable_session_recording: true,
    advanced_disable_feature_flags: true,
    before_send: beforeSend,
  };

  const stop = () => {
    entryPage = undefined;
    if (!active || !client) return;
    active = false;
    lastPage = undefined;
    client.set_config({ capture_heatmaps: false, autocapture: false, capture_pageleave: false });
    client.stopSessionRecording();
    client.opt_out_capturing();
    client.reset(true);
    client.opt_out_capturing();
  };
  const page = () => {
    const { origin, pathname } = state();
    if (pathname !== lastPage) {
      const first = lastPage === undefined;
      lastPage = pathname;
      client?.capture("$pageview", { $current_url: `${origin}${analyticsPath(pathname)}`, ...(first ? { is_entry: "yes" } : {}) });
    }
  };
  return {
    async sync() {
      const current = state();
      if (!allowed(current)) {
        if (!current.consent || current.privacySignal) campaign.clear();
        stop(); return;
      }
      // Save only approved labels on a consented landing, before fast internal navigation
      // can strip its tags. Loading the SDK still waits for initial page work.
      entryPage ??= analyticsPath(current.pathname);
      campaign.capture(current.search);
      if (!current.ready || loadFailed) return;
      if (!client) {
        if (!pending) pending = (async () => {
          try {
            const sdk = await load();
            if (!eligible()) return;
            client = sdk;
            sdk.init(config!.key, options);
          } catch { loadFailed = true; }
          finally { pending = undefined; }
        })();
        await pending;
      }
      if (!eligible() || !client) return;
      if (!active) {
        active = true;
        client.set_config({ capture_heatmaps: false, autocapture: false, capture_pageleave: true, disable_session_recording: true });
        client.opt_in_capturing({ captureEventName: false });
      }
      page();
      for (const observer of observers) {
        observers.delete(observer);
        observer();
      }
    },
    // Only observe a currently mounted view. Do not queue clicks or replay views
    // of pages that were closed before consent or while the SDK was loading.
    whenReady(observer: () => void) {
      if (active && eligible() && state().pathname === lastPage) observer();
      else observers.add(observer);
      return () => { observers.delete(observer); };
    },
    capture(event: string, props?: Record<string, string | number>) {
      if (!active || !eligible() || !analyticsEvents.has(event)) return;
      const safe = safeAnalyticsProps(props);
      // Dispatch outbound events immediately. Keep the SDK’s keepalive and retry support.
      client?.capture(event, safe, safe.outbound_market ? { send_instantly: true } : undefined);
    },
    stop,
  };
}
