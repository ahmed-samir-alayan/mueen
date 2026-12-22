(function (global) {
  "use strict";

  function gregorianToHijri(date) {
    const day = date.getDate();
    const month = date.getMonth() + 1;
    const year = date.getFullYear();

    let jd =
      Math.floor((1461 * (year + 4800 + Math.floor((month - 14) / 12))) / 4) +
      Math.floor((367 * (month - 2 - 12 * Math.floor((month - 14) / 12))) / 12) -
      Math.floor((3 * Math.floor((year + 4900 + Math.floor((month - 14) / 12)) / 100)) / 4) +
      day - 32075;

    const l0 = jd - 1948440 + 10632;
    const n = Math.floor((l0 - 1) / 10631);
    let l = l0 - 10631 * n + 354;
    const j =
      Math.floor((10985 - l) / 5316) * Math.floor((50 * l) / 17719) +
      Math.floor(l / 5670) * Math.floor((43 * l) / 15238);
    l =
      l -
      Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) -
      Math.floor(j / 16) * Math.floor((15238 * j) / 43) +
      29;
    const hMonth = Math.floor((24 * l) / 709);
    const hDay = l - Math.floor((709 * hMonth) / 24);
    const hYear = 30 * n + j - 30;

    return { y: hYear, m: hMonth, d: hDay };
  }

  const HIJRI_MONTHS = [
    "محرّم", "صفر", "ربيع الأول", "ربيع الآخر", "جمادى الأولى", "جمادى الآخرة",
    "رجب", "شعبان", "رمضان", "شوّال", "ذو القعدة", "ذو الحجّة"
  ];

  function formatHijri(date) {
    const h = gregorianToHijri(date || new Date());
    return `${h.d} ${HIJRI_MONTHS[h.m - 1] || ""} ${h.y}هـ`;
  }

  /* ---------------------------------------------------------------------
   *  واجهة عامة
   * ------------------------------------------------------------------- */
  /* ---------------------------------------------------------------------
   *  الإعدادات الافتراضية (مصدر واحد للحقيقة)
   * ------------------------------------------------------------------- */
  function dateKey(date = new Date()) {
    return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
      .map(value => String(value).padStart(2, "0")).join("-");
  }

  const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";
  const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

  function localizeDigits(value, language) {
    const western = String(value ?? "").replace(/[٠-٩۰-۹]/g, digit => {
      const index = ARABIC_DIGITS.indexOf(digit);
      return index >= 0 ? index : PERSIAN_DIGITS.indexOf(digit);
    });
    return language === "en" ? western : western.replace(/[0-9]/g, digit => ARABIC_DIGITS[Number(digit)]);
  }

  function formatReference(text, language) {
    const display = localizeDigits(text, "en")
      .replace(/^([^:·،]+?) (?=\d)/, "$1 · ").replace(/\s*:\s*(?=\d)/g, " :\u00a0");
    return localizeDigits(display, language);
  }

  function formatPrayerRemaining(minutes, language) {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    if (language === "en") return hours ? `in ${hours}h ${rest}m` : `in ${rest}m`;
    return hours ? localizeDigits(`بعد ${hours} س ${rest} د`, language) : localizeDigits(`بعد ${rest} د`, language);
  }

  function parseReminderTime(value) {
    const time = localizeDigits(value, "en").trim();
    const match = time.match(/^(\d{1,2}):(\d{2})$/) || time.match(/^(\d{2})(\d{2})$/);
    if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) return null;
    return match[1].padStart(2, "0") + ":" + match[2];
  }

  function formatPrayerTime(value, language, clock = "24") {
    const time = parseReminderTime(value);
    if (!time) return "—";
    if (clock !== "12") return localizeDigits(time, language);

    const [hours, minutes] = time.split(":");
    const hour = Number(hours);
    const afternoon = hour >= 12;
    const period = language === "en" ? (afternoon ? "PM" : "AM") : (afternoon ? "م" : "ص");
    return localizeDigits((hour % 12 || 12) + ":" + minutes, language) + " " + period;
  }

  const QUICK_INTERVAL_MIN = 2;
  const QUICK_INTERVAL_MAX = 3600;
  const FOCUS_MAX_MINUTES = 1440;

  function validFocusDuration(minutes) {
    return Number.isInteger(minutes) && minutes >= 0 && minutes <= FOCUS_MAX_MINUTES;
  }

  const CARD_PRESETS = Object.freeze({ sm: 320, md: 380, lg: 440, xl: 520 });
  const POPUP_WIDTHS = Object.freeze({ compact: 360, standard: 440, wide: 500 });

  function nearestCardSize(width, preference) {
    const fallback = Object.hasOwn(CARD_PRESETS, preference) ? preference : "md";
    const pixels = Number(width);
    if (!Number.isFinite(pixels) || pixels <= 0) return fallback;
    return Object.keys(CARD_PRESETS).reduce((nearest, size) =>
      Math.abs(CARD_PRESETS[size] - pixels) < Math.abs(CARD_PRESETS[nearest] - pixels) ? size : nearest, fallback);
  }

  const DEFAULT_SETTINGS = {
    enabled: true,
    lang: "ar",                 // ar | en  (لغة الواجهة)
    style: "watercolor",
    theme: "dark",              // dark | light | auto
    comfort: false,             // وضع مريح للعين (دافئ ومنخفض التباين) فوق أي ثيم
    fontFace: "naskh",
    iconStyle: "painted",
    fontSize: "md",             // sm | md | lg
    popupSize: "standard",
    paper: "linen",
    motion: "system",
    cardSize: "md",             // sm | md | lg | xl  (حجم البطاقة)
    position: "bottom-right",   // bottom-right | bottom-left | top-right | top-left
    frequency: "smart",         // every | smart | pages | first | timer
    pagesEvery: 5,              // يُستخدم مع frequency = pages
    cardIntervalMinutes: 30,
    reappearMinutes: 0,        // إعادة الظهور في الصفحة نفسها بعد الإغلاق أو التصغير (0 = إيقاف)
    autoCollapseSeconds: 45,   // تصغير البطاقة تلقائيًّا بعد الخمول (0 = إيقاف)
    activeCategory: "all",      // all (عشوائي من الكل، الافتراضي) | auto | morning | evening | general | duas | ...
    ordered: false,             // true = ترتيب تسلسلي كما في المصدر، false = عشوائي
    focusUntil: 0,              // طابع زمني: إيقاف مؤقّت للبطاقة والتنبيهات حتى هذا الوقت (وضع التركيز)
    completed: {},              // إكمال فئة اليوم: { morning:"YYYY-MM-DD", evening:"..." } — لا تُنبّه/تُعلّم مكتملة
    // ----- مواقيت الصلاة (AlAdhan API) -----
    prayerEnabled: true,        // تفعيل مواقيت الصلاة افتراضيًا؛ يلزم اختيار الموقع
    prayerBadge: false,
    prayerClock: "12",
    prayerTomorrow: null,
    prayerCard: true,           // إظهار «الصلاة القادمة» في البطاقة
    prayerLat: null,            // خط العرض
    prayerLng: null,            // خط الطول
    prayerCity: "",             // اسم المكان (للعرض)
    prayerMethod: 5,            // طريقة الحساب (5 = الهيئة المصرية العامة للمساحة)
    prayerTimings: null,        // التوقيتات المخزّنة لليوم {Fajr:"05:23",...}
    prayerDate: "",             // تاريخ التوقيتات المخزّنة (YYYY-MM-DD محلي)
    categories: {               // أي الأذكار تظهر
      morning: true,
      evening: true,
      tasbih: true,
      general: true,
      duas: true,
      prophets: true,
      names: true,
      fasting: true,
      sleep: true,
      mosque: true,
      prayerDhikr: true,
      seasonal: true,
      occasions: true
    },
    morningTime: "06:00",       // وقت تذكير الصباح (تنبيه نظام)
    eveningTime: "18:00",       // وقت تذكير المساء (تنبيه نظام)
    systemNotifications: true,  // تنبيهات نظام التشغيل للصباح/المساء/الصيام
    fastingReminders: {
      mondayThursday: true,     // تذكير الاثنين/الخميس
      whiteDays: true,          // تذكير الأيام البيض 13-14-15
      reminderTime: "20:00"     // وقت التذكير في الليلة السابقة
    },
    occasionNotifications: true,
    occasionTime: "09:00",
    hijriOffset: 0,
    egyptHijri: false,
    loadingDhikr: true,
    fridayKahf: true,           // تذكير قراءة سورة الكهف يوم الجمعة
    kahfTime: "10:00",          // وقت تذكير الكهف يوم الجمعة
    excludedSites: [],          // قائمة النطاقات المستبعدة
    minimized: false,
    prayerCueEnabled: true,
    prayerCueLead: 10,
    aiWaitEnabled: true,
    aiWaitMode: "varied",
    aiWaitDelay: 6,
    aiWaitRepeat: 10,
    aiWaitReady: false,
    quickEnabled: false,
    quickInterval: 1200,
    quickDuration: 7,
    quickPosition: "top-left",
    beadsEnabled: false,
    beadPhrase: "tasbih",
    beadMode: "today",
    beadPosition: "bottom-left"
  };

  const positions = ["bottom-right", "bottom-left", "top-right", "top-left"];
  const boundedNumber = (value, min, max, fallback) =>
    Number.isFinite(Number(value)) && value != null ? Math.min(max, Math.max(min, Math.trunc(Number(value)))) : fallback;

  const paperVariant = value => value === "margin" ? "margin" : "linen";

  function savedRecords(items) {
    const seen = new Set();
    return (Array.isArray(items) ? items : []).flatMap(value => {
      const entry = typeof value === "string" ? { id: value } : value;
      const id = entry?.id;
      if (typeof id !== "string" || !id || seen.has(id)) return [];
      seen.add(id);
      return [entry];
    });
  }

  function savedEntries(items) {
    return savedRecords(items).flatMap(record => {
      const entry = global.AZKAR.findById(record.id) || (typeof record.text === "string" ? record : null);
      return entry ? [entry] : [];
    });
  }

  function changeSaved(items, id, keep, restore) {
    const entries = savedRecords(items);
    if (restore && entries.some(item => item.id === id)) return entries;
    const next = entries.filter(item => item.id !== id);
    const legacy = restore?.legacy?.id === id && typeof restore.legacy.text === "string" ? restore.legacy : null;
    const selected = global.AZKAR.findById(id) || legacy;
    const index = Number.isSafeInteger(restore?.index) ? Math.max(0, restore.index) : 0;
    if (keep && selected) next.splice(index, 0, selected);
    return next.map(item => global.AZKAR.findById(item.id) ? { id: item.id } : item);
  }

  const PRAYER_LOCATION_KEY = "mueen_prayer_location";
  const PRAYER_LOCATION_FIELDS = ["prayerLat","prayerLng","prayerCity","prayerCityEn","prayerZone","prayerPlace",
    "prayerDate","prayerTimings","prayerTomorrow","prayerConfig"];
  function splitPrayerLocation(settings) {
    const sync = {...settings}, local = {};
    for (const key of PRAYER_LOCATION_FIELDS) if (Object.hasOwn(sync,key)) {
      local[key] = sync[key]; delete sync[key];
    }
    return {sync,local};
  }
  function withPrayerLocation(settings, location) {
    return location && typeof location === "object" && !Array.isArray(location)
      ? {...splitPrayerLocation(settings).sync,...splitPrayerLocation(location).local} : settings;
  }

  function mergeSettings(current, patch) {
    const next = { ...current, ...patch };
    for (const key of ["categories", "fastingReminders", "completed"]) {
      if (Object.hasOwn(patch, key)) next[key] = { ...current[key], ...patch[key] };
    }
    return normalizeSettings(next);
  }

  function coordinate(value, limit) {
    if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return null;
    const number = Number(value);
    return Number.isFinite(number) && Math.abs(number) <= limit ? number : null;
  }

  function normalizeSettings(stored, focusUntil) {
    const { cardWidth, cardHeight, ...preferences } = stored || {};
    const choice = (key, allowed) => allowed.includes(preferences[key]) ? preferences[key] : DEFAULT_SETTINGS[key];
    const pause = Number.isFinite(focusUntil) ? focusUntil : Number(preferences.focusUntil);
    const categories = Object.fromEntries(Object.entries(DEFAULT_SETTINGS.categories).map(([key, value]) => [
      key, typeof preferences.categories?.[key] === "boolean" ? preferences.categories[key] : value
    ]));
    return {
      ...DEFAULT_SETTINGS,
      ...preferences,
      lang: stored?.lang === "en" ? "en" : "ar",
      prayerClock: preferences.prayerClock === "24" ? "24" : DEFAULT_SETTINGS.prayerClock,
      focusUntil: Number.isFinite(pause) ? Math.max(0, pause) : 0,
      enabled: preferences.enabled !== false,
      systemNotifications: preferences.systemNotifications !== false,
      style: choice("style", ["watercolor", "classic", "telegram"]),
      theme: choice("theme", ["dark", "light", "auto"]),
      paper: choice("paper", ["linen", "margin"]),
      fontSize: choice("fontSize", ["xs", "sm", "md", "lg"]),
      motion: choice("motion", ["system", "off"]),
      position: choice("position", positions),
      frequency: choice("frequency", ["every", "smart", "pages", "first", "timer"]),
      fontFace: preferences.fontFace === "ruqaa" ? "ruqaa" : DEFAULT_SETTINGS.fontFace,
      iconStyle: choice("iconStyle", ["painted", "clean"]),
      popupSize: Object.hasOwn(POPUP_WIDTHS, preferences.popupSize) ? preferences.popupSize : DEFAULT_SETTINGS.popupSize,
      cardSize: nearestCardSize(cardWidth, preferences.cardSize),
      cardIntervalMinutes: boundedNumber(preferences.cardIntervalMinutes
        ?? (preferences.frequency === "timer" && preferences.reappearMinutes > 0 ? preferences.reappearMinutes : undefined),
        1, 600, DEFAULT_SETTINGS.cardIntervalMinutes),
      occasionNotifications: preferences.occasionNotifications !== false,
      occasionTime: parseReminderTime(preferences.occasionTime) || DEFAULT_SETTINGS.occasionTime,
      hijriOffset: boundedNumber(preferences.hijriOffset, -2, 2, 0),
      egyptHijri: preferences.egyptHijri === true,
      loadingDhikr: preferences.loadingDhikr !== false,
      prayerCueEnabled: preferences.prayerCueEnabled !== false,
      prayerCueLead: boundedNumber(preferences.prayerCueLead, 1, 60, DEFAULT_SETTINGS.prayerCueLead),
      aiWaitEnabled: preferences.aiWaitEnabled !== false,
      aiWaitMode: choice("aiWaitMode", ["varied","dhikr","quran","tasbih","card"]),
      aiWaitDelay: boundedNumber(preferences.aiWaitDelay, 0, 300, DEFAULT_SETTINGS.aiWaitDelay),
      aiWaitRepeat: boundedNumber(preferences.aiWaitRepeat, 0, 900, DEFAULT_SETTINGS.aiWaitRepeat),
      aiWaitReady: preferences.aiWaitReady === true,
      quickEnabled: preferences.quickEnabled === true,
      quickInterval: boundedNumber(preferences.quickInterval, QUICK_INTERVAL_MIN, QUICK_INTERVAL_MAX, DEFAULT_SETTINGS.quickInterval),
      quickDuration: boundedNumber(preferences.quickDuration, 1, 30, DEFAULT_SETTINGS.quickDuration),
      quickPosition: positions.includes(preferences.quickPosition) ? preferences.quickPosition : DEFAULT_SETTINGS.quickPosition,
      beadsEnabled: preferences.beadsEnabled === true,
      beadPhrase: Object.hasOwn(global.AZKAR.BEAD_PHRASES || {}, preferences.beadPhrase) ? preferences.beadPhrase : DEFAULT_SETTINGS.beadPhrase,
      beadMode: ["session", "today", "week", "total"].includes(preferences.beadMode) ? preferences.beadMode : DEFAULT_SETTINGS.beadMode,
      beadPosition: positions.includes(preferences.beadPosition) ? preferences.beadPosition : DEFAULT_SETTINGS.beadPosition,
      prayerLat: coordinate(preferences.prayerLat, 90),
      prayerLng: coordinate(preferences.prayerLng, 180),
      excludedSites: Array.isArray(preferences.excludedSites)
        ? preferences.excludedSites.filter(site => typeof site === "string" && site) : [],
      morningTime: parseReminderTime(preferences.morningTime) || DEFAULT_SETTINGS.morningTime,
      eveningTime: parseReminderTime(preferences.eveningTime) || DEFAULT_SETTINGS.eveningTime,
      kahfTime: parseReminderTime(preferences.kahfTime) || DEFAULT_SETTINGS.kahfTime,
      categories,
      fastingReminders: { ...DEFAULT_SETTINGS.fastingReminders, ...stored?.fastingReminders,
        reminderTime: parseReminderTime(stored?.fastingReminders?.reminderTime) || DEFAULT_SETTINGS.fastingReminders.reminderTime }
    };
  }

  const SITE_MODES_KEY = "azkar_site_modes";
  const SITE_MODES = ["normal", "quick", "muted"];

  function siteHost(url) {
    try {
      const parsed = new URL(url);
      return ["http:", "https:"].includes(parsed.protocol)
        ? parsed.hostname.toLowerCase().replace(/^www\./, "").replace(/\.$/, "") : "";
    } catch {
      return "";
    }
  }

  function resolveSiteMode(host, rules, excluded = []) {
    for (let domain = host; domain;) {
      const mode = Object.hasOwn(rules ?? {}, domain) && rules[domain];
      if (SITE_MODES.includes(mode)) return mode;
      if (excluded.includes(domain)) return "muted";
      const dot = domain.indexOf(".");
      domain = dot < 0 ? "" : domain.slice(dot + 1);
    }
    return "normal";
  }

  function changeSiteMode(rules, host, mode, excluded) {
    if (typeof host !== "string" || !host || host !== siteHost("https://" + host) || !SITE_MODES.includes(mode)) return null;
    const next = { ...rules };
    delete next[host];
    if (mode !== resolveSiteMode(host, next, excluded)) {
      Object.defineProperty(next, host, { value: mode, enumerable: true, configurable: true, writable: true });
    }
    return next;
  }

  function quickOnSite(settings, mode) {
    return settings.enabled && (mode === "quick" || (mode === "normal" && settings.quickEnabled));
  }

  function logoFolder({ style }, theme) {
    if (style === "watercolor" && theme === "light") return "assets/icons/yan-light/";
    return "assets/icons/" + (style === "classic" || style === "telegram" ? style + "/" : "");
  }

  Object.assign(global.AZKAR, {
    DEFAULT_SETTINGS,
    normalizeSettings,
    savedEntries, changeSaved, mergeSettings, PRAYER_LOCATION_KEY, splitPrayerLocation, withPrayerLocation,
    dateKey, localizeDigits, formatReference, formatPrayerRemaining, formatPrayerTime, parseReminderTime,
    CARD_PRESETS,
    QUICK_INTERVAL_MIN, QUICK_INTERVAL_MAX, FOCUS_MAX_MINUTES, validFocusDuration,
    paperVariant,
    POPUP_WIDTHS,
    prayerConfig(settings) {
      return [settings.enabled, settings.prayerEnabled, settings.prayerLat, settings.prayerLng, settings.prayerMethod].join("|");
    },
    LOGO_SIZES: [16, 20, 24, 32, 40, 48, 64, 128],
    logoPath(settings, size = 128, theme) {
      return logoFolder(settings, theme) + "icon" + size + ".png";
    },
    logoMarkPath(settings, theme) {
      const lightYan = settings.style === "watercolor" && theme === "light";
      return logoFolder(settings) + (lightYan ? "wordmark-light.png" : "wordmark.png");
    },
    logoTilePath(settings, theme) {
      return logoFolder(settings, theme) + "tile.png";
    },
    getVisualTheme(settings, prefersLight) {
      const { style, theme } = settings;
      if (style === "classic") return { style, theme: "dark", artwork: "paper-onyx.webp" };
      if (style === "telegram") return { style, theme: "light", artwork: "paper-telegram.webp" };
      const light = theme === "light" || (theme === "auto" && prefersLight);
      return { style: "watercolor", theme: light ? "light" : "dark",
        artwork: light && paperVariant(settings.paper) === "linen" ? "paper-linen-light.webp" :
          "paper-" + paperVariant(settings.paper) + ".webp" };
    },
    SITE_MODES_KEY, siteHost, resolveSiteMode, changeSiteMode, quickOnSite,
    SETTINGS_KEY: "azkar_settings",
    FOCUS_KEY: "azkar_focus_until",
    SAVED_KEY: "azkar_saved",
    gregorianToHijri,
    formatHijri,
    HIJRI_MONTHS,

    // الصلوات الخمس (المفاتيح كما تُرجعها AlAdhan) + الأسماء العربية
    PRAYERS: ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"],
    PRAYER_AR: { Fajr: "الفجر", Dhuhr: "الظهر", Asr: "العصر", Maghrib: "المغرب", Isha: "العشاء", Sunrise: "الشروق" },
    PRAYER_EN: { Fajr: "Fajr", Dhuhr: "Dhuhr", Asr: "Asr", Maghrib: "Maghrib", Isha: "Isha", Sunrise: "Sunrise" },

    // طرق الحساب الشائعة في AlAdhan
    PRAYER_METHODS: {
      5: "الهيئة المصرية العامة للمساحة",
      4: "أم القرى (مكة)",
      3: "رابطة العالم الإسلامي",
      2: "الجمعية الإسلامية لأمريكا الشمالية",
      1: "جامعة العلوم الإسلامية بكراتشي",
      8: "منطقة الخليج",
      9: "الكويت",
      10: "قطر",
      12: "الاتحاد الإسلامي بفرنسا",
      13: "الديانة التركية"
    },

    PRAYER_METHODS_EN: {
      5: "Egyptian General Authority of Survey", 4: "Umm al-Qura (Mecca)",
      3: "Muslim World League", 2: "Islamic Society of North America (ISNA)",
      1: "University of Islamic Sciences, Karachi", 8: "Gulf region",
      9: "Kuwait", 10: "Qatar", 12: "Union of Islamic Organisations of France", 13: "Türkiye Diyanet"
    },

    // "HH:MM" -> طابع زمني اليوم (محلي). يقبل صيغة AlAdhan مثل "05:23 (EET)"
    prayerTimeToTs(hhmm, baseDate) {
      if (!hhmm) return null;
      const m = String(hhmm).match(/(\d{1,2}):(\d{2})/);
      if (!m) return null;
      if (Number(m[1]) > 23 || Number(m[2]) > 59) return null;
      const d = baseDate ? new Date(baseDate) : new Date();
      d.setHours(parseInt(m[1], 10), parseInt(m[2], 10), 0, 0);
      return d.getTime();
    },

    // يُرجع { name, ar, time, ts, minutesUntil } لأقرب صلاة قادمة من توقيتات اليوم
    nextPrayer(timings, now, tomorrowTimings = null) {
      if (!timings) return null;
      const current = now ? new Date(now) : new Date();
      for (const name of this.PRAYERS) {
        const ts = this.prayerTimeToTs(timings[name], current);
        if (ts && ts > current.getTime()) {
          return {
            name, ar: this.PRAYER_AR[name], time: this._hm(timings[name]), ts,
            minutesUntil: Math.ceil((ts - current.getTime()) / 60000), tomorrow: false
          };
        }
      }
      if (!tomorrowTimings?.Fajr) return null;
      const tomorrow = new Date(current);
      tomorrow.setDate(tomorrow.getDate() + 1);
      const ts = this.prayerTimeToTs(tomorrowTimings.Fajr, tomorrow);
      return ts ? {
        name: "Fajr", ar: this.PRAYER_AR.Fajr, time: this._hm(tomorrowTimings.Fajr), ts,
        minutesUntil: Math.ceil((ts - current.getTime()) / 60000), tomorrow: true
      } : null;
    },

    prayerTimingsForDate(settings, date = new Date()) {
      if (this.calculatePrayerDay) return this.calculatePrayerDay(settings, date)?.timings || null;
      if (settings.prayerConfig && settings.prayerConfig !== this.prayerConfig(settings)) return null;
      const key = dateKey(date);
      if (settings.prayerDate === key) return settings.prayerTimings || null;
      return settings.prayerTomorrow?.date === key ? settings.prayerTomorrow.timings || null : null;
    },

    scheduledPrayer(settings, now = new Date()) {
      if (this.calculatePrayerDay) {
        const days = [-1, 0, 1].map(offset => {
          const date = new Date(now);
          date.setDate(date.getDate() + offset);
          return this.calculatePrayerDay(settings, date);
        });
        const candidates = days.flatMap((day, index) => day ? this.PRAYERS.map(name => ({
          name, ar: this.PRAYER_AR[name], time: day.timings[name], ts: day.timestamps[name], tomorrow: index === 2
        })) : []);
        const next = candidates.filter(item => item.ts > now.getTime()).sort((a, b) => a.ts - b.ts)[0];
        return next ? { ...next, minutesUntil: Math.ceil((next.ts - now.getTime()) / 60000) } : null;
      }
      const today = this.prayerTimingsForDate(settings, now);
      const tomorrow = new Date(now);
      tomorrow.setDate(tomorrow.getDate() + 1);
      const next = this.prayerTimingsForDate(settings, tomorrow);
      return this.nextPrayer(today, now, next);
    },

    badgeText(minutes, language = "en") {
      if (!Number.isFinite(minutes) || minutes < 1) return "";
      if (minutes < 60) return localizeDigits(minutes + (language === "en" ? "m" : "د"), language);
      const hours = Math.floor(minutes / 60);
      const rest = minutes % 60;
      const text = hours < 10 ? hours + ":" + String(rest).padStart(2, "0") : hours + (language === "en" ? "h" : "س");
      return localizeDigits(text, language);
    },

    _hm(s) { const m = String(s || "").match(/(\d{1,2}):(\d{2})/); return m ? m[1].padStart(2,"0")+":"+m[2] : ""; }
  });
})(globalThis);
