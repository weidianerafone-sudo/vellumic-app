import { describe, expect, it } from "vitest";
import { parseQuickAdd as p } from "./quick-parse";

// Tuesday 8 December 2026
const T = "2026-12-08";

describe("quick add parser · examples from the brief", () => {
  it("besok jam 3 rapat tim", () => {
    expect(p("besok jam 3 rapat tim", T)).toEqual({ title: "Rapat tim", date: "2026-12-09", time: "15:00" });
  });
  it("tiap senin olahraga 07:00", () => {
    expect(p("tiap senin olahraga 07:00", T)).toEqual({ title: "Olahraga", date: "2026-12-14", time: "07:00", repeat: "weekly" });
  });
  it("jumat depan 14.30-16 presentasi", () => {
    expect(p("jumat depan 14.30-16 presentasi", T)).toEqual({ title: "Presentasi", date: "2026-12-11", time: "14:30", endTime: "16:00" });
  });
  it("next friday 9am call", () => {
    expect(p("next friday 9am call", T)).toEqual({ title: "Call", date: "2026-12-11", time: "09:00" });
  });
});

describe("dates", () => {
  it("today / tomorrow / day after", () => {
    expect(p("hari ini bayar listrik", T).date).toBe("2026-12-08");
    expect(p("call mom tomorrow", T)).toMatchObject({ title: "Call mom", date: "2026-12-09" });
    expect(p("lusa ke dokter", T)).toMatchObject({ title: "Ke dokter", date: "2026-12-10" });
    expect(p("day after tomorrow dentist", T).date).toBe("2026-12-10");
  });
  it("weekdays", () => {
    expect(p("rabu belanja", T)).toMatchObject({ title: "Belanja", date: "2026-12-09" });
    expect(p("selasa gym", T).date).toBe("2026-12-08"); // today counts for a bare weekday
    expect(p("selasa depan gym", T).date).toBe("2026-12-15"); // "depan" never means today
    expect(p("hari minggu piknik", T)).toMatchObject({ title: "Piknik", date: "2026-12-13" });
    expect(p("on monday report", T)).toMatchObject({ title: "Report", date: "2026-12-14" });
    expect(p("jumat minggu depan rapat", T).date).toBe("2026-12-18");
  });
  it("'minggu' alone stays a word", () => {
    expect(p("review minggu ini", T).date).toBeUndefined();
  });
  it("in N days / next week", () => {
    expect(p("3 hari lagi kirim laporan", T)).toMatchObject({ title: "Kirim laporan", date: "2026-12-11" });
    expect(p("in 10 days renew passport", T).date).toBe("2026-12-18");
    expect(p("minggu depan servis motor", T)).toMatchObject({ title: "Servis motor", date: "2026-12-15" });
  });
  it("calendar dates", () => {
    expect(p("ulang tahun ibu 24 des", T)).toMatchObject({ title: "Ulang tahun ibu", date: "2026-12-24" });
    expect(p("dec 31 party", T).date).toBe("2026-12-31");
    expect(p("5 jan bayar pajak", T).date).toBe("2027-01-05"); // already passed this year → next year
    expect(p("tgl 20 gajian", T)).toMatchObject({ title: "Gajian", date: "2026-12-20" });
    expect(p("tgl 3 gajian", T).date).toBe("2027-01-03");
    expect(p("25/12 natal", T).date).toBe("2026-12-25");
    expect(p("1/3/2027 launch", T).date).toBe("2027-03-01");
    expect(p("31 feb nothing", T).date).toBeUndefined();
  });
});

describe("times", () => {
  it("Indonesian parts of the day", () => {
    expect(p("jam 7 pagi lari", T).time).toBe("07:00");
    expect(p("jam 1 siang makan", T).time).toBe("13:00");
    expect(p("jam 12 siang makan", T).time).toBe("12:00");
    expect(p("jam 4 sore jemput", T).time).toBe("16:00");
    expect(p("jam 8 malam nonton", T).time).toBe("20:00");
    expect(p("pukul 19.30 makan malam", T)).toMatchObject({ title: "Makan malam", time: "19:30" });
    expect(p("jam 9 rapat", T).time).toBe("09:00");
  });
  it("English", () => {
    expect(p("lunch at noon", T)).toMatchObject({ title: "Lunch", time: "12:00" });
    expect(p("call 3pm", T).time).toBe("15:00");
    expect(p("call 12am", T).time).toBe("00:00");
    expect(p("standup at 9:15", T).time).toBe("09:15");
    expect(p("gym at 6", T).time).toBe("18:00");
    expect(p("flight 06:05", T).time).toBe("06:05");
  });
  it("ranges", () => {
    expect(p("meeting 9-10am", T)).toMatchObject({ time: "09:00", endTime: "10:00" });
    expect(p("workshop 2-4pm", T)).toMatchObject({ time: "14:00", endTime: "16:00" });
    expect(p("kelas jam 9 sampai 11", T)).toMatchObject({ title: "Kelas", time: "09:00", endTime: "11:00" });
    expect(p("13:00 – 14:30 review", T)).toMatchObject({ title: "Review", time: "13:00", endTime: "14:30" });
    expect(p("from 11 to 1pm brunch", T)).toMatchObject({ time: "11:00", endTime: "13:00" });
  });
  it("number ranges that aren't times stay in the title", () => {
    expect(p("read chapters 3-4", T)).toEqual({ title: "Read chapters 3-4" });
  });
});

describe("repeats", () => {
  it("every day / weekday / week / month", () => {
    expect(p("tiap hari minum vitamin", T)).toMatchObject({ title: "Minum vitamin", repeat: "daily" });
    expect(p("setiap hari kerja standup 09:00", T)).toMatchObject({ title: "Standup", repeat: "weekdays", time: "09:00" });
    expect(p("water plants every week", T)).toMatchObject({ title: "Water plants", repeat: "weekly" });
    expect(p("bayar kos tiap bulan tgl 1", T)).toMatchObject({ title: "Bayar kos", repeat: "monthly", date: "2027-01-01" });
    expect(p("every friday review 4pm", T)).toMatchObject({ title: "Review", repeat: "weekly", date: "2026-12-11", time: "16:00" });
  });
});

describe("titles", () => {
  it("leaves plain text alone", () => {
    expect(p("Buy milk", T)).toEqual({ title: "Buy milk" });
    expect(p("  spaced   out  ", T)).toEqual({ title: "Spaced out" });
  });
  it("removes connecting words", () => {
    expect(p("rapat pada hari jumat", T)).toMatchObject({ title: "Rapat", date: "2026-12-11" });
    expect(p("dentist on friday at 3pm", T)).toMatchObject({ title: "Dentist", time: "15:00" });
  });
  it("keeps the words when nothing else is left", () => {
    expect(p("besok", T)).toMatchObject({ title: "besok", date: "2026-12-09" });
  });
});
