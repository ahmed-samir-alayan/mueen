(function (A) {
  "use strict";

  const BEADS_KEY = "azkar_beads";
  const BEAD_PLACEMENT_KEY = "azkar_bead_placement";
  const BEAD_PHRASES = Object.freeze({
    tasbih: "سُبْحَانَ اللَّهِ", hamd: "الْحَمْدُ لِلَّهِ", takbir: "اللَّهُ أَكْبَرُ",
    tahlil: "لَا إِلَهَ إِلَّا اللَّهُ", istighfar: "أَسْتَغْفِرُ اللَّهَ", salawat: "اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ"
  });

  function pruneBeads(record, now = new Date()) {
    if (!record) return record;
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6, 12);
    const today = A.dateKey(now);
    const cutoff = A.dateKey(start);
    const days = Object.entries(record.days || {});
    const kept = days.filter(([date]) => date >= cutoff && date <= today);
    return kept.length === days.length ? record : { ...record, days: Object.fromEntries(kept) };
  }

  function incrementBead(record, phrase, now = new Date()) {
    if (!Object.hasOwn(BEAD_PHRASES, phrase)) return null;
    const date = A.dateKey(now);
    const kept = pruneBeads(record, now) || {};
    const { totals = {}, days = {} } = kept;
    const day = days?.[date] || {};
    return {
      ...kept,
      totals: { ...totals, [phrase]: nextCount(totals?.[phrase]) },
      days: { ...days, [date]: { ...day, [phrase]: nextCount(day[phrase]) } }
    };
  }

  function storedCount(value) {
    const count = typeof value === "string" ? Number(value) : value;
    return Number.isSafeInteger(count) && count > 0 ? count : 0;
  }

  function nextCount(value) {
    return Math.min(Number.MAX_SAFE_INTEGER, storedCount(value) + 1);
  }

  const BEAD_PERIODS = Object.freeze({
    session: ["الجلسة الحالية", "Current session"], today: ["اليوم", "Today"],
    week: ["آخر ٧ أيام", "Last 7 days"], total: ["الإجمالي الكلي", "All time"]
  });

  function beadPeriodLabel(mode, lang) {
    return (BEAD_PERIODS[mode] || BEAD_PERIODS.today)[lang === "en" ? 1 : 0];
  }

  function beadCount(record, phrase, mode, date = A.dateKey()) {
    if (!Object.hasOwn(BEAD_PHRASES, phrase)) return 0;
    if (mode === "total") return storedCount(record?.totals?.[phrase]);
    if (mode === "week") {
      const end = new Date(date + "T12:00:00");
      const first = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 6, 12);
      const cutoff = A.dateKey(first);
      return Object.entries(record?.days || {}).reduce((sum, [day, counts]) =>
        day >= cutoff && day <= date ? Math.min(Number.MAX_SAFE_INTEGER, sum + storedCount(counts?.[phrase])) : sum, 0);
    }
    const today = storedCount(record?.days?.[date]?.[phrase]);
    const start = record?.sessionStarts?.[phrase];
    return mode === "session" && start?.date === date ? Math.max(0, today - storedCount(start.count)) : today;
  }

  function resetBeadSession(record, phrase, date = A.dateKey()) {
    if (!beadCount(record, phrase, "session", date)) return null;
    return {
      ...record,
      sessionStarts: {
        ...record.sessionStarts, [phrase]: { date, count: beadCount(record, phrase, "today", date) }
      }
    };
  }

  const beadFormats = {
    ar: { exact: new Intl.NumberFormat("ar-EG-u-nu-arab"), short: new Intl.NumberFormat("ar-EG-u-nu-arab", { maximumFractionDigits: 1, useGrouping: false }) },
    en: { exact: new Intl.NumberFormat("en"), short: new Intl.NumberFormat("en", { maximumFractionDigits: 1, useGrouping: false }) }
  };
  const beadUnits = [
    { base: 1e15, ar: "كوادريليون", en: "Q" }, { base: 1e12, ar: "تريليون", en: "T" },
    { base: 1e9, ar: "مليار", en: "B" }, { base: 1e6, ar: "مليون", en: "M" }, { base: 1e3, ar: "ألف", en: "K" }
  ];

  function formatBeadCount(count, lang) {
    const locale = lang === "en" ? "en" : "ar";
    const value = storedCount(count);
    const formats = beadFormats[locale];
    const exact = formats.exact.format(value);
    if (value < 10_000) return { exact, display: exact };
    const unit = beadUnits.find(({ base }) => value >= base);
    const decimals = value < unit.base * 100 ? 10 : 1;
    const amount = Math.floor(value / (unit.base / decimals)) / decimals;
    const display = formats.short.format(amount) + (locale === "ar" ? "\u00a0" : "") + unit[locale];
    return { exact, display };
  }

  Object.assign(A, { BEADS_KEY, BEAD_PLACEMENT_KEY, BEAD_PHRASES, BEAD_PERIODS, pruneBeads,
    incrementBead, beadCount, beadPeriodLabel, resetBeadSession, formatBeadCount });
})(globalThis.AZKAR);
