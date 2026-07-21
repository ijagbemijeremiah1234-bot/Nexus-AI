const test = require('node:test');
const assert = require('node:assert/strict');
const { buildFallbackReply, getGeminiReply } = require('../server');

test('buildFallbackReply returns an informative local fallback message', () => {
  assert.match(buildFallbackReply('Say hello'), /fallback mode/);
  assert.match(buildFallbackReply('Say hello'), /Say hello/);
});

test('getGeminiReply falls back when no API key is configured', async () => {
  delete process.env.GEMINI_API_KEY;
  const result = await getGeminiReply('Hello');

  assert.equal(result.fallback, true);
  assert.match(result.reply, /fallback mode/);
});

test('getGeminiReply uses the gemini-3.5-flash model', async () => {
  process.env.GEMINI_API_KEY = 'test-key';
  const originalFetch = global.fetch;
  let capturedUrl;

  global.fetch = async (url) => {
    capturedUrl = url;
    return {
      ok: true,
      text: async () => JSON.stringify({
        candidates: [{ content: { parts: [{ text: 'ok' }] } }]
      })
    };
  };

  try {
    const result = await getGeminiReply('Hello');

    assert.equal(result.reply, 'ok');
    assert.match(capturedUrl, /gemini-3\.5-flash/);
  } finally {
    global.fetch = originalFetch;
    delete process.env.GEMINI_API_KEY;
  }
});

test('POST /api/chat responds with 400 when prompt is missing', async () => {
  const { startServer } = require('../server');
  const server = startServer(0);
  const port = server.address().port;

  const response = await fetch(`http://127.0.0.1:${port}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({})
  });

  const data = await response.json();
  assert.equal(response.status, 400);
  assert.equal(data.error, 'A prompt is required.');

  server.close();
});

test('POST /api/chat returns fallback reply when GEMINI_API_KEY is not configured', async () => {
  delete process.env.GEMINI_API_KEY;
  const { startServer } = require('../server');
  const server = startServer(0);
  const port = server.address().port;

  const response = await fetch(`http://127.0.0.1:${port}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: 'Hello' })
  });

  const data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(data.fallback, true);
  assert.match(data.reply, /fallback mode/);

  server.close();
});
