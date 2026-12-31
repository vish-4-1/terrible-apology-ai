import { NextResponse } from 'next/server';
import { createProvider } from '../../../lib/llm/provider';
import { apologyMessages } from '../../../lib/llm/prompt';
import { LLMError } from '../../../lib/llm/errors';

export async function POST(req: Request) {
  let body: unknown;
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: 'Invalid JSON request' }, { status: 400 });
  }
  if (typeof body !== 'object' || body === null || !('topic' in body) ||
      typeof body.topic !== 'string' || !body.topic.trim()) {
    return NextResponse.json({ error: 'Topic must be a non-empty string' }, { status: 400 });
  }
  if (body.topic.length > 2000) {
    return NextResponse.json({ error: 'Topic must be at most 2000 characters' }, { status: 400 });
  }
  try {
    const apology = await createProvider().generate(apologyMessages(body.topic));
    return NextResponse.json({ apology });
  } catch (error) {
    // Never log upstream exceptions: they may include credentials or user content.
    return NextResponse.json(
      { error: error instanceof LLMError ? error.message : 'Failed to generate apology' },
      { status: error instanceof LLMError ? error.status : 500 },
    );
  }
}
