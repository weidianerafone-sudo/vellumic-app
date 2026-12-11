"use client";

/**
 * Sound for scheduled alerts:
 * - built-in tones made with the Web Audio API (no files to download),
 * - custom sound files (MP3 / WAV / OGG) kept in this browser's IndexedDB,
 * - a voice that reads the message aloud (the browser's Speech Synthesis).
 *
 * Browsers only allow sound after the person has interacted with the page, so
 * `unlockAudio()` runs on the first tap/key press and `announce()` reports when sound was blocked.
 */
import type { AlertSound, AlertVoice, BuiltinSound } from "./alerts";

export const MAX_SOUND_BYTES = 3 * 1024 * 1024;
export const MAX_SOUND_SECONDS = 30;
const SOUND_TYPES = ["audio/mpeg", "audio/mp3", "audio/wav", "audio/x-wav", "audio/wave", "audio/ogg", "application/ogg"];
const SOUND_EXT = /\.(mp3|wav|ogg|oga)$/i;

// ---------------------------------------------------------------- sound files (IndexedDB)

type SoundFile = { id: string; name: string; type: string; blob: Blob };
const DB_NAME = "vellumic-sounds";
const STORE = "files";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("unsupported"));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = run(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

/** Is this a sound file we accept? Returns an English message key when not. */
export function soundFileProblem(file: { name: string; type: string; size: number }): string | null {
  if (!SOUND_TYPES.includes(file.type) && !SOUND_EXT.test(file.name)) return "Choose an MP3, WAV or OGG file.";
  if (file.size > MAX_SOUND_BYTES) return "That sound file is too big (max 3 MB).";
  if (file.size === 0) return "That file is empty.";
  return null;
}

/** Check that the browser can play the file and that it is short enough. */
export function readSoundDuration(blob: Blob): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const el = new Audio();
    const done = (fn: () => void) => {
      URL.revokeObjectURL(url);
      el.removeAttribute("src");
      fn();
    };
    const timer = setTimeout(() => done(() => reject(new Error("timeout"))), 8000);
    el.preload = "metadata";
    el.onloadedmetadata = () => {
      clearTimeout(timer);
      done(() => resolve(el.duration));
    };
    el.onerror = () => {
      clearTimeout(timer);
      done(() => reject(new Error("unplayable")));
    };
    el.src = url;
  });
}

export async function saveSoundFile(id: string, file: File): Promise<void> {
  await tx("readwrite", (s) => s.put({ id, name: file.name, type: file.type, blob: file } satisfies SoundFile));
}

export async function loadSoundFile(id: string): Promise<SoundFile | null> {
  try {
    return (await tx<SoundFile | undefined>("readonly", (s) => s.get(id))) ?? null;
  } catch {
    return null;
  }
}

export async function deleteSoundFile(id: string): Promise<void> {
  try {
    await tx("readwrite", (s) => s.delete(id));
  } catch {
    // Nothing to remove.
  }
}

/** Remove sound files no alert uses any more. */
export async function pruneSoundFiles(keep: Set<string>): Promise<void> {
  try {
    const ids = await tx<IDBValidKey[]>("readonly", (s) => s.getAllKeys());
    await Promise.all(ids.filter((k) => !keep.has(String(k))).map((k) => deleteSoundFile(String(k))));
  } catch {
    // IndexedDB not available.
  }
}

// ---------------------------------------------------------------- unlocking sound

let ctx: AudioContext | null = null;

function audioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx ??= new AC();
  return ctx;
}

/** Call from a tap or key press: lets later alerts play sound without another tap. */
export function unlockAudio() {
  const c = audioContext();
  if (c && c.state === "suspended") void c.resume().catch(() => {});
  // Some browsers also need one (silent) utterance before speaking from a timer.
  if (typeof speechSynthesis !== "undefined" && !unlockedSpeech) {
    unlockedSpeech = true;
    try {
      const u = new SpeechSynthesisUtterance(" ");
      u.volume = 0;
      speechSynthesis.speak(u);
    } catch {
      // ignore
    }
  }
}
let unlockedSpeech = false;

export function soundAllowed(): boolean {
  const c = audioContext();
  return !!c && c.state === "running";
}

// ---------------------------------------------------------------- built-in tones

type Note = { f: number; at: number; len: number; type?: OscillatorType; gain?: number };

const TONES: Record<BuiltinSound, Note[]> = {
  // Two bright notes going up.
  chime: [
    { f: 880, at: 0, len: 0.9 },
    { f: 1318.5, at: 0.18, len: 1.2 },
  ],
  // A bell with a soft overtone, rung twice.
  bell: [
    { f: 660, at: 0, len: 1.6, gain: 0.5 },
    { f: 1650, at: 0, len: 0.8, gain: 0.12 },
    { f: 660, at: 0.9, len: 1.6, gain: 0.5 },
    { f: 1650, at: 0.9, len: 0.8, gain: 0.12 },
  ],
  // Three gentle notes.
  soft: [
    { f: 523.25, at: 0, len: 0.7, gain: 0.35 },
    { f: 659.25, at: 0.22, len: 0.7, gain: 0.35 },
    { f: 783.99, at: 0.44, len: 1.1, gain: 0.35 },
  ],
  // Quick beeps, repeated: hard to miss.
  alarm: [0, 0.25, 0.5, 1.1, 1.35, 1.6].map((at) => ({ f: 988, at, len: 0.16, type: "square" as const, gain: 0.18 })),
};

function playTone(id: BuiltinSound, signal: AbortSignal): Promise<void> {
  const c = audioContext();
  if (!c) return Promise.resolve();
  const out = c.createGain();
  out.gain.value = 0.9;
  out.connect(c.destination);
  const start = c.currentTime + 0.03;
  let end = start;
  const oscs: OscillatorNode[] = [];
  for (const n of TONES[id]) {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = n.type ?? "sine";
    o.frequency.value = n.f;
    const t0 = start + n.at;
    const peak = n.gain ?? 0.4;
    // Quick attack, smooth exponential fade: no clicks.
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + n.len);
    o.connect(g).connect(out);
    o.start(t0);
    o.stop(t0 + n.len + 0.05);
    oscs.push(o);
    end = Math.max(end, t0 + n.len);
  }
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      for (const o of oscs) {
        try {
          o.stop();
        } catch {
          // already stopped
        }
      }
      out.disconnect();
      resolve();
    };
    const timer = setTimeout(finish, (end - c.currentTime) * 1000 + 80);
    signal.addEventListener("abort", finish, { once: true });
  });
}

// ---------------------------------------------------------------- custom files

async function playFile(fileId: string, signal: AbortSignal): Promise<void> {
  const file = await loadSoundFile(fileId);
  if (!file || signal.aborted) return;
  const url = URL.createObjectURL(file.blob);
  const el = new Audio(url);
  return new Promise((resolve, reject) => {
    const finish = () => {
      clearTimeout(cap);
      el.pause();
      el.removeAttribute("src");
      URL.revokeObjectURL(url);
      resolve();
    };
    // Never play longer than the limit, even if a long file slipped through.
    const cap = setTimeout(finish, MAX_SOUND_SECONDS * 1000);
    el.onended = finish;
    el.onerror = finish;
    signal.addEventListener("abort", finish, { once: true });
    el.play().catch((err: Error) => {
      clearTimeout(cap);
      URL.revokeObjectURL(url);
      reject(err);
    });
  });
}

// ---------------------------------------------------------------- voice

export function speechSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

/** The device's voices (they load a moment after the page; listen with onVoicesChanged). */
export function listVoices(): SpeechSynthesisVoice[] {
  return speechSupported() ? speechSynthesis.getVoices() : [];
}

export function onVoicesChanged(cb: () => void): () => void {
  if (!speechSupported()) return () => {};
  speechSynthesis.addEventListener("voiceschanged", cb);
  return () => speechSynthesis.removeEventListener("voiceschanged", cb);
}

/** The best voice for a language: natural/online voices first, then the default. */
export function pickVoice(voices: SpeechSynthesisVoice[], lang: "en" | "id", uri = ""): SpeechSynthesisVoice | null {
  if (uri) {
    const chosen = voices.find((v) => v.voiceURI === uri);
    if (chosen) return chosen;
  }
  const want = lang === "id" ? /^(id|in)([-_]|$)/i : /^en([-_]|$)/i;
  const matching = voices.filter((v) => want.test(v.lang));
  const score = (v: SpeechSynthesisVoice) =>
    (/natural|neural|online|google|premium|enhanced/i.test(v.name) ? 4 : 0) + (v.localService ? 0 : 1) + (v.default ? 1 : 0) + (lang === "en" && /en[-_]US/i.test(v.lang) ? 1 : 0);
  return matching.sort((a, b) => score(b) - score(a))[0] ?? null;
}

/** Short pieces (some browsers stop long sentences after ~15 seconds). */
export function splitForSpeech(text: string, max = 180): string[] {
  const parts = text
    .replace(/\s+/g, " ")
    .trim()
    .split(/(?<=[.!?。])\s+/);
  const out: string[] = [];
  for (const p of parts) {
    if (!p) continue;
    if (p.length <= max) {
      out.push(p);
      continue;
    }
    let rest = p;
    while (rest.length > max) {
      const cut = rest.lastIndexOf(" ", max);
      const at = cut > max / 2 ? cut : max;
      out.push(rest.slice(0, at).trim());
      rest = rest.slice(at).trim();
    }
    if (rest) out.push(rest);
  }
  return out;
}

/** Read text aloud. Resolves false when the browser refused to speak (no tap on the page yet). */
function speak(text: string, voice: AlertVoice, lang: "en" | "id", signal: AbortSignal): Promise<boolean> {
  if (!speechSupported() || !text.trim()) return Promise.resolve(true);
  const synth = speechSynthesis;
  const chosen = pickVoice(listVoices(), lang, voice.voiceURI);
  const pieces = splitForSpeech(text);
  return new Promise((resolve) => {
    let i = 0;
    let finished = false;
    let allowed = true;
    const finish = () => {
      if (finished) return;
      finished = true;
      clearInterval(keepAlive);
      synth.cancel();
      resolve(allowed);
    };
    // Chrome pauses long speech in background tabs; a gentle nudge keeps it going.
    const keepAlive = setInterval(() => {
      if (synth.speaking && synth.paused) synth.resume();
    }, 5000);
    const next = () => {
      if (signal.aborted || i >= pieces.length) return finish();
      const u = new SpeechSynthesisUtterance(pieces[i++]);
      if (chosen) u.voice = chosen;
      u.lang = chosen?.lang ?? (lang === "id" ? "id-ID" : "en-US");
      u.rate = voice.rate;
      u.onend = next;
      u.onerror = (e) => {
        if (e.error === "not-allowed") {
          allowed = false;
          return finish();
        }
        next();
      };
      synth.speak(u);
    };
    signal.addEventListener("abort", finish, { once: true });
    synth.cancel();
    next();
  });
}

// ---------------------------------------------------------------- the announcement

export type AnnounceResult = "played" | "blocked";

/**
 * Play the opening sound, then read the text aloud. Abort the signal to stop (mute).
 * Resolves "blocked" when the browser refused to play sound (no tap on the page yet).
 */
export async function announce(
  { sound, voice, text, lang }: { sound: AlertSound; voice: AlertVoice; text: string; lang: "en" | "id" },
  signal: AbortSignal,
): Promise<AnnounceResult> {
  const c = audioContext();
  if (c && c.state === "suspended") await c.resume().catch(() => {});
  try {
    if (sound.kind === "builtin") {
      if (!c || c.state !== "running") return "blocked";
      await playTone(sound.id, signal);
    } else if (sound.kind === "custom") {
      await playFile(sound.fileId, signal);
    }
  } catch (err) {
    if ((err as Error).name === "NotAllowedError") return "blocked";
  }
  if (signal.aborted) return "played";
  if (voice.on) {
    // A short pause between the sound and the voice sounds more natural.
    await new Promise((r) => setTimeout(r, 250));
    if (!signal.aborted && !(await speak(text, voice, lang, signal))) return "blocked";
  }
  return "played";
}
