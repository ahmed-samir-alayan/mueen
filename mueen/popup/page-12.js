(function (A) {
  "use strict";

  // Surahs cited in the catalog. Keep the canonical verse limits here so a
  // misnumbered reference cannot produce a verse badge or open commentary.
  const surahs = {
    "البقرة": [2, 286], "آل عمران": [3, 200], "المائدة": [5, 120], "الأعراف": [7, 206],
    "التوبة": [9, 129], "يونس": [10, 109], "هود": [11, 123], "يوسف": [12, 111],
    "إبراهيم": [14, 52], "الإسراء": [17, 111], "الكهف": [18, 110], "طه": [20, 135],
    "الأنبياء": [21, 112], "المؤمنون": [23, 118], "الفرقان": [25, 77], "الشعراء": [26, 227],
    "النمل": [27, 93], "القصص": [28, 88], "الزخرف": [43, 89], "الحشر": [59, 24],
    "الممتحنة": [60, 13], "التحريم": [66, 12], "نوح": [71, 28],
    "الإخلاص": [112, 4], "الفلق": [113, 5], "الناس": [114, 6]
  };

  function quranReference(item) {
    if (item.sourceKind !== "quran") return null;
    const reference = A.localizeDigits(item.reference, "en").match(/^([^:·،,\d\n]+)[:·]\s*(\d+)(?:\s*[-–]\s*(\d+))?$/);
    if (!reference) return null;
    const surah = reference[1].trim();
    if (!Object.hasOwn(surahs, surah)) return null;
    const [surahNumber, lastAyah] = surahs[surah];
    const first = Number(reference[2]);
    const last = Number(reference[3] || first);
    if (!Number.isSafeInteger(first) || !Number.isSafeInteger(last) || first < 1 || last < first || last > lastAyah) return null;
    return { surah, surahNumber, first, last };
  }

  function verseParts(item) {
    const reference = quranReference(item);
    if (!reference) return null;
    const { first, last } = reference;
    const parts = item.text.trim().split(/\s*۝\s*/);
    if (parts.length !== last - first + 1 || parts.some(part => !part)) return null;
    if (item.verseNumbers && (parts.length !== item.verseNumbers.length ||
      parts.some((_, index) => item.verseNumbers[index] !== first + index))) return null;
    return parts.map((text, index) => ({ text, number: first + index }));
  }

  function readingText(item, language) {
    const parts = verseParts(item);
    if (!parts) return item.text.replaceAll("۝", "•");
    return parts.map(({ text, number }) => text + " (" + A.localizeDigits(number, language) + ")").join(" ");
  }

  function renderReadingText(target, item, language) {
    const parts = verseParts(item);
    // Aref Ruqaa omits these small Qur'anic stop signs. Keep the passage in one face.
    target.classList.toggle("azk-quran-stops", item.sourceKind === "quran" && /[\u06D6-\u06DC]/u.test(item.text));
    if (!parts) {
      target.textContent = readingText(item, language);
      return;
    }
    const nodes = [];
    for (let index = 0; index < parts.length; index++) {
      if (index) nodes.push(" ");
      const { text, number: verse } = parts[index];
      const number = A.localizeDigits(verse, language);
      const badge = document.createElement("span");
      badge.className = "azk-ayah-number";
      badge.dir = "ltr";
      badge.lang = language;
      badge.textContent = number;
      badge.title = language === "en" ? "Verse " + number : "الآية " + number;
      const ending = text.match(/\S+$/u)[0];
      const end = document.createElement("span");
      end.className = "azk-verse-end";
      end.append(ending + "\u00a0", badge);
      nodes.push(text.slice(0, -ending.length), end);
    }
    target.replaceChildren(...nodes);
  }

  function renderReference(target, reference, language) {
    const formatted = A.formatReference(reference, language);
    const parts = formatted.split(/(:|[0-9٠-٩]+(?:\s*[-–]\s*[0-9٠-٩]+|[a-z]\b)?)/i);
    target.replaceChildren(...parts.map((part, index) => {
      if (index % 2 === 0) return part;
      if (part === ":") {
        const separator = document.createElement("span");
        separator.className = "azk-reference-colon";
        separator.textContent = part;
        return separator;
      }
      const number = document.createElement("bdi");
      number.className = "azk-reference-number";
      number.dir = "ltr";
      number.textContent = part;
      return number;
    }));
    return Boolean(formatted);
  }

  Object.assign(A, { quranReference, readingText, renderReadingText, renderReference });
})(globalThis.AZKAR);
