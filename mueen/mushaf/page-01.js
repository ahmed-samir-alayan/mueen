(function (global) {
  "use strict";

  global.AZKAR ||= {};
  const VERSES = 6236;
  const PAGES = 604;
  const STORAGE_KEY = "azkar_mushaf_position";
  const BOOKMARK_KEY = "azkar_mushaf_bookmark";
  const ZOOM_LEVELS = [0.86, 1, 1.16, 1.34, 1.56];

  function indexFor(boundaries, verse) {
    let start = 0;
    let end = boundaries.length;
    while (end - start > 1) {
      const mid = Math.floor((start + end) / 2);
      if (boundaries[mid] > verse) end = mid;
      else start = mid;
    }
    return start;
  }

  function parseCorpus(text, metadata) {
    if (metadata?.surahs?.length !== 114 || metadata.pages?.length !== PAGES || metadata.juz?.length !== 30) {
      throw new Error("Invalid Mushaf index");
    }
    const lines = text.split(/\r?\n/u).filter(line => line && !line.startsWith("#"));
    if (lines.length !== VERSES) throw new Error("Incomplete Mushaf text");
    const verses = [];
    const surahs = metadata.surahs.map(([name, transliteration, length], index) => {
      const start = verses.length;
      if (!name || !transliteration || !Number.isInteger(length) || length < 1) throw new Error("Invalid surah");
      for (let number = 1; number <= length; number++) {
        const key = `${index + 1}|${number}|`;
        const line = lines[verses.length];
        if (!line?.startsWith(key) || line.length === key.length) throw new Error("Invalid ayah order");
        const chapter = index + 1;
        let reading = line.slice(key.length);
        let basmala = "";
        if (number === 1 && chapter !== 1 && chapter !== 9) {
          const opening = /^(\S+ \S+ \S+ \S+) (\S.*)$/u.exec(reading);
          const canonical = verses[0].text;
          const expected = chapter === 95 || chapter === 97 ? canonical.replace("بِ", "بِّ") : canonical;
          if (!opening || opening[1] !== expected) throw new Error("Invalid surah opening");
          [, basmala, reading] = opening;
        }
        verses.push({ chapter, number, text: reading, basmala });
      }
      return { name, transliteration, start };
    });
    if (verses.length !== VERSES) throw new Error("Invalid ayah count");
    for (const boundaries of [metadata.pages, metadata.juz]) {
      if (boundaries[0] !== 0 || boundaries.some((x, i) => !Number.isInteger(x) || x < 0 || x >= VERSES || (i && x <= boundaries[i - 1]))) {
        throw new Error("Invalid Mushaf pagination");
      }
    }
    if (metadata.sajdahs?.length !== 15 || new Set(metadata.sajdahs).size !== 15 ||
        metadata.sajdahs.some(offset => !verses[offset]?.text.includes("۩"))) {
      throw new Error("Invalid Mushaf prostration index");
    }
    return { surahs, verses, pages: metadata.pages, juz: metadata.juz, sajdahs: new Set(metadata.sajdahs) };
  }

  const validOffset = offset => Number.isInteger(offset) && offset >= 0 && offset < VERSES;

  function position(value) {
    return {
      ayah: validOffset(value?.ayah) ? value.ayah : 0,
      bookmark: validOffset(value?.bookmark) ? value.bookmark : null,
      mode: value?.mode === "verse" ? "verse" : "page",
      scale: Number.isInteger(value?.scale) && ZOOM_LEVELS[value.scale] ? value.scale : 1,
      tajweed: value?.tajweed === true
    };
  }

  function readingBookmark(records) {
    const offset = records[BOOKMARK_KEY];
    if (offset === undefined) return position(records[STORAGE_KEY]).bookmark;
    return validOffset(offset) ? offset : null;
  }

  function parsePage(raw) {
    const value = global.AZKAR.localizeDigits(raw, "en").trim();
    if (!/^\d{1,3}$/.test(value)) return null;
    const number = Number(value);
    return number > 0 && number <= PAGES ? number - 1 : null;
  }

  function reviewKey(value) {
    return value.toLowerCase().normalize("NFKD").replace(/\p{M}|ـ/gu, "").replace(/[أإآٱ]/g, "ا")
      .replace(/ى/g, "ي").replace(/[^\p{L}\p{N}]+/gu, "");
  }

  async function sha256(text) {
    const bytes = new TextEncoder().encode(text);
    const hash = await global.crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
  }

  global.AZKAR.mushaf = { VERSES, PAGES, STORAGE_KEY, BOOKMARK_KEY, ZOOM_LEVELS, indexFor, parseCorpus, position, readingBookmark, parsePage, reviewKey, sha256 };
})(globalThis);
