import { NextResponse } from 'next/server';
import Groq from 'groq-sdk';

const groq = new Groq({
    apiKey: process.env.GROQ_API_KEY,
});

export async function POST(req: Request) {
    try {
        const { topic } = await req.json();

        if (!topic) {
            return NextResponse.json({ error: 'Topic is required' }, { status: 400 });
        }

        const prompt = `You are a highly sarcastic, passive-aggressive AI that writes terrible apology messages. The user needs an apology for: "${topic}". Write exactly ONE SENTENCE. Make it extremely short (under 15 words if possible), funny, and backhanded. MUST include at least 3 relevant emojis that match the theme of the apology.`;

        const chatCompletion = await groq.chat.completions.create({
            messages: [
                {
                    role: 'system',
                    content: 'You are an AI assistant that writes terrible, sarcastic apologies.',
                },
                {
                    role: 'user',
                    content: prompt,
                },
            ],
            model: 'llama-3.1-8b-instant',
        });

        const apology = chatCompletion.choices[0]?.message?.content || 'Sorry, I couldn\'t even be bothered to generate an apology.';

        return NextResponse.json({ apology });
    } catch (error) {
        console.error('Error generating apology:', error);
        return NextResponse.json({ error: 'Failed to generate apology' }, { status: 500 });
    }
}
