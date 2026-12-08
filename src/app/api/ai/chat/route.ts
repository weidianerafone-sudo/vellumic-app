import { generateText, AiError } from "@/lib/ai/gemini";
import { readChat } from "@/lib/ai/chat";
import { checkRateLimit, errorResponse, isDateKey, readJsonBody, requireUser } from "@/lib/ai/request";

/**
 * POST /api/ai/chat
 * Body: { messages: [{ role: "user" | "model", text }...], today: "YYYY-MM-DD", lang: "en" | "id" }
 * A general assistant (like asking a chatbot): answers any question, not only about the user's records.
 * Nothing is saved on the server; the conversation lives in the page.
 */
export async function POST(request: Request) {
  try {
    const { userId } = await requireUser();
    checkRateLimit(userId);

    // Room for the recent conversation (up to MAX_HISTORY_CHARS characters, in any script).
    const body = await readJsonBody(request, 64 * 1024);
    const chat = readChat(body.messages);
    if ("error" in chat) throw new AiError(chat.error, 400);
    const today = isDateKey(body.today) ? body.today : new Date().toISOString().slice(0, 10);
    const lang = body.lang === "id" ? "id" : "en";

    const answer = await generateText({
      system: [
        "You are Vellumic AI, a friendly, knowledgeable assistant inside Vellumic, a personal calendar and journal app.",
        "Help with any question: facts, maths, writing, studying, planning, ideas, code, everyday advice.",
        "You cannot see the user's calendar, journal or other data, and you cannot change anything in the app.",
        "If asked about their own records, say so and suggest the AI search box on the Archive page, which can search them.",
        `Today is ${today}.`,
        "Be accurate. If you are not sure, say so instead of guessing. For maths, give the result first, then short working if useful.",
        "Answer simple questions in one or two sentences. Use more detail only when the question needs it.",
        "Format with simple Markdown only: short paragraphs, '- ' bullets, '1. ' numbered steps, **bold**, `inline code`, ``` code blocks and '## ' headings for long answers. Never use tables, links, images or HTML.",
        lang === "id"
          ? "Reply in natural, everyday Indonesian (Bahasa Indonesia), unless the user clearly writes in another language."
          : "Reply in the language the user writes in.",
      ].join("\n"),
      turns: chat.turns,
    });

    return Response.json({ answer });
  } catch (err) {
    return errorResponse(err);
  }
}
