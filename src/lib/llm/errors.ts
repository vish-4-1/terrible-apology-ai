export type LLMErrorCode = 'configuration' | 'authentication' | 'rate_limit' | 'unavailable' | 'network' | 'timeout' | 'response';

const errors: Record<LLMErrorCode, { status: number; message: string }> = {
  configuration: { status: 500, message: 'Apology service is not configured correctly.' },
  authentication: { status: 503, message: 'Apology service authentication failed. Contact the operator.' },
  rate_limit: { status: 429, message: 'Apology service is busy. Please try again later.' },
  unavailable: { status: 503, message: 'Apology service is temporarily unavailable.' },
  network: { status: 503, message: 'Unable to reach the apology service.' },
  timeout: { status: 504, message: 'Apology service timed out. Please try again.' },
  response: { status: 502, message: 'Apology service returned an invalid response.' },
};

export class LLMError extends Error {
  readonly code: LLMErrorCode;
  readonly status: number;

  constructor(code: LLMErrorCode) {
    super(errors[code].message);
    this.code = code;
    this.status = errors[code].status;
  }
}

export function upstreamError(status: number): LLMError {
  if (status === 401 || status === 403) return new LLMError('authentication');
  if (status === 429) return new LLMError('rate_limit');
  if (status === 408 || status === 504) return new LLMError('timeout');
  return new LLMError(status >= 500 ? 'unavailable' : 'response');
}

export function completionText(value: unknown): string {
  if (typeof value !== 'object' || value === null || !('choices' in value)) throw new LLMError('response');
  const choices = value.choices;
  if (!Array.isArray(choices)) throw new LLMError('response');
  const content: unknown = choices[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) throw new LLMError('response');
  return content;
}
