/**
 * Shared rules for the Ask AI chat (used by the page and by /api/ai/chat).
 * No server-only imports here, so the browser can use the same limits.
 */

export type ChatRole = "user" | "model";
export type ChatMessage = { role: ChatRole; text: string };

/** Longest single question a person can send. */
export const MAX_QUESTION = 2000;
/** Most characters of conversation sent with each question (older turns are dropped first). */
export const MAX_HISTORY_CHARS = 9000;
/** Most turns sent with each question. */
export const MAX_TURNS = 16;

/**
 * The recent part of a conversation that fits the limits, oldest first.
 * It always starts with a question (Gemini expects the user to speak first).
 */
export function fitHistory(messages: ChatMessage[], maxChars = MAX_HISTORY_CHARS, maxTurns = MAX_TURNS): ChatMessage[] {
  const out: ChatMessage[] = [];
  let used = 0;
  for (let i = messages.length - 1; i >= 0 && out.length < maxTurns; i--) {
    const m = messages[i];
    if (!m.text.trim()) continue;
    if (used + m.text.length > maxChars) {
      // Always keep the newest question, cut down if it alone is too long.
      if (out.length === 0) out.unshift({ ...m, text: m.text.slice(0, maxChars) });
      break;
    }
    used += m.text.length;
    out.unshift(m);
  }
  while (out.length && out[0].role !== "user") out.shift();
  return out;
}

/**
 * Check a conversation sent to the server. Returns the clean turns, or an error message.
 * Rules: 1–MAX_TURNS turns, roles take turns starting and ending with the user,
 * nothing empty, nothing too long.
 */
export function readChat(value: unknown): { turns: ChatMessage[] } | { error: string } {
  if (!Array.isArray(value) || value.length === 0) return { error: "Please type a question." };
  if (value.length > MAX_TURNS) return { error: "That conversation is too long. Start a new chat." };
  const turns: ChatMessage[] = [];
  let total = 0;
  for (let i = 0; i < value.length; i++) {
    const m = value[i] as Partial<ChatMessage> | null;
    const role = m?.role;
    const text = typeof m?.text === "string" ? m.text.trim() : "";
    if (role !== (i % 2 === 0 ? "user" : "model") || !text) return { error: "Invalid request." };
    total += text.length;
    turns.push({ role, text });
  }
  if (turns[turns.length - 1].role !== "user") return { error: "Invalid request." };
  if (turns[turns.length - 1].text.length > MAX_QUESTION) {
    return { error: "That question is too long (max 2000 characters)." };
  }
  if (total > MAX_HISTORY_CHARS) return { error: "That conversation is too long. Start a new chat." };
  return { turns };
}
