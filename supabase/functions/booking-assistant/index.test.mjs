import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBookingAssistant } from './index.js';
import { validateAiQuote } from './contract.ts';

const booking = 'a1000000-0000-0000-0000-000000000001';
const messageId = 'a2000000-0000-0000-0000-000000000001';
const worker = 'a3000000-0000-0000-0000-000000000001';
const validQuote = {
  issue_summary: 'Water leak', possible_causes: ['Worn seal'], recommended_solution: 'Inspect fitting and replace seal if needed',
  materials: [{ name: 'Seal', cost_lkr: 200 }], tools: ['Wrench'], duration_minutes: 90,
  labour_lkr: 100, transport_lkr: 0, safety: ['Isolate the supply'],
  questions: ['When did it start?'], assumptions: ['Cause needs inspection'],
};

function fixture({ deny = false, failure, invalid = false, reservation } = {}) {
  const calls = [];
  const cache = new Map();
  let providerCalls = 0;
  const handler = createBookingAssistant({ url: 'https://project.invalid', serviceKey: 'server-secret',
    geminiKey: 'gemini-test-secret', model: 'gemini-3.5-flash-lite' }, async (url, options) => {
    const body = options.body && JSON.parse(options.body);
    calls.push({ url, options, body });
    if (url.endsWith('/booking_ai_context')) {
      assert.equal(options.headers.Authorization, 'Bearer signed-clerk');
      if (deny) return Response.json({}, { status: 403 });
      return Response.json({
        actor: worker,
        ...(body.mode === 'translate'
          ? { text: 'Call +94771234567 for the LKR 2,000 repair on 2026-12-08.' }
          : { issue: 'The sink leaks. My email is example@private.lk', hourly_rate: 1200,
            photos: [booking + '/' + booking + '/' + messageId + '.jpg'], messages: [{ body: 'There is a leak' }] }),
      });
    }
    if (url.endsWith('/reserve_booking_ai')) {
      assert.equal(options.headers.Authorization, 'Bearer server-secret');
      if (reservation) return Response.json({ status: reservation });
      return Response.json(cache.has(body.cache_key)
        ? { status: 'cached', response: cache.get(body.cache_key) }
        : { status: 'ready', lease: 'lease' });
    }
    if (url.endsWith('/finish_booking_ai')) {
      if (body.result) cache.set(body.cache_key, body.result);
      return new Response(null, { status: 204 });
    }
    if (url.includes('/storage/')) {
      assert.equal(options.headers.Authorization, 'Bearer signed-clerk');
      return new Response(Uint8Array.of(255, 216, 255, 217));
    }
    assert.equal(options.headers['x-goog-api-key'], 'gemini-test-secret');
    providerCalls += 1;
    if (failure === 'timeout') throw new DOMException('timed out', 'TimeoutError');
    if (failure) return Response.json({}, { status: failure });
    const prompt = body.systemInstruction.parts[0].text;
    let response;
    if (prompt.includes('Translate')) {
      const prefix = prompt.includes('Sinhala') ? 'අමතන්න' : prompt.includes('Tamil') ? 'அழைக்கவும்' : 'Call';
      response = { text: prefix + ' [[BAAS_PRIVATE_0]] — LKR 2,000 — 2026-12-08' };
    } else if (prompt.includes('proposed chat text')) {
      response = { text: 'Could you share a photo of the fitting?' };
    } else {
      response = invalid ? { ...validQuote, duration_minutes: -1 } : validQuote;
    }
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(response) }] } }] });
  });
  const send = (body) => handler(new Request('https://project.invalid/functions/v1/booking-assistant', {
    method: 'POST', headers: { apikey: 'publishable', Authorization: 'Bearer signed-clerk', 'Content-Type': 'application/json' },
    body: JSON.stringify({ booking, language: 'en', ...body }),
  }));
  return { send, calls, providerCalls: () => providerCalls };
}

test('validates structured quote terms and rejects malformed amounts', () => {
  assert.deepEqual(validateAiQuote(validQuote), validQuote);
  assert.equal(validateAiQuote({ ...validQuote, materials: [{ name: 'Seal', cost_lkr: -1 }] }), null);
  assert.equal(validateAiQuote({ ...validQuote, duration_minutes: 0 }), null);
});

test('authorizes before provider access and sends only a scoped, bounded photo', async () => {
  const rejected = fixture({ deny: true });
  assert.equal((await rejected.send({ mode: 'quote' })).status, 403);
  assert.equal(rejected.providerCalls(), 0);
  assert.equal(rejected.calls.length, 1);
  const accepted = fixture();
  const result = await accepted.send({ mode: 'quote' });
  assert.equal(result.status, 200);
  assert.equal((await result.json()).labour_lkr, 1800);
  const gemini = accepted.calls.find(({ url }) => url.includes('generativelanguage')).body;
  assert.equal(gemini.contents[0].parts[1].inlineData.mimeType, 'image/jpeg');
  assert.doesNotMatch(JSON.stringify(gemini), /example@private.lk|server-secret/);
  await accepted.send({ mode: 'quote' });
  assert.equal(accepted.providerCalls(), 1);
});

test('translates into each supported language, restores private placeholders and caches by language', async () => {
  const ai = fixture();
  for (const [language, expected] of [['en', 'Call'], ['si', 'අමතන්න'], ['ta', 'அழைக்கவும்']]) {
    const first = await ai.send({ mode: 'translate', messageId, language });
    assert.equal(first.status, 200);
    assert.equal((await first.json()).text, expected + ' +94771234567 — LKR 2,000 — 2026-12-08');
    assert.equal((await ai.send({ mode: 'translate', messageId, language })).status, 200);
  }
  assert.equal(ai.providerCalls(), 3);
  assert.ok(ai.calls.filter(({ url }) => url.includes('generativelanguage')).every(({ body }) =>
    !JSON.stringify(body).includes('+94771234567')));
});

test('maps quota, timeout and invalid provider responses without persisting a draft', async () => {
  for (const [opts, status, error] of [
    [{ failure: 429 }, 429, 'quota'], [{ failure: 'timeout' }, 503, 'timeout'], [{ invalid: true }, 502, 'invalid_response'],
  ]) {
    const ai = fixture(opts);
    const response = await ai.send({ mode: 'quote' });
    assert.equal(response.status, status);
    assert.equal((await response.json()).error, error);
    assert.equal(ai.calls.find(({ url }) => url.endsWith('finish_booking_ai')).body.result, null);
  }
});

test('suggests an unsent reply and skips duplicate or over-budget calls', async () => {
  const ai = fixture();
  const reply = await ai.send({ mode: 'reply', action: 'photos' });
  assert.equal((await reply.json()).text, 'Could you share a photo of the fitting?');
  assert.equal(ai.calls.some(({ url }) => /act_on_direct_booking|\/storage\//.test(url)), false);
  for (const [reservation, status] of [['busy', 409], ['quota', 429]]) {
    const limited = fixture({ reservation });
    assert.equal((await limited.send({ mode: 'reply', action: 'photos' })).status, status);
    assert.equal(limited.providerCalls(), 0);
  }
});
