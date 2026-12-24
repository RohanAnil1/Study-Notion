import { GoogleGenAI } from '@google/genai';
import Groq from 'groq-sdk';
import { z } from 'zod';
import { Problem } from '../problem.ts';
import { reallySaid } from '../voice/audio.ts';
import { ownKey, siteKey } from './keys.ts';

const TUTOR = 'openai/gpt-oss-120b';
const WORKER = 'openai/gpt-oss-20b';
const LISTENER = 'whisper-large-v3-turbo';
const BACKUP = 'gemini-3.5-flash-lite'; // steps in when Groq is at its limit

export type Turn = { role: 'user' | 'assistant'; content: string };

const statusOf = (error: unknown) => Number((error as { status?: unknown; statusCode?: unknown })?.status ?? (error as { statusCode?: unknown })?.statusCode);
const isBusy = (error: unknown) => statusOf(error) === 429 || statusOf(error) >= 500;

/**
 * Swaps the special spaces and hyphens these models like for ordinary ones. They look wrong in our font, hide a time
 * range from the tutor's links, and break code that is copied out. Works on any piece of a reply.
 */
export const plainCharacters = (text: string) => text
  .replace(/[\u00a0\u2000-\u200a\u202f]/g, ' ')
  .replace(/[\u2010\u2011]/g, '-')
  .replace(/[\u200b\u2060\ufeff]/g, '');

function describe(error: unknown): unknown {
  if (statusOf(error) === 401) return new Problem('Groq didn’t accept the key. If you added your own key, check it in Account.');
  if (isBusy(error)) return new Problem('The AI is busy right now. Wait a minute, then try again.');
  return error;
}

const groq = (apiKey: string) => new Groq({ apiKey, maxRetries: 0, timeout: 60_000 });

/** Stream an answer from Groq, or from Gemini if Groq is at its limit. */
export async function* streamAnswer(options: { userId: string; apiKey: string; system: string; turns: Turn[]; signal?: AbortSignal }): AsyncGenerator<string> {
  const { userId, apiKey, system, turns, signal } = options;
  let stream;
  try {
    stream = await groq(apiKey).chat.completions.create(
      {
        model: TUTOR, stream: true, reasoning_effort: 'low', include_reasoning: false, temperature: 0.3, max_completion_tokens: 1000,
        messages: [{ role: 'system', content: system }, ...turns],
      },
      { signal },
    );
  } catch (error) {
    const backup = isBusy(error) ? ((await ownKey(userId, 'gemini')) ?? siteKey('gemini')) : null;
    if (!backup) throw describe(error);
    yield* streamBackup(backup, system, turns, signal, error);
    return;
  }
  for await (const part of stream) {
    const text = part.choices[0]?.delta?.content;
    if (text) yield plainCharacters(text);
  }
}

async function* streamBackup(apiKey: string, system: string, turns: Turn[], signal: AbortSignal | undefined, original: unknown) {
  try {
    const stream = await new GoogleGenAI({ apiKey }).models.generateContentStream({
      model: BACKUP,
      contents: turns.map((t) => ({ role: t.role === 'user' ? 'user' : 'model', parts: [{ text: t.content }] })),
      config: { systemInstruction: system, temperature: 0.3, maxOutputTokens: 1000, abortSignal: signal },
    });
    for await (const part of stream) if (part.text) yield plainCharacters(part.text);
  } catch (error) {
    console.error(error);
    throw describe(original);
  }
}

/** Get a reply in a fixed shape. Long input goes straight to Gemini, because Groq's free plan can't take it. */
export async function askForJson<T>(options: {
  userId: string; apiKey: string; name: string; shape: z.ZodType<T>; system: string; content: string; long?: boolean;
}): Promise<T> {
  const { userId, apiKey, name, shape, system, content, long = false } = options;
  const { $schema: _, ...schema } = z.toJSONSchema(shape) as Record<string, unknown>;
  const gemini = (await ownKey(userId, 'gemini')) ?? siteKey('gemini');

  let failure: unknown = new Problem('This lecture is too long to prepare without a Gemini key.');
  if (!long) {
    try {
      const reply = await groq(apiKey).chat.completions.create({
        model: WORKER, reasoning_effort: 'low', include_reasoning: false, temperature: 0.2, max_completion_tokens: 3500,
        messages: [{ role: 'system', content: system }, { role: 'user', content }],
        response_format: { type: 'json_schema', json_schema: { name, strict: true, schema } },
      });
      return shape.parse(JSON.parse(plainCharacters(reply.choices[0]?.message?.content ?? '')));
    } catch (error) {
      failure = error;
      if (!gemini) throw describe(error);
    }
  }
  if (!gemini) throw failure;
  try {
    const reply = await new GoogleGenAI({ apiKey: gemini }).models.generateContent({
      model: BACKUP, contents: content,
      config: { systemInstruction: system, temperature: 0.2, responseMimeType: 'application/json', responseJsonSchema: schema },
    });
    return shape.parse(JSON.parse(plainCharacters(reply.text ?? '')));
  } catch (error) {
    throw describe(error);
  }
}

/** Turn a short recording into text. Returns '' if nothing was said. */
export async function listen(apiKey: string, audio: File, hint: string): Promise<string> {
  try {
    const reply = await groq(apiKey).audio.transcriptions.create({ model: LISTENER, file: audio, prompt: hint.slice(0, 400), temperature: 0 });
    return reallySaid(reply.text, hint);
  } catch (error) {
    throw describe(error);
  }
}

/** Whether a provider accepts this key. */
export async function keyWorks(provider: 'groq' | 'gemini', key: string): Promise<boolean> {
  try {
    if (provider === 'groq') await groq(key).models.list();
    else await new GoogleGenAI({ apiKey: key }).models.list({ config: { pageSize: 1 } });
    return true;
  } catch (error) {
    if ([400, 401, 403].includes(statusOf(error))) return false;
    throw describe(error);
  }
}
