/**
 * Draws a Life Lab result as a shareable picture (story 1080×1920 or square 1080×1080)
 * and downloads it as a PNG. Runs only in the browser; nothing is uploaded.
 */

export type CardText = {
  kicker: string; // "LIFE LAB · RESULT"
  title: string; // the habit
  verdict: string; // "Seems to help"
  tone: "good" | "neutral" | "unknown";
  metric: string; // "Mood"
  left: { label: string; value: string; days: string };
  right: { label: string; value: string; days: string };
  footer: string; // "14 days · done 10 times · Nov 23 – Dec 6"
  brand: string; // "Made with Vellumic"
};

export type CardSize = "story" | "square";

const SIZES: Record<CardSize, [number, number]> = { story: [1080, 1920], square: [1080, 1080] };
const TONES = { good: "#34d399", neutral: "#fbbf24", unknown: "#a1a1aa" };
const FONT = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/** Split text into lines that fit `max` pixels wide (at most `limit` lines, last one with "…"). */
function wrap(ctx: CanvasRenderingContext2D, text: string, max: number, limit: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width <= max || !line) line = next;
    else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  if (lines.length > limit) {
    const kept = lines.slice(0, limit);
    let last = kept[limit - 1];
    while (ctx.measureText(`${last}…`).width > max && last.length > 1) last = last.slice(0, -1);
    kept[limit - 1] = `${last}…`;
    return kept;
  }
  return lines;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawResultCard(canvas: HTMLCanvasElement, c: CardText, size: CardSize) {
  const [W, H] = SIZES[size];
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const story = size === "story";
  const pad = 96;

  // Background
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#18181b");
  bg.addColorStop(1, "#0b0b0f");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W * 0.85, H * 0.1, 0, W * 0.85, H * 0.1, W * 0.9);
  glow.addColorStop(0, `${TONES[c.tone]}33`);
  glow.addColorStop(1, "transparent");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  let y = story ? 400 : 120;
  ctx.textBaseline = "top";

  // Kicker
  ctx.fillStyle = "#a1a1aa";
  ctx.font = `700 30px ${FONT}`;
  ctx.fillText(c.kicker.toUpperCase(), pad, y);
  y += story ? 80 : 64;

  // Title
  ctx.fillStyle = "#fafafa";
  ctx.font = `800 ${story ? 84 : 68}px ${FONT}`;
  for (const line of wrap(ctx, c.title, W - pad * 2, story ? 3 : 2)) {
    ctx.fillText(line, pad, y);
    y += story ? 98 : 80;
  }
  y += story ? 40 : 24;

  // Verdict pill
  ctx.font = `800 ${story ? 44 : 38}px ${FONT}`;
  const vw = ctx.measureText(c.verdict).width + 72;
  const vh = story ? 92 : 80;
  roundRect(ctx, pad, y, vw, vh, vh / 2);
  ctx.fillStyle = TONES[c.tone];
  ctx.fill();
  ctx.fillStyle = "#0b0b0f";
  ctx.fillText(c.verdict, pad + 36, y + (vh - (story ? 44 : 38)) / 2 + 2);
  y += vh + (story ? 110 : 64);

  // Metric label
  ctx.fillStyle = "#a1a1aa";
  ctx.font = `700 30px ${FONT}`;
  ctx.fillText(c.metric.toUpperCase(), pad, y);
  y += 56;

  // Two columns
  const gap = 32;
  const colW = (W - pad * 2 - gap) / 2;
  const colH = story ? 460 : 300;
  ([c.left, c.right] as const).forEach((col, i) => {
    const x = pad + i * (colW + gap);
    roundRect(ctx, x, y, colW, colH, 40);
    ctx.fillStyle = i === 0 ? "#27272a" : "#1c1c20";
    ctx.fill();
    ctx.fillStyle = "#d4d4d8";
    ctx.font = `600 32px ${FONT}`;
    let cy = y + 44;
    for (const line of wrap(ctx, col.label, colW - 80, 2)) {
      ctx.fillText(line, x + 40, cy);
      cy += 42;
    }
    ctx.fillStyle = i === 0 ? TONES[c.tone] : "#fafafa";
    let size = story ? 120 : 96;
    do ctx.font = `800 ${size}px ${FONT}`;
    while (ctx.measureText(col.value).width > colW - 80 && (size -= 4) > 40);
    ctx.fillText(col.value, x + 40, y + colH - (story ? 230 : 170));
    ctx.fillStyle = "#a1a1aa";
    ctx.font = `600 30px ${FONT}`;
    ctx.fillText(col.days, x + 40, y + colH - 72);
  });
  y += colH + (story ? 80 : 48);

  // Footer
  ctx.fillStyle = "#d4d4d8";
  ctx.font = `600 32px ${FONT}`;
  for (const line of wrap(ctx, c.footer, W - pad * 2, 2)) {
    ctx.fillText(line, pad, y);
    y += 44;
  }

  ctx.fillStyle = "#71717a";
  ctx.font = `700 30px ${FONT}`;
  ctx.fillText(c.brand, pad, H - (story ? 160 : 100));
}

/** Draw the card and download it. */
export function downloadResultCard(c: CardText, size: CardSize, filename: string) {
  const canvas = document.createElement("canvas");
  drawResultCard(canvas, c, size);
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }, "image/png");
}
