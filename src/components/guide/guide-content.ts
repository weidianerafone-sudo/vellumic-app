/**
 * The text of the Guide page, in English. Every string is translated at render time with t()
 * (Indonesian lives in src/lib/i18n-id.ts).
 */
import {
  Archive,
  Bell,
  BookOpen,
  CalendarDays,
  ChartColumn,
  FlaskConical,
  House,
  Search,
  Settings,
  Smartphone,
  type LucideIcon,
} from "lucide-react";

export type GuideSection = {
  id: string;
  title: string;
  icon: LucideIcon;
  /** Accent colour for the icon. */
  tone: string;
  /** Where the page lives (omit for sections that aren't a page). */
  href?: string;
  /** One sentence: what this page is for. */
  what: string;
  /** "Use it when…" examples. */
  when: string[];
  /** Step-by-step, in the order people usually do it. */
  steps: string[];
  tips: string[];
};

export const GUIDE: GuideSection[] = [
  {
    id: "today",
    title: "Today",
    icon: House,
    tone: "var(--ev-work)",
    href: "/today",
    what: "Your home base: what's planned for today, what's left, and how your week is going, on one screen.",
    when: ["You open Vellumic in the morning", "You want to see what's next without opening the calendar"],
    steps: [
      "Read the top: a greeting, today's date, and buttons to open the Calendar or write your journal.",
      "Look at “Today's sheet”: everything planned for today, in time order. Tick the circle to mark a task as done.",
      "Check “Overdue”: unfinished tasks from earlier days. Tick them off, or give them a new day in the Calendar.",
      "Use the week strip to peek at another day; “Back to today” brings you home.",
      "Need to focus? Start the Focus timer, pick a length and work until it rings.",
    ],
    tips: [
      "New here? The “Get started” card walks you through your first task, journal entry and archive item.",
      "Running a Life Lab experiment? Its card shows up here so you can tick it off in one tap.",
    ],
  },
  {
    id: "calendar",
    title: "Calendar",
    icon: CalendarDays,
    tone: "var(--ev-personal)",
    href: "/",
    what: "Plan your days: tasks, daily logs and everything you save, laid out by date.",
    when: ["Planning tomorrow or next week", "Moving a task to another day", "Seeing what you did last month"],
    steps: [
      "Pick a view at the top: Month, Week, Day or List.",
      "Press “New” (or click an empty day or time) to add something. Choose the type: Task, Daily log, Moment, Project or Finding.",
      "Give it a title, and if you like a time, notes, tags, a priority, a checklist and a category colour.",
      "To make it repeat, choose every day, every weekday, every week or every month, and an end date.",
      "Drag an item to another day to reschedule it. Click an item to edit or delete it.",
    ],
    tips: [
      "Deleted something by mistake? Press “Undo” in the message at the bottom.",
      "When you edit a repeating task, you can change just that one or that one and every later repeat.",
      "Use the left panel to hide or show schedules and categories.",
      "The download button exports your calendar as an .ics file for Google Calendar, Apple Calendar or Outlook.",
    ],
  },
  {
    id: "journal",
    title: "Journal",
    icon: BookOpen,
    tone: "var(--ev-health)",
    href: "/journal",
    what: "A one-minute diary: pick a mood, write a few lines and add a photo of the day.",
    when: ["At the end of the day", "When something happened you want to remember", "When your head feels full"],
    steps: [
      "Tap the face that matches how the day felt.",
      "Write a few lines. Stuck? Use the daily prompt or pick one of the templates.",
      "Add a “Photo of the day” if you like.",
      "That's it: it saves by itself while you type (you'll see “Saved”).",
      "Use the arrows to go to earlier days, or search your past entries.",
    ],
    tips: [
      "Only have a second? A mood on its own counts too, and keeps your streak going.",
      "“On this day” shows what you wrote on the same date before.",
      "Your calendar for that day is shown next to the entry, so you remember what happened.",
    ],
  },
  {
    id: "archive",
    title: "Archive",
    icon: Archive,
    tone: "var(--ev-study)",
    href: "/archive",
    what: "Your collection of things worth keeping: special moments, finished projects and lessons learned.",
    when: ["You finished something you're proud of", "You learned something you don't want to forget", "You need to find an old memory"],
    steps: [
      "Press “New item” and choose Moment, Project or Finding.",
      "Add a title, a date, a few words and a photo if you have one.",
      "Filter by type, sort by newest, oldest or A–Z, and switch between grid and list.",
      "Pin your favourites so they stay at the top.",
      "Use “Ask your archive” to ask a question in plain words, like “When did I finish my portfolio?”.",
    ],
    tips: [
      "Results from Life Lab experiments can be saved here as Findings.",
      "AI answers can be wrong, so check the linked items it shows.",
    ],
  },
  {
    id: "insights",
    title: "Insights",
    icon: ChartColumn,
    tone: "var(--ev-work)",
    href: "/insights",
    what: "See how your days really went: tasks finished, mood, journaling and your busiest days, in simple charts.",
    when: ["At the end of a week or month", "When you want to know if things are getting better"],
    steps: [
      "Choose a time range: 7, 30 or 90 days.",
      "Read the four numbers at the top. The small arrows compare them with the period before.",
      "Scroll through the charts: mood per day, tasks per week, your weekly rhythm and categories.",
      "Press “Generate review” for a short AI recap of your week or month, with highlights and a focus for next time.",
    ],
    tips: ["Reviews are saved, so you can read earlier ones later.", "A review can be added to your journal in one tap."],
  },
  {
    id: "lab",
    title: "Life Lab",
    icon: FlaskConical,
    tone: "var(--ev-study)",
    href: "/lab",
    what: "Learn what really works for you: Life Lab finds patterns in your own data and helps you test small habits.",
    when: ["You wonder why some days feel better than others", "You want to try a new habit and see if it helps"],
    steps: [
      "Mirror: read the patterns found in your last 30, 60 or 90 days, with the number of days behind each one.",
      "Press “Make it an experiment” on a pattern, or “New experiment” to make your own.",
      "Choose the habit, how long (7, 14 or 21 days) and what to watch (mood, tasks done or journaling).",
      "Each day, tick off the daily task it adds when you do the habit.",
      "Read the result: “Seems to help”, “No clear difference” or “Not enough data yet”. Save it to your rulebook or download it as an image.",
    ],
    tips: [
      "Patterns show what tends to go together, not what causes what.",
      "Add a rule like “6 tasks per day at most” and you'll get a gentle nudge when a day gets too full.",
      "No data yet? Try it with sample data first.",
    ],
  },
  {
    id: "reminders",
    title: "Reminders",
    icon: Bell,
    tone: "var(--ev-health)",
    href: "/reminders",
    what: "Never miss what matters: what's due, what's overdue, and notifications on this device.",
    when: ["You want a list of everything due soon", "You want a nudge before tasks or to write your journal"],
    steps: [
      "Add a quick reminder with “Remind me to…” and pick a day.",
      "Look through Overdue, Today and the next 7 or 14 days. Tick things off as you go.",
      "Push a task one day later or snooze it to tomorrow in one tap.",
      "Turn on browser notifications, then choose: a heads-up before timed tasks, and a daily journal nudge.",
      "Press “Send a test notification” to check it works.",
    ],
    tips: [
      "Notifications appear while Vellumic is open in a tab or installed as an app.",
      "The journal nudge only comes if you haven't written yet that day.",
    ],
  },
  {
    id: "search",
    title: "Search",
    icon: Search,
    tone: "var(--ev-work)",
    href: "/search",
    what: "Find anything you've ever saved: tasks, logs, journal entries and archive items.",
    when: ["You remember a word but not the date", "You want everything about one topic"],
    steps: [
      "Open Search from the menu, or press / anywhere. Ctrl+K (Cmd+K on Mac) opens the command palette, which also finds items.",
      "Type a word, like “portfolio” or “run”.",
      "Click a result to open it on the right page.",
      "Can't find it? Press “Ask AI instead” to ask in plain words.",
    ],
    tips: ["Search looks in titles, notes and tags.", "Type more words to narrow down a long list."],
  },
  {
    id: "settings",
    title: "Settings",
    icon: Settings,
    tone: "var(--muted)",
    href: "/settings",
    what: "Make Vellumic yours and stay in control of your account and data.",
    when: ["Changing your name, email or password", "Switching theme or language", "Backing up or deleting your data"],
    steps: [
      "Profile: change how Vellumic greets you, your email and your password.",
      "Appearance: light, dark, or follow your device. Language: English or Bahasa Indonesia.",
      "Export: download a full copy as JSON, or your calendar as an .ics file.",
      "Install Vellumic as an app on your phone or computer.",
      "Danger zone: delete all your data, or your whole account.",
    ],
    tips: ["“Add sample data” fills the app with examples, handy for trying things out.", "Deleting can't be undone, so export a copy first."],
  },
  {
    id: "phone",
    title: "On your phone",
    icon: Smartphone,
    tone: "var(--ev-personal)",
    what: "Vellumic is made for small screens too. These gestures make it quicker.",
    when: ["Using Vellumic on the go"],
    steps: [
      "Use the bar at the bottom: Today, Calendar, Journal and Menu. Menu has every other page, the theme and the language.",
      "Tap the big + in the middle to add a journal entry, task, log, moment, project or finding from anywhere.",
      "In the Calendar, swipe left or right to go to the next or previous month, week or day.",
      "Press and hold a task, then drag it to another day.",
      "Pull down from the top of a page to refresh.",
    ],
    tips: [
      "Install it like an app: in Safari tap Share → “Add to Home Screen”; in Chrome tap the menu → “Install app”.",
      "Panels that slide up from the bottom close when you swipe them down.",
    ],
  },
];

/** "I want to…" → the page that does it. */
export const QUICK: { want: string; id: string }[] = [
  { want: "See what's on today", id: "today" },
  { want: "Plan tomorrow or next week", id: "calendar" },
  { want: "Write about my day", id: "journal" },
  { want: "Keep a special moment or a win", id: "archive" },
  { want: "See how my month went", id: "insights" },
  { want: "Test if a habit helps me", id: "lab" },
  { want: "Get a nudge before things start", id: "reminders" },
  { want: "Find something I wrote", id: "search" },
  { want: "Change theme, language or password", id: "settings" },
];

export const FAQ: { q: string; a: string }[] = [
  {
    q: "What's the difference between a task, a daily log and the journal?",
    a: "A task is something to do (you can tick it off). A daily log is a note of what you worked on. The journal is one entry per day about how the day felt, with a mood.",
  },
  {
    q: "What are moments, projects and findings?",
    a: "They are the three kinds of archive items: a moment is a memory, a project is something you finished, a finding is something you learned.",
  },
  {
    q: "Who can see my data?",
    a: "Only you. Every row in the database is locked to your account. We don't sell data or show ads.",
  },
  {
    q: "Does the AI read my journal?",
    a: "Only when you use an AI feature (Ask your archive, reviews or the Life Lab summary), and only for that answer. Life Lab patterns are calculated in your browser without AI.",
  },
  {
    q: "Can I use it on my phone and laptop?",
    a: "Yes. Sign in with the same account and everything stays in sync. You can also install it like an app.",
  },
  {
    q: "How do I switch between English and Indonesian?",
    a: "Use the language switch in Settings, or in the Menu on your phone.",
  },
  {
    q: "I deleted something by mistake. Can I get it back?",
    a: "Right after deleting, press “Undo” in the message at the bottom of the screen. After that it's gone for good.",
  },
];
