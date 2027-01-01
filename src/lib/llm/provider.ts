import 'server-only';
import { readConfig } from './config';
import { createGroqProvider } from './providers/groq';
import { createCompatibleProvider } from './providers/openai-compatible';
import type { LLMProvider } from './types';

// Called only after request validation: no credentials or SDK clients at module load.
// DemonRoute intentionally shares the standard compatible adapter.
export function createProvider(env: Readonly<Record<string, string | undefined>> = process.env, fetcher: typeof fetch = fetch): LLMProvider {
  const config = readConfig(env);
  return config.provider === 'groq' ? createGroqProvider(config, fetcher) : createCompatibleProvider(config, fetcher);
}
