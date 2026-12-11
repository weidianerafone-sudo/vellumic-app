import { describe, expect, it } from "vitest";
import { pickVoice, soundFileProblem, splitForSpeech } from "./alert-audio";

const v = (name: string, lang: string, extra: Partial<SpeechSynthesisVoice> = {}) =>
  ({ name, lang, voiceURI: name, localService: true, default: false, ...extra }) as SpeechSynthesisVoice;

describe("alert audio helpers", () => {
  it("accepts only small MP3, WAV or OGG files", () => {
    expect(soundFileProblem({ name: "ding.mp3", type: "audio/mpeg", size: 1000 })).toBeNull();
    expect(soundFileProblem({ name: "ding.OGG", type: "", size: 1000 })).toBeNull();
    expect(soundFileProblem({ name: "song.flac", type: "audio/flac", size: 1000 })).toMatch(/MP3/);
    expect(soundFileProblem({ name: "big.wav", type: "audio/wav", size: 4 * 1024 * 1024 })).toMatch(/too big/);
    expect(soundFileProblem({ name: "x.wav", type: "audio/wav", size: 0 })).toMatch(/empty/);
  });

  it("splits long text into short spoken pieces", () => {
    expect(splitForSpeech("Hello there.  How are you? Fine!")).toEqual(["Hello there.", "How are you?", "Fine!"]);
    const long = splitForSpeech("word ".repeat(100), 50);
    expect(long.every((p) => p.length <= 50)).toBe(true);
    expect(long.join(" ").split(" ").length).toBe(100);
    expect(splitForSpeech("   ")).toEqual([]);
  });

  it("picks a natural voice in the right language", () => {
    const voices = [v("English", "en-GB"), v("Damayanti", "id-ID"), v("Google Bahasa Indonesia", "id-ID", { localService: false })];
    expect(pickVoice(voices, "id")?.name).toBe("Google Bahasa Indonesia");
    expect(pickVoice(voices, "en")?.name).toBe("English");
    expect(pickVoice(voices, "id", "Damayanti")?.name).toBe("Damayanti");
    expect(pickVoice([v("Old", "in_ID")], "id")?.name).toBe("Old");
    expect(pickVoice([v("English", "en-US")], "id")).toBeNull();
  });
});
