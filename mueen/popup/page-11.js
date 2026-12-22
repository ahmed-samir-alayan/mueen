(function (A) {
  "use strict";

  function normalizeSearch(value) {
    return A.localizeDigits(value, "en").normalize("NFKD").replace(/\p{M}|ـ/gu, "").replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").toLowerCase();
  }

  function rotationKey(text) {
    return normalizeSearch(text).replace(/[^\p{L}\p{N}]/gu, "");
  }

  function shuffled(items, random = Math.random) {
    const result = items.slice();
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  function uniqueTexts(items) {
    const keys = new Set();
    return items.filter(item => {
      const key = rotationKey(item.text);
      if (keys.has(key)) return false;
      keys.add(key);
      return true;
    });
  }

  function balanced(items) {
    const groups = new Map();
    for (const item of items) {
      if (!groups.has(item.category)) groups.set(item.category, []);
      groups.get(item.category).push(item);
    }
    let queues = shuffled([...groups.values()]).map(items => shuffled(items));
    const out = [];
    while (queues.length) {
      for (const queue of queues) out.push(queue.pop());
      queues = queues.filter(queue => queue.length);
    }
    return uniqueTexts(out);
  }

  // Each group has the same chance of leading, even with differently sized catalogs.
  function pickStart(items, recent, preferred = null, random = Math.random) {
    if (!items.length) return null;
    const preferredItems = items.filter(item => item.category === preferred);
    const pool = preferredItems.length ? preferredItems : items;
    const recentKeys = new Set(recent);
    const unseen = pool.filter(item => !recentKeys.has(rotationKey(item.text)));
    let eligible = unseen;
    if (!eligible.length) {
      const recency = new Map(recent.map((key, index) => [key, index]));
      const oldest = Math.max(...pool.map(item => recency.get(rotationKey(item.text))));
      eligible = pool.filter(item => recency.get(rotationKey(item.text)) === oldest);
    }
    const categories = [...new Set(eligible.map(item => item.category))];
    const category = categories[Math.floor(random() * categories.length)];
    const group = eligible.filter(item => item.category === category);
    return group[Math.floor(random() * group.length)];
  }

  const onDemand = new Set(["prayerDhikr", "mosque", "fasting", "seasonal", "occasions", "sleep"]);

  // The general pool deliberately excludes worship and date-specific occasions.
  function rotationFor(settings, date = new Date()) {
    const selected = settings.activeCategory;
    const enabled = category => Object.hasOwn(A.CATEGORIES, category) && settings.categories[category];
    if (enabled(selected) && !onDemand.has(selected)) {
      return { categories: [selected], preferred: null, ordered: Boolean(settings.ordered) };
    }
    const categories = ["general", "duas", "tasbih", "prophets", "names"].filter(enabled);
    const hour = date.getHours();
    const period = hour >= 3 && hour < 11 ? "morning" : hour >= 16 && hour < 23 ? "evening" : null;
    const preferred = selected === "auto" && period && enabled(period)
      && settings.completed?.[period] !== A.dateKey(date) ? period : null;
    if (preferred) categories.unshift(preferred);
    return { categories, preferred, ordered: false };
  }

  function hasCardEntries(settings, date = new Date()) {
    return rotationEntries(rotationFor(settings, date).categories).length > 0;
  }

  function rotationEntries(categories, explicit = false) {
    const items = A.collect(categories);
    if (explicit) return items;
    return items.filter(item => item.sourceKind !== "unreviewed").concat(A.personalEntries().filter(item => item.floating && categories.includes(item.category)));
  }

  const GENERAL_CYCLE_KEY = "azkar_general_cycle";

  function generalCycle(items, stored) {
    const completed = Number.isSafeInteger(stored?.completed) && stored.completed >= 0 ? stored.completed : 0;
    const seen = Array.isArray(stored?.seen) ? stored.seen : [];
    const keys = new Set(seen.map(id => A.findById(id)).filter(Boolean).map(item => rotationKey(item.text)));
    const distinct = uniqueTexts(items);
    const remaining = distinct.filter(item => !keys.has(rotationKey(item.text)));
    return { completed, seen, remaining, total: distinct.length, read: distinct.length - remaining.length };
  }

  function generalChoices(items, stored, previous) {
    const { remaining } = generalCycle(items, stored);
    const candidates = remaining.length ? remaining : uniqueTexts(items);
    const latest = previous || A.findById(stored?.last);
    if (!latest) return { candidates, starts: candidates };
    const differentText = candidates.filter(item => rotationKey(item.text) !== rotationKey(latest.text));
    const choices = differentText.length ? differentText : candidates;
    const differentCategory = choices.filter(item => item.category !== latest.category);
    return { candidates, starts: differentCategory.length ? differentCategory : choices };
  }

  function advanceGeneralCycle(settings, message, stored, now = Date.now()) {
    if (settings.activeCategory !== "all" || !Number.isSafeInteger(message.round)) return null;
    const items = rotationEntries(rotationFor(settings).categories);
    const current = A.findById(message.entryId);
    const cycle = generalCycle(items, stored);
    if (!current || message.round !== cycle.completed) return null;
    const key = rotationKey(current.text);
    const remaining = cycle.remaining.length ? cycle.remaining : uniqueTexts(items);
    if (!remaining.some(item => rotationKey(item.text) === key)) return null;
    const finished = remaining.length === 1;
    return {
      completed: cycle.completed + Number(finished),
      completedAt: finished ? now : stored?.completedAt ?? null,
      last: current.id,
      seen: finished ? [] : [...(cycle.remaining.length ? cycle.seen : []), current.id],
    };
  }

  function completedGeneralCount(message, stored) {
    if (!stored || !Number.isSafeInteger(message.round)) return null;
    if (message.round > stored.completed ||
        (message.round === stored.completed && !stored.seen?.includes(message.entryId))) return null;
    const count = A.findById(message.entryId)?.count;
    return count > 1 ? { ok: true, count, complete: true, cycle: stored } : null;
  }

  function entryTitle(item) {
    return item.title && rotationKey(item.title) !== rotationKey(item.text) ? item.title : "";
  }

  Object.assign(A, { normalizeSearch, rotationKey, shuffled, uniqueTexts, balanced, pickStart, rotationFor,
    rotationEntries, hasCardEntries, entryTitle, onDemand, GENERAL_CYCLE_KEY, generalCycle, generalChoices, advanceGeneralCycle,
    completedGeneralCount });
})(globalThis.AZKAR);
