import 'server-only';
import Groq from 'groq-sdk';
import { completionText, LLMError, upstreamError } from '../errors';
import type { LLMProvider, ProviderConfig } from '../types';

export function createGroqProvider(config: ProviderConfig, fetcher: typeof fetch = fetch): LLMProvider {
  // This SDK version logs headers and request/response bodies when DEBUG=true.
  // Reject that unsafe mode without mutating global environment or logging secrets.
  if (process.env.DEBUG === 'true') throw new LLMError('configuration');
  const groq = new Groq({
    apiKey: config.apiKey,
    baseURL: 'https://api.groq.com',
    timeout: config.timeoutMs,
    maxRetries: 0,
    // Use native fetch and reject redirects before any credential can be forwarded.
    fetch: (url, init) => fetcher(url as string, { ...init, redirect: 'error', cache: 'no-store' } as RequestInit),
  });
  return {
    async generate(messages) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), config.timeoutMs);
      try {
        return completionText(await groq.chat.completions.create(
          { messages, model: config.model },
          { signal: controller.signal },
        ));
      } catch (error) {
        if (controller.signal.aborted || error instanceof Groq.APIConnectionTimeoutError) throw new LLMError('timeout');
        if (error instanceof LLMError) throw error;
        if (error instanceof Groq.APIError && error.status) throw upstreamError(error.status);
        if (error instanceof SyntaxError) throw new LLMError('response');
        throw new LLMError('network');
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
