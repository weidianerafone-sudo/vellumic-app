"use client";

/**
 * Ask AI: a simple chat with Gemini for any question ("what's 1 + 1?", "explain photosynthesis").
 * The conversation stays in this tab only (kept while moving between pages, gone after a reload).
 */
import { useEffect, useRef, useState } from "react";
import { ArrowUp, Check, Copy, LoaderCircle, RotateCcw, SquarePen, WandSparkles } from "lucide-react";
import { getLang, translate, useT } from "@/lib/i18n";
import { useCurrentUser } from "@/lib/data-store";
import { useTodayKey } from "@/lib/use-today";
import { fitHistory, MAX_QUESTION, type ChatMessage } from "@/lib/ai/chat";
import { RichText } from "@/components/journal/RichText";

const SUGGESTIONS = [
  "What is 15% of 240?",
  "Explain photosynthesis in simple words",
  "Make me a one-week study plan for exams",
  "Write a short thank-you message to my teacher",
];

type Msg = ChatMessage & { id: string };

/** Conversations kept per signed-in person while the tab is open. */
const kept = new Map<string, Msg[]>();

let seq = 0;
const nextId = () => `m${Date.now().toString(36)}${(seq++).toString(36)}`;

export function AiChat() {
  const { t } = useT();
  const user = useCurrentUser();
  const today = useTodayKey();
  const owner = user?.id ?? "";
  const [messages, setMessages] = useState<Msg[]>(() => kept.get(owner) ?? []);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const abort = useRef<AbortController | null>(null);

  // Keep the chat for this person when they move to another page and back.
  useEffect(() => {
    if (owner) kept.set(owner, messages);
  }, [owner, messages]);

  // Stop a waiting answer when leaving the page.
  useEffect(() => () => abort.current?.abort(), []);

  // Follow the newest message.
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages.length, busy, error]);

  // Grow the box with its text (up to a limit).
  useEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [draft]);

  async function ask(history: Msg[]) {
    setBusy(true);
    setError(null);
    const ctrl = new AbortController();
    abort.current = ctrl;
    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          messages: fitHistory(history).map(({ role, text }) => ({ role, text })),
          today,
          lang: getLang(),
        }),
        signal: ctrl.signal,
      });
      const data = (await res.json().catch(() => ({}))) as { answer?: string; error?: string };
      if (!res.ok || !data.answer) throw new Error(data.error ?? "Something went wrong. Please try again.");
      setMessages([...history, { id: nextId(), role: "model", text: data.answer }]);
    } catch (err) {
      if (ctrl.signal.aborted) return;
      const msg = (err as Error).message;
      setError(
        /failed to fetch|load failed|networkerror/i.test(msg) || !navigator.onLine
          ? translate(getLang(), "You're offline. Try again when you're connected.")
          : translate(getLang(), msg),
      );
    } finally {
      if (abort.current === ctrl) {
        abort.current = null;
        setBusy(false);
      }
    }
  }

  function send(text = draft) {
    const q = text.trim().slice(0, MAX_QUESTION);
    if (!q || busy) return;
    // A question that never got an answer is replaced, so turns stay "question, answer, question…".
    const base = messages.at(-1)?.role === "user" ? messages.slice(0, -1) : messages;
    const history = [...base, { id: nextId(), role: "user" as const, text: q }];
    setMessages(history);
    setDraft("");
    void ask(history);
  }

  function retry() {
    if (busy) return;
    const last = messages.at(-1);
    if (last?.role === "user") void ask(messages);
    else if (last?.role === "model") void ask(messages.slice(0, -1));
  }

  function newChat() {
    abort.current?.abort();
    abort.current = null;
    setBusy(false);
    setMessages([]);
    setError(null);
    setDraft("");
    input.current?.focus();
  }

  async function copy(m: Msg) {
    try {
      await navigator.clipboard.writeText(m.text);
      setCopied(m.id);
      setTimeout(() => setCopied((c) => (c === m.id ? null : c)), 1500);
    } catch {
      /* clipboard blocked: nothing to do */
    }
  }

  const empty = messages.length === 0;
  const lastModel = messages.findLast((m) => m.role === "model")?.id;

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-3 border-b border-line px-4 py-4 md:px-8 md:py-5">
        <div className="min-w-0 flex-1">
          <h1 className="text-[24px] font-extrabold tracking-tight md:text-[30px]">{t("Ask AI")}</h1>
          <p className="mt-1 text-sm text-muted">{t("Ask anything: maths, facts, writing, study help and ideas.")}</p>
        </div>
        {!empty && (
          <button
            type="button"
            onClick={newChat}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-line px-3.5 text-sm font-semibold transition-colors hover:bg-panel"
          >
            <SquarePen className="size-4" />
            <span className="hidden sm:inline">{t("New chat")}</span>
            <span className="sr-only sm:hidden">{t("New chat")}</span>
          </button>
        )}
      </header>

      <div ref={scroller} className="scroll-slim min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col px-4 py-6 md:px-8">
          {empty ? (
            <div className="my-auto flex flex-col items-center py-8 text-center">
              <span className="grid size-14 place-items-center rounded-2xl bg-brand text-on-brand shadow-[0_12px_30px_-12px_var(--brand)]">
                <WandSparkles className="size-6" />
              </span>
              <h2 className="mt-5 text-2xl font-extrabold tracking-tight md:text-[28px]">{t("What can I help with?")}</h2>
              <p className="mt-2 max-w-md text-sm text-muted">
                {t("Vellumic AI answers general questions. It can't see your calendar or journal.")}
              </p>
              <div className="mt-7 grid w-full max-w-xl gap-2 sm:grid-cols-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => send(t(s))}
                    className="rounded-2xl border border-line bg-surface px-4 py-3 text-left text-sm font-medium transition-colors hover:border-[color-mix(in_oklab,var(--brand)_45%,var(--line))] hover:bg-panel"
                  >
                    {t(s)}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <ol className="space-y-6" aria-label={t("Conversation")}>
              {messages.map((m) =>
                m.role === "user" ? (
                  <li key={m.id} className="flex justify-end">
                    <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-3xl rounded-br-lg bg-panel px-4 py-2.5 text-[15px] leading-relaxed">
                      {m.text}
                    </p>
                  </li>
                ) : (
                  <li key={m.id} className="flex gap-3">
                    <Avatar />
                    <div className="min-w-0 flex-1 pt-1">
                      <span className="sr-only">{t("Vellumic AI")}: </span>
                      <RichText code text={m.text} className="text-[15px] leading-relaxed" />
                      <div className="mt-2 flex gap-1 text-muted">
                        <IconAction label={copied === m.id ? t("Copied") : t("Copy")} onClick={() => copy(m)}>
                          {copied === m.id ? <Check className="size-4" /> : <Copy className="size-4" />}
                        </IconAction>
                        {m.id === lastModel && messages.at(-1)?.id === m.id && (
                          <IconAction label={t("Answer again")} onClick={retry} disabled={busy}>
                            <RotateCcw className="size-4" />
                          </IconAction>
                        )}
                      </div>
                    </div>
                  </li>
                ),
              )}
              {busy && (
                <li className="flex gap-3" aria-live="polite">
                  <Avatar />
                  <p className="flex items-center gap-2 pt-1.5 text-sm text-muted">
                    <LoaderCircle className="size-4 animate-spin" /> {t("Thinking…")}
                  </p>
                </li>
              )}
              {error && !busy && (
                <li role="alert" className="ml-11 rounded-2xl bg-panel px-4 py-3 text-sm">
                  <p>{error}</p>
                  <button type="button" onClick={retry} className="mt-2 inline-flex items-center gap-1.5 font-semibold text-brand hover:underline">
                    <RotateCcw className="size-3.5" /> {t("Try again")}
                  </button>
                </li>
              )}
            </ol>
          )}
        </div>
      </div>

      <div className="border-t border-line bg-surface px-4 pb-4 pt-3 md:px-8 md:pb-5">
        <form
          className="mx-auto w-full max-w-3xl"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <div className="flex items-end gap-2 rounded-3xl border border-line bg-canvas p-2 pl-4 transition-colors focus-within:border-[color-mix(in_oklab,var(--brand)_55%,var(--line))]">
            <textarea
              ref={input}
              rows={1}
              value={draft}
              maxLength={MAX_QUESTION}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  send();
                }
              }}
              placeholder={t("Ask anything…")}
              aria-label={t("Your question")}
              className="max-h-[200px] min-h-10 flex-1 resize-none bg-transparent py-2 text-[15px] leading-6 outline-none placeholder:text-faint"
            />
            <button
              type="submit"
              disabled={!draft.trim() || busy}
              aria-label={t("Send")}
              className="grid size-10 shrink-0 place-items-center rounded-full bg-brand text-on-brand transition-opacity disabled:opacity-35"
            >
              {busy ? <LoaderCircle className="size-4 animate-spin" /> : <ArrowUp className="size-5" />}
            </button>
          </div>
          <p className="mt-2 flex justify-between gap-3 px-2 text-[11px] text-faint">
            <span>{t("AI can make mistakes. Check important answers.")}</span>
            {draft.length > MAX_QUESTION - 200 && (
              <span className="tabular-nums">
                {draft.length}/{MAX_QUESTION}
              </span>
            )}
          </p>
        </form>
      </div>
    </div>
  );
}

function Avatar() {
  return (
    <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-xl bg-brand text-on-brand">
      <WandSparkles className="size-4" />
    </span>
  );
}

function IconAction({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className="grid size-8 place-items-center rounded-lg transition-colors hover:bg-panel hover:text-ink disabled:opacity-40"
    >
      {children}
    </button>
  );
}
