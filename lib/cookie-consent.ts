export type CookieCategory = 'functional' | 'analytics' | 'marketing';

export interface CookiePreferences {
  functional: boolean;
  analytics: boolean;
  marketing?: boolean;
  timestamp: string;
}

export const CONSENT_KEY = 'driveexotiq_cookie_consent';

// In private or quota-limited browsers a failed write must still honor a refusal.
let inMemory: CookiePreferences | undefined;

export function getConsentPreferences(): CookiePreferences | null {
  if (typeof window === 'undefined') return null;
  if (inMemory) return inMemory;
  try {
    const stored = localStorage.getItem(CONSENT_KEY);
    if (!stored) return null;
    const prefs = JSON.parse(stored);
    if (!prefs || typeof prefs.functional !== 'boolean' || typeof prefs.analytics !== 'boolean' || typeof prefs.timestamp !== 'string') return null;
    return { ...prefs, marketing: prefs.marketing === true } as CookiePreferences;
  } catch {
    return null;
  }
}

export function setConsentPreferences(prefs: Omit<CookiePreferences, 'timestamp'>): boolean {
  if (typeof window === 'undefined') return false;
  const full: CookiePreferences = {
    ...prefs,
    marketing: prefs.marketing === true,
    timestamp: new Date().toISOString(),
  };
  try {
    localStorage.setItem(CONSENT_KEY, JSON.stringify(full));
    inMemory = undefined;
  } catch {
    inMemory = full;
    // A full store might still allow deleting an older grant.
    try { localStorage.removeItem(CONSENT_KEY); } catch { /* Storage unavailable. */ }
  }
  window.dispatchEvent(new CustomEvent('cookie-consent-changed', { detail: full }));
  return !inMemory;
}

export function acceptAll(): void {
  setConsentPreferences({ functional: true, analytics: true, marketing: true });
}

export function rejectNonEssential(): void {
  setConsentPreferences({ functional: false, analytics: false, marketing: false });
}

export function hasConsented(): boolean {
  return getConsentPreferences() !== null;
}

export function clearConsent(): void {
  if (typeof window === 'undefined') return;
  inMemory = undefined;
  try { localStorage.removeItem(CONSENT_KEY); } catch { /* Storage unavailable. */ }
  window.dispatchEvent(new CustomEvent('cookie-consent-changed', { detail: null }));
}

/** Configured preview builds need the same consent opportunity as production. */
export function shouldPromptConsent(preview: boolean, analyticsEnabled: boolean, consented: boolean) {
  return !consented && (!preview || analyticsEnabled);
}
