import assert from 'node:assert/strict';
import { test, afterEach } from 'node:test';
import { createRequire } from 'node:module';
const load = createRequire(import.meta.url);
const { readConfig, completionEndpoint } = load('../.test-build/lib/llm/config.js');
const { createProvider } = load('../.test-build/lib/llm/provider.js');
const { apologyMessages } = load('../.test-build/lib/llm/prompt.js');
const { POST } = load('../.test-build/app/api/apology/route.js');

const originalEnv = { ...process.env };
const originalFetch = globalThis.fetch;
afterEach(() => { process.env = { ...originalEnv }; globalThis.fetch = originalFetch; });
const apology = 'Sorry your birthday failed to outrank my nap 🎂😴🙄';
const completion = () => Response.json({ choices: [{ message: { content: apology } }] });
const messages = apologyMessages('I forgot your birthday');
const settings = {
  groq: { GROQ_API_KEY: 'test-groq-key' },
  demonroute: { LLM_PROVIDER: 'demonroute', DEMONROUTE_API_KEY: 'test-demon-key', DEMONROUTE_MODEL: 'test-model' },
  custom: { LLM_PROVIDER: 'custom', CUSTOM_LLM_API_KEY: 'test-custom-key', CUSTOM_LLM_MODEL: 'test-model', CUSTOM_LLM_BASE_URL: 'https://custom.example/v1' },
};
const urls = {
  groq: 'https://api.groq.com/openai/v1/chat/completions',
  demonroute: 'https://api.demonroute.com/v1/chat/completions',
  custom: 'https://custom.example/v1/chat/completions',
};
const keys = { groq: 'test-groq-key', demonroute: 'test-demon-key', custom: 'test-custom-key' };
function request(body) {
  return new Request('https://app.example/api/apology', { method: 'POST', body: JSON.stringify(body) });
}
function cleanEnv() {
  for (const key of Object.keys(process.env)) {
    if (/^(LLM_|GROQ_|DEMONROUTE_|CUSTOM_LLM_)/.test(key)) delete process.env[key];
  }
}
function routeEnv(provider = 'groq') { cleanEnv(); Object.assign(process.env, settings[provider]); }

test('GROQ_API_KEY-only configuration retains default provider and model', () => {
  assert.deepEqual(readConfig(settings.groq), {
    provider: 'groq', apiKey: keys.groq, model: 'llama-3.1-8b-instant', timeoutMs: 15000, endpoint: urls.groq,
  });
});
test('explicit Groq and operator model override', () => {
  assert.equal(readConfig({ ...settings.groq, LLM_PROVIDER: 'groq', GROQ_MODEL: 'test-override' }).model, 'test-override');
});
test('unsupported provider and missing selected configuration rejected', () => {
  for (const env of [{ LLM_PROVIDER: 'unknown-secret' }, {}, { LLM_PROVIDER: 'demonroute' },
    { ...settings.demonroute, DEMONROUTE_MODEL: '' }, { LLM_PROVIDER: 'custom' },
    { ...settings.custom, CUSTOM_LLM_MODEL: '' }, { ...settings.custom, CUSTOM_LLM_BASE_URL: '' }]) {
    assert.throws(() => readConfig(env), { code: 'configuration', status: 500 });
  }
});
test('provider creation is lazy; importing route needed no credentials', () => {
  cleanEnv();
  assert.equal(typeof POST, 'function');
  assert.throws(() => createProvider(), { code: 'configuration' });
});
test('timeout bounds and syntax validated', () => {
  for (const value of ['', '0', '-1', '1.5', 'Infinity', '120001', '1e3', ' 15000']) {
    assert.throws(() => readConfig({ ...settings.groq, LLM_TIMEOUT_MS: value }), { code: 'configuration' });
  }
  for (const value of ['1', '15000', '120000']) assert.equal(readConfig({ ...settings.groq, LLM_TIMEOUT_MS: value }).timeoutMs, Number(value));
});
test('invalid header credentials rejected without echoing them', () => {
  assert.throws(() => readConfig({ GROQ_API_KEY: 'test-key\r\ninjected: value' }), { code: 'configuration' });
});

for (const provider of Object.keys(settings)) {
  test(`${provider}: selected credentials work without inactive credentials`, async () => {
    assert.equal(readConfig(settings[provider]).provider, provider);
    const result = await createProvider(settings[provider], async () => completion()).generate(messages);
    assert.equal(result, apology);
  });
  test(`${provider}: exact destination, credential isolation, prompt and no redirects`, async () => {
    const env = { ...settings.groq, ...settings.demonroute, ...settings.custom, LLM_PROVIDER: provider, GROQ_BASE_URL: 'https://untrusted.example' };
    let calls = 0;
    const result = await createProvider(env, async (url, init) => {
      calls++;
      assert.equal(String(url), urls[provider]);
      assert.equal(new Headers(init.headers).get('authorization'), `Bearer ${keys[provider]}`);
      assert.equal(init.redirect, 'error');
      assert.equal(init.cache, 'no-store');
      assert.deepEqual(JSON.parse(init.body), { model: readConfig(env).model, messages });
      return completion();
    }).generate(messages);
    assert.equal(result, apology);
    assert.equal(calls, 1);
  });
  for (const [upstream, code, status] of [[401, 'authentication', 503], [403, 'authentication', 503], [429, 'rate_limit', 429], [500, 'unavailable', 503], [503, 'unavailable', 503], [504, 'timeout', 504], [400, 'response', 502], [302, 'response', 502]]) {
    test(`${provider}: upstream ${upstream} sanitized; no retries or fallback`, async () => {
      let calls = 0;
      const adapter = createProvider(settings[provider], async () => {
        calls++;
        return Response.json({ error: { message: 'test-secret prompt private-content' } }, { status: upstream });
      });
      await assert.rejects(adapter.generate(messages), error => {
        assert.equal(error.code, code);
        assert.equal(error.status, status);
        assert.doesNotMatch(error.message, /test-secret|private-content/);
        return true;
      });
      assert.equal(calls, 1);
    });
  }
  test(`${provider}: network failure sanitized and not retried`, async () => {
    let calls = 0;
    await assert.rejects(createProvider(settings[provider], async () => {
      calls++;
      throw new Error('test-secret');
    }).generate(messages), { code: 'network', status: 503 });
    assert.equal(calls, 1);
  });
  test(`${provider}: aborts stalled transport`, async () => {
    let aborted = false;
    await assert.rejects(createProvider({ ...settings[provider], LLM_TIMEOUT_MS: '10' }, async (_url, init) => new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => { aborted = true; reject(new DOMException('Aborted', 'AbortError')); }, { once: true });
    })).generate(messages), { code: 'timeout', status: 504 });
    assert.equal(aborted, true);
  });
  for (const body of [null, {}, { choices: [] }, { choices: [{ message: { content: '' } }] }, { choices: [{ message: { content: '  ' } }] }, { choices: [{ message: { content: 123 } }] }, { choices: 'wrong' }]) {
    test(`${provider}: rejects empty/malformed completion ${JSON.stringify(body)}`, async () => {
      await assert.rejects(createProvider(settings[provider], async () => Response.json(body)).generate(messages), { code: 'response', status: 502 });
    });
  }
  test(`${provider}: invalid upstream JSON`, async () => {
    await assert.rejects(createProvider(settings[provider], async () => new Response('{', { headers: { 'content-type': 'application/json' } })).generate(messages), { code: 'response', status: 502 });
  });
  test(`${provider}: HTTP route preserves successful contract`, async () => {
    routeEnv(provider);
    globalThis.fetch = async () => completion();
    const response = await POST(request({ topic: 'I forgot your birthday' }));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { apology });
  });
}

test('custom credentials are optional and never inherited', async () => {
  const env = { ...settings.custom, CUSTOM_LLM_API_KEY: '', GROQ_API_KEY: keys.groq, DEMONROUTE_API_KEY: keys.demonroute };
  await createProvider(env, async (_url, init) => {
    assert.equal(new Headers(init.headers).has('authorization'), false);
    return completion();
  }).generate(messages);
});
test('missing named provider keys never falls back to another key', () => {
  for (const provider of ['groq', 'demonroute']) {
    const env = { ...settings.custom, LLM_PROVIDER: provider, DEMONROUTE_MODEL: 'test-model' };
    assert.throws(() => createProvider(env), { code: 'configuration' });
  }
});
for (const body of [{}, { topic: '' }, { topic: ' \n\t' }, { topic: 7 }, { topic: false }, { topic: [] }, { topic: {} }, null, [], 'text', { topic: 'a'.repeat(2001) }]) {
  test(`route rejects invalid request ${JSON.stringify(body).slice(0, 60)}`, async () => {
    cleanEnv();
    globalThis.fetch = () => { throw new Error('Must never call provider'); };
    const response = await POST(request(body));
    assert.equal(response.status, 400);
    assert.equal(typeof (await response.json()).error, 'string');
  });
}
test('route accepts documented topic boundary', async () => {
  routeEnv(); globalThis.fetch = async () => completion();
  assert.equal((await POST(request({ topic: 'a'.repeat(2000) }))).status, 200);
});
test('route handles malformed JSON', async () => {
  assert.equal((await POST(new Request('https://app.example', { method: 'POST', body: '{' }))).status, 400);
});
test('route ignores client provider, endpoint, key and model overrides', async () => {
  routeEnv();
  let calls = 0;
  globalThis.fetch = async (url, init) => {
    calls++;
    assert.equal(String(url), urls.groq);
    assert.equal(JSON.parse(init.body).model, 'llama-3.1-8b-instant');
    assert.equal(new Headers(init.headers).get('authorization'), `Bearer ${keys.groq}`);
    return completion();
  };
  assert.equal((await POST(request({ topic: 'test', provider: 'custom', LLM_PROVIDER: 'custom', baseURL: 'https://evil.example', url: 'https://evil.example', apiKey: 'evil-key', model: 'evil-model' }))).status, 200);
  assert.equal(calls, 1);
});
for (const [upstream, expected] of [[401, 503], [429, 429], [500, 503], [504, 504], [400, 502]]) {
  test(`route maps upstream ${upstream} without secrets or logs`, async () => {
    routeEnv('demonroute');
    globalThis.fetch = async () => Response.json({ error: { message: keys.demonroute } }, { status: upstream });
    const response = await POST(request({ topic: 'private-topic' }));
    assert.equal(response.status, expected);
    const body = await response.text();
    assert.doesNotMatch(body, /test-demon-key|private-topic/);
  });
}
test('route configuration errors do not expose values', async () => {
  cleanEnv(); process.env.LLM_PROVIDER = 'private-config-value';
  const response = await POST(request({ topic: 'test' }));
  assert.equal(response.status, 500);
  assert.doesNotMatch(await response.text(), /private-config-value/);
});
for (const [base, expected] of [
  ['https://example.com', 'https://example.com/v1/chat/completions'],
  ['https://example.com/v1/', 'https://example.com/v1/chat/completions'],
  ['https://example.com/v1/chat/completions/', 'https://example.com/v1/chat/completions'],
  ['https://example.com/openai/v1', 'https://example.com/openai/v1/chat/completions'],
  ['https://example.com/api', 'https://example.com/api/chat/completions'],
]) test(`normalizes ${base}`, () => assert.equal(completionEndpoint(base, false), expected));
for (const base of ['invalid', 'ftp://example.com', 'http://example.com', 'https://user:secret@example.com', 'https://example.com?key=secret', 'https://example.com/#fragment', 'https://example.com/v1/v1']) {
  test(`rejects invalid endpoint ${base}`, () => assert.throws(() => completionEndpoint(base, true), { code: 'configuration' }));
}
for (const host of ['localhost', '127.0.0.1', '[::1]']) {
  test(`HTTP ${host} restricted to explicit development configuration`, () => {
    const env = { ...settings.custom, CUSTOM_LLM_BASE_URL: `http://${host}:11434/v1` };
    for (const NODE_ENV of [undefined, 'test', 'production']) assert.throws(() => readConfig({ ...env, NODE_ENV }), { code: 'configuration' });
    assert.equal(readConfig({ ...env, NODE_ENV: 'development' }).endpoint, `http://${host}:11434/v1/chat/completions`);
  });
}
test('original prompt semantics preserved exactly', () => {
  assert.equal(messages[0].content, 'You are an AI assistant that writes terrible, sarcastic apologies.');
  assert.equal(messages[1].content, 'You are a highly sarcastic, passive-aggressive AI that writes terrible apology messages. The user needs an apology for: "I forgot your birthday". Write exactly ONE SENTENCE. Make it extremely short (under 15 words if possible), funny, and backhanded. MUST include at least 3 relevant emojis that match the theme of the apology.');
});

test('route sanitizes unexpected internal exceptions', async () => {
  const providers = load('../.test-build/lib/llm/provider.js');
  const saved = providers.createProvider;
  providers.createProvider = () => { throw new Error('test-secret private-topic'); };
  try {
    const response = await POST(request({ topic: 'private-topic' }));
    assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), { error: 'Failed to generate apology' });
  } finally { providers.createProvider = saved; }
});
test('route does not log prompts, completions or upstream errors', async (t) => {
  const errorLog = t.mock.method(console, 'error', () => {});
  const log = t.mock.method(console, 'log', () => {});
  const warn = t.mock.method(console, 'warn', () => {});
  routeEnv(); globalThis.fetch = async () => { throw new Error('test-key private-topic'); };
  assert.equal((await POST(request({ topic: 'private-topic' }))).status, 503);
  assert.equal(errorLog.mock.callCount() + log.mock.callCount() + warn.mock.callCount(), 0);
});
for (const provider of Object.keys(settings)) {
  test(`${provider}: timeout covers response body consumption`, async () => {
    await assert.rejects(createProvider({ ...settings[provider], LLM_TIMEOUT_MS: '10' }, async (_url, init) => {
      const body = new ReadableStream({ start(controller) {
        init.signal.addEventListener('abort', () => controller.error(new DOMException('Aborted', 'AbortError')), { once: true });
      } });
      return new Response(body, { headers: { 'content-type': 'application/json' } });
    }).generate(messages), { code: 'timeout', status: 504 });
  });
}
test('route maps real abort timeout to 504', async () => {
  routeEnv('custom'); process.env.LLM_TIMEOUT_MS = '10';
  globalThis.fetch = async (_url, init) => new Promise((_resolve, reject) => {
    init.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
  });
  assert.equal((await POST(request({ topic: 'test' }))).status, 504);
});
test('route maps malformed completion to 502', async () => {
  routeEnv(); globalThis.fetch = async () => Response.json({ choices: [] });
  assert.equal((await POST(request({ topic: 'test' }))).status, 502);
});
test('Groq refuses SDK debug mode before credentials or content can be logged', (t) => {
  process.env.DEBUG = 'true';
  const log = t.mock.method(console, 'log', () => {});
  assert.throws(() => createProvider(settings.groq), { code: 'configuration' });
  assert.equal(log.mock.callCount(), 0);
  assert.doesNotThrow(() => createProvider(settings.custom));
});
