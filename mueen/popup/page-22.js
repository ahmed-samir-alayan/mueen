
(function (A) {
  "use strict";

  const reminders = [
    "أَسْتَغْفِرُ اللَّهَ",
    "اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ",
    "سُبْحَانَ اللَّهِ",
    "الْحَمْدُ لِلَّهِ",
    "اللَّهُ أَكْبَرُ",
    "لَا إِلَهَ إِلَّا اللَّهُ",
    "أَسْتَغْفِرُ اللَّهَ وَأَتُوبُ إِلَيْهِ", // صحيح البخاري 6307
    "سُبْحَانَ اللَّهِ وَبِحَمْدِهِ", // صحيح البخاري 6405
    "حَسْبُنَا اللَّهُ وَنِعْمَ الْوَكِيلُ", // آل عمران 173
    "اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ وَعَلَى آلِ مُحَمَّدٍ", // صحيح البخاري 3370 (من الدعاء)
    "لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ", // صحيح البخاري 6384
    "رَبِّ زِدْنِي عِلْمًا", // طه 114
    "رَبَّنَا تَقَبَّلْ مِنَّا" // البقرة 127
  ];

  function nextQuickReminder(settings, previous, now = Date.now()) {
    const interval = settings.quickInterval * 1000;
    const duration = settings.quickDuration * 1000;
    if (!Number.isFinite(previous?.due) || !Number.isInteger(previous.index ?? -1)) previous = null;
    const changed = previous?.interval !== interval;
    const due = !previous ? now + interval
      : changed ? (previous.lastShown ?? now) + interval : previous.due;
    if (due > now) {
      const state = changed ? { ...previous, interval, due } : previous;
      return { retry: due - now, state };
    }
    const index = ((previous.index ?? -1) + 1) % reminders.length;
    const retry = Math.max(interval, duration + 1000);
    return { text: reminders[index], retry, state: { interval, index, lastShown: now, due: now + retry } };
  }

  A.nextQuickReminder = nextQuickReminder;
  A.loadingDhikrText = () => reminders[Math.floor(Math.random() * reminders.length)];
})(globalThis.AZKAR);

