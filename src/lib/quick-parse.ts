/**
 * "Add a task in plain words", without AI, in Indonesian and English.
 *
 *   "besok jam 3 rapat tim"            → tomorrow 15:00, "Rapat tim"
 *   "tiap senin olahraga 07:00"        → every Monday 07:00, "Olahraga"
 *   "jumat depan 14.30-16 presentasi"  → next Friday 14:30–16:00, "Presentasi"
 *   "next friday 9am call"             → next Friday 09:00, "Call"
 *
 * Whatever is recognised is removed from the title. Nothing found = the whole text is the title.
 */
import { addDays, fromKey, toKey, type DateKey } from "./dates";
import type { Repeat } from "./repeat";

export type QuickParse = {
  title: string;
  /** Set only when the text named a day. */
  date?: DateKey;
  time?: string;
  endTime?: string;
  repeat?: Repeat;
};

// ---------------------------------------------------------------- words

const WEEKDAYS: Record<string, number> = {
  minggu: 0, ahad: 0, senin: 1, selasa: 2, rabu: 3, kamis: 4, jumat: 5, "jum'at": 5, sabtu: 6,
  sunday: 0, sun: 0, monday: 1, mon: 1, tuesday: 2, tue: 2, tues: 2, wednesday: 3, wed: 3,
  thursday: 4, thu: 4, thur: 4, thurs: 4, friday: 5, fri: 5, saturday: 6, sat: 6,
};

const MONTHS: Record<string, number> = {
  jan: 0, januari: 0, january: 0, feb: 1, februari: 1, february: 1, mar: 2, maret: 2, march: 2,
  apr: 3, april: 3, mei: 4, may: 4, jun: 5, juni: 5, june: 5, jul: 6, juli: 6, july: 6,
  agu: 7, agt: 7, agus: 7, agustus: 7, aug: 7, august: 7, sep: 8, sept: 8, september: 8,
  okt: 9, oktober: 9, oct: 9, october: 9, nov: 10, november: 10, des: 11, desember: 11, dec: 11, december: 11,
};

const DAY = Object.keys(WEEKDAYS).sort((a, b) => b.length - a.length).map((w) => w.replace("'", "'?")).join("|");
const MONTH = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join("|");

const pad = (n: number) => String(n).padStart(2, "0");
const hm = (h: number, m: number) => `${pad(h)}:${pad(m)}`;

/** The next `weekday` on or after `from` (or strictly after when `strict`). */
function nextWeekday(from: Date, weekday: number, strict: boolean) {
  let diff = (weekday - from.getDay() + 7) % 7;
  if (diff === 0 && strict) diff = 7;
  return addDays(from, diff);
}

// ---------------------------------------------------------------- time

type Period = "am" | "pm" | "pagi" | "siang" | "sore" | "malam" | null;

/** 24h hour from a spoken hour and an optional part of the day. Bare 1–6 means afternoon. */
function toHour(h: number, period: Period, assumeAfternoon: boolean) {
  if (h > 23) return null;
  switch (period) {
    case "am":
    case "pagi":
      return h === 12 ? 0 : h;
    case "pm":
    case "sore":
      return h < 12 ? h + 12 : h;
    case "siang":
      return h >= 1 && h <= 5 ? h + 12 : h;
    case "malam":
      return h === 12 ? 0 : h < 5 ? h : h < 12 ? h + 12 : h;
    default:
      return assumeAfternoon && h >= 1 && h <= 6 ? h + 12 : h;
  }
}

const PERIOD = "am|pm|a\\.m\\.|p\\.m\\.|pagi|siang|sore|malam";
const normPeriod = (p?: string): Period => {
  if (!p) return null;
  const x = p.replace(/\./g, "").toLowerCase();
  return (["am", "pm", "pagi", "siang", "sore", "malam"].includes(x) ? x : null) as Period;
};

// ---------------------------------------------------------------- parse

export function parseQuickAdd(input: string, todayKey: DateKey): QuickParse {
  const today = fromKey(todayKey);
  let text = ` ${input.replace(/\s+/g, " ").trim()} `;
  const out: QuickParse = { title: "" };

  /** Remove the first match and hand back its groups. */
  const take = (re: RegExp): RegExpMatchArray | null => {
    const m = text.match(re);
    if (!m) return null;
    text = text.slice(0, m.index!) + " " + text.slice(m.index! + m[0].length);
    return m;
  };
  const B = "(?<=\\s)"; // word start (the text is padded with spaces)
  const E = "(?=[\\s,.!?])"; // word end

  // ---- repeat ----
  let m: RegExpMatchArray | null;
  if ((m = take(new RegExp(`${B}(?:tiap|setiap|every|each)\\s+(?:hari\\s+)?(${DAY})${E}`, "i")))) {
    out.repeat = "weekly";
    out.date = toKey(nextWeekday(today, WEEKDAYS[m[1].toLowerCase().replace("'", "")], false));
  } else if (take(new RegExp(`${B}(?:tiap|setiap)\\s+hari\\s+kerja${E}|${B}(?:every|each)\\s+(?:week\\s?day|work\\s?day)s?${E}|${B}on\\s+weekdays${E}`, "i"))) {
    out.repeat = "weekdays";
  } else if (take(new RegExp(`${B}(?:tiap|setiap)\\s+hari${E}|${B}(?:every|each)\\s+day${E}|${B}daily${E}|${B}harian${E}`, "i"))) {
    out.repeat = "daily";
  } else if (take(new RegExp(`${B}(?:tiap|setiap)\\s+minggu${E}|${B}(?:every|each)\\s+week${E}|${B}weekly${E}|${B}mingguan${E}`, "i"))) {
    out.repeat = "weekly";
  } else if (take(new RegExp(`${B}(?:tiap|setiap)\\s+bulan${E}|${B}(?:every|each)\\s+month${E}|${B}monthly${E}|${B}bulanan${E}`, "i"))) {
    out.repeat = "monthly";
  }

  // ---- date ----
  // "jumat minggu depan": explicitly next week (read before "minggu depan" on its own).
  if (!out.date && (m = take(new RegExp(`${B}(?:hari\\s+)?(${DAY})\\s+(?:minggu\\s+depan|pekan\\s+depan)${E}`, "i")))) {
    const d = nextWeekday(today, WEEKDAYS[m[1].toLowerCase().replace("'", "")], true);
    out.date = toKey((d.getTime() - today.getTime()) / 864e5 < 7 ? addDays(d, 7) : d);
  }
  if (!out.date) {
    const dayWord = (re: RegExp, offset: number) => {
      if (out.date) return;
      if (take(re)) out.date = toKey(addDays(today, offset));
    };
    dayWord(new RegExp(`${B}(?:hari\\s+ini|today|tonight|nanti(?:\\s+malam)?)${E}`, "i"), 0);
    dayWord(new RegExp(`${B}(?:besok\\s+lusa|lusa|day\\s+after\\s+tomorrow)${E}`, "i"), 2);
    dayWord(new RegExp(`${B}(?:besok|tomorrow|tmr|tmrw|bsk)${E}`, "i"), 1);
    dayWord(new RegExp(`${B}(?:minggu\\s+depan|pekan\\s+depan|next\\s+week)${E}`, "i"), 7);
  }
  if (!out.date && (m = take(new RegExp(`${B}(?:dalam\\s+)?(\\d{1,3})\\s+hari\\s+lagi${E}|${B}in\\s+(\\d{1,3})\\s+days?${E}`, "i")))) {
    out.date = toKey(addDays(today, Number(m[1] ?? m[2])));
  }
  // "next friday", "jumat depan", "jumat minggu depan", "this friday", "friday", "hari jumat"
  if (!out.date && (m = take(new RegExp(`${B}(?:next|coming)\\s+(${DAY})${E}`, "i")))) {
    out.date = toKey(nextWeekday(today, WEEKDAYS[m[1].toLowerCase().replace("'", "")], true));
  }
  if (!out.date && (m = take(new RegExp(`${B}(?:hari\\s+)?(${DAY})\\s+depan${E}`, "i")))) {
    out.date = toKey(nextWeekday(today, WEEKDAYS[m[1].toLowerCase().replace("'", "")], true));
  }
  // A bare weekday. "minggu" alone is ambiguous (Sunday / week) so it needs "hari" in front.
  if (!out.date && (m = take(new RegExp(`${B}(?:on\\s+|this\\s+|hari\\s+|pada\\s+hari\\s+)?(${DAY})${E}`, "i")))) {
    const word = m[1].toLowerCase().replace("'", "");
    if (word === "minggu" && !/hari/i.test(m[0])) {
      text = text.replace(/\s+/, ` ${m[0].trim()} `); // put it back
    } else {
      out.date = toKey(nextWeekday(today, WEEKDAYS[word], false));
    }
  }
  // "12 des", "12 december 2027", "tgl 12", "dec 12", "12/12", "12-12-2027"
  const fixYear = (d: number, mo: number, y?: number) => {
    let date = new Date(y ?? today.getFullYear(), mo, d);
    if (date.getMonth() !== mo) return; // 31 Feb
    if (y === undefined && toKey(date) < todayKey) date = new Date(today.getFullYear() + 1, mo, d);
    out.date = toKey(date);
  };
  if (!out.date && (m = take(new RegExp(`${B}(?:tgl\\.?\\s*|tanggal\\s+)?(\\d{1,2})\\s+(${MONTH})\\.?(?:\\s+(\\d{4}))?${E}`, "i")))) {
    fixYear(Number(m[1]), MONTHS[m[2].toLowerCase()], m[3] ? Number(m[3]) : undefined);
  }
  if (!out.date && (m = take(new RegExp(`${B}(${MONTH})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?${E}`, "i")))) {
    fixYear(Number(m[2]), MONTHS[m[1].toLowerCase()], m[3] ? Number(m[3]) : undefined);
  }
  // Day first, as in Indonesia (12/3 = 12 March). "3-4" alone is not a date ("chapters 3-4"), "3-4-2027" is.
  if (!out.date && (m = take(new RegExp(`${B}(\\d{1,2})(?:/(\\d{1,2})(?:/(\\d{4}))?|-(\\d{1,2})-(\\d{4}))${E}`)))) {
    const [mo, y] = m[2] ? [m[2], m[3]] : [m[4], m[5]];
    fixYear(Number(m[1]), Number(mo) - 1, y ? Number(y) : undefined);
  }
  if (!out.date && (m = take(new RegExp(`${B}(?:tgl\\.?\\s*|tanggal\\s+)(\\d{1,2})${E}`, "i")))) {
    const d = Number(m[1]);
    let date = new Date(today.getFullYear(), today.getMonth(), d);
    if (toKey(date) < todayKey) date = new Date(today.getFullYear(), today.getMonth() + 1, d);
    if (date.getDate() === d) out.date = toKey(date);
  }

  // ---- time ----
  const H = "(\\d{1,2})(?:[:.](\\d{2}))?";
  const setTime = (h: number | null, min: number) => {
    if (h === null || min > 59) return false;
    out.time = hm(h, min);
    return true;
  };
  // Ranges: "14.30-16", "9-10am", "jam 9 sampai 11", "from 2 to 4pm", "13:00 – 14:30"
  m = take(
    new RegExp(
      `${B}(?:jam\\s+|pukul\\s+|pkl\\.?\\s+|at\\s+|from\\s+|dari\\s+(?:jam\\s+)?)?${H}\\s*(${PERIOD})?\\s*(?:-|–|—|to|until|till|sampai|sd|s\\.d\\.|hingga)\\s*(?:jam\\s+|pukul\\s+)?${H}\\s*(${PERIOD})?${E}`,
      "i",
    ),
  );
  // Groups: 1 start hour, 2 start minutes, 3 start period, 4 end hour, 5 end minutes, 6 end period.
  if (m && (m[2] || m[3] || m[5] || m[6] || /jam|pukul|pkl|at|from|dari/i.test(m[0]))) {
    const p2 = normPeriod(m[6]);
    const p1 = normPeriod(m[3]) ?? (p2 === "pm" || p2 === "sore" || p2 === "malam" ? null : p2);
    let h1 = toHour(Number(m[1]), p1, !p2);
    let h2 = toHour(Number(m[4]), p2, true);
    const m1 = Number(m[2] ?? 0);
    const m2 = Number(m[5] ?? 0);
    // "9-10am" → 09–10, "2-4pm" → 14–16, "11-1pm" → 11–13
    if (h1 !== null && h2 !== null && !p1 && p2 && h1 + 12 <= h2 && Number(m[1]) < 12) h1 += 12;
    if (h1 !== null && h2 !== null && h2 * 60 + m2 <= h1 * 60 + m1 && h2 + 12 <= 23) h2 += 12;
    if (h1 !== null && h2 !== null && setTime(h1, m1) && m2 <= 59 && h2 * 60 + m2 > h1 * 60 + m1) {
      out.endTime = hm(h2, m2);
    }
  } else if (m) {
    // Not a time range after all (e.g. "3-4 pages"): put it back.
    text = ` ${input} `;
    return parseWithoutRange(input, todayKey);
  }
  if (!out.time && (m = take(new RegExp(`${B}(?:jam\\s+|pukul\\s+|pkl\\.?\\s+|at\\s+|@\\s*)?(?:(noon|midnight|tengah\\s+hari|tengah\\s+malam))${E}`, "i")))) {
    setTime(/noon|tengah\s+hari/i.test(m[1]) ? 12 : 0, 0);
  }
  if (!out.time && (m = take(new RegExp(`${B}(?:jam|pukul|pkl\\.?|at|@)\\s*${H}\\s*(${PERIOD})?${E}`, "i")))) {
    setTime(toHour(Number(m[1]), normPeriod(m[3]), true), Number(m[2] ?? 0));
  }
  if (!out.time && (m = take(new RegExp(`${B}${H}\\s*(${PERIOD})${E}`, "i")))) {
    setTime(toHour(Number(m[1]), normPeriod(m[3]), false), Number(m[2] ?? 0));
  }
  if (!out.time && (m = take(new RegExp(`${B}(\\d{1,2})[:.](\\d{2})${E}`)))) {
    setTime(toHour(Number(m[1]), null, false), Number(m[2]));
  }

  out.title = cleanTitle(text);
  // Only words like "besok jam 3": keep them as the title rather than saving an empty task.
  if (!out.title) out.title = input.trim();
  return out;
}

/** Same as parseQuickAdd but never reads a "a-b" range (used when a range turned out to be something else). */
function parseWithoutRange(input: string, todayKey: DateKey): QuickParse {
  const safe = input.replace(/(\d)\s*(-|–|—)\s*(\d)/g, "$1‑$3");
  const r = parseQuickAdd(safe, todayKey);
  return { ...r, title: r.title.replace(/‑/g, "-") };
}

function cleanTitle(text: string) {
  let t = text.replace(/\s+/g, " ").trim();
  // Little connecting words left at the edges: "rapat tim pada", "at", "on", "jam".
  const edge = /^(?:pada|di|on|at|jam|pukul|untuk|for|-|–|,)\s+|\s+(?:pada|di|on|at|jam|pukul|untuk|for|-|–|,)$/i;
  for (let i = 0; i < 4 && edge.test(t); i++) t = t.replace(edge, "").trim();
  t = t.replace(/^[,.;:\-–\s]+|[,;:\-–\s]+$/g, "").trim();
  return t ? t[0].toUpperCase() + t.slice(1) : "";
}
