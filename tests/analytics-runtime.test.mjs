import { register } from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';
register('./preview-loader.mjs', import.meta.url);

const runtimeModule = await import('../lib/analytics-runtime.ts').catch(() => ({}));
const config = { key: 'phc_test', host: 'https://eu.i.posthog.com', environment: 'production' };

function fixture(selected = config) {
  const state = { consent: false, pathname: '/apply', origin: 'https://driveexotiq.com', ready: true };
  const calls = [];
  let options;
  let loads = 0;
  const sdk = {
    init(key, settings) { calls.push(['init', key]); options = settings; return sdk; },
    capture(event, props, transport) { const result = options.before_send({ event, properties: props }); if (result) calls.push(['event', result, transport]); },
    set_config(settings) { calls.push(['config', settings]); },
    opt_in_capturing() { calls.push(['in']); },
    opt_out_capturing() { calls.push(['out']); },
    reset() { calls.push(['reset']); },
    startSessionRecording() { calls.push(['replay']); },
    stopSessionRecording() { calls.push(['stop']); },
  };
  assert.equal(typeof runtimeModule.createAnalyticsRuntime, 'function', 'consent-aware runtime must exist');
  const runtime = runtimeModule.createAnalyticsRuntime(selected, () => state, async () => { loads++; return sdk; });
  return { state, calls, runtime, options: () => options, loads: () => loads };
}

test('missing config, absent consent, deferred initial work and admin prevent SDK loading', async () => {
  const noKey = fixture(null); noKey.state.consent = true; await noKey.runtime.sync(); assert.equal(noKey.loads(), 0);
  const f = fixture(); await f.runtime.sync(); assert.equal(f.loads(), 0);
  f.state.consent = true; f.state.ready = false; await f.runtime.sync(); assert.equal(f.loads(), 0);
  f.state.ready = true; f.state.pathname = '/admin/leads'; await f.runtime.sync(); assert.equal(f.loads(), 0);
});

test('production capture loads only on the two HTTPS production origins', async () => {
  for (const origin of ['http://driveexotiq.com', 'https://driveexotiq.com.evil.example', 'https://driveexotiq-newgen.netlify.app', 'http://localhost:4318', '']) {
    const f = fixture(); f.state.consent = true; f.state.origin = origin;
    await f.runtime.sync();
    assert.equal(f.loads(), 0, origin);
    assert.deepEqual(f.calls, [], origin);
  }
  for (const origin of ['https://driveexotiq.com', 'https://www.driveexotiq.com']) {
    const f = fixture(); f.state.consent = true; f.state.origin = origin;
    await f.runtime.sync();
    assert.equal(f.calls.filter(c => c[0] === 'event').length, 1, origin);
  }
});

test('an explicitly configured preview can capture without using the production host gate', async () => {
  const f = fixture({ ...config, key: 'phc_preview', environment: 'preview' });
  f.state.consent = true; f.state.origin = 'https://review--driveexotiq-astra.netlify.app';
  await f.runtime.sync();
  const view = f.calls.find(c => c[0] === 'event')[1];
  assert.equal(view.properties.token, 'phc_preview');
  assert.equal(view.properties.environment, 'preview');
});

test('privacy signals block loading and immediately suppress an active visitor even before lifecycle sync', async () => {
  const blocked = fixture(); blocked.state.consent = true; blocked.state.privacySignal = true;
  await blocked.runtime.sync(); assert.equal(blocked.loads(), 0);
  const f = fixture(); f.state.consent = true; await f.runtime.sync();
  const count = f.calls.filter(c => c[0] === 'event').length;
  f.state.privacySignal = true;
  f.runtime.capture('Signup', { form: 'apply', status: 'stored' });
  assert.equal(f.calls.filter(c => c[0] === 'event').length, count);
  assert.equal(f.options().before_send({ event: '$pageleave', properties: {} }), null);
  await f.runtime.sync();
  assert.ok(f.calls.some(c => c[0] === 'out'));
});

test('GPC and Do Not Track independently override stored consent', () => {
  assert.equal(typeof runtimeModule.analyticsPrivacyBlocked, 'function');
  for (const signal of [{ globalPrivacyControl: true }, { doNotTrack: '1' }, { globalPrivacyControl: true, doNotTrack: '0' }]) {
    assert.equal(runtimeModule.analyticsPrivacyBlocked(signal), true);
  }
  for (const signal of [undefined, {}, { globalPrivacyControl: false, doNotTrack: '0' }, { doNotTrack: 'unspecified' }]) {
    assert.equal(runtimeModule.analyticsPrivacyBlocked(signal), false);
  }
});

test('consented collection remains memory-only and never enables recording, heatmaps or automatic events', async () => {
  const f = fixture(); f.state.consent = true; await f.runtime.sync();
  assert.equal(f.options().persistence, 'memory');
  assert.equal(f.options().disable_persistence, true);
  assert.equal(f.options().person_profiles, 'never');
  assert.equal(f.options().capture_heatmaps, false);
  assert.equal(f.options().autocapture, false);
  assert.equal(f.options().disable_session_recording, true);
  assert.equal(f.calls.some(c => c[0] === 'replay'), false);
  for (const c of f.calls.filter(c => c[0] === 'config')) {
    assert.notEqual(c[1].capture_heatmaps, true);
    assert.ok(!c[1].autocapture);
  }
  for (const event of ['$snapshot', '$$heatmap', '$autocapture', '$exception', 'unknown']) {
    assert.equal(f.options().before_send({ event, properties: { $snapshot_data: 'private', $heatmap_data: { '/': [{ x: 10 }] } } }), null, event);
  }
  f.runtime.capture('Signup', { form: 'apply', status: 'stored' });
  assert.ok(f.calls.some(c => c[0] === 'event' && c[1].event === 'Signup'));
});

test('consent starts once, route updates deduplicate pageviews, revoke stops and drops capture', async () => {
  const f = fixture(); f.state.consent = true;
  await f.runtime.sync(); await f.runtime.sync();
  assert.equal(f.loads(), 1);
  assert.equal(f.calls.filter(c => c[0] === 'event' && c[1].event === '$pageview').length, 1);
  f.state.pathname = '/tour'; await f.runtime.sync();
  assert.equal(f.calls.filter(c => c[0] === 'event' && c[1].event === '$pageview').length, 2);
  f.state.consent = false; await f.runtime.sync();
  assert.ok(f.calls.some(c => c[0] === 'stop')); assert.ok(f.calls.some(c => c[0] === 'out')); assert.ok(f.calls.some(c => c[0] === 'reset'));
  assert.ok(f.calls.some(c => c[0] === 'config' && c[1].capture_heatmaps === false && c[1].autocapture === false), 'revocation must discard heatmap collection, not just suppress its next upload');
  const count = f.calls.length; f.runtime.capture('Signup', { form: 'apply', status: 'stored' }); assert.equal(f.calls.length, count);
  assert.equal(f.options().before_send({ event: '$snapshot', properties: { $snapshot_data: 'secret' } }), null);
});

test('revocation during async import never initializes the SDK', async () => {
  let resolve; const state = { consent: true, ready: true, pathname: '/', origin: 'https://driveexotiq.com' };
  const calls = [];
  const runtime = runtimeModule.createAnalyticsRuntime(config, () => state, () => new Promise(r => { resolve = r; }));
  const pending = runtime.sync(); state.consent = false; await runtime.sync();
  resolve({ init() { calls.push('init'); } }); await pending; assert.deepEqual(calls, []);
});

test('SDK event boundary strips contact data, query strings and unknown properties', async () => {
  const f = fixture(); f.state.consent = true; await f.runtime.sync();
  const clean = f.options().before_send({ event: 'Signup',
    $set: { email: 'person@example.com' }, $set_once: { notes: 'private' }, $unset: ['private'],
    properties: {
    '$viewport_private': 123, $viewport_width: 1440,
    form: 'apply', status: 'stored', email: 'person@example.com', phone: '5551234567', intro: 'private',
    $current_url: 'https://driveexotiq.com/apply?email=person@example.com#secret',
    $referrer: 'https://example.com/?email=person@example.com',
    $set: { email: 'person@example.com' },
  } });
  assert.equal(clean.properties.$current_url, 'https://driveexotiq.com/apply');
  assert.equal(clean.properties.form, 'apply');
  assert.equal(clean.properties.$viewport_width, 1440);
  assert.equal(clean.properties.$viewport_private, undefined);
  assert.equal(clean.$set, undefined);
  assert.equal(clean.$set_once, undefined);
  assert.equal(clean.$unset, undefined);
  assert.equal(JSON.stringify(clean).includes('person@example.com'), false);
  assert.equal(JSON.stringify(clean).includes('5551234567'), false);
});

test('preview requires an explicit key and permits deliberate reuse with preview tagging', () => {
  assert.equal(runtimeModule.analyticsConfig({ preview: true, production: true, key: 'phc_prod', region: 'us' }), null);
  assert.deepEqual(runtimeModule.analyticsConfig({ preview: true, production: true, key: 'phc_prod', previewKey: 'phc_prod', region: 'us' }), { key: 'phc_prod', host: 'https://us.i.posthog.com', environment: 'preview' });
  assert.deepEqual(runtimeModule.analyticsConfig({ preview: true, production: true, key: 'phc_prod', previewKey: 'phc_preview', region: 'eu' }), { key: 'phc_preview', host: 'https://eu.i.posthog.com', environment: 'preview' });
  assert.equal(runtimeModule.analyticsConfig({ preview: false, production: false, key: 'phc_prod', region: 'us' }), null);
});

test('distinct detail routes count separately without sending their sensitive path segments', async () => {
  const f = fixture(); f.state.consent = true;
  f.state.pathname = '/journal/first-post'; await f.runtime.sync();
  f.state.pathname = '/journal/second-post'; await f.runtime.sync();
  const views = f.calls.filter(c => c[0] === 'event' && c[1].event === '$pageview');
  assert.equal(views.length, 2);
  assert.equal(views[1][1].properties.$pathname, '/journal/detail');
});

test('public page categories remain stable through repeated SDK sanitization', async () => {
  const { analyticsPath } = await import('../lib/analytics-privacy.ts');
  for (const [input, expected] of [
    ['/sms?phone=private', '/sms'], ['/dmca#private', '/dmca'],
    ['/miami/journal/private', '/miami/journal'], ['/miami/private', '/miami/detail'],
    ['/florida?search=private', '/florida'], ['/unknown/private', '/other'],
  ]) {
    assert.equal(analyticsPath(analyticsPath(input)), expected);
  }
});

test('pageleave retains the preceding safe URL', async () => {
  const f = fixture(); f.state.consent = true; await f.runtime.sync();
  f.state.pathname = '/tour';
  const event = f.options().before_send({ event: '$pageleave', properties: { $current_url: 'https://driveexotiq.com/apply?email=secret' } });
  assert.equal(event.properties.$current_url, 'https://driveexotiq.com/apply');
});

test('acquisition uses fixed channel categories without transmitting raw UTMs or referrer queries', async () => {
  const f = fixture(); f.state.consent = true;
  f.state.search = '?utm_medium=email&utm_campaign=person@example.com';
  f.state.referrer = 'https://example.com/?private=secret';
  await f.runtime.sync();
  const view = f.calls.find(c => c[0] === 'event')[1];
  assert.equal(view.properties.acquisition_channel, 'email');
  assert.equal(JSON.stringify(view).includes('person@example.com'), false);
});

test('Linktree campaign follows pageview, form start and stored success, but never bypasses consent', async () => {
  const f = fixture();
  f.state.pathname = '/';
  f.state.search = '?utm_source=linktree&utm_medium=referral&utm_campaign=profile_hub&utm_content=drivers';
  await f.runtime.sync(); assert.equal(f.calls.length, 0);
  f.state.consent = true; await f.runtime.sync();
  f.state.pathname = '/apply'; f.state.search = ''; await f.runtime.sync();
  f.runtime.capture('Form Start', { form: 'apply' });
  f.runtime.capture('Signup', { form: 'apply', status: 'stored' });
  const events = f.calls.filter(c => c[0] === 'event').map(c => c[1]);
  for (const e of events) {
    assert.equal(e.properties.utm_source, 'linktree');
    assert.equal(e.properties.utm_campaign, 'profile_hub');
    assert.equal(e.properties.utm_content, 'drivers');
    assert.equal(e.properties.acquisition_channel, 'referral');
  }
  f.state.consent = false; await f.runtime.sync();
  f.state.consent = true; await f.runtime.sync();
  assert.equal(f.calls.filter(c => c[0] === 'event').at(-1)[1].properties.utm_source, undefined);
});

test('unexpected collection payloads are removed even from a named event', async () => {
  const f = fixture(); f.state.consent = true; await f.runtime.sync();
  const event = f.options().before_send({ event: 'Signup', properties: { $snapshot_data: 'private', $heatmap_data: {
    'https://driveexotiq.com/apply?email=secret': [null, 'secret', 42, { x: 1, y: 2, type: 'click', phone: 5551234567 }],
  } } });
  assert.equal(event.properties.$heatmap_data, undefined);
  assert.equal(event.properties.$snapshot_data, undefined);
});

test('sanitizer retains the configured ingestion token and disables person processing', async () => {
  const f = fixture(); f.state.consent = true; await f.runtime.sync();
  const result = f.options().before_send({ event: '$pageview', properties: { token: 'untrusted_raw_token', $process_person_profile: true, email: 'person@example.com' } });
  assert.equal(result.properties.token, config.key);
  assert.equal(result.properties.$process_person_profile, false);
  assert.equal(result.properties.email, undefined);
  const { knownUnsafeEditableEventProperty } = await import('@posthog/core');
  for (const key of knownUnsafeEditableEventProperty) {
    if (key === 'token') assert.ok(result.properties[key], 'actual SDK drops captures without token');
  }
});

test('consented entry labels survive fast navigation before SDK load, with a single entry per active period', async () => {
  const f = fixture();
  Object.assign(f.state, {
    ready: false, consent: true, pathname: '/miami/customer@example.test',
    search: '?utm_source=instagram&utm_medium=paid_social&utm_campaign=miami_launch&utm_content=reel&gclid=secret',
    referrer: 'https://l.instagram.com/customer@example.test?private=value',
  });
  await f.runtime.sync();
  assert.equal(f.loads(), 0);
  Object.assign(f.state, { ready: true, pathname: '/florida', search: '' });
  await f.runtime.sync();
  f.state.pathname = '/miami/garage';
  await f.runtime.sync();
  f.runtime.capture('Florida Marketplace', {
    action: 'booking_handoff', placement: 'florida-card', market: 'tampa', outbound_market: 'tampa',
    utm_source: 'spoofed', entry_page: 'private', referring_domain: 'private', is_entry: 'yes',
  });
  const captures = f.calls.filter(c => c[0] === 'event');
  assert.equal(captures.length, 3);
  assert.equal(captures[0][1].properties.is_entry, 'yes');
  assert.equal(captures.filter(c => c[1].properties.is_entry === 'yes').length, 1);
  for (const [, event] of captures) {
    const p = event.properties;
    assert.equal(p.acquisition_channel, 'paid');
    assert.equal(p.referring_domain, 'instagram.com');
    assert.equal(p.entry_page, '/miami/detail');
    assert.equal(p.utm_source, 'instagram');
    assert.equal(p.utm_campaign, 'miami_launch');
    assert.equal(p.utm_content, 'reel');
    assert.doesNotMatch(JSON.stringify(event), /customer|secret|private|spoofed/);
  }
  assert.equal(captures[0][2], undefined);
  assert.deepEqual(captures[2][2], { send_instantly: true });
  f.state.consent = false;
  await f.runtime.sync();
  Object.assign(f.state, { consent: true, pathname: '/', referrer: '' });
  await f.runtime.sync();
  const last = f.calls.findLast(c => c[0] === 'event')[1].properties;
  assert.equal(last.is_entry, 'yes');
  assert.equal(last.entry_page, '/');
  assert.equal(last.utm_source, undefined);
});

test('classify only known referring domains and approved campaign labels, with AI distinct from organic search', async () => {
  for (const [referrer, search, channel, domain] of [
    ['https://www.google.com/search?q=secret', '', 'search', 'google.com'],
    ['https://gemini.google.com/app/secret', '', 'ai', 'gemini.google.com'],
    ['https://chatgpt.com/c/secret', '?utm_medium=referral', 'ai', 'chatgpt.com'],
    ['', '?utm_source=chatgpt.com', 'ai', 'direct'],
    ['https://www.perplexity.ai/search/secret', '', 'ai', 'perplexity.ai'],
    ['https://claude.ai/chat/secret', '', 'ai', 'claude.ai'],
    ['https://m.facebook.com/secret', '', 'social', 'facebook.com'],
    ['https://book.exotiq.rent/secret', '', 'referral', 'exotiq.rent'],
    ['https://www.driveexotiq.com/secret', '', 'internal', 'internal'],
    ['https://google.com.secret.example/', '', 'referral', 'other'],
    ['https://secret.example/', '?utm_medium=email&utm_medium=paid', 'referral', 'other'],
    ['', '?utm_medium=paid_search', 'paid', 'direct'],
    ['', '', 'direct', 'direct'],
  ]) {
    const f = fixture();
    Object.assign(f.state, { referrer, search, consent: true });
    await f.runtime.sync();
    const props = f.calls.find(c => c[0] === 'event')[1].properties;
    assert.equal(props.acquisition_channel, channel, referrer);
    assert.equal(props.referring_domain, domain, referrer);
    assert.doesNotMatch(JSON.stringify(props), /secret/);
  }
});

test('record only mounted views after consent and pageview; never replay unmounted views or previous clicks', async () => {
  const f = fixture();
  f.state.pathname = '/florida';
  const observe = market => f.runtime.whenReady(() => f.runtime.capture('Florida Marketplace', {
    action: 'car_view', market, placement: 'florida-card', dated: 'yes', query: 'private',
  }));
  const removed = observe('miami');
  f.runtime.capture('Florida Marketplace', { action: 'booking_handoff' });
  await f.runtime.sync();
  assert.equal(f.calls.length, 0);
  f.state.consent = true;
  const loading = f.runtime.sync();
  removed();
  observe('tampa');
  await loading;
  await f.runtime.sync();
  const views = () => f.calls.filter(c => c[0] === 'event').map(c => c[1]);
  assert.deepEqual(views().map(e => e.event), ['$pageview', 'Florida Marketplace']);
  assert.equal(views()[1].properties.action, 'car_view');
  assert.equal(views()[1].properties.market, 'tampa');
  assert.equal(views()[1].properties.query, undefined);
  observe('miami');
  assert.equal(views().length, 3);
  f.state.privacySignal = true;
  observe('tampa')();
  await f.runtime.sync();
  assert.equal(views().length, 3);
});
