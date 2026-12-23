(function (A) {
  "use strict";

  const M = A.mushaf;
  const get = id => document.getElementById(id);
  const area = get("readingArea");
  const paper = get("paper");
  const verses = get("verses");
  const tajweedMarks = document.createElement("div");
  tajweedMarks.className = "tajweed-marks";
  tajweedMarks.setAttribute("aria-hidden", "true");
  tajweedMarks.hidden = true;
  const index = get("indexDialog");
  const search = get("surahSearch");
  const jump = get("jumpInput");
  const directPage = get("directPage");
  const next = get("next");
  const previous = get("previous");
  const tajweedButton = get("tajweed");
  const bookmarkButton = get("bookmark");
  const returnButton = get("returnReading");
  const preferredTheme = matchMedia("(prefers-color-scheme: light)");
  const colors = {
    madd: ["علامة المدّ وحروف المدّ في المواضع الواضحة", "Written madd sign and clear long vowels"], nasal: ["غُنّة النون والميم المشدّدتين", "Ghunnah of doubled nūn and mīm"],
    qalqalah: ["قلقلة الحرف الساكن داخل الكلمة", "Qalqalah of explicitly sākin letters within a word"],
    idgham: ["إدغام النون الساكنة والتنوين في اللام والراء عند الوصل", "Idghām of sākin nūn or tanwīn into lām or rāʾ when continuing"],
    iqlab: ["الإقلاب بعلامة الميم الصغيرة قبل الباء عند الوصل", "Iqlāb marked by a small mīm before bāʾ when continuing"],
    ikhfa: ["الإخفاء الحقيقي للنون الساكنة والتنوين عند الوصل", "Ikhfāʾ of sākin nūn or tanwīn when continuing"],
    shafawi: ["الإخفاء الشفوي للميم الساكنة قبل الباء عند الوصل", "Labial ikhfāʾ of sākin mīm before bāʾ when continuing"]
  };
  const labels = {
    ar: {
      more: "المزيد", title: "المصحف", edition: "حفص عن عاصم · الرسم العثماني", index: "الفهرس", display: "طريقة العرض",
      textSize: "حجم الخط", smallerText: "تصغير الخط", fitText: "ملاءمة الصفحة للنافذة", largerText: "تكبير الخط", page: "صفحة", verse: "آية بآية", verseBrief: "آية",
      closeMushaf: "إغلاق المصحف", closeIndex: "إغلاق الفهرس", readingArea: "منطقة القراءة", loading: "جارٍ فتح المصحف…",
      readFailure: "تعذّر تحميل ملفات المصحف.", retry: "إعادة المحاولة", source: "عن المصحف ومصادره",
      closeSources: "إغلاق المصادر", closeLegend: "إغلاق دليل التجويد", returnReading: "العودة إلى موضع القراءة", returnShort: "رجوع",
      textCredit: "نص عثماني من مشروع تنزيل", metadataCredit: "فهرس الصفحات والسور · تنزيل",
      reference: "مرجع مقابلة النص · مجمع الملك فهد", typeface: "خط نوتو نسخ عربي",
      tajweedSource: "قواعد التجويد · موسوعة القرآن (Quranpedia)", tajweedCredit: "ترخيص CC BY 4.0 · مواضع منتقاة آليًا في مُعين",
      tajweedFeedbackTitle: "ملاحظات التجويد",
      tajweedFeedbackNote: "ألوان التجويد إرشادية واختيارية، ومواضعها منتقاة بتحقق آلي ولم تُراجع جميعها من مختص. ولا تُغني عن التلقي من معلّم متقن. إن لاحظت موضعًا يحتاج إلى تصحيح، نرحّب بملاحظتك مع اسم السورة ورقم الآية والحكم.",
      tajweedFeedbackStore: "أرسل ملاحظتك عبر صفحة مُعين في المتجر", tajweedFeedbackGithub: "الإبلاغ عبر GitHub",
      continueSurah: "تابع السورة", surahNext: (name,page) => `تابع سورة ${name} في الصفحة ${page}`,
      pagination: "التنقّل بين الصفحات", previous: "الصفحة السابقة", next: "الصفحة التالية",
      juz: "الجزء", sajdah: "آية سجدة", findSurah: "ابحث عن سورة",
      noSurah: "لا توجد سورة مطابقة.", goToPage: "اذهب إلى صفحة", pageJumpHint: "اكتب رقم الصفحة واضغط Enter.", invalidPage: "أدخل رقم صفحة من ١ إلى ٦٠٤.",
      bookmark: "حفظ موضع القراءة", removeBookmark: "إزالة العلامة من هذا الموضع", goToBookmark: "العلامة المحفوظة",
      bookmarkAdded: "حُفظ موضع القراءة. يمكنك العودة إليه من الرئيسية أو الفهرس.", bookmarkRemoved: "أُزيلت علامة القراءة.",
      tajweed: "ألوان التجويد", tajweedShort: "التجويد", legend: "دليل ألوان التجويد", saveError: "تعذّر حفظ موضع القراءة على هذا الجهاز.",
      bookmarkError: "تعذّر تحديث علامة القراءة. حاول مرة أخرى.",
      colorError: "تعذّر عرض ألوان التجويد. يمكنك متابعة القراءة.", partialColors: "توضح الألوان بعض المواضع التي اجتازت التحقق الآلي. لا تشمل جميع أحكام التجويد، ولا تغني عن التلقي من معلّم متقن."
    },
    en: {
      more: "More", title: "Mushaf", edition: "Hafs ʿan ʿAsim · Uthmani script", index: "Index", display: "Reading view",
      textSize: "Text size", smallerText: "Decrease text size", fitText: "Fit page to window", largerText: "Increase text size", page: "Page", verse: "By ayah", verseBrief: "Ayah",
      closeMushaf: "Close Mushaf", closeIndex: "Close index", readingArea: "Reading area", loading: "Opening the Mushaf…",
      readFailure: "The Mushaf files could not be loaded.", retry: "Try again", source: "About the Mushaf and its sources",
      closeSources: "Close sources", closeLegend: "Close Tajweed key", returnReading: "Return to reading", returnShort: "Return",
      textCredit: "Uthmani text by the Tanzil Project", metadataCredit: "Page and surah index · Tanzil",
      reference: "Text comparison reference · King Fahd Complex", typeface: "Noto Naskh Arabic typeface",
      tajweedSource: "Tajweed Rule Corpus · Quranpedia", tajweedCredit: "CC BY 4.0 · automated selection by Mueen",
      tajweedFeedbackTitle: "Tajweed feedback",
      tajweedFeedbackNote: "Optional colors provide guidance at positions selected through automated checks; not every position has been reviewed by a specialist. They do not replace learning with a qualified teacher. If you notice a possible correction, please include the surah, ayah number and rule.",
      tajweedFeedbackStore: "Send feedback via Mueen’s Store listing", tajweedFeedbackGithub: "Report on GitHub",
      continueSurah: "Continue surah", surahNext: (name,page) => `Continue Surah ${name} on page ${page}`,
      pagination: "Page navigation", previous: "Previous page", next: "Next page",
      juz: "Juz", sajdah: "Prostration verse", findSurah: "Find a surah",
      noSurah: "No matching surah.", goToPage: "Go to page", pageJumpHint: "Type a page number and press Enter.", invalidPage: "Enter a page number from 1 to 604.",
      bookmark: "Bookmark reading position", removeBookmark: "Remove bookmark at this position", goToBookmark: "Saved bookmark",
      bookmarkAdded: "Reading position saved. Return to it from Home or the index.", bookmarkRemoved: "Bookmark removed.",
      tajweed: "Tajweed colors", tajweedShort: "Tajweed", legend: "Tajweed color key", saveError: "Reading position could not be saved on this device.",
      bookmarkError: "Could not update the bookmark. Try again.",
      colorError: "Tajweed colors could not be loaded. You can continue reading.", partialColors: "Colors mark selected positions that passed automated checks, not all Tajweed rules. Learn recitation from a qualified teacher."
    }
  };

  let language = "ar";
  let preferences = A.DEFAULT_SETTINGS;
  let state = M.position();
  let bookmark = null;
  let returnAyah = null;
  const entryParams = new URLSearchParams(location.search || document.documentElement.dataset.previewQuery);
  let requestedSurah = Number(entryParams.get("surah"));
  const requestedAyah = Number(entryParams.get("ayah") || 1);
  let corpus;
  let recitation;
  let metadata;
  let annotations;
  let loading = false;
  let scrollTimer;
  let restoredScrollTop;
  let saves = Promise.resolve();
  let savedPosition = "";
  let notice;
  const t = key => {
    if (key === "tajweedCheck") return language === "en" ? "Independent annotation cross-check · CC BY 4.0" : "مقارنة مستقلة لمواضع التلوين · CC BY 4.0";
    if (key === "audioCredit") return language === "en" ? "Recitation streaming" : "بث تسجيلات التلاوة";
    if (key === "timingCredit") return language === "en" ? "2016 word timings, filtered and compressed" : "توقيت الكلمات، إصدار ٢٠١٦، مفلتر ومضغوط";
    return labels[language][key];
  };
  const number = value => A.localizeDigits(value, language);
  const visiblePage = () => M.indexFor(corpus.pages, state.ayah);
  const asset = path => chrome.runtime.getURL(path);
  const ayahElements = new Map();

  document.querySelectorAll("[data-icon]").forEach(element => { element.innerHTML = A.icon(element.dataset.icon); });

  function localize() {
    const root = document.documentElement;
    language = preferences.lang === "en" ? "en" : "ar";
    root.lang = language;
    root.dir = language === "ar" ? "rtl" : "ltr";
    document.title = t("title") + (language === "ar" ? " · معين" : " · Mueen");
    document.querySelectorAll("[data-label]").forEach(node => { node.textContent = t(node.dataset.label); });
    document.querySelectorAll("[data-aria]").forEach(node => { node.setAttribute("aria-label", t(node.dataset.aria)); });
    document.querySelectorAll("[data-placeholder]").forEach(node => { node.placeholder = t(node.dataset.placeholder); });
    document.querySelectorAll("[data-title]").forEach(node => { node.title = t(node.dataset.title); });
    document.querySelectorAll("[data-tip]").forEach(node => {
      node.title = t(node.dataset.tip);
      node.setAttribute("aria-label", node.title);
    });
    recitation?.localize();
    if (notice) showMessage(notice);
  }

  function applyTheme() {
    const visual = A.getVisualTheme(preferences, preferredTheme.matches);
    const root = document.documentElement;
    root.dataset.style = visual.style;
    root.dataset.theme = visual.theme;
    root.dataset.comfort = preferences.comfort ? "on" : "off";
    root.dataset.paper = preferences.paper === "margin" ? "margin" : "linen";
    root.dataset.motion = preferences.motion;
    A.setIconTheme(root, preferences, asset);
    root.style.setProperty("--reader-art", `url("${asset("assets/art/" + visual.artwork)}")`);
  }

  function showMessage(key) {
    notice = key;
    const output = get("readerMessage");
    output.textContent = key ? t(key) : "";
    output.hidden = !key;
  }

  function savePosition() {
    const snapshot = { ...state, ayah: returnAyah ?? state.ayah };
    const serialized = JSON.stringify(snapshot);
    if (savedPosition === serialized) return saves;
    savedPosition = serialized;
    saves = saves.then(async () => {
      try {
        await chrome.storage.local.set({ [M.STORAGE_KEY]: snapshot });
        if (notice === "saveError") showMessage(null);
      } catch {
        if (serialized === savedPosition) savedPosition = "";
        showMessage("saveError");
      }
    });
    return saves;
  }

  async function readFile(path) {
    const response = await fetch(asset("mushaf/data/" + path));
    if (!response.ok) throw new Error("Mushaf asset unavailable");
    return response.text();
  }

  async function readCheckedFile(path, hash) {
    const source = await readFile(path);
    if (await M.sha256(source) !== hash) throw new Error("Mushaf integrity check failed");
    return source;
  }

  function ayahNode(verse, offset) {
    const element = document.createElement("span");
    const original = document.createTextNode(verse.text);
    const badge = document.createElement("bdi");
    element.className = "ayah";
    element.dataset.ayah = offset;
    element.tabIndex = -1;
    badge.className = "ayah-number";
    badge.dir = "ltr";
    badge.lang = language;
    badge.textContent = number(verse.number);
    badge.setAttribute("aria-label", (language === "ar" ? "الآية " : "Verse ") + number(verse.number));
    // Keep the verse number with the final word when a line wraps.
    element.append(original, "\u2060", badge);
    if (corpus.sajdahs.has(offset)) {
      const label = document.createElement("span");
      label.className = "sajdah";
      label.textContent = t("sajdah");
      element.append(label);
    }
    ayahElements.set(offset, element);
    return element;
  }

  function insertSurahHeading(fragment, verse) {
    const opening = document.createElement("div");
    opening.className = "surah-opening";
    const heading = document.createElement("h2");
    heading.className = "surah-heading";
    heading.textContent = corpus.surahs[verse.chapter - 1].name;
    opening.append(heading);
    if (verse.basmala) {
      const basmala = document.createElement("p");
      basmala.className = "basmala";
      basmala.textContent = verse.basmala;
      opening.append(basmala);
    }
    fragment.append(opening);
  }

  function jumpToFocus(preserve) {
    const ayah = ayahElements.get(state.ayah);
    const opening = ayah?.previousElementSibling;
    const anchor = opening?.matches(".surah-opening, .basmala") ? opening : ayah;
    area.scrollTop = 0;
    if (anchor && preserve) {
      area.scrollTop = Math.max(0, anchor.getBoundingClientRect().top - area.getBoundingClientRect().top - 16);
    }
    restoredScrollTop = area.scrollTop;
  }

  function renderBookmark() {
    const active = bookmark === state.ayah;
    const label = t(active ? "removeBookmark" : "bookmark");
    bookmarkButton.setAttribute("aria-pressed", String(active));
    bookmarkButton.setAttribute("aria-label", label);
    bookmarkButton.title = label;
    get("goToBookmark").hidden = bookmark === null;
    if (bookmark !== null) {
      get("bookmarkPage").textContent = number(M.indexFor(corpus.pages, bookmark) + 1);
    }
  }

  function renderPage({ preserve = false, focus = false } = {}) {
    clearTimeout(scrollTimer);
    const page = visiblePage();
    const first = corpus.pages[page];
    const last = corpus.pages[page + 1] ?? M.VERSES;
    const title = get("readingTitle");
    title.textContent = corpus.surahs[corpus.verses[first].chapter - 1].name;
    const juz = M.indexFor(corpus.juz, first) + 1;
    const endJuz = M.indexFor(corpus.juz, last - 1) + 1;
    get("juzLabel").textContent = `${t("juz")} ${number(juz)}${juz === endJuz ? "" : "–" + number(endJuz)}`;
    verses.dataset.mode = state.mode;
    ayahElements.clear();
    const fragment = document.createDocumentFragment();
    for (let offset = first; offset < last; offset++) {
      const verse = corpus.verses[offset];
      if (verse.number === 1 && offset !== first) insertSurahHeading(fragment, verse);
      if (verse.number === 1 && offset === first && verse.basmala) {
        const basmala = document.createElement("p");
        basmala.className = "basmala";
        basmala.textContent = verse.basmala;
        fragment.append(basmala);
      }
      fragment.append(ayahNode(verse, offset), " ");
    }
    fragment.append(tajweedMarks);
    verses.replaceChildren(fragment);
    const continued = last < M.VERSES && corpus.verses[last - 1].chapter === corpus.verses[last].chapter;
    get("surahTurnRow").hidden = !continued;
    if (continued) {
      const surah = corpus.surahs[corpus.verses[last].chapter - 1];
      const continuationLabel = t("surahNext")(language === "ar" ? surah.name : surah.transliteration, number(page + 2));
      get("continueSurah").setAttribute("aria-label", continuationLabel);
      get("continueSurah").title = continuationLabel;
      get("continueSurah").dir = language === "ar" ? "rtl" : "ltr";
    }
    get("pageCount").textContent = `${t("page")} ${number(page + 1)} ${language === "ar" ? "من" : "of"} ${number(M.PAGES)}`;
    directPage.value = number(page + 1);
    directPage.removeAttribute("aria-invalid");
    get("pageTotal").textContent = "/" + number(M.PAGES);
    previous.disabled = page === 0;
    next.disabled = page === M.PAGES - 1;
    document.querySelectorAll("button[data-mode]").forEach(button => {
      button.setAttribute("aria-pressed", String(button.dataset.mode === state.mode));
    });
    renderZoom();
    renderBookmark();
    jumpToFocus(preserve);
    paintTajweed();
    recitation?.context();
    if (focus) title.focus({ preventScroll: true });
  }

  function rememberVisibleAyah() {
    if (!corpus || area.scrollTop === restoredScrollTop) return;
    const line = area.getBoundingClientRect().top + 18;
    for (const [offset, element] of ayahElements) {
      if (element.getBoundingClientRect().bottom < line) continue;
      if (offset !== state.ayah) {
        state.ayah = offset;
        renderBookmark();
        recitation?.context();
        void savePosition();
      }
      return;
    }
  }

  function goTo(ayah, focus = false) {
    if (notice === "bookmarkAdded" || notice === "bookmarkRemoved" || notice === "invalidPage") showMessage(null);
    state.ayah = ayah;
    renderPage({ preserve: ayah !== corpus.pages[visiblePage()], focus });
    void savePosition();
  }

  function openReference(ayah) {
    rememberVisibleAyah();
    if (ayah === returnAyah) {
      returnAyah = null;
    } else if (ayah !== state.ayah) {
      returnAyah ??= state.ayah;
    }
    returnButton.hidden = returnAyah === null;
    index.close();
    goTo(ayah, true);
  }

  function step(offset, focus = false) {
    if (!corpus) return;
    const page = visiblePage() + offset;
    if (page < 0 || page >= M.PAGES) return;
    const willDisable = page === 0 || page === M.PAGES - 1;
    goTo(corpus.pages[page], focus || willDisable);
  }

  function renderZoom() {
    const smaller = get("smaller");
    verses.style.setProperty("--quran-scale", M.ZOOM_LEVELS[state.scale]);
    paper.toggleAttribute("data-fit", state.scale === 0 && state.mode === "page");
    fitPage();
    smaller.disabled = state.scale === 0;
    smaller.title = t(state.mode === "page" && state.scale <= 1 ? "fitText" : "smallerText");
    smaller.setAttribute("aria-label", smaller.title);
    get("larger").disabled = state.scale === M.ZOOM_LEVELS.length - 1;
  }

  function fitPage() {
    verses.style.removeProperty("--fit-size");
    if (!paper.hasAttribute("data-fit") || !area.clientHeight || area.scrollHeight <= area.clientHeight + 1) return;
    const maximum = Math.floor(parseFloat(getComputedStyle(verses).fontSize));
    // Keep the text comfortably readable if a very short window cannot fit the full page.
    let low = Math.min(area.clientWidth >= 640 ? 17 : 18, maximum);
    let high = maximum;
    while (low < high) {
      const size = Math.ceil((low + high) / 2);
      verses.style.setProperty("--fit-size", size + "px");
      if (area.scrollHeight <= area.clientHeight + 1) low = size;
      else high = size - 1;
    }
    verses.style.setProperty("--fit-size", low + "px");
  }

  function changeZoom(delta, control) {
    rememberVisibleAyah();
    state.scale += delta;
    verses.style.removeProperty("--rec-fit");
    renderZoom();
    drawTajweedMarks();
    jumpToFocus(true);
    if (control.disabled) (delta > 0 ? get("smaller") : get("larger")).focus({ preventScroll: true });
    void savePosition();
  }

  function populateIndex() {
    const query = M.reviewKey(number(search.value));
    const list = get("surahResults");
    list.replaceChildren();
    const items = corpus.surahs.filter((surah, chapter) => !query ||
      M.reviewKey(surah.name).includes(query) || M.reviewKey(surah.transliteration).includes(query) || M.reviewKey(number(chapter + 1)) === query);
    for (const surah of items) {
      const row = document.createElement("li");
      const button = document.createElement("button");
      const title = document.createElement("bdi");
      const page = document.createElement("bdi");
      title.textContent = language === "ar" ? surah.name : surah.transliteration;
      page.textContent = number(M.indexFor(corpus.pages, surah.start) + 1);
      button.append(title, page);
      button.type = "button";
      button.addEventListener("click", () => openReference(surah.start));
      row.append(button);
      list.append(row);
    }
    get("noSurah").hidden = items.length > 0;
  }

  function populateLegend() {
    const locale = language === "en" ? 1 : 0;
    get("ruleLegend").replaceChildren(...Object.entries(colors).map(([key, names]) => {
      const item = document.createElement("li");
      item.dataset.rule = key;
      item.textContent = names[locale];
      return item;
    }));
  }

  function drawTajweedMarks() {
    if (tajweedMarks.hidden || !annotations) return;
    const bounds = verses.getBoundingClientRect();
    const paths = new Map();
    const range = new Range();
    for (const [offset, element] of ayahElements) {
      const text = element.firstChild;
      for (const [start, end, kind] of annotations[offset] || []) {
        if (!Object.hasOwn(colors, kind) || start < 0 || end <= start || end > text.length) continue;
        range.setStart(text, start);
        range.setEnd(text, end);
        for (const rect of range.getClientRects()) {
          if (rect.width <= 0 || rect.height <= 0) continue;
          const x = rect.left - bounds.left, y = rect.top - bounds.top;
          const right = x + rect.width, bottom = y + rect.height;
          if (!paths.has(kind)) paths.set(kind, []);
          paths.get(kind).push(`M${x.toFixed(2)} ${y.toFixed(2)}H${right.toFixed(2)}V${bottom.toFixed(2)}H${x.toFixed(2)}Z`);
        }
      }
    }
    const fragment = document.createDocumentFragment();
    for (const [kind, pieces] of paths) {
      const ink = document.createElement("div");
      ink.className = "tajweed-ink";
      ink.dataset.mode = state.mode;
      ink.dataset.rule = kind;
      ink.style.color = `var(--rule-${kind})`;
      ink.inert = true;
      ink.setAttribute("aria-hidden", "true");
      ink.style.clipPath = `path("${pieces.join("")}")`;
      for (const child of verses.childNodes) {
        if (child === tajweedMarks) continue;
        const copy = child.cloneNode(true);
        if (copy.nodeType === Node.ELEMENT_NODE) {
          copy.removeAttribute("id");
          copy.removeAttribute("tabindex");
          copy.classList.remove("rec-current", "rec-selected");
          for (const node of copy.querySelectorAll("[id], [tabindex]")) {
            node.removeAttribute("id"); node.removeAttribute("tabindex");
          }
        }
        ink.append(copy);
      }
      fragment.append(ink);
    }
    tajweedMarks.replaceChildren(fragment);
  }

  function paintTajweed() {
    const active = state.tajweed && Boolean(annotations);
    tajweedMarks.hidden = !active;
    get("legend").hidden = !active;
    tajweedButton.setAttribute("aria-pressed", String(active));
    if (active) drawTajweedMarks();
    else tajweedMarks.replaceChildren();
  }

  async function enableColors() {
    tajweedButton.disabled = true;
    try {
      annotations ||= JSON.parse(await readCheckedFile("tajweed.json", metadata.tajweedHash));
      state.tajweed = true;
      if (notice === "colorError") showMessage(null);
    } catch {
      state.tajweed = false;
      showMessage("colorError");
    } finally {
      tajweedButton.disabled = false;
      paintTajweed();
    }
  }

  async function loadReader() {
    if (loading) return;
    loading = true;
    get("loading").hidden = false;
    get("readFailure").hidden = true;
    try {
      metadata = JSON.parse(await readFile("index.json"));
      const [source, fonts] = await Promise.all([
        readCheckedFile("tanzil-uthmani.txt", metadata.textHash),
        document.fonts.load('24px "Mushaf Naskh"'),
        document.fonts.load('12px "Azkar Sans"')
      ]);
      if (!fonts.length || fonts.some(face => face.status !== "loaded")) throw new Error("Unavailable Mushaf typeface");
      corpus = M.parseCorpus(source, metadata);
      const landing = Number.isInteger(requestedSurah) ? corpus.surahs[requestedSurah - 1] : null;
      requestedSurah = 0;
      if (landing) {
        const offset = landing.start + requestedAyah - 1;
        const target = Number.isInteger(requestedAyah) && requestedAyah > 0 &&
          corpus.verses[offset]?.chapter === corpus.verses[landing.start].chapter ? offset : landing.start;
        if (state.ayah !== target) {
          returnAyah = state.ayah;
          returnButton.hidden = false;
          state.ayah = target;
        }
      }
      paper.hidden = false;
      get("readerTools").hidden = false;
      get("readingHeadingTools").hidden = false;
      get("pageNavigation").hidden = false;
      get("openIndex").hidden = false;
      get("juzLabel").hidden = false;
      tajweedButton.hidden = !metadata.tajweedHash;
      renderPage({ preserve: state.ayah !== 0 });
      recitation ??= globalThis.MueenRecitationUI.attach({
        lang:() => language,
        verses,
        position:() => state.ayah,
        name:chapter => language === "en" ? corpus.surahs[chapter-1].transliteration : corpus.surahs[chapter-1].name,
        verse:offset => ayahElements.get(offset),
        select(offset) {
          if (!corpus?.verses[offset] || !ayahElements.has(offset)) return;
          returnAyah = null;
          returnButton.hidden = true;
          state.ayah = offset;
          restoredScrollTop = area.scrollTop;
          clearTimeout(scrollTimer);
          renderBookmark();
          void savePosition();
        },
        reveal(offset, force = false) {
          if (!corpus?.verses[offset] || (!force && state.ayah === offset)) return;
          const target = ayahElements.get(offset);
          if (state.ayah !== offset) {
            returnAyah ??= state.ayah;
            returnButton.hidden = false;
          }
          state.ayah = offset;
          if (!target) {
            renderPage({preserve:true});
            return;
          }
          const box = target.getBoundingClientRect();
          const viewport = area.getBoundingClientRect();
          const top = viewport.top + 14, bottom = viewport.bottom - 14;
          if (box.top < top || (box.bottom > bottom && box.height > bottom - top)) {
            area.scrollTop += box.top - top;
          } else if (box.bottom > bottom) {
            area.scrollTop += box.bottom - bottom;
          }
          restoredScrollTop = area.scrollTop;
          clearTimeout(scrollTimer);
          renderBookmark();
        }
      });
      if (state.tajweed && !tajweedButton.hidden) void enableColors();
    } catch {
      corpus = null;
      paper.hidden = true;
      get("readerTools").hidden = true;
      get("readingHeadingTools").hidden = true;
      get("pageNavigation").hidden = true;
      get("openIndex").hidden = true;
      get("juzLabel").hidden = true;
      get("recHeader").hidden = true;
      get("recitationPanel").hidden = true;
      get("readFailure").hidden = false;
      get("retryReader").focus();
    } finally {
      get("loading").hidden = true;
      loading = false;
    }
  }

  let closingReader = false;
  async function closeReader() {
    if (closingReader) return;
    closingReader = true;
    const audioStopped = recitation?.close();
    if (corpus) {
      rememberVisibleAyah();
      await savePosition();
    }
    await audioStopped;
    const current = await chrome.tabs.getCurrent?.().catch(() => null);
    if (current?.id != null) await chrome.tabs.remove(current.id).catch(() => window.close());
    else window.close();
  }

  const more = get("readerMore");
  const toolLayout = matchMedia("(min-width: 800px)");
  const sizing = get("readerSizing");
  function placeReadingTools() {
    if (toolLayout.matches) get("readerTools").insertBefore(sizing,get("readerTools").querySelector(".reading-controls"));
    else get("readingHeadingTools").prepend(sizing);
  }
  toolLayout.addEventListener("change",placeReadingTools);
  placeReadingTools();
  function closeMore() {
    if (more.getAttribute("aria-expanded") !== "true") return false;
    more.setAttribute("aria-expanded","false");
    return true;
  }
  more.addEventListener("click",() => {
    if (!closeMore()) more.setAttribute("aria-expanded","true");
  });
  document.addEventListener("click",event => {
    if (!event.target.closest("#readerMore, #readerExtras, #mueenGuide")) closeMore();
  });
  get("closeMushaf").addEventListener("click", () => { void closeReader(); });
  get("openSources").addEventListener("click", () => get("sourcesDialog").showModal());
  returnButton.addEventListener("click", () => {
    const ayah = returnAyah;
    if (ayah === null) return;
    returnAyah = null;
    returnButton.hidden = true;
    goTo(ayah, true);
  });
  get("legend").addEventListener("click", () => get("legendDialog").showModal());
  get("retryReader").addEventListener("click", () => { void loadReader(); });
  bookmarkButton.addEventListener("click", async () => {
    if (bookmarkButton.getAttribute("aria-busy") === "true") return;
    rememberVisibleAyah();
    const target = bookmark === state.ayah ? null : state.ayah;
    bookmarkButton.setAttribute("aria-busy", "true");
    try {
      await chrome.storage.local.set({ [M.BOOKMARK_KEY]: target });
      bookmark = target;
      if (target !== null) {
        returnAyah = null;
        returnButton.hidden = true;
        void savePosition();
      }
      renderBookmark();
      showMessage(target === null ? "bookmarkRemoved" : "bookmarkAdded");
    } catch {
      showMessage("bookmarkError");
    } finally {
      bookmarkButton.removeAttribute("aria-busy");
    }
  });
  get("goToBookmark").addEventListener("click", () => {
    if (bookmark === null) return;
    openReference(bookmark);
  });
  get("openIndex").addEventListener("click", () => {
    search.value = "";
    jump.value = "";
    jump.removeAttribute("aria-invalid");
    get("jumpError").hidden = true;
    populateIndex();
    index.showModal();
  });
  search.addEventListener("input", populateIndex);
  jump.addEventListener("input", () => { jump.removeAttribute("aria-invalid"); get("jumpError").hidden = true; });
  get("jumpForm").addEventListener("submit", event => {
    event.preventDefault();
    const page = M.parsePage(jump.value);
    if (page === null) {
      jump.setAttribute("aria-invalid", "true");
      get("jumpError").hidden = false;
      jump.focus();
      return;
    }
    openReference(corpus.pages[page]);
  });
  directPage.addEventListener("focus", () => directPage.select());
  directPage.addEventListener("input", () => {
    directPage.removeAttribute("aria-invalid");
    if (notice === "invalidPage") showMessage(null);
  });
  directPage.addEventListener("keydown", event => {
    if (event.key !== "Escape" || !corpus) return;
    event.preventDefault();
    directPage.value = number(visiblePage() + 1);
    directPage.removeAttribute("aria-invalid");
    if (notice === "invalidPage") showMessage(null);
    get("readingTitle").focus({ preventScroll: true });
  });
  get("directPageForm").addEventListener("submit", event => {
    event.preventDefault();
    const page = M.parsePage(directPage.value);
    if (page === null) {
      directPage.setAttribute("aria-invalid", "true");
      showMessage("invalidPage");
      directPage.focus();
      return;
    }
    goTo(corpus.pages[page], true);
  });
  next.addEventListener("click", () => step(1));
  get("continueSurah").addEventListener("click", () => step(1, true));
  previous.addEventListener("click", () => step(-1));
  get("smaller").addEventListener("click", event => changeZoom(-1, event.currentTarget));
  get("larger").addEventListener("click", event => changeZoom(1, event.currentTarget));
  document.querySelectorAll("button[data-mode]").forEach(button => button.addEventListener("click", () => {
    if (button.dataset.mode === state.mode) return;
    rememberVisibleAyah();
    state.mode = button.dataset.mode;
    renderPage({ preserve: true });
    void savePosition();
  }));
  tajweedButton.addEventListener("click", async () => {
    if (state.tajweed && annotations) {
      state.tajweed = false;
      showMessage(null);
      paintTajweed();
    } else await enableColors();
    void savePosition();
  });
  area.addEventListener("scroll", () => {
    clearTimeout(scrollTimer);
    if (area.scrollTop === restoredScrollTop) return;
    restoredScrollTop = null;
    scrollTimer = setTimeout(rememberVisibleAyah, 110);
  });
  new ResizeObserver(() => {
    if (!corpus || !paper.hasAttribute("data-fit") || verses.style.getPropertyValue("--rec-fit")) return;
    fitPage();
    jumpToFocus(true);
  }).observe(area);
  new ResizeObserver(drawTajweedMarks).observe(verses);
  addEventListener("pagehide", rememberVisibleAyah);
  if (document.documentElement.dataset.previewQuery !== undefined || location.protocol === "about:") {
    // The embedding preview can stop audio before unloading its reader iframe.
    window.closePreviewRecitation = () => recitation?.close();
  }
  addEventListener("keydown", event => {
    if (document.querySelector("dialog[open]") || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
    if (event.key === "Escape") {
      event.preventDefault();
      if (closeMore()) more.focus({preventScroll:true});
      else if (!recitation?.dismissSettings()) void closeReader();
      return;
    }
    if (!corpus || event.target.matches("input, textarea, select, [contenteditable=true]")) return;
    if (event.key === "ArrowLeft") { event.preventDefault(); step(1, true); }
    if (event.key === "ArrowRight") { event.preventDefault(); step(-1, true); }
  });
  preferredTheme.addEventListener("change", applyTheme);
  chrome.storage.onChanged.addListener((changes, namespace) => {
    if (namespace === "local" && changes[M.BOOKMARK_KEY]) {
      bookmark = M.readingBookmark({ [M.BOOKMARK_KEY]: changes[M.BOOKMARK_KEY].newValue, [M.STORAGE_KEY]: state });
      if (corpus) renderBookmark();
    }
    if (namespace !== "sync" || !changes[A.SETTINGS_KEY]) return;
    const previousLanguage = language;
    preferences = changes[A.SETTINGS_KEY].newValue || A.DEFAULT_SETTINGS;
    localize();
    applyTheme();
    if (language !== previousLanguage && corpus) {
      populateLegend();
      renderPage({ preserve: true });
      if (index.open) populateIndex();
    }
  });

  async function start() {
    const [sync, local] = await Promise.all([
      chrome.storage.sync.get(A.SETTINGS_KEY).catch(() => ({})),
      chrome.storage.local.get([M.STORAGE_KEY, M.BOOKMARK_KEY]).catch(() => ({}))
    ]);
    state = M.position(local[M.STORAGE_KEY]);
    savedPosition = JSON.stringify(state);
    bookmark = M.readingBookmark(local);
    state.ayah = bookmark ?? state.ayah;
    preferences = sync[A.SETTINGS_KEY] || A.DEFAULT_SETTINGS;
    localize();
    applyTheme();
    populateLegend();
    await loadReader();
    if (entryParams.get("guide") === "reading") void readerGuide.open("reading");
  }

  const readerGuide = mountMueenGuide({
    surface: "reader", chapters: [{"id":"reading","icon":"mushaf","ar":"القراءة والتنقّل","en":"Reading and navigation","route":{},"steps":[{"id":"page","anchors":["#pageNavigation"],"ar":["اختيار الصفحة","السهم الأيسر ينقلك إلى الصفحة التالية. إذا استمرت السورة، تظهر «تابع السورة» أسفل آخر آية في الصفحة."],"en":["Choose a page","The left arrow opens the next page. When a surah continues, use “Continue surah” below the last ayah on the page."]},{"id":"index","anchors":["#openIndex"],"ar":["الفهرس","افتح الفهرس لتجد قائمة السور وحقل الانتقال إلى صفحة محددة."],"en":["Index","Open the index to find the list of surahs and the field for jumping to a page."]},{"id":"find","anchors":["#surahSearch","#openIndex"],"ar":["البحث داخل الفهرس","اكتب اسم السورة ثم اخترها من النتائج."],"en":["Search the index","Type the surah name and pick a result."],"dialog":"index","practice":true},{"id":"jump","anchors":["#jumpInput","#openIndex"],"ar":["الانتقال إلى صفحة","اكتب رقم الصفحة ثم اضغط Enter. يمكنك إدخال الأرقام العربية أو الإنجليزية."],"en":["Jump to a page","Enter the page number and press Enter. You can use Arabic or Western digits."],"dialog":"index","practice":true},{"id":"mode","anchors":[".mode-group + .zoom-group"],"ar":["طريقة عرض الآيات","بدّل بين عرض الصفحة وعرض آية بآية. استخدم زرّي التكبير والتصغير في الشريط العلوي لضبط حجم النص."],"en":["Verse layout","Switch between page and verse-by-verse views. Use the font controls at the top to resize the text."]},{"id":"bookmark","anchors":["#bookmark + #returnReading"],"ar":["حفظ موضع القراءة","احفظ موضعك بالعلامة المرجعية. افتحها لاحقًا من الفهرس. بعد الانتقال من الفهرس، يمكنك الرجوع إلى موضعك السابق من زر العودة بجوار العلامة أعلى المصحف."],"en":["Bookmark your place","Bookmark your place and reopen it from the index. After a jump, the Return to reading button appears next to the bookmark at the top."]}]},{"id":"recitation","icon":"settings","ar":"التلاوة والتكرار","en":"Recitation and repeat","route":{},"steps":[{"id":"play","anchors":["#recPlay"],"ar":["تشغيل التلاوة من آية","اضغط الآية التي تريد البدء منها ثم اضغط «تشغيل» أسفل المصحف. استخدم الزر نفسه للإيقاف، ويقف الصوت عند إغلاق المصحف."],"en":["Play from a verse","Select the verse you want, then press Play at the bottom. Use the same button to stop. Closing the Mushaf also stops playback."]},{"id":"reciter","anchors":["#recReciter + #recMode + #recPrevious + #recNext","#openRecitation"],"ar":["اختيار القارئ وطريقة التشغيل","اختر القارئ وطريقة التشغيل من إعدادات التلاوة. «إلى نهاية السورة» يوقف الصوت عند آخر آية، و«تلاوة متصلة» تكمل إلى السورة التالية. يُحفظ اختيارك."],"en":["Choose a reciter and playback mode","Choose a reciter and mode in Recitation settings. To end of surah stops at the final verse. Continuous plays on into the next surah. Your choice is saved."]},{"id":"repeat","anchors":["#recMode + .rec-range"],"ar":["تكرار نطاق من الآيات","اختر وضع تكرار النطاق، ثم آية البداية والنهاية وعدد المرات، واضغط «شغّل النطاق»."],"en":["Repeat a verse range","Choose the range repeat mode, set the first verse, last verse, and repeat count, then start the range."]},{"id":"follow","anchors":["#recFollow + .rec-volume + #recJump"],"ar":["تتبّع التلاوة والتحكم بالصوت","فعّل «تابع الآيات» ليتحرّك المصحف مع التلاوة. استخدم شريط الصوت لضبطه، واضغط «الآية المسموعة» للعودة إلى ما تسمعه عندما يظهر الزر."],"en":["Follow recitation and change volume","Turn on Follow verses to move with the recitation. Adjust volume with the slider and use Playing verse to return when available."]}]},{"id":"tajweed","icon":"readerInfo","ar":"التجويد ومصادر المصحف","en":"Tajweed and sources","route":{},"steps":[{"id":"colors","anchors":["#tajweed + #legend","#openSources"],"ar":["ألوان التجويد","شغّل ألوان التجويد أو أوقفها من أسفل المصحف. افتح المفتاح بجانبها لمعرفة الأحكام الأساسية التي تميّزها الألوان."],"en":["Tajweed colors","Toggle Tajweed colors at the bottom of the Mushaf. Open the nearby key to see which basic rules the colors mark."]},{"id":"sources","anchors":["#openSources"],"ar":["النص والمصادر","اضغط زر المعلومات لعرض مصادر نص المصحف والتجويد. يمكنك القراءة دون اتصال، وقد تحتاج التلاوة إلى الإنترنت."],"en":["Text and sources","Use Info to see the Quran text and Tajweed sources. Reading works offline; recitation may need a connection."]}]}],
    icon: A.icon, number: (n, language) => A.localizeDigits(String(n), language),
    capture: () => ({recitation:get("openRecitation").getAttribute("aria-expanded") === "true"}),
    restore(origin) {
      const settings = get("openRecitation");
      if (origin.recitation !== (settings.getAttribute("aria-expanded") === "true")) settings.click();
    },
    prepare(chapter, step) {
      const settings = get("openRecitation");
      if (chapter.id === "recitation" && step.id !== "play" && !settings.closest("[hidden]") &&
          settings.getAttribute("aria-expanded") !== "true") settings.click();
      if (step.dialog === "index" && !get("openIndex").hidden) {
        if (!index.open) get("openIndex").click();
        return index;
      }
    }
  });

  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (message?.target !== "mueen-mushaf-guide" ||
        sender.id !== chrome.runtime.id || !Number.isInteger(message.tabId)) return false;
    void (async () => {
      const tab = await chrome.tabs.getCurrent();
      if (tab?.id !== message.tabId || !corpus) return false;
      if (get("guidedTourButton").getAttribute("aria-expanded") !== "true") {
        await readerGuide.open("reading");
      }
      return true;
    })().then(respond, () => respond(false));
    return true;
  });

  void start();
})(globalThis.AZKAR);
