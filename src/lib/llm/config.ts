import 'server-only';
import { LLMError } from './errors';
import type { ProviderConfig } from './types';

type Environment = Readonly<Record<string, string | undefined>>;

function required(env: Environment, name: string): string {
  const value = env[name]?.trim();
  if (!value || /[\r\n\0]/.test(value)) throw new LLMError('configuration');
  return value;
}

// Base URLs are operator-controlled, never taken from the request body.
export function completionEndpoint(base: string, development: boolean): string {
  let url: URL;
  try { url = new URL(base); } catch { throw new LLMError('configuration'); }
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.username || url.password || url.search || url.hash ||
      (url.protocol !== 'https:' && !(development && loopback && url.protocol === 'http:'))) {
    throw new LLMError('configuration');
  }
  let path = url.pathname.replace(/\/+$/, '');
  // Accept either an API base or a full completion endpoint without adding /v1 twice.
  path = path.replace(/\/chat\/completions$/, '');
  if (/\/v1\/v1(?:\/|$)/.test(path)) throw new LLMError('configuration');
  if (!path) path = '/v1';
  url.pathname = `${path}/chat/completions`;
  return url.toString();
}

export function readConfig(env: Environment = process.env): ProviderConfig {
  const provider = env.LLM_PROVIDER?.trim() || 'groq';
  if (provider !== 'groq' && provider !== 'demonroute' && provider !== 'custom') throw new LLMError('configuration');
  const timeout = env.LLM_TIMEOUT_MS ?? '15000';
  if (!/^\d+$/.test(timeout)) throw new LLMError('configuration');
  const timeoutMs = Number(timeout);
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 120000) throw new LLMError('configuration');

  if (provider === 'groq') return {
    provider, timeoutMs,
    apiKey: required(env, 'GROQ_API_KEY'),
    model: env.GROQ_MODEL?.trim() ? required(env, 'GROQ_MODEL') : 'llama-3.1-8b-instant',
    endpoint: 'https://api.groq.com/openai/v1/chat/completions',
  };
  if (provider === 'demonroute') return {
    provider, timeoutMs,
    apiKey: required(env, 'DEMONROUTE_API_KEY'),
    model: required(env, 'DEMONROUTE_MODEL'),
    endpoint: 'https://api.demonroute.com/v1/chat/completions',
  };
  return {
    provider, timeoutMs,
    apiKey: env.CUSTOM_LLM_API_KEY?.trim() ? required(env, 'CUSTOM_LLM_API_KEY') : undefined,
    model: required(env, 'CUSTOM_LLM_MODEL'),
    endpoint: completionEndpoint(required(env, 'CUSTOM_LLM_BASE_URL'), env.NODE_ENV === 'development'),
  };
}
