(function (A) {
  "use strict";

  const formatters = new Map();
  function formatter(language, calendar, options) {
    const key = JSON.stringify([language, calendar, options]);
    if (!formatters.has(key)) {
      formatters.set(key, new Intl.DateTimeFormat(language === "ar" ? "ar-EG" : "en-GB", {
        ...options, calendar, timeZone: "UTC", numberingSystem: language === "ar" ? "arab" : "latn"
      }));
    }
    return formatters.get(key);
  }

  function civilDay(date, offset = 0) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset, 12);
  }

  function calendarDay(date, offset) {
    return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate() + (A.effectiveHijriOffset?.(date, offset) ?? offset), 12));
  }

  function hijriParts(date, offset = 0) {
    const parts = Object.fromEntries(formatter("en", "islamic-umalqura", {
      year: "numeric", month: "numeric", day: "numeric"
    }).formatToParts(calendarDay(date, offset)).map(({ type, value }) => [type, value]));
    return { y: Number(parts.year), m: Number(parts.month), d: Number(parts.day) };
  }

  function calendarLabel(date, language, calendar, options, offset = 0) {
    return formatter(language, calendar, options).format(calendarDay(date, offset));
  }

  // Single source for calendar markers, occasion alerts and fasting exclusions.
  const events = [
    { id: "newYear", month: 1, day: 1, ar: "رأس السنة الهجرية", en: "Hijri New Year" },
    { id: "ashura", month: 1, day: 10, ar: "عاشوراء", en: "Ashura" },
    { id: "ramadan", month: 9, day: 1, ar: "بداية رمضان", en: "Start of Ramadan" },
    { id: "fitr", month: 10, day: 1, ar: "عيد الفطر", en: "Eid al-Fitr" },
    { id: "dhulHijjah", month: 12, day: 1, ar: "بداية ذي الحجّة", en: "Start of Dhul Hijjah" },
    { id: "arafah", month: 12, day: 9, ar: "يوم عرفة", en: "Day of Arafah" },
    { id: "adha", month: 12, day: 10, ar: "عيد الأضحى", en: "Eid al-Adha" },
    { id: "tashriq", month: 12, day: 11, end: 13, ar: "أيام التشريق", en: "Days of Tashriq" }
  ];

  function occasionOn(date, offset) {
    const { m, d } = hijriParts(date, offset);
    return events.find(event => event.month === m && d >= event.day && d <= (event.end ?? event.day));
  }

  function upcomingOccasions(date, offset, limit = 3) {
    const upcoming = [];
    for (let i = 0; i < 370 && upcoming.length < limit; i++) {
      const day = civilDay(date, i);
      const event = occasionOn(day, offset);
      if (event && (i === 0 || occasionOn(civilDay(day, -1), offset)?.id !== event.id)) {
        upcoming.push({ day, event });
      }
    }
    return upcoming;
  }

  function fastingReasons(date, settings) {
    const hijri = hijriParts(date, A.effectiveHijriOffset?.(date, settings) ?? settings.hijriOffset);
    const { m, d } = hijri;
    if (m === 9 || (m === 10 && d === 1) || (m === 12 && d >= 10 && d <= 13)) return [];
    const weekday = date.getDay();
    const reasons = [];
    if (settings.fastingReminders.mondayThursday && [1, 4].includes(weekday)) {
      reasons.push(calendarLabel(date, settings.lang, "gregory", { weekday: "long" }));
    }
    if (settings.fastingReminders.whiteDays && [13, 14, 15].includes(d)) {
      reasons.push(settings.lang === "en" ? "White Days" : "الأيام البيض");
    }
    return reasons;
  }

  function reminderAt(date, time) {
    const normalized = A.parseReminderTime(time);
    if (!normalized) return NaN;
    const [hour, minute] = normalized.split(":").map(Number);
    return civilDay(date).setHours(hour, minute, 0, 0);
  }

  function nextReminderAt(time, now = new Date(), eligible = () => true, days = 370) {
    for (let offset = 0; offset < days; offset++) {
      const day = civilDay(now, offset);
      const timestamp = reminderAt(day, time);
      if (timestamp > +now && eligible(day)) return timestamp;
    }
    return null;
  }

  function currentReminder(scheduledTime, time, now = new Date(), maxDelay = 90 * 60000) {
    const scheduled = new Date(scheduledTime);
    return A.dateKey(scheduled) === A.dateKey(now) && scheduledTime === reminderAt(scheduled, time) &&
      +now - scheduledTime >= 0 && +now - scheduledTime <= maxDelay;
  }

  Object.assign(A, { civilDay, hijriParts, calendarLabel, occasionOn, upcomingOccasions, fastingReasons,
    reminderAt, nextReminderAt, currentReminder });
})(globalThis.AZKAR);
