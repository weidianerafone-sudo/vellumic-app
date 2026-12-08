"use client";

/** Shows journal text with its simple formatting (headings, lists, bold, italic). */
import { Fragment, useMemo } from "react";
import { cn } from "@/lib/cn";
import { parseMarkdown, type Inline } from "@/lib/markdown";

function Line({ parts }: { parts: Inline[] }) {
  return (
    <>
      {parts.map((p, i) => {
        if (p.code)
          return (
            <code key={i} className="rounded-md bg-panel px-1.5 py-0.5 font-mono text-[0.88em]">
              {p.text}
            </code>
          );
        let node: React.ReactNode = p.text;
        if (p.italic) node = <em>{node}</em>;
        if (p.bold) node = <strong className="font-bold">{node}</strong>;
        return <Fragment key={i}>{node}</Fragment>;
      })}
    </>
  );
}

/** `code` turns on code blocks and inline code (for AI answers). */
export function RichText({ text, className, code = false }: { text: string; className?: string; code?: boolean }) {
  const blocks = useMemo(() => parseMarkdown(text, { code }), [text, code]);
  return (
    <div className={cn("space-y-3 break-words", className)}>
      {blocks.map((b, i) => {
        if (b.type === "heading") {
          const cls = b.level === 1 ? "text-xl font-extrabold" : b.level === 2 ? "text-lg font-bold" : "text-base font-bold";
          const Tag = b.level === 1 ? "h2" : b.level === 2 ? "h3" : "h4";
          return (
            <Tag key={i} className={cn("tracking-tight", cls, i > 0 && "pt-1")}>
              <Line parts={b.content} />
            </Tag>
          );
        }
        if (b.type === "ul")
          return (
            <ul key={i} className="list-disc space-y-1 pl-5 marker:text-muted">
              {b.items.map((it, j) => (
                <li key={j}>
                  <Line parts={it} />
                </li>
              ))}
            </ul>
          );
        if (b.type === "ol")
          return (
            <ol key={i} start={b.start} className="list-decimal space-y-1 pl-6 marker:text-muted">
              {b.items.map((it, j) => (
                <li key={j}>
                  <Line parts={it} />
                </li>
              ))}
            </ol>
          );
        if (b.type === "code")
          return (
            <pre
              key={i}
              className="overflow-x-auto rounded-xl border border-line bg-surface px-4 py-3 font-mono text-[13px] leading-relaxed"
            >
              <code>{b.text}</code>
            </pre>
          );
        return (
          <p key={i}>
            {b.lines.map((l, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                <Line parts={l} />
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
