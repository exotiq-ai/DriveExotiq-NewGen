/** Fixed campaign labels only: never persist arbitrary query values or visitor IDs. */
const labels: Record<string, ReadonlySet<string>> = {
  utm_source: new Set(['linktree', 'instagram', 'facebook', 'google', 'newsletter', 'business_card',
    'meta', 'bing', 'tiktok', 'youtube', 'linkedin', 'x', 'reddit', 'exotiq', 'partner',
    'chatgpt', 'chatgpt.com', 'perplexity', 'claude', 'gemini', 'copilot', 'grok']),
  utm_medium: new Set(['referral', 'social', 'organic_social', 'paid_social', 'cpc', 'email', 'qr',
    'organic', 'paid_search', 'ppc', 'paid', 'display', 'ai']),
  utm_campaign: new Set(['profile_hub', 'business_card', 'launch', 'community', 'marketplace', 'miami_pilot',
    'miami', 'tampa', 'florida', 'miami_launch', 'tampa_launch', 'florida_launch', 'brand', 'retargeting']),
  utm_content: new Set(['drivers', 'operators', 'investors', 'miami_beach', 'design_district', 'brickell',
    'bio', 'story', 'reel', 'feed', 'video', 'carousel', 'search', 'collection', 'vehicle', 'concierge']),
};
type Tags = Record<string, string>;
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem' | 'removeItem'>;
const key = 'driveexotiq_campaign_v1';
const lifetime = 30 * 60 * 1000;

// Match domain boundaries and return only known labels. Referrer URLs, unrecognized
// hostnames, search terms and per-click advertising identifiers never leave the browser.
const sources = {
  ai: ['chatgpt.com', 'chat.openai.com', 'perplexity.ai', 'claude.ai', 'gemini.google.com',
    'copilot.microsoft.com', 'grok.com', 'meta.ai'],
  search: ['google.com', 'google.ca', 'google.co.uk', 'google.com.br', 'google.de', 'google.fr',
    'google.es', 'google.com.mx', 'google.co.in', 'bing.com', 'duckduckgo.com', 'search.yahoo.com',
    'search.brave.com', 'ecosia.org'],
  social: ['facebook.com', 'instagram.com', 'linkedin.com', 't.co', 'x.com', 'twitter.com',
    'tiktok.com', 'youtube.com', 'youtu.be', 'reddit.com', 'pinterest.com', 'threads.com', 'snapchat.com'],
  referral: ['exotiq.rent', 'linktr.ee', 'whatsapp.com', 'wa.me'],
};

function sourceOf(origin: string, referrer: string) {
  if (!referrer) return { channel: 'direct', domain: 'direct' };
  try {
    const url = new URL(referrer);
    if (url.origin === origin || ['https://driveexotiq.com', 'https://www.driveexotiq.com'].includes(url.origin)) {
      return { channel: 'internal', domain: 'internal' };
    }
    if (url.protocol === 'https:' || url.protocol === 'http:') {
      for (const [channel, hosts] of Object.entries(sources)) {
        const domain = hosts.find(host => url.hostname === host || url.hostname.endsWith('.' + host));
        if (domain) return { channel, domain };
      }
    }
    return { channel: 'referral', domain: 'other' };
  } catch { return { channel: 'direct', domain: 'direct' }; }
}

export function acquisition(origin: string, referrer: string, tags: Tags) {
  const source = sourceOf(origin, referrer);
  const { utm_medium: medium, utm_source: provider } = tags;
  let channel = source.channel;
  if (['cpc', 'ppc', 'paid', 'paid_social', 'paid_search', 'display'].includes(medium)) channel = 'paid';
  else if (medium === 'email' || medium === 'qr') channel = medium;
  else if (medium === 'social' || medium === 'organic_social') channel = 'social';
  else if (medium === 'ai' || ['chatgpt', 'chatgpt.com', 'perplexity', 'claude', 'gemini', 'copilot', 'grok'].includes(provider)) channel = 'ai';
  else if (medium === 'referral' && channel !== 'ai') channel = 'referral';
  else if (['instagram', 'facebook', 'meta', 'tiktok', 'youtube', 'linkedin', 'x', 'reddit'].includes(provider)) channel = 'social';
  else if (provider === 'google' || provider === 'bing') channel = 'search';
  return { acquisition_channel: channel, referring_domain: source.domain };
}

export function cleanCampaignTags(raw: unknown): Tags {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  return Object.fromEntries(Object.entries(raw).filter(([name, value]) =>
    typeof value === 'string' && Object.prototype.hasOwnProperty.call(labels, name) && labels[name].has(value)
  ));
}

/** Call capture only with analytics consent; clear on refusal or revocation. */
export function createCampaignAttribution(
  getStorage: () => Storage | undefined = () => typeof window === 'undefined' ? undefined : window.sessionStorage,
  now = Date.now,
) {
  let current: { tags: Tags; expires: number } | undefined;
  const storage = () => { try { return getStorage(); } catch { return undefined; } };
  const clear = () => { current = undefined; try { storage()?.removeItem(key); } catch { /* Storage may be blocked. */ } };
  const properties = (): Tags => {
    if (current && current.expires <= now()) clear();
    return { ...current?.tags };
  };
  return {
    capture(search = '') {
      const params = new URLSearchParams(search);
      const tags = cleanCampaignTags(Object.fromEntries(Object.keys(labels).flatMap(name => {
        const values = params.getAll(name);
        return values.length === 1 ? [[name, values[0].toLowerCase()]] : [];
      })));
      if (Object.keys(tags).length) {
        // Last explicitly tagged visit wins; untagged internal navigation preserves it.
        current = { tags, expires: now() + lifetime };
        try { storage()?.setItem(key, JSON.stringify(current)); } catch { /* Keep memory fallback. */ }
      } else if (!current) {
        try {
          const saved = JSON.parse(storage()?.getItem(key) || 'null');
          if (saved && typeof saved.expires === 'number' && saved.expires > now() && saved.expires <= now() + lifetime) {
            current = { tags: cleanCampaignTags(saved.tags), expires: saved.expires };
          } else clear();
        } catch { clear(); }
      }
      return properties();
    },
    properties,
    clear,
  };
}
