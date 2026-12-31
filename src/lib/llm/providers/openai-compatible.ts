import 'server-only';
import { completionText, LLMError, upstreamError } from '../errors';
import type { LLMProvider, ProviderConfig } from '../types';

export function createCompatibleProvider(config: ProviderConfig, fetcher: typeof fetch = fetch): LLMProvider {
  return {
    async generate(messages) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), config.timeoutMs);
      try {
        const response = await fetcher(config.endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {}),
          },
          body: JSON.stringify({ model: config.model, messages }),
          signal: controller.signal,
          redirect: 'error',
          cache: 'no-store',
        });
        if (!response.ok) {
          await response.body?.cancel();
          throw upstreamError(response.status);
        }
        let body: unknown;
        try { body = await response.json(); } catch {
          throw new LLMError('response');
        }
        return completionText(body);
      } catch (error) {
        if (controller.signal.aborted) throw new LLMError('timeout');
        if (error instanceof LLMError) throw error;
        throw new LLMError('network');
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
