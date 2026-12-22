(function (A) {
  "use strict";

  const SESSION_KEYS = Object.freeze({ morning: "azkar_session_morning", evening: "azkar_session_evening" });

  function savedCount(value) {
    const count = typeof value === "string" ? Number(value) : value;
    return Number.isSafeInteger(count) && count > 0 ? count : 0;
  }

  function readingSession(category, stored, today = A.dateKey()) {
    if (!Object.hasOwn(SESSION_KEYS, category)) return null;
    const entries = A.rotationEntries([category]);
    const index = stored?.date === today ? entries.findIndex(item => item.id === stored.entryId) : -1;
    const item = entries[Math.max(0, index)];
    const target = Math.max(1, item.count || 1);
    return {
      date: today, entryId: item.id, index: Math.max(0, index), length: entries.length,
      count: index >= 0 ? Math.min(target, savedCount(stored.count)) : 0,
      target, finished: index >= 0 && index === entries.length - 1 && stored.finished === true,
      started: index >= 0
    };
  }

  function changeSession(category, stored, action, expectedId, today = A.dateKey()) {
    const state = readingSession(category, stored, today);
    if (!state) return null;
    if (action === "restart") return readingSession(category, null, today);
    if (expectedId !== state.entryId || state.finished) return state;
    if (action === "start") return { ...state, started: true };
    if (action === "count") {
      if (state.target <= 1 || state.count >= state.target) return state;
      if (state.count + 1 < state.target) return { ...state, count: state.count + 1, started: true };
    }
    if (action === "next" && state.target > 1 && state.count < state.target) return state;
    const step = action === "next" || action === "count" ? 1 : action === "previous" ? -1 : 0;
    if (!step || state.index + step < 0) return state;
    if (state.index + step === state.length) return { ...state, count: state.target, finished: true, started: true };
    const item = A.rotationEntries([category])[state.index + step];
    return readingSession(category, { date: today, entryId: item.id }, today);
  }

  const READING_HISTORY_KEY = "azkar_reading_history";

  const FLOATING_PROGRESS_KEY = "azkar_floating_progress";

  function floatingProgress(record, date = A.dateKey()) {
    if (record?.date !== date) return {};
    return Object.fromEntries(Object.entries(record.entries || {}).flatMap(([id, saved]) => {
      const count = savedCount(saved);
      const target = A.findById(id)?.count;
      return count > 0 && count < target ? [[id, count]] : [];
    }));
  }

  function countFloating(entryId, expected, record, history, date = A.dateKey()) {
    const item = A.findById(entryId);
    if (!item || !(item.count > 1) || !Number.isInteger(expected) || expected < 0 || expected >= item.count) return { ok: false };
    const entries = floatingProgress(record, date);
    const previous = entries[entryId] || 0;
    // A second tab may have finished the same set while this request was queued.
    if (!previous && expected > 0) {
      const readings = history?.[date];
      return Array.isArray(readings) && readings.includes(entryId) ? { ok: true, count: item.count, complete: true } : { ok: false };
    }
    const count = previous + 1;
    const complete = count >= item.count;
    delete entries[entryId];
    if (!complete) entries[entryId] = count;
    const patch = { [FLOATING_PROGRESS_KEY]: { date, entries } };
    if (complete) patch[READING_HISTORY_KEY] = recordReading(history, entryId, date);
    return { ok: true, count, complete, patch };
  }

  function resumeFloating(items, record, date = A.dateKey()) {
    const entries = Object.keys(floatingProgress(record, date)).reverse();
    return entries.find(id => items.some(item => item.id === id && item.count > 1));
  }

  function readingWeek(history, end = new Date()) {
    const day = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 6, 12);
    return Array.from({ length: 7 }, () => {
      const date = A.dateKey(day);
      const ids = Array.isArray(history?.[date]) ? history[date] : [];
      const entries = [...new Set(ids)].map(A.findById).filter(Boolean);
      day.setDate(day.getDate() + 1);
      return { date, count: entries.length, entries };
    });
  }

  function pruneReadingHistory(history, date = A.dateKey()) {
    const records = history || {};
    const end = new Date(date + "T12:00:00");
    const cutoff = A.dateKey(new Date(end.getFullYear(), end.getMonth(), end.getDate() - 6, 12));
    const retained = Object.entries(records).filter(([day, ids]) =>
      /^\d{4}-\d{2}-\d{2}$/.test(day) && day >= cutoff && day <= date && Array.isArray(ids) && ids.length
    );
    return retained.length === Object.keys(records).length ? records : Object.fromEntries(retained);
  }

  function sessionReadCount(category, history, date = A.dateKey()) {
    const ids = new Set(Array.isArray(history?.[date]) ? history[date] : []);
    return A.rotationEntries([category]).filter(item => ids.has(item.id)).length;
  }

  function recordReading(history, entryId, date = A.dateKey()) {
    const retained = pruneReadingHistory(history, date);
    const entries = retained[date] || [];
    if (!A.findById(entryId) || entries.includes(entryId)) return retained;
    return { ...retained, [date]: [...entries, entryId] };
  }

  function nextReadingDay(date = new Date()) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime();
  }

  function staleReadingProgress(records, today = A.dateKey()) {
    return [FLOATING_PROGRESS_KEY, ...Object.values(SESSION_KEYS)]
      .filter(key => records[key] && records[key].date !== today);
  }

  function watchReadingDay(onChange) {
    let date = A.dateKey();
    let timer;
    function check() {
      clearTimeout(timer);
      const today = A.dateKey();
      if (today !== date) {
        date = today;
        onChange();
      }
      timer = setTimeout(check, Math.max(20, nextReadingDay() - Date.now() + 20));
    }
    window.addEventListener("focus", check);
    window.addEventListener("pageshow", check);
    document.addEventListener("visibilitychange", check);
    check();
  }

  function completedReading(before, after, action, expectedId) {
    if (!before || !after || before.finished || expectedId !== before.entryId) return false;
    if (action === "count") {
      return before.target > 1 && before.count === before.target - 1 && (after.entryId !== before.entryId || after.finished);
    }
    return action === "next" && before.target === 1 && (after.finished || after.entryId !== before.entryId);
  }

  function dailySessionCategory(settings, now = new Date()) {
    const times = settings.prayerEnabled ? A.prayerTimingsForDate(settings, now) : null;
    const fajr = A.prayerTimeToTs(times?.Fajr, now);
    const asr = A.prayerTimeToTs(times?.Asr, now);
    if (fajr && asr && fajr < asr) return now.getTime() >= fajr && now.getTime() < asr ? "morning" : "evening";
    return now.getHours() >= 5 && now.getHours() < 16 ? "morning" : "evening";
  }

  Object.assign(A, { SESSION_KEYS, READING_HISTORY_KEY, FLOATING_PROGRESS_KEY, floatingProgress, countFloating, resumeFloating, readingSession, changeSession, recordReading, readingWeek, sessionReadCount, pruneReadingHistory, nextReadingDay, staleReadingProgress, watchReadingDay, completedReading, dailySessionCategory });
})(globalThis.AZKAR);
