/**
 * Server-side helper for calling Google Gemini.
 * Only import this from route handlers (src/app/api/...): it reads the secret
 * GEMINI_API_KEY, which must never reach the browser.
 */

const API = "https://generativelanguage.googleapis.com/v1beta/models";

// Tried in order. "latest" aliases follow Google's current Flash models, and
// Lite is the fallback when the main model is overloaded.
const DEFAULT_MODELS = ["gemini-flash-latest", "gemini-flash-lite-latest"];

const RETRYABLE = new Set([429, 500, 502, 503, 504]);

export class AiError extends Error {
  constructor(
    message: string,
    public status = 500,
  ) {
    super(message);
  }
}

/** A JSON schema in Gemini's format (OBJECT, STRING, ARRAY, ...). */
export type GeminiSchema = Record<string, unknown>;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One turn of a conversation, in Gemini's format. */
export type ChatTurn = { role: "user" | "model"; text: string };

/** Ask Gemini for a JSON answer that matches `schema`. */
export async function generateJson<T>({
  system,
  prompt,
  schema,
}: {
  system: string;
  prompt: string;
  schema: GeminiSchema;
}): Promise<T> {
  return callGemini<T>(
    {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.3, responseMimeType: "application/json", responseSchema: schema },
    },
    (text) => {
      try {
        return JSON.parse(text) as T;
      } catch {
        return undefined;
      }
    },
  );
}

/** Ask Gemini for a plain-text (Markdown) reply to a conversation. The last turn must be the user's. */
export async function generateText({ system, turns }: { system: string; turns: ChatTurn[] }): Promise<string> {
  return callGemini<string>(
    {
      systemInstruction: { parts: [{ text: system }] },
      contents: turns.map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
      // Room for the model's own thinking plus a long answer.
      generationConfig: { temperature: 0.7, maxOutputTokens: 8192 },
    },
    (text) => (text.trim() ? text.trim() : undefined),
    45_000,
  );
}

/** Send a request to the first model that answers; `parse` returns undefined for an unusable answer. */
async function callGemini<T>(
  request: Record<string, unknown>,
  parse: (text: string) => T | undefined,
  timeoutMs = 20_000,
): Promise<T> {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) {
    console.error("[gemini] GEMINI_API_KEY is not set");
    throw new AiError(
      process.env.VERCEL
        ? "AI features aren't set up on this site yet. (Owner: add GEMINI_API_KEY in Vercel → Settings → Environment Variables, then redeploy.)"
        : "The Gemini API key is missing. Add GEMINI_API_KEY to .env.local and restart the dev server.",
    );
  }

  const models = [
    ...new Set([process.env.GEMINI_MODEL?.trim(), ...DEFAULT_MODELS].filter(Boolean)),
  ] as string[];

  const body = JSON.stringify(request);

  for (const model of models) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      let res: Response;
      try {
        res = await fetch(`${API}/${model}:generateContent`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-goog-api-key": key },
          body,
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (err) {
        // Timed out or no connection: switch to the next model instead of waiting again.
        console.error(`[gemini] ${model} network error:`, (err as Error).message);
        break;
      }

      if (res.ok) {
        const data = await res.json();
        const text: string =
          data.candidates?.[0]?.content?.parts
            ?.map((p: { text?: string }) => p.text ?? "")
            .join("") ?? "";
        const out = parse(text);
        if (out !== undefined) return out;
        console.error(`[gemini] ${model} returned an unusable answer`);
        break; // try the next model
      }

      const detail = await res
        .json()
        .then((j) => j.error?.message as string | undefined)
        .catch(() => undefined);
      console.error(`[gemini] ${model} HTTP ${res.status}: ${detail ?? "no details"}`);

      if (res.status === 400 && detail?.toLowerCase().includes("api key")) {
        throw new AiError("Gemini rejected the API key. Check GEMINI_API_KEY in .env.local.");
      }
      if (res.status === 401 || res.status === 403) {
        throw new AiError("Gemini rejected the API key. Check GEMINI_API_KEY in .env.local.");
      }
      if (RETRYABLE.has(res.status) && attempt === 1) {
        await sleep(800);
        continue; // retry the same model once
      }
      break; // move on to the next model
    }
  }

  throw new AiError("Gemini is busy right now. Please try again in a moment.", 503);
}
