(function (A) {
  "use strict";

  const CALENDAR_AUTHORITY = "https://www.dar-alifta.org/en/service/lunar-months-moon-sighting";
  const HIJRI_CONFIRMATION_KEY = "azkar_hijri_confirmation";
  const CAIRO_TIME_ZONE = "Africa/Cairo";
  const publishedConfirmation = {
    date: "2026-12-10", offset: 0,
    source: "https://www.dar-alifta.org/ar/articles/details/12627"
  };
  const months = [
    /muharram/, /safar/, /rabi\s+al\s+awwal/, /rabi\s+al\s+(?:akhir|thani)/,
    /jumad[aa]+\s+al\s+(?:ula|awwal)/, /jumad[aa]+\s+al\s+(?:akhirah?|thaniyah)/,
    /rajab/, /sha\s*ban/, /ramadan/, /shawwal/, /dhu(?:\s+al|l)?\s+q[ai]\s*dah?/, /dhu(?:\s+al|l)?\s+hijjah/
  ];
  const gregorianMonths = "january february march april may june july august september october november december".split(" ");

  function parseAuthorityDate(html, today) {
    if (typeof html !== "string" || html.length > 1000000) return null;
    const text = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
      .replace(/<[^>]*>/g, " ").replace(/&nbsp;|&#160;/gi, " ")
      .replace(/&(?:apos|#39);|[’'\u2010-\u2014-]/g, " ").replace(/\uFEFF/g, " ").replace(/\s+/g, " ").toLowerCase();
    const pair = /hijri date\s+(\d{1,2}) ([a-z ]{3,38}) (\d{4})(?:\s+ah)?\s+gregorian date\s+(?:[a-z]+,?\s+)?(\d{1,2}) ([a-z]+) (\d{4})\b/.exec(text);
    if (!pair) return null;
    const [, hijriDay, monthName, year, day, month, gregorianYear] = pair;
    const gregorianMonth = gregorianMonths.indexOf(month) + 1;
    const hijriMonth = months.findIndex(pattern => pattern.test(monthName)) + 1;
    const h = { y: Number(year), m: hijriMonth, d: Number(hijriDay) };
    if (!gregorianMonth || !hijriMonth || h.d < 1 || h.d > 30) return null;
    const key = [gregorianYear, gregorianMonth, day].map(value => String(Number(value)).padStart(2, "0")).join("-");
    if (key !== A.dateKey(today)) return null;
    const offset = [-2, -1, 0, 1, 2].find(delta => {
      const proposed = A.hijriParts(today, delta);
      return proposed.y === h.y && proposed.m === h.m && proposed.d === h.d;
    });
    return offset === undefined ? null : { date: key, offset };
  }

  function confirmedHijri(date, preference) {
    if (!preference?.egyptHijri || preference.hijriOffset ||
      Intl.DateTimeFormat().resolvedOptions().timeZone !== CAIRO_TIME_ZONE) return null;
    const key = A.dateKey(date);
    const recorded = preference.hijriConfirmation;
    const live = /^\d{4}-\d{2}-\d{2}$/u.test(recorded?.date || "") &&
      Number.isInteger(recorded.offset) && Math.abs(recorded.offset) <= 2
      ? { date: recorded.date, offset: recorded.offset } : null;
    for (const confirmation of [live, publishedConfirmation]) {
      if (!confirmation) continue;
      if (confirmation.date === key) return confirmation;
      const [year, month, day] = confirmation.date.split("-").map(Number);
      const anchor = new Date(year, month - 1, day, 12);
      const difference = Math.abs((Date.parse(key) - Date.parse(confirmation.date)) / 86400000);
      if (difference > 28) continue;
      const confirmed = A.hijriParts(anchor, confirmation.offset);
      const candidate = A.hijriParts(date, confirmation.offset);
      // After day 29 a new month depends on sighting.
      if (candidate.y === confirmed.y && candidate.m === confirmed.m && candidate.d <= 29) return confirmation;
    }
    return null;
  }

  function effectiveHijriOffset(date, preference = 0) {
    if (typeof preference === "number") return preference;
    return preference.hijriOffset || confirmedHijri(date, preference)?.offset || 0;
  }

  Object.assign(A, { CALENDAR_AUTHORITY, HIJRI_CONFIRMATION_KEY, parseAuthorityDate, confirmedHijri, effectiveHijriOffset });
})(globalThis.AZKAR);
