export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LLMProvider {
  generate(messages: ChatMessage[]): Promise<string>;
}

export interface ProviderConfig {
  provider: 'groq' | 'demonroute' | 'custom';
  apiKey?: string;
  model: string;
  endpoint: string;
  timeoutMs: number;
}
