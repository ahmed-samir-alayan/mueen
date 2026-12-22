/* =========================================================================
 *  popup.js
 * ========================================================================= */
(function () {
  "use strict";

  const A = window.AZKAR;
  const { SETTINGS_KEY, SAVED_KEY, FOCUS_KEY } = A;
  let focusOverride;
  let rawSettings, prayerLocation;

  let settings = null;
  let features;
  let beadRecord;
  let beadResetPending = false;
  let beadResetNotice;
  let beadPlacement;
  let saved = [];
  let savedPage = 0;
  const savedPageSize = 5;
  let currentHost = "";
  let siteRules;
  let siteBusy = false;
  let shareCard;
  let locating = false;
  let fetchingPrayer = false;
  let locationDenied = false;
  let bookmarkUndo;
  let bookmarkUndoTimer;
  const BOOKMARK_UNDO_MS = 6000;
  const mushafRecords = {};
  let mushafPages;
  let mushafIndexRequest;

  /* ----------------------- الترجمة ----------------------- */
  const I18N = {
    ar: {
      restoreDefaults: "استعادة الإعدادات الافتراضية",
      restoreDefaultsHint: "اختر قسمًا لاستعادة إعداداته الأصلية.",
      restorePreserved: "تبقى المحفوظات وسجلات القراءة والتذكير وقواعد المواقع كما هي.",
      restoreQuestion: "استعادة الإعدادات الافتراضية · ",
      cancelRestoreAppearance: "إلغاء",
      confirmRestoreAppearance: "استعادة الإعدادات",
      restoreAppearanceDone: "تمت استعادة الإعدادات الافتراضية.",
      restoreAppearanceCurrent: "الإعدادات الافتراضية مستخدمة في هذا القسم بالفعل.",
      restore_appearance: "المظهر",
      restore_hint_appearance: "الألوان والخط والحركة والأيقونات وعرض النافذة وحجم البطاقة وموضعها.",
      restore_reminders: "التذكيرات",
      restore_hint_reminders: "مواعيد الأذكار والصيام والمناسبات، وفترات الذكر السريع وتذكيرات الانتظار وظهور البطاقة.",
      restore_prayer: "مواقيت الصلاة",
      restore_hint_prayer: "طريقة الحساب وعرض المواقيت والتنبيهات وفروق التوقيت. تبقى مدينتك محفوظة.",
      restore_dhikr: "الأذكار والمسبحة",
      restore_hint_dhikr: "فئات الأذكار وترتيبها وخيارات المسبحة. يبقى عدّ التسبيح وسجل القراءة محفوظين.",
      restore_general: "اللغة والتقويم",
      restore_hint_general: "تعود لغة الواجهة إلى العربية ويعود ضبط التقويم إلى قيمه الأصلية.",
      cardLayout: "حجم البطاقة ومكانها",
      prayerDisplay: "عرض المواقيت",
      prayerSystem: "إشعارات الصلاة وتوقيت المسجد",
      calendarTitle: "التقويم",
      occasionOnly: "المناسبات الهجرية",
      scheduledTitle: "التذكيرات المجدولة",
      dailyNotice: "أذكار الصباح والمساء",
      centerTitle: "مركز التذكيرات",
      scheduleHint: "تصل التذكيرات المجدولة عبر إشعارات النظام.",
      scheduleOffHint: "التذكيرات المجدولة متوقفة. تبقى اختياراتك محفوظة.",
      settingPaused: "موقوفة مؤقتًا",
      noCollapse: "دون تصغير",
      prayerPick: "اختيار مدينة",
      prayerCurrent: "الموقع الحالي",
      prayerManual: "إحداثيات يدوية",
      prayerAdjusted: "توقيت معدّل",
      calendarMatch: "مطابقة التاريخ",
      prayerSettingsTitle: "مواقيت الصلاة",
      collapseSummary: "تصغير · {time}",
      personalTab: "أذكاري",
      personalCreate: "أضف ذكرًا",
      personalHint: "أذكارك الشخصية محفوظة على هذا الجهاز.",
      personalEmpty: "لم تضف أذكارًا شخصية بعد.",
      personalEdit: "تعديل الذكر",
      personalPreview: "ذكر شخصي",
      personalText: "نص الذكر",
      personalTitle: "العنوان (اختياري)",
      personalNote: "وصف أو ملاحظة (اختياري)",
      personalSource: "المصدر الذي تضيفه (اختياري)",
      personalType: "النوع",
      personalGeneral: "ذكر عام",
      personalDua: "دعاء",
      personalTasbih: "تسبيح",
      personalCount: "التكرار", personalCountUp: "زيادة التكرار", personalCountDown: "تقليل التكرار",
      personalFloating: "أظهره أيضًا في البطاقة العائمة",
      personalLibraryOnly: "المكتبة فقط",
      personalVisible: "المكتبة والبطاقة",
      personalDelete: "حذف",
      personalConfirmDelete: "تأكيد الحذف",
      personalCancelDelete: "إلغاء",
      personalSave: "حفظ الذكر",
      personalSaved: "حُفظ الذكر.",
      personalRemoved: "حُذف الذكر.",
      personalError: "تعذّر الحفظ. حاول مرة أخرى.",
      personalInvalidCount: "أدخل عددًا من ١ إلى ٩٩٩.",
      personalInvalidText: "اكتب نص الذكر أولًا.",
      savedReaderTitle: "الذكر المحفوظ",
      readingSource: "العنوان والمصدر",
      guideLabel:"الدليل",
      dialogClose: "إغلاق",

      calendarGregorian: "ميلادي · الرقم العلوي", calendarHijri: "هجري · الرقم السفلي",
      calendarAuthority: "دار الإفتاء المصرية", calendarConfirmed: "تاريخ اليوم مطابق لدار الإفتاء المصرية. تبقى تواريخ الأيام القادمة تقديرية.",
      calendarUnconfirmed: "يُعرض حساب أم القرى إلى أن يتوفر تأكيد تاريخ اليوم من دار الإفتاء.",
      egyptHijri: "مطابقة تاريخ دار الإفتاء المصرية", egyptHijriHint: "يحاول مطابقة تاريخ اليوم عندما يكون الجهاز على توقيت القاهرة والضبط اليدوي على صفر.",






      calendarTitle: "التقويم الهجري والميلادي", calendarOpen: "التقويم", calendarClose: "إغلاق التقويم", calendarInfo: "معلومات التقويم",
      calendarPrevious: "الشهر السابق", calendarNext: "الشهر التالي", calendarUpcoming: "المناسبات القادمة",
      calendarLegend: "التدرّج ليوم المناسبة، والإطار لليوم الحالي.",
      occasionSetup: "التقويم والمناسبات", occasionNotifications: "تنبيه في يوم المناسبة", occasionTime: "وقت التنبيه",
      hijriOffset: "تعديل الهجري (بالأيام)", hijriHint: "أم القرى حسب تاريخ جهازك. قد تختلف المناسبات حسب رؤية الهلال.",
      occasionDisabledHint: "فعّل إشعارات النظام لإرسال تنبيهات المناسبات.",
      loadingDhikr: "ذكر أثناء تحميل الصفحات", loadingDhikrHint: "يظهر لفترة قصيرة عند بطء التحميل أو ظهور صفحة خطأ من الموقع.",
      appName: "معين", tagline: "ألا بذكر الله تطمئن القلوب",
      tabHome: "الرئيسية", tabLibrary: "المكتبة", browseAzkar: "الأذكار", libraryGroups: "أقسام المكتبة", quickControls: "عناصر التحكّم السريعة", libraryTitle: "الأذكار اليومية", backToCategories: "الرجوع إلى الفئات", catalogSearch: "ابحث في الأذكار",
      showCard: "فتح البطاقة", noResults: "لا توجد نتائج مطابقة.",
      cardStatusUnavailable: "غير متاحة هنا", cardStatusExcluded: "مستبعَد", cardStatusQuick: "ذكر سريع فقط",
      cardStatusPaused: "متوقّفة مؤقتًا", cardStatusDisabled: "متوقّفة", cardStatusCategories: "لا فئات محدّدة",
      savedMushafPage: "صفحة محفوظة {page}", savedRemoved: "أُزيل الذكر من المحفوظات", undoBookmark: "تراجع",
      settingOn: "مفعّلة", settingOff: "متوقّفة", categoryCount: "الفئات · {count}",
      browserUnavailable: "تظهر البطاقة في صفحات الويب المدعومة. يمكنك القراءة من المكتبة.",
      cardDisabled: "إضافة معين متوقّفة. فعّلها من الزرّ أعلى النافذة أو اقرأ من المكتبة.",
      cardExcluded: "هذا الموقع مستبعَد. يمكنك إلغاء استبعاده من الرئيسية.",
      cardNoCategories: "اختر فئة متاحة للبطاقة من الإعدادات، أو اقرأ الأذكار من المكتبة.",
      cardBusy: "البطاقة مؤجّلة أثناء الكتابة أو تسجيل الدخول. يمكنك القراءة من المكتبة.",
      settingsSaveError: "تعذّر حفظ التغيير. حاول مرة أخرى.",
      settingsQuotaError: "بلغ التخزين المتزامن حدّه. لم يُحفظ التغيير. يمكنك تصدير نسخة احتياطية ثم تقليل المحفوظات.",
      settingsLoadError: "تعذّر تحميل إعداداتك. يمكنك القراءة وإعادة المحاولة بإعادة فتح الإضافة.",
      shortcutOpenError: "تعذّر فتح اختصارات كروم. يمكنك الوصول إليها من إعدادات الإضافات.",
      sidePanelOpenError: "تعذّر فتح لوحة القراءة. يمكنك المتابعة من المكتبة.",
      bookmarkSaveError: "تعذّر تحديث المحفوظات. حاول مرة أخرى.",
      fontFace: "خط الإضافة", fontNaskh: "النسخ الهادئ", fontRuqaa: "عارف رقعة", saveItem: "حفظ الذكر", readingCounter: "سجّل قراءة · {progress}",
      verseMeaning: "معنى الآية", versesMeaning: "معنى الآيات", dhikrMeaning: "معنى الذكر",
      openMushaf: "فتح المصحف", mushafOpenError: "تعذّر فتح المصحف. حاول مرة أخرى.",
      readingDetails: "تفاصيل الذكر", readingAbout: "عن هذا الذكر", readingContext: "متى يُقال؟", readingGloss: "معاني الكلمات",
      readingGeneral: "دعاء عام", readingOccasion: "ذكر لمناسبة", readingUnreviewed: "تنبيه على الرواية",
      readingRepeat: "العدد الوارد", readingNote: "ملاحظة من المرجع", readingReport: "بيان الرواية",
      readingExcerptTag: "مقتطف قرآني",
      meaningExcerpt: "النص المعروض مقتطف، والشرح للآية كاملة أو للآيات المشار إليها.",
      meaningSource: "المختصر في تفسير القرآن الكريم · مركز تفسير للدراسات القرآنية · CC BY 4.0",
      popupSize: "عرض نافذة الإضافة", compact: "مدمج", standard: "عادي", wide: "واسع",
      motion: "الحركة", followSystem: "حسب الجهاز", noMotion: "بدون حركة", cardSizeHint: "يُحفظ المقاس عند إغلاق البطاقة.",
      dailyReading: "ورد اليوم", identity: "الألوان والخلفية", sizeMotion: "عرض النافذة والحركة",
      iconStyle: "الأيقونات", iconsPainted: "رسم يدوي", iconsClean: "خطوط نظيفة",
      prayerSetup: "ضبط مواقيت الصلاة", prayerClock: "نظام عرض الساعة", clock12: "١٢ ساعة", clock24: "٢٤ ساعة",
      beadSetupLabel: "ضبط المسبحة", quickSetupLabel: "ضبط الذكر السريع", cardSetupLabel: "ضبط مواعيد البطاقة", paperArt: "الخلفية", paperLinen: "فرشاة زيتية", paperMargin: "خامة هادئة",
      settingsCard: "بطاقة الأذكار", settingsReminders: "التذكيرات", settingsControl: "عام", settingsGroups: "أقسام الإعدادات",
      savedSearch: "ابحث في المحفوظات", removeSaved: "إزالة من المحفوظات",
      adjust: "ضبط", previousPage: "السابق", nextPage: "التالي", backToLibrary: "المكتبة",
      resumeSession: "استكمل القراءة", sessionDone: "تمّت الجلسة اليوم",
      restartSession: "إعادة من البداية", sessionError: "تعذّر حفظ التقدّم. حاول مرة أخرى.",
      styleWatercolor: "اليان", styleClassic: "أسود وذهبي", styleTelegram: "ورق البرقية", darkTheme: "داكن", lightTheme: "فاتح",
      prayerBadge: "عدّاد الصلاة على أيقونة معين", version: "الإصدار", savedPages: "صفحات المحفوظات", cardBehavior: "سلوك البطاقة",
      sidePanel: "فتح اللوحة الجانبية", shortcut: "اختصار فتح معين", editShortcut: "تعديل في كروم",
      noShortcut: "غير معيّن", currentShortcut: "على جهازك", shortcutWindows: "ويندوز", shortcutMac: "ماك",
      appSections: "أقسام معين", libraryPages: "صفحات الأذكار",
      enableAzkar: "تفعيل معين", warmColors: "ألوان دافئة منخفضة التباين",
      topLeft: "أعلى يسار", topRight: "أعلى يمين", bottomLeft: "أسفل يسار", bottomRight: "أسفل يمين",
      timeFormat: "وقت بنظام ٢٤ ساعة، مثل ١٤:٣٠",
      tabSettings: "الإعدادات", tabSaved: "المحفوظات",
      display: "العرض", theme: "فاتح أو داكن", language: "اللغة", accent: "اللون",
      comfort: "وضع مريح للعين",
      auto: "تلقائي", fontSize: "حجم الخط", xsmall: "دقيق", small: "صغير", medium: "وسط", large: "كبير", xlarge: "ضخم",
      cardSize: "حجم البطاقة",
      position: "مكان الظهور",
      when: "متى تظهر البطاقة؟", smart: "ذكي (حسب الوقت)", everyPage: "كل صفحة",
      everyN: "كل عدة صفحات", firstVisit: "أول زيارة", onTimer: "كل مدة زمنية", everyHowMany: "كل كم صفحة؟",
      reappearAfter: "إعادة الظهور بعد (دقيقة)",
      reappearHint: "تعود البطاقة في التبويب النشط وتستأنف العدّ الجاري. ٠ يوقف الرجوع.",
      quickTitle: "الذكر السريع", quickEnable: "ذكّرني بالأذكار القصيرة", paceTitle: "وتيرة التذكير", paceCalm: "هادئ", paceBalanced: "متوازن", paceFrequent: "مكثّف", paceHint: "اختيار سريع يضبط عدة خيارات معًا. يمكنك تعديل التفاصيل أدناه.",
      quickInterval: "يتكرر كل", quickDefault: "الافتراضي ٢٠ دقيقة", quick2m: "دقيقتان", quick5m: "٥ دقائق",
      intervalMinutes: "دقيقة", intervalSeconds: "ثانية", applyInterval: "ضبط الفاصل", customInterval: "فاصل التذكير المخصّص",
      quickIntervalError: "أدخل فاصلًا من ثانيتين إلى ساعة. خانة الثواني من ٠ إلى ٥٩.",
      numberRange: "أدخل عددًا صحيحًا من {min} إلى {max}.", quickDuration: "مدة الظهور (ثانية)", quickPosition: "زاوية التذكير",
      quick10m: "١٠ دقائق", quick20m: "٢٠ دقيقة", quick30m: "٣٠ دقيقة", cardInterval: "بين البطاقات (دقيقة)",
      beadTitle: "المسبحة", beadEnable: "إظهار المسبحة أثناء التصفّح", beadPhrase: "الذكر", beadMode: "العدد المعروض",
      beadSession: "الجلسة الحالية", beadToday: "اليوم", beadWeek: "آخر ٧ أيام", beadTotal: "الإجمالي الكلي",
      beadExact: "العدد الكامل", beadResetSession: "حفظ وتصفير",
      beadResetHint: "ابدأ جلسة جديدة لهذا الذكر. العدّ السابق محفوظ في السجل.",
      beadResetDone: "بدأت جلسة جديدة.", beadResetError: "تعذّر تصفير الجلسة. جرّب مرة أخرى.",
      beadResetTemporary: "بدأت جلسة جديدة في المعاينة الحالية. الحفظ المحلي غير متاح.",
      beadHistory: "سجل المسبحة · آخر ٧ أيام",
      beadCorner: "زاوية البداية", beadMove: "اضغط مطوّلًا واسحب المسبحة، أو حرّكها بالأسهم بعد تحديدها.",
      beadReset: "الرجوع للزاوية",
      quickHint: "اضغط على الذكر لإخفائه فورًا.",
      autoCollapse: "التصغير التلقائي بعد (ثانية)",
      autoCollapseHint: "تتصغّر عند الخمول. ٠ يبقي البطاقة مفتوحة.",
      ordered: "قراءة بالترتيب",
      orderedHint: "يعرض الأذكار بترتيبها في المصدر.",
      doneToday: "تمّت اليوم", markDone: "علّم كمقروء", about: "عن مُعين",
      aiWaitTitle:"الذِّكر أثناء انتظار الرد", aiWaitEnable:"ذكّرني أثناء انتظار الرد",
      aiWaitHint:"يظهر التذكير عند استمرار انتظار ردّ الذكاء الاصطناعي على صفحة محادثة مدعومة. يلاحظ مُعين حالة الرد على الجهاز فقط.",
      aiWaitType:"نوع التذكير", aiWaitVaried:"متنوّع", aiWaitDhikr:"ذكر سريع", aiWaitQuran:"قراءة القرآن",
      aiWaitTasbih:"تسبيح", aiWaitCard:"بطاقة الأذكار", aiWaitDelay:"يظهر بعد (ثوانٍ)", aiWaitRepeat:"التكرار (ثوانٍ)",
      aiWaitRepeatHint:"أدخل ٠ لتذكير واحد فقط.", aiWaitReady:"نبّهني عند اكتمال الرد",
      prayerCueTitle:"التذكير قبل الصلاة", prayerCueEnable:"ذكّرني قبل الصلاة", prayerCueLead:"قبل الصلاة (دقائق)",
      prayerCueHint:"يظهر تذكير قصير مرة واحدة قبل كل صلاة، عند ضبط مواقيت الصلاة.",
      focus: "إيقاف مؤقّت", focus1h: "ساعة", focus2h: "ساعتان", focus3h: "٣ ساعات", focusTomorrow: "حتى الغد", focusOff: "إلغاء الكتم",
      focusCustomLabel: "مدة مخصّصة بالدقائق", focusApply: "إيقاف مؤقّت",
      focusHint: "يوقف ظهور البطاقة والتنبيهات مؤقّتًا لتتفرّغ لعملك، ثم يعود تلقائيًّا.",
      focusActive: "الكتم مُفعّل حتى", focusTomorrowActive: "الكتم مُفعّل حتى بداية الغد", focusError: "تعذّر حفظ الكتم. حاول مرة أخرى.",
      focusMuted: "البطاقة والتنبيهات مكتومة مؤقتًا.",
      readingHistory: "سجل آخر ٧ أيام", readingDays: "أيام فيها قراءة", entriesRead: "أذكار مقروءة", noReading: "لا قراءة مسجّلة", markRead: "تمّت القراءة", markAndNext: "تمّت القراءة · التالي",
      readingDays0: "لا قراءة مسجّلة", readingDays1: "يوم فيه قراءة", readingDays2: "يومان فيهما قراءة",
      readingSaved: "تم تسجيل القراءة",
      prayer: "مواقيت الصلاة", prayerEnable: "تفعيل مواقيت الصلاة", prayerDetect: "تحديد موقعي",
      prayerMethod: "طريقة الحساب", prayerCard: "إظهار الصلاة القادمة في البطاقة",
      prayerHint: "تُحسب المواقيت على جهازك حسب الموقع وطريقة الحساب. قد تختلف عن مواقيت مسجدك المحلي.",
      prayerEstimate: "مواقيت تقريبية عند تعذّر الحساب لهذا الموقع.",
      prayerUnavailable: "مواقيت اليوم غير متاحة",
      prayerUnavailableHint: "راجع الموقع وطريقة الحساب ثم حاول مجددًا.",
      prayerOffline: "لا يوجد اتصال. يمكنك متابعة قراءة الأذكار والمصحف.",
      prayerRetry: "إعادة المحاولة", prayerLoading: "جارٍ حساب المواقيت…",
      prayerLocating: "جارِ تحديد الموقع…", prayerDenied: "تعذّر الوصول للموقع. فعّل الإذن وحاول مجددًا.",
      prayerNext: "القادمة",
      tabPrayer: "مواقيت الصلاة", tabDisplay: "المظهر", reading: "الخط والقراءة",
      readingHint: "تُعرَض الآيات التي فيها علامات وقف بالنسخ، حتى تظهر العلامات بوضوح.",
      prayerNextLabel: "الصلاة القادمة",
      prayerEmptyTitle: "فعّل مواقيت الصلاة", prayerEmptyHint: "لرؤية أوقات صلوات يومك لموقعك مباشرةً هنا.",
      prayerLocateTitle: "حدِّد موقعك", prayerLocateHint: "اضغط «تحديد موقعي» لحساب أوقات الصلاة لمنطقتك.",
      notificationHelp: "لم يظهر التنبيه؟",
      osNotifHint: "اسمح بإشعارات كروم في إعدادات النظام، ثم أرسل تنبيهًا تجريبيًا مرة أخرى.",
      categories: "فئات الأذكار في البطاقة", catMorning: "أذكار الصباح", catEvening: "أذكار المساء",
      catGeneral: "أذكار وأدعية عامة", catDuas: "جوامع الدعاء", catFasting: "تنبيهات الصيام",
      catTasbih: "التسابيح", catProphets: "أدعية الأنبياء", catNames: "أسماء الله الحسنى",
      notifications: "إشعارات النظام", sysNotif: "تفعيل التذكيرات المجدولة",
      morningTime: "وقت تذكير الصباح", eveningTime: "وقت تذكير المساء", testNotif: "إرسال تنبيه تجريبي",
      testSent: "أُرسل التنبيه التجريبي.", testPreview: "ظهر التنبيه في المعاينة.",
      testMuted: "التنبيهات مكتومة مؤقتًا. يمكنك إلغاء الكتم من الرئيسية.",
      testDisabled: "فعّل معين أولًا، ثم أرسل تنبيهًا تجريبيًا.",
      testDenied: "إشعارات معين غير مسموح بها في كروم.",
      testError: "تعذّر إرسال التنبيه. راجع إعدادات الإشعارات وحاول مرة أخرى.",
      fasting: "تذكير الصيام", monThu: "الاثنين والخميس", whiteDays: "الأيام البيض (١٣–١٥)",
      fastTime: "وقت تذكير الليلة السابقة",
      weekly: "تذكير سورة الكهف", fridayKahf: "سورة الكهف يوم الجمعة", kahfTime: "وقت تذكير الجمعة",
      thisSite: "هذا الموقع", excludeSite: "استبعاد الموقع",
      siteNormal: "حسب الإعدادات", siteQuick: "الذكر السريع فقط", siteMuted: "مستبعَد", siteModeLabel: "وضع التذكيرات على هذا الموقع",
      restoreSite: "إلغاء الاستبعاد", cardQuickOnly: "الموقع مضبوط على تذكير الذكر القصير فقط. غيّر الوضع من الرئيسية لفتح البطاقة.",
      shareCard: "احفظ كصورة", shareHeading: "بطاقة بألوان اليان", shareDownload: "حفظ الصورة", shareClose: "إغلاق معاينة الصورة",
      shareLoading: "جارٍ تجهيز الصورة…", shareError: "تعذّر تجهيز الصورة. حاول مرة أخرى.", shareAlt: "صورة الذكر بألوان اليان",
      noSaved: "لا توجد أذكار محفوظة بعد. احفظ ذكرًا من البطاقة",
      madeWith: "صُنع لكل جميلٍ يذكر الله"
    },
    en: {
      restoreDefaults: "Restore defaults",
      restoreDefaultsHint: "Choose a section to restore its original settings.",
      restorePreserved: "Your saved items, reading and reminder history, and site rules stay intact.",
      restoreQuestion: "Restore defaults · ",
      cancelRestoreAppearance: "Cancel",
      confirmRestoreAppearance: "Restore settings",
      restoreAppearanceDone: "Default settings restored.",
      restoreAppearanceCurrent: "This section already uses the defaults.",
      restore_appearance: "Appearance",
      restore_hint_appearance: "Colors, typography, motion, icons, popup width, and floating card size and position.",
      restore_reminders: "Reminders",
      restore_hint_reminders: "Dhikr, fasting and occasion times, quick dhikr intervals, waiting reminders, and the floating card schedule.",
      restore_prayer: "Prayer times",
      restore_hint_prayer: "Calculation method, time display, alerts, and time adjustments. Your city stays saved.",
      restore_dhikr: "Dhikr and tasbeeh",
      restore_hint_dhikr: "Dhikr categories, their order, and tasbeeh preferences. Your counts and reading history stay saved.",
      restore_general: "Language and calendar",
      restore_hint_general: "The interface returns to Arabic and the calendar returns to its original settings.",
      cardLayout: "Card size and position",
      prayerDisplay: "Prayer time display",
      prayerSystem: "System alerts and mosque time",
      calendarTitle: "Calendar",
      occasionOnly: "Hijri occasions",
      scheduledTitle: "Scheduled reminders",
      dailyNotice: "Morning and evening azkar",
      centerTitle: "Reminder center",
      scheduleHint: "Scheduled reminders arrive as system notifications.",
      scheduleOffHint: "Scheduled reminders are off. Your choices are saved.",
      settingPaused: "Paused",
      noCollapse: "No collapse",
      prayerPick: "Choose a city",
      prayerCurrent: "Current location",
      prayerManual: "Manual coordinates",
      prayerAdjusted: "Adjusted",
      calendarMatch: "Date matching",
      prayerSettingsTitle: "Prayer times",
      collapseSummary: "Collapse · {time}",
      personalTab: "My azkar",
      personalCreate: "Add a dhikr",
      personalHint: "Your personal entries are stored on this device.",
      personalEmpty: "You haven’t added any personal entries yet.",
      personalEdit: "Edit dhikr",
      personalPreview: "Personal dhikr",
      personalText: "Dhikr text",
      personalTitle: "Title (optional)",
      personalNote: "Description or note (optional)",
      personalSource: "Your source (optional)",
      personalType: "Type",
      personalGeneral: "General dhikr",
      personalDua: "Dua",
      personalTasbih: "Tasbih",
      personalCount: "Repeats", personalCountUp: "Increase repetitions", personalCountDown: "Decrease repetitions",
      personalFloating: "Also show in the floating card",
      personalLibraryOnly: "Library only",
      personalVisible: "Library and card",
      personalDelete: "Delete",
      personalConfirmDelete: "Confirm deletion",
      personalCancelDelete: "Cancel",
      personalSave: "Save dhikr",
      personalSaved: "Dhikr saved.",
      personalRemoved: "Dhikr deleted.",
      personalError: "Could not save. Try again.",
      personalInvalidCount: "Enter a number from 1 to 999.",
      personalInvalidText: "Enter the dhikr text first.",
      savedReaderTitle: "Saved dhikr",
      readingSource: "Title and source",
      guideLabel:"Guide",
      dialogClose: "Close",

      calendarGregorian: "Gregorian · upper number", calendarHijri: "Hijri · lower number",
      calendarAuthority: "Egypt’s Dar Al-Ifta", calendarConfirmed: "Today agrees with Egypt’s Dar Al-Ifta. Future dates remain estimates.",
      calendarUnconfirmed: "Umm al-Qura is shown until today’s date can be confirmed by Dar Al-Ifta.",
      egyptHijri: "Match Egypt’s Dar Al-Ifta calendar", egyptHijriHint: "Checks today’s date when the device uses Cairo time and the manual offset is zero.",






      calendarTitle: "Hijri and Gregorian calendar", calendarOpen: "Calendar", calendarClose: "Close calendar", calendarInfo: "Calendar information",
      calendarPrevious: "Previous month", calendarNext: "Next month", calendarUpcoming: "Upcoming occasions",
      calendarLegend: "Gradient fill marks an occasion. An accent border marks today.",
      occasionSetup: "Calendar and occasions", occasionNotifications: "Alert on the day", occasionTime: "Alert time",
      hijriOffset: "Hijri date adjustment (days)", hijriHint: "Umm al-Qura, based on your device date. Occasions may vary by moon sighting.",
      occasionDisabledHint: "Turn on system notifications to receive occasion alerts.",
      loadingDhikr: "Dhikr while pages load", loadingDhikrHint: "Shows briefly while a page loads slowly or if the site returns an error page.",
      appName: "Mueen", tagline: "In the remembrance of Allah, hearts find rest",
      tabHome: "Home", tabLibrary: "Library", browseAzkar: "Dhikr", libraryGroups: "Library sections", quickControls: "Quick controls", libraryTitle: "Daily remembrance", backToCategories: "Back to categories", catalogSearch: "Search Arabic text",
      showCard: "Open card", noResults: "No matching entries.",
      cardStatusUnavailable: "Unavailable here", cardStatusExcluded: "Excluded", cardStatusQuick: "Quick only",
      cardStatusPaused: "Paused", cardStatusDisabled: "Off", cardStatusCategories: "No categories",
      savedMushafPage: "Saved page {page}", savedRemoved: "Removed from saved", undoBookmark: "Undo",
      settingOn: "On", settingOff: "Off", categoryCount: "Categories · {count}",
      browserUnavailable: "The floating card is available on supported web pages. You can read here.",
      cardDisabled: "Mueen is paused. Turn it on above or read from the library.",
      cardExcluded: "This site is excluded. You can restore it from Home.",
      cardNoCategories: "Choose a category available for the card in Settings, or read from the library.",
      cardBusy: "The card waits while you type, sign in, or use full screen. You can read from the library.",
      settingsSaveError: "Couldn’t save the change. Try again.",
      settingsQuotaError: "Sync storage is full. The change was not saved. You can export a backup and reduce your saved items.",
      settingsLoadError: "Could not load your settings. You can still read. Reopen Mueen to retry.",
      shortcutOpenError: "Could not open Chrome shortcuts. Open them from Chrome’s Extensions settings.",
      sidePanelOpenError: "Could not open the reading panel. You can continue in the library.",
      bookmarkSaveError: "Couldn’t update the saved list. Try again.",
      fontFace: "Arabic typeface", fontNaskh: "Naskh", fontRuqaa: "Aref Ruqaa", saveItem: "Save entry", readingCounter: "Record a reading · {progress}",
      verseMeaning: "Verse meaning", versesMeaning: "Verse meanings", dhikrMeaning: "Meaning of this dhikr",
      openMushaf: "Open Mushaf", mushafOpenError: "Could not open the Mushaf. Try again.",
      readingDetails: "Dhikr details", readingAbout: "About this dhikr", readingContext: "When is it said?", readingGloss: "Word meanings",
      readingGeneral: "General supplication", readingOccasion: "For an occasion", readingUnreviewed: "Narration note",
      readingRepeat: "Reported count", readingNote: "Note from the source", readingReport: "About the narration",
      readingExcerptTag: "Quran excerpt",
      meaningExcerpt: "The card shows an excerpt. The commentary covers the full verse or cited verses.",
      meaningSource: "Al-Mukhtasar · Tafsir Center for Quranic Studies · CC BY 4.0",
      popupSize: "Toolbar popup width", compact: "Compact", standard: "Standard", wide: "Wide",
      motion: "Motion", followSystem: "Use system", noMotion: "Off", cardSizeHint: "Your size is kept when the card closes.",
      dailyReading: "Today’s reading", identity: "Colors and background", sizeMotion: "Window size and motion",
      iconStyle: "Icons", iconsPainted: "Hand-drawn", iconsClean: "Clean lines",
      prayerSetup: "Prayer settings", prayerClock: "Clock format", clock12: "12-hour", clock24: "24-hour",
      beadSetupLabel: "Tasbih settings", quickSetupLabel: "Quick dhikr settings", cardSetupLabel: "Floating card schedule", paperArt: "Background", paperLinen: "Oil brush", paperMargin: "Quiet texture",
      settingsCard: "Dhikr card", settingsReminders: "Reminders", settingsControl: "General", settingsGroups: "Settings sections",
      savedSearch: "Search saved dhikr", removeSaved: "Remove from saved",
      adjust: "Set up", previousPage: "Previous", nextPage: "Next", backToLibrary: "Library",
      resumeSession: "Resume", sessionDone: "Finished today",
      restartSession: "Start over", sessionError: "Couldn’t save progress. Try again.",
      styleWatercolor: "Alayan", styleClassic: "Black & gold", styleTelegram: "Telegram paper", darkTheme: "Dark", lightTheme: "Light",
      prayerBadge: "Next prayer countdown on icon", version: "Version", savedPages: "Saved pages", cardBehavior: "Card behavior",
      sidePanel: "Open side panel", shortcut: "Shortcut to open Mueen", editShortcut: "Edit in Chrome",
      noShortcut: "Not assigned", currentShortcut: "On this device", shortcutWindows: "Windows", shortcutMac: "macOS",
      appSections: "Mueen sections", libraryPages: "Library pages",
      enableAzkar: "Enable Mueen", warmColors: "Warm, low-contrast colors",
      topLeft: "Top left", topRight: "Top right", bottomLeft: "Bottom left", bottomRight: "Bottom right",
      timeFormat: "Use 24-hour time, for example 14:30",
      tabSettings: "Settings", tabSaved: "Saved",
      display: "Display", theme: "Light or dark", language: "Language", accent: "Accent",
      comfort: "Eye-comfort mode",
      auto: "Auto", fontSize: "Font size", xsmall: "Tiny", small: "Small", medium: "Medium", large: "Large", xlarge: "X-Large",
      cardSize: "Card size",
      position: "Position",
      when: "When to show the card", smart: "Smart (by time)", everyPage: "Every page",
      everyN: "Every few pages", firstVisit: "First visit", onTimer: "On a timer", everyHowMany: "How many pages?",
      reappearAfter: "Reappear after (minutes)",
      reappearHint: "The card returns in the active tab and resumes an unfinished count. Set 0 to stop it.",
      quickTitle: "Quick dhikr", quickEnable: "Remind me with short dhikr", paceTitle: "Reminder pace", paceCalm: "Calm", paceBalanced: "Balanced", paceFrequent: "Frequent", paceHint: "A quick choice that sets several options together. Fine-tune them below.",
      quickInterval: "Repeat every", quickDefault: "Default: 20 min", quick2m: "2 min", quick5m: "5 min",
      intervalMinutes: "Minutes", intervalSeconds: "Seconds", applyInterval: "Set interval", customInterval: "Custom reminder interval",
      quickIntervalError: "Enter an interval from 2 seconds to 1 hour. Use 0 to 59 in the seconds field.",
      numberRange: "Enter a whole number from {min} to {max}.", quickDuration: "Stay visible (seconds)", quickPosition: "Reminder corner",
      quick10m: "10 min", quick20m: "20 min", quick30m: "30 min", cardInterval: "Between cards (minutes)",
      beadTitle: "Tasbih", beadEnable: "Show tasbih while browsing", beadPhrase: "Dhikr", beadMode: "Count shown",
      beadSession: "Current session", beadToday: "Today", beadWeek: "Last 7 days", beadTotal: "All time",
      beadExact: "Exact count", beadResetSession: "Save and reset",
      beadResetHint: "Start a new session for this dhikr. Your previous count stays in history.",
      beadResetDone: "New session started.", beadResetError: "Couldn't reset the session. Try again.",
      beadResetTemporary: "Session restarted in this preview. Local saving is unavailable.",
      beadHistory: "Tasbih history · Last 7 days",
      beadCorner: "Starting corner", beadMove: "Press and drag the tasbih, or focus it and use the arrow keys.",
      beadReset: "Return to corner",
      quickHint: "Click the reminder to dismiss it immediately.",
      autoCollapse: "Auto-shrink after (seconds)",
      autoCollapseHint: "The card shrinks when idle. Set 0 to keep it open.",
      ordered: "Read in order",
      orderedHint: "Shows dhikr in source order.",
      doneToday: "Done today", markDone: "Mark as read", about: "About Mueen",
      aiWaitTitle:"Dhikr while waiting for a reply", aiWaitEnable:"Remind me while waiting",
      aiWaitHint:"Shows a reminder during a longer wait on a supported AI chat page. Mueen checks the reply status on this device.",
      aiWaitType:"Reminder type", aiWaitVaried:"Varied", aiWaitDhikr:"Short dhikr", aiWaitQuran:"Read Quran",
      aiWaitTasbih:"Tasbeeh", aiWaitCard:"Dhikr card", aiWaitDelay:"Show after (seconds)", aiWaitRepeat:"Repeat every (seconds)",
      aiWaitRepeatHint:"Enter 0 for a single reminder.", aiWaitReady:"Notify me when the reply is ready",
      prayerCueTitle:"Before prayer", prayerCueEnable:"Remind me before prayer", prayerCueLead:"Before prayer (minutes)",
      prayerCueHint:"Shows one short reminder before each prayer once prayer times are set.",
      focus: "Pause", focus1h: "1 hour", focus2h: "2 hours", focus3h: "3 hours", focusTomorrow: "Until tomorrow", focusOff: "Unmute",
      focusCustomLabel: "Custom minutes", focusApply: "Pause",
      focusHint: "Temporarily pauses the card and notifications so you can focus, then resumes automatically.",
      focusActive: "Muted until", focusTomorrowActive: "Muted until tomorrow", focusError: "Could not save mute. Try again.",
      focusMuted: "The card and notifications are temporarily muted.",
      readingHistory: "Last 7 days", readingDays: "Days with reading", entriesRead: "entries read", noReading: "No reading recorded", markRead: "Mark as read", markAndNext: "Mark read and continue",
      readingDays0: "No reading recorded", readingDays1: "1 day with reading", readingDays2: "2 days with reading",
      readingSaved: "Reading saved",
      prayer: "Prayer times", prayerEnable: "Enable prayer times", prayerDetect: "Detect my location",
      prayerMethod: "Calculation method", prayerCard: "Show next prayer in the card",
      prayerHint: "Prayer times are calculated on this device for your location and selected method. Times may differ from your local mosque’s schedule.",
      prayerEstimate: "Estimated times because the standard calculation is unavailable here.",
      prayerUnavailable: "Today’s times are unavailable",
      prayerUnavailableHint: "Check your location and calculation method, then try again.",
      prayerOffline: "You’re offline. Dhikr and the Mushaf are still available for reading.",
      prayerRetry: "Try again", prayerLoading: "Calculating prayer times…",
      prayerLocating: "Locating…", prayerDenied: "Couldn't access location. Allow permission and try again.",
      prayerNext: "Next",
      tabPrayer: "Prayer times", tabDisplay: "Appearance", reading: "Typography and reading",
      readingHint: "Verses with pause marks use Naskh so the marks stay legible.",
      prayerNextLabel: "Next prayer",
      prayerEmptyTitle: "Enable prayer times", prayerEmptyHint: "to see today's prayer times for your location right here.",
      prayerLocateTitle: "Set your location", prayerLocateHint: "Tap \u201CDetect my location\u201D to calculate prayer times for your area.",
      notificationHelp: "If the notification does not appear",
      osNotifHint: "Enable Chrome notifications in your OS — Windows: Settings → System → Notifications → Google Chrome. macOS: System Settings → Notifications → Google Chrome. Then try the button above.",
      categories: "Categories in the card", catMorning: "Morning remembrance", catEvening: "Evening remembrance",
      catGeneral: "General remembrance", catDuas: "Comprehensive Duas", catFasting: "Fasting reminders",
      catTasbih: "Tasbeeh", catProphets: "Prophets' Duas", catNames: "Names of Allah",
      notifications: "System notifications", sysNotif: "Enable scheduled reminders",
      morningTime: "Morning reminder time", eveningTime: "Evening reminder time", testNotif: "Send a test notification",
      testSent: "Test notification sent.", testPreview: "Test notification shown in the preview.",
      testMuted: "Notifications are paused. You can resume them from Home.",
      testDisabled: "Enable Mueen before sending a test notification.",
      testDenied: "Chrome has blocked notifications for Mueen.",
      testError: "Couldn’t send the test notification. Check your notification settings and try again.",
      fasting: "Fasting reminders", monThu: "Monday & Thursday", whiteDays: "White Days (13-14-15)",
      fastTime: "Reminder time the day before",
      weekly: "Surah Al-Kahf reminder", fridayKahf: "Surah Al-Kahf on Friday", kahfTime: "Friday reminder time",
      thisSite: "This site", excludeSite: "Exclude site",
      siteNormal: "Use defaults", siteQuick: "Quick dhikr only", siteMuted: "Excluded", siteModeLabel: "Reminder mode for this site",
      restoreSite: "Include site", cardQuickOnly: "This site shows quick dhikr only. Change its mode on Home to open the card.",
      shareCard: "Save as image", shareHeading: "Alayan share card", shareDownload: "Save image", shareClose: "Close image preview",
      shareLoading: "Preparing your image…", shareError: "The image couldn’t be created. Try again.", shareAlt: "Mueen share card in Alayan colors",
      noSaved: "No saved azkar yet. Save one from the card",
      madeWith: "For every soul that remembers Allah"
    }
  };

  function t(key) {
    const lang = settings.lang === "en" ? "en" : "ar";
    return A.localizeDigits(I18N[lang][key] || I18N.ar[key] || key, lang);
  }

  /* ----------------------- تحميل / حفظ ----------------------- */
  async function load() {
    try {
      const [records, local] = await Promise.all([chrome.storage.sync.get([SETTINGS_KEY, SAVED_KEY, FOCUS_KEY]),
        chrome.storage.local.get(A.PRAYER_LOCATION_KEY)]);
      focusOverride = records[FOCUS_KEY];
      rawSettings = records[SETTINGS_KEY]; prayerLocation = local[A.PRAYER_LOCATION_KEY];
      settings = A.normalizeSettings(A.withPrayerLocation(rawSettings,prayerLocation),focusOverride);
      savedRecords = records[SAVED_KEY] || [];
      saved = A.savedEntries(savedRecords);
      return true;
    } catch {
      settings ??= A.normalizeSettings();
      saved ??= [];
      return false;
    }
  }

  function showNotice(key) {
    const notice = document.getElementById("appNotice");
    notice.textContent = key ? t(key) : "";
    notice.hidden = !key;
  }

  async function save(keyOrPatch) {
    const patch = typeof keyOrPatch === "string" ? { [keyOrPatch]: settings[keyOrPatch] } : keyOrPatch;
    const result = await chrome.runtime.sendMessage({ type: "AZKAR_PATCH_SETTINGS", patch }).catch(() => null);
    if (result?.ok) {
      showNotice();
      setSeg("paceSeg", paceOf(settings));
      renderSettingSummaries();
      renderCardAvailability();
      return true;
    }
    await load();
    applyTheme();
    applyI18n();
    localizeCategorySettings();
    renderControls();
    renderSaved();
    library.refresh();
    showNotice(result?.reason === "quota" ? "settingsQuotaError" : "settingsSaveError");
    return false;
  }

  async function saveBookmark(id, save, restore) {
    const index = saved.findIndex(item => item.id === id);
    const entry = saved[index];
    const result = await chrome.runtime.sendMessage({ type: "AZKAR_CHANGE_SAVED", id, save, restore }).catch(() => null);
    showNotice(result?.ok ? undefined : "bookmarkSaveError");
    if (result?.ok && !save && entry) {
      bookmarkUndo = { id, index, legacy: A.findById(id) ? undefined : entry };
      clearTimeout(bookmarkUndoTimer);
      bookmarkUndoTimer = setTimeout(clearBookmarkUndo, BOOKMARK_UNDO_MS);
      renderBookmarkUndo();
    }
    return result?.ok === true;
  }

  function renderBookmarkUndo() {
    const notice = document.getElementById("bookmarkUndo");
    notice.hidden = !bookmarkUndo || !document.getElementById("panel-library").classList.contains("active");
    document.getElementById("bookmarkUndoMessage").textContent = notice.hidden ? "" : t("savedRemoved");
  }

  function clearBookmarkUndo() {
    const button = document.getElementById("bookmarkUndoButton");
    const wasFocused = document.activeElement === button;
    clearTimeout(bookmarkUndoTimer);
    bookmarkUndo = undefined;
    renderBookmarkUndo();
    if (wasFocused) document.querySelector(".tab.active").focus({ preventScroll: true });
  }

  /* ----------------------- تطبيق اللغة على الواجهة ----------------------- */
  function applyI18n() {
    document.title = t("appName");
    document.documentElement.lang = settings.lang === "en" ? "en" : "ar";
    document.documentElement.dir = settings.lang === "en" ? "ltr" : "rtl";
    const side = document.getElementById("openSidePanel");
    side.setAttribute("aria-label", t("sidePanel"));
    side.title = t("sidePanel");
    for (const [selector, key] of Object.entries({
      ".settings-nav": "settingsGroups", ".library-nav": "libraryGroups", ".home-controls": "quickControls", ".tabs": "appSections",
      "#siteControls": "thisSite", "#siteMode": "siteModeLabel", "#shareClose": "shareClose",
      "#catalogPagination": "libraryPages", "#savedPagination": "savedPages", "#quickIntervalCustom": "customInterval", "#masterEnabled": "enableAzkar",
    })) document.querySelector(selector).setAttribute("aria-label", t(key));
    for (const button of document.querySelectorAll("[data-setup-label]")) {
      button.setAttribute("aria-label", settings.lang === "en" ? t("adjust") + " · " + t(button.dataset.setupLabel) : t(button.dataset.setupLabel));
    }
    const positions = { "top-left": "topLeft", "top-right": "topRight", "bottom-left": "bottomLeft", "bottom-right": "bottomRight" };
    document.querySelectorAll("#posSeg button").forEach(button => {
      button.title = t(positions[button.dataset.val]);
      button.setAttribute("aria-label", button.title);
    });
    document.getElementById("masterEnabled").closest("label").title = t("enableAzkar");
    document.getElementById("comfortMode").title = t("warmColors");
    document.getElementById("orderedMode").title = t("ordered");
    document.querySelectorAll("[data-reminder-time]").forEach(field => { field.title = t("timeFormat"); });
    for (const error of document.querySelectorAll(".timing-error:not([hidden])")) {
      timingFeedback(document.querySelectorAll('[aria-describedby~="' + error.id + '"]'), error);
    }
    void renderShortcut();
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      el.textContent = t(el.getAttribute("data-i18n"));
    });
    renderBookmarkUndo();
    renderMushafProgress();
  }

  /* ----------------------- تطبيق الثيم على نفس الـ popup ----------------------- */
  let toolbarIconUpdate = Promise.resolve();
  function applyTheme() {
    const root = document.documentElement;
    const { style, theme, artwork } = A.getVisualTheme(settings, matchMedia("(prefers-color-scheme: light)").matches);
    root.dataset.style = style;
    const mark = document.querySelector("#logo img");
    const markURL = chrome.runtime.getURL(A.logoMarkPath(settings, theme));
    if (mark.getAttribute("src") !== markURL) mark.src = markURL;
    const toolbarStyle = style + "/" + theme;
    if (chrome.action?.setIcon && mark.dataset.toolbarStyle !== toolbarStyle) {
      const path = Object.fromEntries(A.LOGO_SIZES.map(size => [size, "../" + A.logoPath(settings, size, theme)]));
      mark.dataset.toolbarStyle = toolbarStyle;
      toolbarIconUpdate = toolbarIconUpdate.then(() => chrome.action.setIcon({ path })).catch(() => {
        if (mark.dataset.toolbarStyle === toolbarStyle) delete mark.dataset.toolbarStyle;
      });
    }
    document.querySelector('link[rel="icon"]').href = chrome.runtime.getURL(A.logoPath(settings, 32, theme));
    root.dataset.paper = settings.paper;
    root.dataset.theme = theme;
    root.dataset.comfort = settings.comfort ? "on" : "off";
    root.dataset.font = settings.fontFace;
    A.setIconTheme(root, settings, path => chrome.runtime.getURL(path));
    root.style.setProperty("--reading-size", { xs: "19px", sm: "22px", md: "25px", lg: "30px" }[settings.fontSize] || "25px");
    root.dataset.motion = settings.motion;
    root.style.setProperty("--paint-image", 'url("' + chrome.runtime.getURL("assets/art/" + artwork) + '")');
    root.style.setProperty("--popup-width", (A.POPUP_WIDTHS[settings.popupSize] || A.POPUP_WIDTHS.standard) + "px");
    document.querySelectorAll("[data-watercolor-only]").forEach(row => { row.hidden = style !== "watercolor"; });
  }

  /* ----------------------- مساعدات الواجهة ----------------------- */
  function setSeg(id, value) {
    document.querySelectorAll(`#${id} button`).forEach((b) => {
      const selected = b.dataset.val === value;
      b.classList.toggle("active", selected);
      b.setAttribute("aria-pressed", String(selected));
    });
  }
  function bindSeg(id, onPick) {
    document.querySelectorAll(`#${id} button`).forEach((b) => {
      b.addEventListener("click", () => { onPick(b.dataset.val); });
    });
  }

  /* ----------------------- رسم الواجهة من الإعدادات ----------------------- */
  const PACE_PRESETS = {
    calm: { frequency: "first", quickEnabled: false, aiWaitEnabled: true, aiWaitRepeat: 0 },
    balanced: { frequency: "smart", cardIntervalMinutes: 30, quickEnabled: false, aiWaitEnabled: true, aiWaitRepeat: 10 },
    frequent: { frequency: "timer", cardIntervalMinutes: 15, quickEnabled: true, aiWaitEnabled: true, aiWaitRepeat: 10 }
  };
  const paceOf = current => Object.keys(PACE_PRESETS).find(name => Object.entries(PACE_PRESETS[name]).every(([key, value]) => current[key] === value)) || "";
  let focusExpiryTimer;
  function wholeNumber(value) {
    const input = A.localizeDigits(value, "en").trim();
    return /^\d+$/.test(input) ? Number(input) : null;
  }

  function rangeError(min, max) {
    return t("numberRange").replace("{min}", A.localizeDigits(min, settings.lang))
      .replace("{max}", A.localizeDigits(max, settings.lang));
  }

  function timingFeedback(fields, error, message = "") {
    for (const field of fields) {
      if (message) field.setAttribute("aria-invalid", "true");
      else field.removeAttribute("aria-invalid");
    }
    error.textContent = message;
    error.hidden = !message;
  }

  function bindTimingField(field, parse, errorMessage, commit) {
    const feedback = document.createElement("p");
    feedback.className = "timing-error";
    feedback.id = field.id + "Error";
    feedback.setAttribute("role", "status");
    feedback.hidden = true;
    field.closest(".row").after(feedback);
    const description = field.getAttribute("aria-describedby");
    field.setAttribute("aria-describedby", description ? description + " " + feedback.id : feedback.id);
    field.addEventListener("input", () => timingFeedback([field], feedback));
    const apply = () => {
      const value = parse(field.value);
      if (value === null) {
        timingFeedback([field], feedback, errorMessage());
        return;
      }
      timingFeedback([field], feedback);
      field.value = A.localizeDigits(value, settings.lang);
      commit(value);
    };
    field.addEventListener("change", apply);
    field.addEventListener("keydown", event => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      apply();
    });
  }

  function renderQuickInterval(force = false) {
    const form = document.getElementById("quickIntervalCustom");
    const value = settings.quickInterval;
    const key = settings.lang + "/" + value;
    if (!force && form.dataset.value === key) return;
    form.dataset.value = key;
    const minutes = document.getElementById("quickIntervalMinutes");
    const seconds = document.getElementById("quickIntervalSeconds");
    minutes.value = A.localizeDigits(Math.floor(value / 60), settings.lang);
    seconds.value = A.localizeDigits(String(value % 60).padStart(2, "0"), settings.lang);
    setSeg("quickIntervalPresets", String(value));
    timingFeedback([minutes, seconds], document.getElementById("quickIntervalError"));
  }

  function applyQuickInterval(seconds) {
    const changed = settings.quickInterval !== seconds;
    settings.quickInterval = seconds;
    renderQuickInterval(true);
    if (changed) void save("quickInterval");
  }

  function renderFocus() {
    clearTimeout(focusExpiryTimer);
    const remaining = settings.focusUntil - Date.now();
    const active = remaining > 0;
    if (active) focusExpiryTimer = setTimeout(renderFocus, Math.min(2147483647, remaining + 1));
    const statusEl = document.getElementById("focusStatus");
    statusEl.hidden = !active;
    const homeStatus = document.getElementById("homeFocusActive");
    homeStatus.hidden = !active;
    const libraryStatus = document.getElementById("libraryStatus");
    if (!active && libraryStatus.dataset.reason === "mute") {
      libraryStatus.hidden = true;
      delete libraryStatus.dataset.reason;
    }
    if (active) {
      const d = new Date(settings.focusUntil);
      const hh = String(d.getHours()).padStart(2, "0");
      const mm = String(d.getMinutes()).padStart(2, "0");
      const time = A.formatPrayerTime(hh + ":" + mm, settings.lang, settings.prayerClock);
      statusEl.textContent = settings.focusUntil === new Date().setHours(24,0,0,0) ? t("focusTomorrowActive") : t("focusActive") + " " + time;
      homeStatus.textContent = settings.focusUntil === new Date().setHours(24,0,0,0) ? t("focusTomorrow") : time;
      homeStatus.setAttribute("aria-label", statusEl.textContent);
    }
    document.querySelectorAll("#focusSeg button").forEach((b) => {
      // "إيقاف" نشط حين لا تركيز؛ وإلا لا نُبرز زرًّا معيّنًا
      const selected = (b.dataset.mins === "0" && !active) || (b.dataset.mins === "tomorrow" && active && settings.focusUntil === new Date().setHours(24,0,0,0));
      b.classList.toggle("active", selected);
      b.setAttribute("aria-pressed", String(selected));
    });
    renderCardAvailability();
    renderSettingSummaries();
  }

  function populatePrayerMethods() {
    const sel = document.getElementById("prayerMethod");
    if (sel.dataset.language === settings.lang) return;
    sel.dataset.language = settings.lang;
    const methods = settings.lang === "en" ? A.PRAYER_METHODS_EN : A.PRAYER_METHODS;
    sel.replaceChildren(...Object.entries(methods).map(([id, label]) => new Option(label, id)));
  }

  function prayerCountdown(minutes) {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    if (settings.lang === "en") {
      const duration = hours ? hours + "h " + rest + "m" : rest + " min";
      return duration + " left";
    }
    const duration = hours ? A.localizeDigits(hours + " س " + rest + " د", "ar")
      : new Intl.NumberFormat("ar-EG", { style: "unit", unit: "minute", unitDisplay: "long" }).format(rest);
    return "متبقّي " + duration;
  }

  function renderPrayer() {
    features?.render(settings);
    const on = !!settings.prayerEnabled;
    const hasLocation = settings.prayerLat != null && settings.prayerLng != null;
    setSeg("prayerClockSeg", settings.prayerClock);
    A.setPreferenceButton(document.getElementById("prayerEnabled"),on);
    document.getElementById("prayerMethodRow").hidden = !on;
    document.getElementById("prayerCardRow").hidden = !on;
    document.getElementById("prayerBadgeRow").hidden = !on;
    A.setPreferenceButton(document.getElementById("prayerBadge"),settings.prayerBadge === true);

    const methodPicker = document.getElementById("prayerMethod");
    if (methodPicker.dataset.lang !== settings.lang || !methodPicker.options.length) {
      populatePrayerMethods();
      methodPicker.dataset.lang = settings.lang;
    }
    methodPicker.value = String(settings.prayerMethod || 5);
    A.setPreferenceButton(document.getElementById("prayerCard"),settings.prayerCard !== false);

    const cityEl = document.getElementById("prayerCity");
    cityEl.textContent = locating ? t("prayerLocating") : locationDenied ? t("prayerDenied") : "";
    document.getElementById("prayerDetect").disabled = locating;

    const hero = document.getElementById("prayerHero");
    const view = document.getElementById("prayerTimesView");
    const empty = document.getElementById("prayerEmpty");
    const retry = document.getElementById("prayerRetry");
    retry.hidden = !on || !hasLocation || fetchingPrayer || !settings.enabled;
    const day = on && A.calculatePrayerDay(settings);
    const timings = day?.timings;
    document.getElementById("prayerEstimate").hidden = !day?.estimated;

    if (timings) {
      const names = ["Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"];
      const np = A.scheduledPrayer(settings);

      // البطاقة البارزة للصلاة القادمة
      if (np) {
        hero.hidden = false;
        document.getElementById("phName").textContent =
          settings.lang === "en" ? (A.PRAYER_EN[np.name] || np.name) : np.ar;
        const time = document.getElementById("phTime");
        time.dateTime = np.time;
        time.textContent = A.formatPrayerTime(np.time, settings.lang, settings.prayerClock);
        document.getElementById("phRemain").textContent = prayerCountdown(np.minutesUntil);
      } else {
        hero.hidden = true;
      }

      // قائمة الصلوات الخمس
      const glyphs = { Fajr: "prayerFajr", Sunrise: "prayerSunrise", Dhuhr: "prayerDhuhr", Asr: "prayerAsr", Maghrib: "prayerMaghrib", Isha: "prayerIsha" };
      view.replaceChildren(...names.map(p => {
        const row = document.createElement("div");
        row.className = "pt-row";
        row.setAttribute("role", "listitem");
        row.classList.toggle("pt-next", Boolean(np && !np.tomorrow && np.name === p));
        const icon = document.createElement("span");
        icon.className = "pt-icon";
        icon.innerHTML = A.icon(glyphs[p]);
        const label = document.createElement("span");
        label.textContent = settings.lang === "en" ? (A.PRAYER_EN[p] || p) : A.PRAYER_AR[p];
        const time = document.createElement("time");
        time.dir = "ltr";
        const canonicalTime = A.parseReminderTime(timings[p]);
        if (canonicalTime) time.dateTime = canonicalTime;
        time.textContent = A.formatPrayerTime(canonicalTime, settings.lang, settings.prayerClock);
        row.append(icon, label, time);
        return row;
      }));
      view.hidden = false;
      empty.hidden = true;
    } else {
      // حالة فارغة برسالة مناسبة للسياق
      hero.hidden = true;
      view.hidden = true;
      empty.hidden = false;
      const titleEl = document.getElementById("prayerEmptyTitle");
      const hintEl = document.getElementById("prayerEmptyHint");
      if (on && !hasLocation) {
        titleEl.textContent = t("prayerLocateTitle");
        hintEl.textContent = t("prayerLocateHint");
      } else if (on) {
        titleEl.textContent = t(fetchingPrayer ? "prayerLoading" : "prayerUnavailable");
        hintEl.textContent = fetchingPrayer ? "" : t(navigator.onLine === false ? "prayerOffline" : "prayerUnavailableHint");
      } else {
        titleEl.textContent = t("prayerEmptyTitle");
        hintEl.textContent = t("prayerEmptyHint");
      }
    }
  }


  function renderBeadSession() {
    const { beadPhrase, beadMode, lang } = settings;
    const value = A.beadCount(beadRecord, beadPhrase, beadMode);
    const label = document.getElementById("beadExactValue");
    label.textContent = A.formatBeadCount(value, lang).exact;
    const reset = document.getElementById("beadResetSession");
    const disabled = beadResetPending || !A.beadCount(beadRecord, beadPhrase, "session");
    reset.setAttribute("aria-disabled", String(disabled));
    const status = document.getElementById("beadResetStatus");
    const message = beadResetNotice ? t(beadResetNotice) : "";
    if (status.textContent !== message) status.textContent = message;
  }

  function renderBeadHistory() {
    renderBeadSession();
    const days = Object.entries(A.pruneBeads(beadRecord)?.days || {}).sort(([first], [second]) => second.localeCompare(first));
    document.getElementById("beadHistory").hidden = days.length === 0;
    const locale = settings.lang === "en" ? "en" : "ar-EG";
    const format = new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short" });
    document.getElementById("beadHistoryDays").replaceChildren(...days.map(([date, counts]) => {
      const day = document.createElement("div");
      day.className = "bead-history-day";
      const heading = document.createElement("time");
      heading.dateTime = date;
      heading.textContent = format.format(new Date(date + "T12:00:00"));
      day.append(heading);
      for (const [phrase, count] of Object.entries(counts)) {
        if (!Object.hasOwn(A.BEAD_PHRASES, phrase)) continue;
        const row = document.createElement("div");
        const name = document.createElement("span");
        name.lang = "ar";
        name.dir = "rtl";
        name.textContent = A.BEAD_PHRASES[phrase];
        const number = document.createElement("bdi");
        number.className = "bead-history-count";
        number.textContent = A.formatBeadCount(count, settings.lang).exact;
        row.append(name, number);
        day.append(row);
      }
      return day;
    }));
  }

  function renderSettingSummaries() {
    const locale = settings.lang === "en" ? "en" : "ar-EG-u-nu-arab";
    const unit = (count, name) => new Intl.NumberFormat(locale, {style:"unit",unit:name}).format(count);
    const minutes = Math.floor(settings.quickInterval / 60);
    const seconds = settings.quickInterval % 60;
    const interval = [minutes && unit(minutes,"minute"), seconds && unit(seconds,"second")].filter(Boolean).join(" ");
    const availability = !settings.enabled ? "settingOff" : settings.focusUntil > Date.now() ? "settingPaused" : "";
    const status = (enabled, detail) => !enabled ? t("settingOff") : availability ? t(availability) : detail || t("settingOn");
    const clock = settings.prayerClock === "24" ? "clock24" : "clock12";
    const place = settings.prayerPlace === "gps" ? t("prayerCurrent") :
      settings.prayerPlace === "coords" ? t("prayerManual") :
      settings.lang === "en" ? settings.prayerCityEn || settings.prayerCity : settings.prayerCity;
    const hasLocation = settings.prayerLat != null && settings.prayerLng != null;
    const styles = {watercolor:"styleWatercolor",classic:"styleClassic",telegram:"styleTelegram"};
    const frequencies = {smart:"smart",every:"everyPage",pages:"everyN",first:"firstVisit",timer:"onTimer"};
    const categories = Object.values(settings.categories).filter(Boolean).length;
    const system = settings.systemNotifications;
    const time = value => A.formatPrayerTime(value, settings.lang, settings.prayerClock);
    const adjusts = Object.values(A.offsets(settings)).some(Boolean);
    const rulesEnabled = Object.values(A.prayerRules(settings)).some(rule => rule.at || rule.early > 0);
    const values = {
      identity:t(styles[A.getVisualTheme(settings,false).style]),
      reading:t(settings.fontFace === "ruqaa" ? "fontRuqaa" : "fontNaskh"),
      sizeMotion:t(settings.popupSize),
      iconStyle:t(settings.iconStyle === "clean" ? "iconsClean" : "iconsPainted"),
      when:t(frequencies[settings.frequency] || "smart"),
      cardBehavior:settings.autoCollapseSeconds ? t("collapseSummary").replace("{time}",unit(settings.autoCollapseSeconds,"second")) : t("noCollapse"),
      cardLayout:t({sm:"small",md:"medium",lg:"large",xl:"xlarge"}[settings.cardSize]),
      categories:t("categoryCount").replace("{count}",A.localizeDigits(categories,settings.lang)),
      prayerSettingsTitle:status(settings.prayerEnabled,hasLocation ? place?.split(" · ")[0] || t("settingOn") : t("prayerPick")),
      prayerDisplay:t(clock),
      prayerSystem:status(rulesEnabled,adjusts ? t("prayerAdjusted") : ""),
      prayerCueTitle:status(settings.prayerCueEnabled,hasLocation ? unit(settings.prayerCueLead,"minute") : t("prayerPick")),
      aiWaitTitle:status(settings.aiWaitEnabled),
      quickTitle:status(settings.quickEnabled,interval),
      scheduledTitle:status(system),
      dailyNotice:status(system,time(settings.morningTime) + " · " + time(settings.eveningTime)),
      fasting:status(system && (settings.fastingReminders.mondayThursday || settings.fastingReminders.whiteDays)),
      weekly:status(system && settings.fridayKahf, time(settings.kahfTime)),
      occasionOnly:status(system && settings.occasionNotifications,time(settings.occasionTime)),
      calendarTitle:settings.hijriOffset ? A.localizeDigits((settings.hijriOffset > 0 ? "+" : "−") + Math.abs(settings.hijriOffset),settings.lang) :
        t(settings.egyptHijri ? "calendarMatch" : "auto"),
      beadTitle:status(settings.beadsEnabled)
    };
    for (const [key,value] of Object.entries(values)) A.setSettingSummary(key,value);
  }

  function renderCueControls() {
    for (const name of ["aiWaitEnabled","aiWaitReady","prayerCueEnabled"]) {
      document.getElementById(name).setAttribute("aria-pressed", String(settings[name]));
    }
    document.getElementById("aiWaitReady").hidden = !settings.aiWaitEnabled;
    document.getElementById("aiWaitOptions").hidden = !settings.aiWaitEnabled;
    document.getElementById("prayerCueOptions").hidden = !settings.prayerCueEnabled;
    document.getElementById("aiWaitMode").value = settings.aiWaitMode;
    for (const name of ["aiWaitDelay","aiWaitRepeat","prayerCueLead"]) {
      const field = document.getElementById(name);
      const value = A.localizeDigits(settings[name], settings.lang);
      if (field.dataset.savedValue !== value) {
        field.dataset.savedValue = value;
        field.value = value;
      }
    }
  }

  function renderControls() {
    document.getElementById("masterEnabled").checked = settings.enabled;
    document.getElementById("app").classList.toggle("disabled", !settings.enabled);

    renderFocus();
    renderPrayer();
    setSeg("styleSeg", A.getVisualTheme(settings, false).style);
    setSeg("paperSeg", A.paperVariant(settings.paper));
    setSeg("themeSeg", settings.theme);
    setSeg("langSeg", settings.lang);
    setSeg("fontSeg", settings.fontSize);
    setSeg("fontFaceSeg", settings.fontFace);
    setSeg("iconStyleSeg", settings.iconStyle);
    document.getElementById("iconStyleSeg").setAttribute("aria-label", t("iconStyle"));
    setSeg("cardSizeSeg", settings.cardSize);
    setSeg("popupSizeSeg", settings.popupSize);
    setSeg("motionSeg", settings.motion);
    setSeg("posSeg", settings.position);
    setSeg("freqSeg", settings.frequency); setSeg("paceSeg", paceOf(settings));

    A.setPreferenceButton(document.getElementById("comfortMode"),settings.comfort);
    A.setPreferenceButton(document.getElementById("orderedMode"),settings.ordered);


    document.getElementById("pagesRow").hidden = settings.frequency !== "pages";
    document.getElementById("cardIntervalRow").hidden = !["smart", "timer"].includes(settings.frequency);
    document.getElementById("pagesEvery").value = A.localizeDigits(settings.pagesEvery, settings.lang);
    document.getElementById("cardIntervalMinutes").value = A.localizeDigits(settings.cardIntervalMinutes, settings.lang);
    document.getElementById("reappearMinutes").value = A.localizeDigits(settings.reappearMinutes, settings.lang);
    document.getElementById("autoCollapseSeconds").value = A.localizeDigits(settings.autoCollapseSeconds, settings.lang);

    Object.keys(settings.categories).forEach((cat) => {
      const el = document.querySelector(`[data-cat="${cat}"]`);
      if (el) A.setPreferenceButton(el,settings.categories[cat]);
    });

    // شارة «تمّت اليوم» لأذكار الصباح/المساء
    renderCategoryCompletion();

    renderHomeToggles();
    renderQuickInterval();
    renderCueControls();
    document.getElementById("quickDuration").value = A.localizeDigits(settings.quickDuration, settings.lang);
    document.getElementById("quickPosition").value = settings.quickPosition;
    for (const field of ["beadPhrase", "beadMode", "beadPosition"]) document.getElementById(field).value = settings[field];
    renderBeadPlacement();
    renderBeadHistory();

    A.setPreferenceButton(document.getElementById("sysNotif"),settings.systemNotifications);
    A.setPreferenceButton(document.getElementById("occasionNotifications"),settings.occasionNotifications);
    A.setPreferenceButton(document.getElementById("egyptHijri"),settings.egyptHijri);
    document.getElementById("occasionTime").value = A.localizeDigits(settings.occasionTime, settings.lang);
    A.setPreferenceButton(document.getElementById("loadingDhikr"),settings.loadingDhikr);

    document.getElementById("scheduleHint").textContent = t(settings.systemNotifications ? "scheduleHint" : "scheduleOffHint");
    const offset = document.getElementById("hijriOffset");
    offset.value = String(settings.hijriOffset);
    Array.from(offset.options).forEach(option => {
      option.textContent = A.localizeDigits(option.value.replace("-", "−").replace(/^[12]$/, "+$&"), settings.lang);
    });
    calendar?.refresh();
    document.getElementById("morningTime").value = A.localizeDigits(settings.morningTime, settings.lang);
    document.getElementById("eveningTime").value = A.localizeDigits(settings.eveningTime, settings.lang);

    A.setPreferenceButton(document.getElementById("fastMonThu"),settings.fastingReminders.mondayThursday);
    A.setPreferenceButton(document.getElementById("fastWhite"),settings.fastingReminders.whiteDays);
    document.getElementById("fastTime").value = A.localizeDigits(settings.fastingReminders.reminderTime, settings.lang);

    A.setPreferenceButton(document.getElementById("fridayKahf"),settings.fridayKahf);
    document.getElementById("kahfTime").value = A.localizeDigits(settings.kahfTime, settings.lang);

    renderSiteControls();
    renderSettingSummaries();

    (function(sc){ sc.textContent = A.localizeDigits(saved.length, settings.lang); sc.hidden = saved.length === 0; })(document.getElementById("savedCount"));
    document.getElementById("versionBadge").textContent =
      t("version") + " " + A.localizeDigits(chrome.runtime.getManifest().version_name || chrome.runtime.getManifest().version, settings.lang);
  }

  function renderBeadPlacement() {
    document.getElementById("beadReset").hidden = beadPlacement?.corner !== settings.beadPosition;
  }

  const homeToggles = { quickEnabled: "homeQuickEnabled", beadsEnabled: "homeBeadsEnabled" };

  function renderHomeToggles() {
    for (const [key, home] of Object.entries(homeToggles)) {
      A.setPreferenceButton(document.getElementById(key),settings[key]);
      document.getElementById(home).checked = settings[key];
    }
  }

  function selectTab(name) {
    const current = document.querySelector('.tab[data-tab="' + name + '"]');
    if (!current || current.classList.contains("active")) return;
    const focusWasInPanel = document.getElementById("panelScroll").contains(document.activeElement);
    document.querySelectorAll(".tab").forEach(tab => {
      tab.classList.toggle("active", tab === current);
      if (tab === current) tab.setAttribute("aria-current", "page");
      else tab.removeAttribute("aria-current");
      document.getElementById(tab.getAttribute("aria-controls")).classList.toggle("active", tab === current);
    });
    document.getElementById("panelScroll").scrollTop = 0;
    renderBookmarkUndo();
    if (focusWasInPanel) current.focus({ preventScroll: true });
    if (name === "settings") void renderShortcut();
  }

  function selectSubview(group, name) {
    for (const button of document.querySelectorAll("[data-" + group + "-view]")) {
      const active = button.getAttribute("data-" + group + "-view") === name;
      button.setAttribute("aria-pressed", String(active));
      document.getElementById(button.getAttribute("aria-controls")).hidden = !active;
    }
    document.getElementById("panelScroll").scrollTop = 0;
  }

  function bindDefaultRestore() {
    const groups = {
      appearance: ["style", "theme", "paper", "comfort", "fontFace", "fontSize", "iconStyle",
        "motion", "popupSize", "cardSize", "position"],
      reminders: ["frequency", "pagesEvery", "cardIntervalMinutes", "reappearMinutes", "autoCollapseSeconds",
        "morningTime", "eveningTime", "systemNotifications", "fastingReminders", "occasionNotifications",
        "occasionTime", "fridayKahf", "kahfTime", "aiWaitEnabled", "aiWaitMode", "aiWaitDelay", "aiWaitRepeat",
        "aiWaitReady", "quickEnabled", "quickInterval", "quickDuration", "quickPosition"],
      prayer: ["prayerEnabled", "prayerBadge", "prayerClock", "prayerCard", "prayerMethod", "prayerCueEnabled", "prayerCueLead"],
      dhikr: ["categories", "activeCategory", "ordered", "loadingDhikr", "beadsEnabled", "beadPhrase", "beadMode"],
      general: ["lang", "hijriOffset", "egyptHijri"]
    };
    const dialog = document.getElementById("restoreAppearanceDialog");
    const title = document.getElementById("restoreAppearanceTitle");
    const description = document.getElementById("restoreAppearanceDescription");
    const form = document.getElementById("restoreAppearanceForm");
    const cancel = document.getElementById("cancelRestoreAppearance");
    const confirm = document.getElementById("confirmRestoreAppearance");
    const status = document.getElementById("restoreAppearanceStatus");
    const error = document.getElementById("restoreAppearanceError");
    let selected, opener;
    const matchesDefault = (value, target) => target && typeof target === "object"
      ? Object.entries(target).every(([key, expected]) => matchesDefault(value?.[key], expected)) : value === target;
    function defaults(group) {
      const patch = Object.fromEntries(groups[group].map(key => [key, A.DEFAULT_SETTINGS[key]]));
      if (group === "prayer") {
        patch.prayerOffsets = A.offsets({});
        patch.prayerRules = A.prayerRules({});
        patch.prayerSound = false;
      }
      return patch;
    }
    function current(key) {
      if (key === "prayerOffsets") return A.offsets(settings);
      if (key === "prayerRules") return A.prayerRules(settings);
      if (key === "prayerSound") return settings.prayerSound === true;
      return settings[key];
    }
    document.getElementById("restoreDefaultGroups").addEventListener("click", event => {
      const button = event.target.closest("[data-restore-group]");
      if (!button || dialog.open) return;
      status.textContent = "";
      const group = button.dataset.restoreGroup;
      if (Object.entries(defaults(group)).every(([key, value]) => matchesDefault(current(key), value))) {
        status.textContent = t("restoreAppearanceCurrent");
        return;
      }
      selected = group;
      opener = button;
      title.textContent = t("restoreQuestion") + t("restore_" + selected);
      description.textContent = t("restore_hint_" + selected);
      error.textContent = "";
      dialog.showModal();
    });
    cancel.addEventListener("click", () => dialog.close());
    dialog.addEventListener("cancel", event => {
      if (confirm.disabled) event.preventDefault();
    });
    dialog.addEventListener("close", () => opener?.focus({ preventScroll: true }));
    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (!selected || confirm.disabled) return;
      const patch = defaults(selected);
      confirm.disabled = cancel.disabled = true;
      error.textContent = "";
      let restored = false;
      try {
        restored = await save(patch);
      } finally {
        confirm.disabled = cancel.disabled = false;
        if (restored) {
          dialog.close();
          status.textContent = I18N[patch.lang || settings.lang].restoreAppearanceDone;
        } else {
          error.textContent = t("settingsSaveError");
          confirm.focus();
        }
      }
    });
  }

  /* ----------------------- ربط الأحداث ----------------------- */
  function bindEvents() {
    bindDefaultRestore();
    document.querySelectorAll(".tab").forEach(tab => tab.addEventListener("click", () => selectTab(tab.dataset.tab)));
    document.getElementById("bookmarkUndoButton").addEventListener("click", async event => {
      const pending = bookmarkUndo;
      if (!pending) return;
      const button = event.currentTarget;
      button.disabled = true;
      const restored = await saveBookmark(pending.id, true, pending);
      button.disabled = false;
      if (restored && bookmarkUndo === pending) clearBookmarkUndo();
    });
    for (const group of ["settings", "library"]) {
      const attribute = "data-" + group + "-view";
      for (const button of document.querySelectorAll("[" + attribute + "]")) {
        button.addEventListener("click", () => selectSubview(group, button.getAttribute(attribute)));
      }
    }
    for (const button of document.querySelectorAll("[data-setup-view]")) {
      button.addEventListener("click", () => {
        selectTab("settings");
        selectSubview("settings", button.dataset.setupView);
        const setup = document.getElementById(button.getAttribute("aria-controls"));
        setup.open = true;
        setup.querySelector("summary").focus();
      });
    }

    // التفعيل الرئيسي
    document.getElementById("masterEnabled").addEventListener("change", (e) => {
      settings.enabled = e.target.checked;
      document.getElementById("app").classList.toggle("disabled", !settings.enabled);
      void save("enabled");
    });

    matchMedia("(prefers-color-scheme: light)").addEventListener("change", applyTheme);
    bindSeg("styleSeg", value => { settings.style = value; applyTheme(); setSeg("styleSeg", value); void save("style"); });
    bindSeg("paperSeg", value => { settings.paper = value; applyTheme(); setSeg("paperSeg", value); void save("paper"); });
    A.bindPreferenceButton(document.getElementById("prayerBadge"),enabled => {
      settings.prayerBadge = enabled;
      void save("prayerBadge");
    });
    bindSeg("prayerClockSeg", value => {
      settings.prayerClock = value;
      renderPrayer();
      void save("prayerClock");
    });
    bindSeg("themeSeg", (v) => { settings.theme = v; applyTheme(); setSeg("themeSeg", v); void save("theme"); });

    A.bindPreferenceButton(document.getElementById("comfortMode"),enabled => {
      settings.comfort = enabled; applyTheme(); void save("comfort");
    });
    A.bindPreferenceButton(document.getElementById("orderedMode"),enabled => {
      settings.ordered = enabled; void save("ordered");
    });

    const focusField = document.getElementById("focusMinutes");
    const focusError = document.getElementById("focusMinutesError");
    const focusControls = [...document.querySelectorAll("#focusSetup :is(button,input)")];
    async function pauseReminders(minutes) {
      const focused = document.activeElement;
      timingFeedback([focusField], focusError);
      focusControls.forEach(control => { control.disabled = true; });
      try {
        const result = await chrome.runtime.sendMessage({ type: "AZKAR_SET_FOCUS", ...(minutes === "tomorrow" ? {untilTomorrow:true} : {minutes}) });
        if (!result?.ok) throw new Error("Mute not saved");
        focusOverride = result.until;
        settings.focusUntil = result.until;
        renderFocus();
      } catch {
        const status = document.getElementById("focusStatus");
        status.hidden = false;
        status.textContent = t("focusError");
      } finally {
        focusControls.forEach(control => { control.disabled = false; });
        if (focusControls.includes(focused) && document.activeElement === document.body) {
          focused.focus({ preventScroll: true });
        }
      }
    }
    document.querySelectorAll("#focusSeg button").forEach(button => {
      button.addEventListener("click", () => { void pauseReminders(button.dataset.mins === "tomorrow" ? "tomorrow" : Number(button.dataset.mins)); });
    });
    focusField.addEventListener("input", () => timingFeedback([focusField], focusError));
    document.getElementById("focusCustom").addEventListener("submit", event => {
      event.preventDefault();
      const minutes = wholeNumber(focusField.value);
      if (!minutes || !A.validFocusDuration(minutes)) {
        timingFeedback([focusField], focusError, rangeError(1, A.FOCUS_MAX_MINUTES));
        focusField.focus();
        return;
      }
      focusField.value = A.localizeDigits(minutes, settings.lang);
      void pauseReminders(minutes);
    });
    bindSeg("langSeg", (v) => {
      settings.lang = v; applyI18n(); localizeCategorySettings(); library.refresh();
      renderSaved(); renderControls(); void save("lang");
    });
    bindSeg("iconStyleSeg", value => {
      settings.iconStyle = value;
      A.setIconTheme(document.documentElement, settings, path => chrome.runtime.getURL(path));
      setSeg("iconStyleSeg", value);
      void save("iconStyle");
    });
    bindSeg("fontFaceSeg", (v) => { settings.fontFace = v; applyTheme(); setSeg("fontFaceSeg", v); void save("fontFace"); });
    bindSeg("fontSeg", (v) => { settings.fontSize = v; applyTheme(); setSeg("fontSeg", v); void save("fontSize"); });
    bindSeg("cardSizeSeg", value => {
      settings.cardSize = value;
      setSeg("cardSizeSeg", value);
      void save("cardSize");
    });
    bindSeg("popupSizeSeg", value => {
      settings.popupSize = value; applyTheme(); setSeg("popupSizeSeg", value); void save("popupSize");
    });
    bindSeg("motionSeg", value => {
      settings.motion = value; applyTheme(); setSeg("motionSeg", value); void save("motion");
    });
    bindSeg("posSeg", (v) => { settings.position = v; setSeg("posSeg", v); void save("position"); });
    bindSeg("paceSeg", (v) => {
      const patch = PACE_PRESETS[v];
      if (!patch) return;
      Object.assign(settings, patch);
      void save(patch).then(() => { renderControls(); renderHomeToggles(); });
    });
    bindSeg("freqSeg", (v) => {
      settings.frequency = v;
      setSeg("freqSeg", v); setSeg("paceSeg", paceOf(settings));
      document.getElementById("pagesRow").hidden = v !== "pages";
      document.getElementById("cardIntervalRow").hidden = !["smart", "timer"].includes(v);
      void save("frequency");
    });

    for (const [key, home] of Object.entries(homeToggles)) {
      const update = enabled => {
        settings[key] = enabled;
        renderHomeToggles();
        renderSettingSummaries();
        void save(key);
      };
      A.bindPreferenceButton(document.getElementById(key),update);
      document.getElementById(home).addEventListener("change",event => update(event.target.checked));
    }
    for (const name of ["aiWaitEnabled","aiWaitReady","prayerCueEnabled"]) {
      A.bindPreferenceButton(document.getElementById(name), enabled => {
        settings[name] = enabled;
        renderCueControls();
        renderSettingSummaries();
        void save(name);
      });
    }
    document.getElementById("aiWaitMode").addEventListener("change", ({target}) => {
      settings.aiWaitMode = target.value;
      void save("aiWaitMode");
    });
    for (const [name,min,max] of [["aiWaitDelay",0,300],["aiWaitRepeat",0,900],["prayerCueLead",1,60]]) {
      bindTimingField(document.getElementById(name), text => {
        const value = wholeNumber(text);
        return Number.isInteger(value) && value >= min && value <= max ? value : null;
      }, () => rangeError(min,max), value => {
        settings[name] = value;
        void save(name);
      });
    }
    document.getElementById("quickPosition").addEventListener("change", event => {
      settings.quickPosition = event.target.value;
      void save("quickPosition");
    });
    bindSeg("quickIntervalPresets", value => applyQuickInterval(Number(value)));
    const quickMinutes = document.getElementById("quickIntervalMinutes");
    const quickSeconds = document.getElementById("quickIntervalSeconds");
    const quickFields = [quickMinutes, quickSeconds];
    const quickError = document.getElementById("quickIntervalError");
    quickFields.forEach(field => field.addEventListener("input", () => timingFeedback(quickFields, quickError)));
    document.getElementById("quickIntervalCustom").addEventListener("submit", event => {
      event.preventDefault();
      const minutes = wholeNumber(quickMinutes.value || "0");
      const seconds = wholeNumber(quickSeconds.value || "0");
      const interval = minutes * 60 + seconds;
      if (minutes === null || seconds === null || seconds > 59 || interval < A.QUICK_INTERVAL_MIN || interval > A.QUICK_INTERVAL_MAX) {
        timingFeedback(quickFields, quickError, t("quickIntervalError"));
        (seconds === null || seconds > 59 ? quickSeconds : quickMinutes).focus();
        return;
      }
      applyQuickInterval(interval);
    });
    for (const field of ["beadPhrase", "beadMode", "beadPosition"]) {
      document.getElementById(field).addEventListener("change", event => {
        settings[field] = event.target.value;
        if (field === "beadPhrase" || field === "beadMode") {
          beadResetNotice = undefined;
          renderBeadSession();
        }
        if (field === "beadPosition") {
          beadPlacement = null;
          renderBeadPlacement();
          void chrome.storage.local.set({ [A.BEAD_PLACEMENT_KEY]: null }).catch(() => {});
        }
        void save(field);
      });
    }
    document.getElementById("beadResetSession").addEventListener("click", async () => {
      const phrase = settings.beadPhrase;
      const date = A.dateKey();
      if (beadResetPending || !A.beadCount(beadRecord, phrase, "session", date)) return;
      beadResetPending = true;
      beadResetNotice = undefined;
      renderBeadSession();
      const result = await chrome.runtime.sendMessage({ type: "AZKAR_RESET_BEAD_SESSION", phrase, date }).catch(() => null);
      beadResetPending = false;
      if (settings.beadPhrase === phrase) {
        beadResetNotice = !result?.ok ? "beadResetError"
          : result.persisted === false ? "beadResetTemporary" : "beadResetDone";
      }
      renderBeadSession();
    });
    document.getElementById("beadReset").addEventListener("click", async () => {
      try { await chrome.storage.local.set({ [A.BEAD_PLACEMENT_KEY]: null }); }
      catch { showNotice("settingsSaveError"); return; }
      document.getElementById("beadPosition").focus();
    });

    document.querySelectorAll(".num[data-min][data-max]").forEach(field => {
      const min = Number(field.dataset.min);
      const max = Number(field.dataset.max);
      bindTimingField(field, raw => {
        const value = wholeNumber(raw);
        return value !== null && value >= min && value <= max ? value : null;
      }, () => rangeError(min, max), value => {
        if (settings[field.id] === value) return;
        settings[field.id] = value;
        void save(field.id);
      });
    });

    document.querySelectorAll("[data-cat]").forEach(button => {
      A.bindPreferenceButton(button,enabled => {
        settings.categories[button.dataset.cat] = enabled;
        void save({categories:{[button.dataset.cat]:enabled}});
      });
    });

    // تبديل «تمّت اليوم» لأذكار الصباح/المساء (لا يُغيّر تفعيل الفئة)
    document.querySelectorAll(".done-badge").forEach((b) => {
      b.addEventListener("click", (e) => {
        e.preventDefault(); e.stopPropagation();
        const cat = b.dataset.done;
        if (!settings.completed) settings.completed = {};
        settings.completed[cat] = settings.completed[cat] === localDateStr() ? null : localDateStr();
        renderCategoryCompletion();
        void save({ completed: { [cat]: settings.completed[cat] } });
      });
    });

    A.bindPreferenceButton(document.getElementById("sysNotif"),enabled => {
      settings.systemNotifications = enabled;
      document.getElementById("scheduleHint").textContent = t(enabled ? "scheduleHint" : "scheduleOffHint");
      renderSettingSummaries();
      void save("systemNotifications");
    });

    const changeCalendar = (key,value) => {
      settings[key] = value;
      calendar.refresh();
      void save(key).then(saved => { if (saved) refreshEgyptianDate(); });
    };
    document.getElementById("hijriOffset").addEventListener("change",({target}) => changeCalendar("hijriOffset",Number(target.value)));
    A.bindPreferenceButton(document.getElementById("egyptHijri"),value => changeCalendar("egyptHijri",value));

    for (const key of ["loadingDhikr","occasionNotifications","fridayKahf"]) {
      A.bindPreferenceButton(document.getElementById(key),enabled => {
        settings[key] = enabled;
        void save(key);
      });
    }
    for (const [id,key] of [["fastMonThu","mondayThursday"],["fastWhite","whiteDays"]]) {
      A.bindPreferenceButton(document.getElementById(id),enabled => {
        settings.fastingReminders[key] = enabled;
        void save({fastingReminders:{[key]:enabled}});
      });
    }

    document.querySelectorAll("[data-reminder-time]").forEach(field => {
      bindTimingField(field, A.parseReminderTime, () => t("timeFormat"), time => {
        const fasting = field.id === "fastTime";
        const options = fasting ? settings.fastingReminders : settings;
        const key = fasting ? "reminderTime" : field.id;
        if (options[key] === time) return;
        options[key] = time;
        void save(fasting ? { fastingReminders: { [key]: time } } : key);
      });
    });

    const siteMode = document.getElementById("siteMode");
    siteMode.addEventListener("change", () => { void setSiteMode(siteMode.value); });
    document.getElementById("excludeSite").addEventListener("click", () => {
      const excluded = A.resolveSiteMode(currentHost, siteRules, settings.excludedSites) === "muted";
      void setSiteMode(excluded ? "normal" : "muted");
    });

    /* ----------------------- مواقيت الصلاة ----------------------- */
    function detectLocation() {
      if (locating || !settings.prayerEnabled) return;
      const before = [settings.prayerLat,settings.prayerLng,settings.prayerZone].join("|");
      locationDenied = !navigator.geolocation;
      if (locationDenied) { renderPrayer(); return; }
      locating = true;
      renderPrayer();
      navigator.geolocation.getCurrentPosition(
        async ({ coords }) => {
          locating = false;
          if (!settings.prayerEnabled) { renderPrayer(); return; }
          const prayerLat = +coords.latitude.toFixed(4);
          const prayerLng = +coords.longitude.toFixed(4);
          if (before !== [settings.prayerLat,settings.prayerLng,settings.prayerZone].join("|")) { renderPrayer(); return; }
          locationDenied = false;
          const patch = { prayerLat,prayerLng,prayerZone:A.zoneOf({}),prayerPlace:"gps",prayerCity:"",prayerCityEn:"" };
          Object.assign(settings, patch);
          if (await save(patch)) void maybeRefreshPrayer();
          renderPrayer();
        },
        () => { locating = false; locationDenied = true; renderPrayer(); },
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 }
      );
    }

    A.bindPreferenceButton(document.getElementById("prayerEnabled"),async enabled => {
      settings.prayerEnabled = enabled;
      renderPrayer();
      if (!await save("prayerEnabled") || !settings.prayerEnabled) return;
      if (settings.prayerLat != null && settings.prayerLng != null) void maybeRefreshPrayer();
    });
    document.getElementById("prayerDetect").addEventListener("click", detectLocation);
    document.getElementById("prayerRetry").addEventListener("click", () => { void maybeRefreshPrayer(true); });
    window.addEventListener("online", () => { renderPrayer(); void maybeRefreshPrayer(); });
    window.addEventListener("offline", renderPrayer);
    document.getElementById("prayerMethod").addEventListener("change", async (e) => {
      settings.prayerMethod = parseInt(e.target.value, 10) || 5;
      renderPrayer();
      if (await save("prayerMethod")) void maybeRefreshPrayer();
    });
    A.bindPreferenceButton(document.getElementById("prayerCard"),enabled => {
      settings.prayerCard = enabled; void save("prayerCard");
    });

    const about = document.getElementById("aboutSetup");
    const settingsScroll = document.getElementById("panelScroll");
    about.addEventListener("toggle", () => {
      if (!about.open || !about.getClientRects().length) return;
      const section = about.getBoundingClientRect();
      const viewport = settingsScroll.getBoundingClientRect();
      if (section.bottom > viewport.bottom) settingsScroll.scrollTop += section.top - viewport.top - 6;
    });
  }

  /* ----------------------- قائمة المحفوظات ----------------------- */
  function renderSaved() {
    const list = document.getElementById("savedList");
    const search = document.getElementById("savedSearch");
    search.placeholder = t("savedSearch");
    search.setAttribute("aria-label", t("savedSearch"));
    const query = A.normalizeSearch(search.value.trim());
    const result = saved.map(item => A.findById(item.id) || item)
      .filter(item => A.normalizeSearch((item.title || "") + " " + item.text).includes(query));
    document.getElementById("savedFilter").hidden = !saved.length;
    document.getElementById("savedEmpty").hidden = Boolean(saved.length);
    document.getElementById("savedNoResults").hidden = !saved.length || Boolean(result.length);
    const pages = Math.max(1, Math.ceil(result.length / savedPageSize));
    savedPage = Math.min(savedPage, pages - 1);
    document.getElementById("savedPagination").hidden = pages <= 1;
    document.getElementById("savedPrevious").disabled = savedPage <= 0;
    document.getElementById("savedNext").disabled = savedPage >= pages - 1;
    document.getElementById("savedPage").textContent = A.localizeDigits((savedPage + 1) + " / " + pages, settings.lang);

    const offset = savedPage * savedPageSize;
    list.replaceChildren(...result.slice(offset, offset + savedPageSize).map(item => {
      const category = item.category;
      const row = document.createElement("article");
      row.className = "catalog-item saved-item";
      const open = document.createElement("button");
      open.type = "button";
      open.className = "catalog-open";
      const icon = document.createElement("span");
      icon.className = "catalog-dot";
      icon.innerHTML = A.icon(category);
      const content = document.createElement("span");
      content.className = "catalog-name";
      const snippet = document.createElement("strong");
      snippet.dir = "auto";
      snippet.textContent = item.text.replace(/\s+/gu, " ");
      const meta = document.createElement("small");
      meta.textContent = item.sourceKind === "personal" ? t("personalTab") : A.CATEGORIES[category]?.[settings.lang] || "";
      content.append(snippet, meta);
      open.append(icon, content);
      open.addEventListener("click", () => openSavedReader(item));
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "catalog-bookmark saved-del";
      remove.title = t("removeSaved");
      remove.setAttribute("aria-label", remove.title);
      remove.innerHTML = A.icon("close");
      remove.addEventListener("click", async () => {
        remove.disabled = true;
        if (await saveBookmark(item.id, false)) {
          const next = list.querySelector(".catalog-open");
          (next || document.querySelector('[data-library-view="saved"]')).focus();
        } else { remove.disabled = false; remove.focus(); }
      });
      row.append(open, remove);
      return row;
    }));
  }

  let savedPreviewItem;
  function openSavedReader(item, personalPreview = false) {
    const byId = id => document.getElementById(id);
    const dialog = byId("savedReaderDialog");
    if (dialog.open) return;
    savedPreviewItem = item;
    byId("savedReaderTitle").textContent = A.CATEGORIES[item.category]?.[settings.lang]
      || t(personalPreview ? "personalPreview" : "savedReaderTitle");
    A.renderReadingText(byId("savedReaderText"), item, settings.lang);
    const details = byId("savedReaderDetails");
    const fields = { savedReaderEntryTitle:item.title, savedReaderSource:item.reference, savedReaderNote:item.meaning };
    for (const [id, text] of Object.entries(fields)) {
      byId(id).textContent = A.formatReference(text || "", settings.lang);
      byId(id).hidden = !text;
    }
    const lines = A.readingDetailLines(A.readingNotes(item, settings.lang), t, settings.lang);
    const traits = byId("savedReaderTraits");
    traits.replaceChildren(...(lines.length ? [A.readingDetailList(lines)] : []));
    traits.hidden = !lines.length;
    details.open = false;
    details.hidden = !lines.length && !Object.values(fields).some(Boolean);
    dialog.showModal();
    byId("savedReaderClose").focus();
    byId("savedReaderBody").scrollTop = 0;
  }

  function renderSiteControls() {
    document.getElementById("siteControls").hidden = !currentHost;
    const name = document.getElementById("siteName");
    name.textContent = currentHost;
    name.title = currentHost;
    const mode = A.resolveSiteMode(currentHost, siteRules, settings.excludedSites);
    const picker = document.getElementById("siteMode");
    picker.value = mode;
    picker.disabled = siteBusy;
    const action = document.getElementById("excludeSite");
    action.textContent = t(mode === "muted" ? "restoreSite" : "excludeSite");
    action.disabled = siteBusy;

    renderCardAvailability();
  }

  function renderCardAvailability() {
    const mode = A.resolveSiteMode(currentHost, siteRules, settings.excludedSites);
    const reason = settings.focusUntil > Date.now() ? "mute" : !settings.enabled ? "disabled"
      : !A.hasCardEntries(settings) ? "noCategories"
      : !currentHost || currentHost === "chromewebstore.google.com" ? "unavailable"
      : mode === "muted" ? "excluded" : mode === "quick" ? "quickOnly" : "";
    const labels = {
      mute: "cardStatusPaused", disabled: "cardStatusDisabled", noCategories: "cardStatusCategories",
      unavailable: "cardStatusUnavailable", excluded: "cardStatusExcluded", quickOnly: "cardStatusQuick"
    };
    const badge = document.getElementById("cardAvailability");
    badge.hidden = !reason;
    badge.textContent = reason ? t(labels[reason]) : "";
    const status = document.getElementById("libraryStatus");
    if (Object.hasOwn(labels, status.dataset.reason) && status.dataset.reason !== reason) {
      status.hidden = true;
      status.textContent = "";
      delete status.dataset.reason;
    }
  }

  async function setSiteMode(mode) {
    if (siteBusy || !currentHost) return;
    const host = currentHost;
    const focused = document.activeElement;
    siteBusy = true;
    renderSiteControls();
    const result = await chrome.runtime.sendMessage({ type: "AZKAR_SET_SITE_MODE", host, mode }).catch(() => null);
    siteBusy = false;
    renderSiteControls();
    if (focused?.isConnected && document.activeElement === document.body) focused.focus({ preventScroll: true });
    showNotice(result?.ok ? undefined : "settingsSaveError");
  }

  async function getCurrentHost() {
    try {
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      return A.siteHost(tabs?.[0]?.url);
    } catch { return ""; }
  }

  function renderMushafProgress() {
    const marker = document.getElementById("mushafLastPage");
    const ayah = A.mushaf.readingBookmark(mushafRecords);
    marker.hidden = ayah === null || !mushafPages;
    marker.textContent = marker.hidden ? "" : t("savedMushafPage")
      .replace("{page}", A.localizeDigits(A.mushaf.indexFor(mushafPages, ayah) + 1, settings.lang));
  }

  function updateMushafProgress(records) {
    Object.assign(mushafRecords, records);
    renderMushafProgress();
    if (A.mushaf.readingBookmark(mushafRecords) === null || mushafPages || mushafIndexRequest) return;
    mushafIndexRequest = fetch(chrome.runtime.getURL("mushaf/data/index.json"))
      .then(response => response.ok ? response.json() : null)
      .then(index => {
        if (index?.pages?.length === A.mushaf.PAGES) mushafPages = index.pages;
        renderMushafProgress();
      })
      .catch(() => {})
      .finally(() => { mushafIndexRequest = undefined; });
  }

  /* ----------------------- مواقيت اليوم عند الفتح ----------------------- */
  function localDateStr(d) {
    d = d || new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function isDoneToday(cat) {
    return !!(settings.completed && settings.completed[cat] === localDateStr());
  }

  // عند فتح الإعدادات: إن كانت المواقيت مفعّلة ولا توجد توقيتات لليوم، اجلبها فورًا
  // حتى يرى المستخدم أوقات صلوات يومه مباشرةً دون انتظار البطاقة.
  async function maybeRefreshPrayer(force = false) {
    if (fetchingPrayer || !settings.enabled || !settings.prayerEnabled || settings.prayerLat == null ||
        settings.prayerLng == null || (!force && A.prayerTimingsForDate(settings))) return;
    fetchingPrayer = true;
    renderPrayer();
    await chrome.runtime.sendMessage({ type: "AZKAR_FETCH_PRAYERS" }).catch(() => null);
    fetchingPrayer = false;
    renderPrayer();
  }

  // تحديث العدّاد التنازلي للصلاة القادمة ما دامت نافذة الإعدادات مفتوحة
  function refreshEgyptianDate() {
    if (settings.egyptHijri && !settings.hijriOffset) {
      void chrome.runtime.sendMessage({ type: "AZKAR_REFRESH_HIJRI" }).catch(() => {});
    }
  }

  function startPrayerCountdown() {
    const clock = () => [Intl.DateTimeFormat().resolvedOptions().timeZone, new Date().getTimezoneOffset()].join("|");
    let zone = clock();
    let day = A.dateKey();
    const update = () => {
      const currentDay = A.dateKey();
      const currentZone = clock();
      if (currentZone !== zone) {
        zone = currentZone;
        void chrome.runtime.sendMessage({ type: "AZKAR_RESCHEDULE" }).catch(() => {});
        if (settings.prayerEnabled) void maybeRefreshPrayer(true);
        refreshEgyptianDate();
      }
      if (currentDay !== day) {
        day = currentDay;
        refreshEgyptianDate();
      }
      if (settings.prayerEnabled) renderPrayer();
      library.renderSessions();
      calendar.refresh();
    };
    setInterval(update, 15000);
    window.addEventListener("focus", update);
    window.addEventListener("online", refreshEgyptianDate);
  }

  /* ----------------------- الإقلاع ----------------------- */
  let library;
  let calendar;
  let personal;
  let personalRecords = [];
  let savedRecords = [];
  let hijriConfirmation;
  function localizeCategorySettings() {
    document.querySelectorAll("#categorySettings [data-category-name]").forEach(element => {
      const category = A.CATEGORIES[element.dataset.categoryName];
      element.textContent = settings.lang === "en" ? category.en : category.ar;
    });
  }

  function renderCategoryCompletion() {
    document.querySelectorAll(".done-badge").forEach(button => {
      const done = isDoneToday(button.dataset.done);
      button.classList.toggle("is-done", done);
      button.setAttribute("aria-pressed", String(done));
      const text = t(done ? "doneToday" : "markDone");
      const category = A.CATEGORIES[button.dataset.done];
      button.textContent = text;
      button.setAttribute("aria-label",text + " · " + category[settings.lang]);
    });
  }

  function createCategorySettings() {
    const daily = ["morning", "evening"];
    const markup = (id, isDaily) => {
      const done = isDaily ? '<button type="button" class="done-badge" data-done="' + id + '"></button>' : "";
      return '<div class="category-setting"><button type="button" class="setting-toggle" aria-pressed="false" data-cat="' + id
        + '"><span class="category-name">' + A.icon(id) + '<span data-category-name="' + id + '"></span></span></button>' + done + '</div>';
    };
    const rest = Object.keys(A.CATEGORIES).filter(id => !daily.includes(id));
    document.getElementById("categorySettings").innerHTML =
      '<div class="category-grid category-daily">' + daily.map(id => markup(id, true)).join("") +
      '</div><div class="category-grid">' + rest.map(id => markup(id, false)).join("") + '</div>';
  }

  async function renderShortcut() {
    const [commands,platform] = await Promise.all([
      chrome.commands?.getAll().catch(() => null),
      chrome.runtime.getPlatformInfo?.().catch(() => null)
    ]);
    const command = commands?.find(value => value.name === "_execute_action");
    const keys = chrome.runtime.getManifest().commands?._execute_action?.suggested_key;
    const mac = platform?.os === "mac" ||
      !platform?.os && /mac/i.test(navigator.userAgentData?.platform || navigator.platform);
    const system = mac ? "mac" : platform?.os === "win" ? "windows" : platform?.os;
    const format = (value, onMac, compact = false) => {
      const names = {MacCtrl:"Ctrl",Control:"Ctrl",Option:"Alt"};
      const symbols = {Ctrl:"⌃",Shift:"⇧",Command:"⌘",Cmd:"⌘",Alt:"⌥"};
      return value.split("+").map(key => {
        const name = names[key.trim()] || key.trim();
        return onMac && compact ? symbols[name] || name : name;
      }).join(onMac && compact ? "" : compact ? "+" : " + ");
    };
    const active = command?.shortcut ?? (commands ? "" : keys?.[system] || keys?.default || "");
    document.getElementById("shortcutKey").textContent = active ? format(active,mac) : t("noShortcut");
    document.getElementById("shortcutWindows").textContent = format(keys?.windows || keys?.default || "",false);
    document.getElementById("shortcutMac").textContent = format(keys?.mac || keys?.default || "",true);
    A.setSettingSummary("shortcut",active ? format(active,mac,true) : t("noShortcut"),
      active ? format(active,mac) : "", active ? "ltr" : "");
  }

  async function setupSurface() {
    window.addEventListener("focus",renderShortcut);
    document.getElementById("editShortcut").addEventListener("click", async () => {
      try { await chrome.tabs.create({ url: "chrome://extensions/shortcuts" }); }
      catch { showNotice("shortcutOpenError"); }
    });
    let currentWindow;
    const side = document.getElementById("openSidePanel");
    void chrome.windows?.getCurrent().then(value => { currentWindow = value; }).catch(() => {});
    side.addEventListener("click", async () => {
      try {
        if (currentWindow?.id && chrome.sidePanel?.open) {
          try {
            await chrome.sidePanel.open({ windowId: currentWindow.id });
            if (location.protocol === "chrome-extension:") window.close();
            return;
          } catch { /* Try the standalone reader window if the side panel is unavailable. */ }
        }
        await chrome.windows.create({ url: chrome.runtime.getURL("popup/index.html?surface=reader"), type: "popup", width: 640, height: 650 });
      } catch { showNotice("sidePanelOpenError"); }
    });
  }

  async function openMushaf(event, guide = false) {
    const button = event.currentTarget;
    if (button.getAttribute("aria-busy") === "true") return;
    const status = document.getElementById("mushafOpenStatus");
    status.hidden = true;
    button.setAttribute("aria-busy", "true");
    const mushafUrl = chrome.runtime.getURL("mushaf/index.html");
    const url = mushafUrl + (guide ? "?guide=reading" : "");
    try {
      const readers = await chrome.runtime.getContexts?.({ contextTypes: ["TAB"] }).catch(() => []);
      const existing = readers?.find(item => item.documentUrl?.split("?")[0] === mushafUrl);
      if (existing) {
        await chrome.tabs.update(existing.tabId, { active: true });
        await chrome.windows.update(existing.windowId, { focused: true });
        if (guide) {
          await chrome.runtime.sendMessage({ target:"mueen-mushaf-guide", tabId:existing.tabId }).catch(() => {});
        }
      } else {
        const current = await chrome.windows.getCurrent();
        const width = Math.min(960, Math.max(360, Math.floor((current.width || 1080) * .92)));
        const height = Math.min(920, Math.max(420, Math.floor((current.height || 920) * .94)));
        const position = [current.left, current.top, current.width, current.height].every(Number.isFinite) ? {
          left: current.left + Math.max(0, Math.round((current.width - width) / 2)),
          top: current.top + Math.max(0, Math.round((current.height - height) / 2))
        } : {};
        await chrome.windows.create({ url, type: "popup", focused: true, width, height, ...position });
      }
    } catch {
      try { await chrome.tabs.create({ url }); }
      catch {
        status.textContent = t("mushafOpenError");
        status.hidden = false;
      }
    } finally {
      button.removeAttribute("aria-busy");
    }
  }

  function mountGuidedTour() {
    const scroll = document.getElementById("panelScroll");
    const currentTab = () => document.querySelector(".tab[aria-current=page]")?.dataset.tab;
    const currentView = group => document.querySelector(`[data-${group}-view][aria-pressed=true]`)?.getAttribute("data-" + group + "-view");
    const switchView = (group, name) => {
      if (name && currentView(group) !== name) selectSubview(group, name);
    };
    let sourceDialog;
    const releaseSample = () => library.endGuideSample();
    const socialLink = "https://chromewebstore.google.com/detail/libagpbppfgncllgoakcnfcoalfohijm";

    async function launchOutside(id) {
      const tab = currentTab();
      if (tab !== "home" && id !== "prayer-settings") selectTab("home");
      if (id === "prayer-settings") {
        document.getElementById("homePrayerSetup").click();
      } else if (id === "mushaf") {
        return openMushaf({currentTarget:document.getElementById("openMushaf")}, true);
      } else if (id === "floating") {
        const status = document.getElementById("libraryStatus");
        const result = await chrome.runtime.sendMessage({type:"AZKAR_PREVIEW_TAB",guide:true}).catch(() => null);
        if (result?.shown) {
          status.hidden = true;
          if (location.protocol === "chrome-extension:" && !document.documentElement.dataset.surface) window.close();
          return;
        }
        status.textContent = t(result?.muted ? "focusMuted" : ({
          quickOnly:"cardQuickOnly", disabled:"cardDisabled", excluded:"cardExcluded", noCategories:"cardNoCategories", busy:"cardBusy"
        }[result?.reason] || "browserUnavailable"));
        status.hidden = false;
        document.getElementById("showCard").scrollIntoView({block:"nearest"});
      }
    }

    mountMueenGuide({
      surface: "popup", chapters: [{"id":"intro","icon":"info","ar":"تعرّف على مُعين","en":"Meet Mueen","route":{"tab":"home"},"steps":[{"id":"welcome","anchors":[".hd-brand"],"ar":["مُعينٌ على ما يُعينك","مُعين رفيقك للذكر وقراءة القرآن ومعرفة أوقات الصلاة أثناء التصفّح. هذا العمل صدقة جارية لجميع موتى المسلمين. شارك مُعين لتعين غيرك على الذكر."],"en":["Help to remember","Mueen brings dhikr, Quran reading, and prayer times to your browsing. It is offered as ongoing charity for deceased Muslims. Share Mueen to help others remember Allah."],"action":{"kind":"share","ar":"شارك مُعين","en":"Share Mueen"}},{"id":"toolbar","anchors":["#reminderCenterButton + #openSidePanel + .master-toggle"],"ar":["أدوات الشريط العلوي","يوقف مفتاح التشغيل تذكيرات مُعين وبطاقاته أو يعيدها. يفتح الجرس مركز التذكيرات، وتبقي اللوحة الجانبية مُعين مفتوحًا أثناء التصفّح."],"en":["Top toolbar","Use the switch to pause or enable Mueen’s reminders and cards. The bell opens reminders. The side panel keeps Mueen open while you browse."]},{"id":"guide","anchors":["#guidedTourButton"],"ar":["دليل مُعين","افتح هذا الرمز لاختيار فصل أو متابعة آخر خطوة. إذا رأيت الرمز داخل نافذة، فإنه يفتح دليلها مباشرة."],"en":["The Mueen guide","Select this icon to choose a chapter or pick up where you left off. The same icon in a window opens the guide for that window."]}]},{"id":"home","icon":"home","ar":"الرئيسية","en":"Home","route":{"tab":"home"},"steps":[{"id":"top","anchors":["#reminderCenterButton + #openSidePanel + #guidedTourButton + .master-toggle + #openCalendar"],"ar":["الشريط العلوي والتاريخ","من الأعلى يمكنك تشغيل مُعين وفتح التذكيرات واللوحة الجانبية والدليل. يعرض شريط التاريخ اليوم بالهجري والميلادي، ويُفتح التقويم عند الضغط عليه."],"en":["Toolbar and date","The toolbar contains the main switch, reminders, side panel, and guide. The date strip shows today in both calendars. Select it to open Calendar."]},{"id":"prayer","anchors":[".home-prayers"],"ar":["مواقيت الصلاة","تعرض البطاقة الصلاة القادمة ووقتها والوقت المتبقي، وتعرض أسفلها الفجر والشروق وبقية صلوات اليوم. من «ضبط» يمكنك اختيار المدينة وطريقة الحساب وتوقيت التنبيه."],"en":["Prayer times","See the next prayer, its time and countdown, then Fajr, sunrise, and the rest of today’s times below. Adjust your city, calculation method, or reminder timing."],"action":{"kind":"prayer-settings","ar":"افتح إعدادات الصلاة","en":"Open prayer settings"}},{"id":"beads","anchors":[".home-control:has(#homeBeadsEnabled)"],"ar":["المسبحة","يشغّل المفتاح عدّاد التسبيح أثناء التصفّح. من «ضبط» اختر الذكر، والعدد الذي تريد عرضه، وزاوية ظهور المسبحة."],"en":["Tasbeeh","The switch shows a tasbeeh counter while you browse. Use Adjust to pick the phrase, the count to display, and a corner."]},{"id":"quick","anchors":[".home-control:has(#homeQuickEnabled)"],"ar":["الذكر السريع","فعّل المفتاح ليظهر ذكر قصير أثناء التصفّح. من «ضبط» اختر الفاصل الزمني ومدة الظهور والزاوية."],"en":["Quick dhikr","Turn on short dhikr while browsing. Use Adjust to set the interval, how long it stays visible, and its corner."]},{"id":"card","anchors":[".home-control:has(#showCard)"],"ar":["بطاقة الأذكار","افتح البطاقة للقراءة أثناء التصفّح. من «ضبط» اختر متى تظهر البطاقة. ستجد داخلها دليلًا للعدّ والنسخ والحفظ."],"en":["Floating dhikr card","Open the card to read while browsing. Adjust when it appears. Its guide covers counting, copying, and saving."],"action":{"kind":"floating","ar":"افتح دليل البطاقة","en":"Open card guide"}},{"id":"mushaf","anchors":["#openMushaf"],"ar":["فتح المصحف","افتح المصحف واقرأ من الصفحة أو آيةً آية، أو شغّل التلاوة. داخل المصحف يمكنك ضبط حجم الخط والقارئ وطريقة التشغيل."],"en":["Open the Mushaf","Open the Mushaf to read by page or verse, or listen to recitation. Inside, you can adjust text size, reciter, and playback mode."],"action":{"kind":"mushaf","ar":"افتح دليل المصحف","en":"Open Mushaf guide"}},{"id":"wird","anchors":["#dailySessions"],"ar":["ورد اليوم","افتح أذكار الصباح أو المساء، وتابع من آخر ذكر قرأته اليوم."],"en":["Today’s dhikr","Open morning or evening dhikr and continue from where you left off today."]},{"id":"history","anchors":[".reading-history > summary"],"ar":["سجل آخر ٧ أيام","افتح السجل واختر يومًا توفرت فيه قراءة، ثم افتح أي ذكر قرأته في ذلك اليوم."],"en":["Seven-day history","Open the history, select a day with reading activity, and revisit an entry from that day."]},{"id":"pause","anchors":["#focusSetup > summary"],"ar":["إيقاف مؤقت","افتح هذا القسم لإيقاف التذكيرات والبطاقات لمدة محددة أو حتى بداية الغد. يمكنك استئنافها من المكان نفسه."],"en":["Pause reminders","Open this section to pause reminders and cards for a set time or until tomorrow begins. Resume them here at any time."]},{"id":"site","anchors":["#siteControls"],"ar":["الموقع الحالي","اختر طريقة عمل مُعين على الموقع المفتوح، أو استبعده. قد تختفي الخيارات على صفحات المتصفح الخاصة."],"en":["This site","Choose how Mueen works on the current site or exclude it. Browser-managed pages may hide these controls."]}]},{"id":"calendar","icon":"calendar","ar":"التقويم","en":"Calendar","route":{"tab":"home"},"steps":[{"id":"open","anchors":["#openCalendar"],"ar":["فتح التقويم","اضغط التاريخ لعرض الشهر الهجري والميلادي والمناسبات القادمة."],"en":["Open Calendar","Select the date to see the Gregorian and Hijri dates and upcoming occasions."]},{"id":"month","anchors":[".calendar-navigation"],"ar":["التنقّل بين الأشهر","استخدم السهمين لتغيير الشهر. يبيّن الإطار اليوم الحالي، ويشير التدرّج إلى يوم المناسبة."],"en":["Change months","Use the arrows to change months. An outline marks today, and a gradient marks an occasion."],"dialog":"calendar","practice":true},{"id":"date","anchors":["#calendarGrid",".calendar-navigation"],"ar":["تفاصيل اليوم","اختر يومًا لعرض تاريخه والمناسبة إن وجدت. يمكنك التنقّل بين الأيام بمفاتيح الأسهم."],"en":["Day details","Select a day to view its date and any occasion. You can also move between days with the arrow keys."],"dialog":"calendar","practice":true},{"id":"sources","anchors":["#calendarInfo"],"ar":["مصدر التاريخ","اضغط زر المعلومات لمعرفة طريقة قراءة التقويم ومصدر التاريخ. افتح زر «التقويم» أسفل النافذة لضبط التاريخ الهجري."],"en":["Calendar source","Use Info for the date key and source. Select Calendar at the bottom to adjust the Hijri date."],"dialog":"calendar","practice":false}]},{"id":"center","icon":"bell","ar":"مركز التذكيرات","en":"Reminder center","route":{"tab":"home"},"steps":[{"id":"status","anchors":["#featureDialogBody .mf-event:first-of-type","#featureDialogBody .mf-empty","#featureDialogBody .mf-note:first-child"],"ar":["التذكيرات المؤجّلة","افتح «اقرأ الذكر» لمتابعة تذكير مؤجّل، أو اختر «تخطّي» لإزالته من القائمة. إذا كانت القائمة فارغة، يمكنك معرفة التذكير القادم من أسفل النافذة."],"en":["Deferred reminders","Open Read dhikr to pick up a deferred reminder, or choose Skip to remove it. If the list is empty, look below it for the next reminder."],"dialog":"reminders","practice":false},{"id":"history","anchors":["#featureDialogBody details > summary","#featureDialogBody .mf-note:first-child"],"ar":["آخر التذكيرات","افتح «آخر التذكيرات» لمراجعة ما قرأته أو تخطّيته."],"en":["Recent activity","Open Recent activity to review reminders you read or skipped."],"dialog":"reminders","practice":true}]},{"id":"floating","icon":"dhikrCard","ar":"دليل البطاقة العائمة","en":"Floating card guide"},{"id":"mushaf","icon":"mushaf","ar":"دليل المصحف","en":"Mushaf guide"},{"id":"library","icon":"library","ar":"المكتبة والمحفوظات","en":"Library and saved dhikr","route":{"tab":"library","group":"library","view":"browse"},"steps":[{"id":"browse","anchors":["[data-library-view=\"browse\"] + #catalogList .catalog-item"],"ar":["فئات الأذكار","اختر فئة مثل أذكار الصباح أو التسابيح. داخل الفئة يعيدك زر الرجوع إلى قائمة الفئات."],"en":["Dhikr categories","Choose a category such as morning dhikr or tasbeeh. Use Back inside a category to see the categories again."]},{"id":"search","anchors":[".catalog-toolbar"],"ar":["البحث عن ذكر","اكتب كلمة من النص أو العنوان للعثور على الذكر."],"en":["Search for dhikr","Enter a word from the text or title to find an entry."],"practice":true},{"id":"read","anchors":["#readerText + #readerActions"],"ar":["القراءة والتكرار","هذا مثال من أذكار الصباح. اقرأ النص ثم اضغط العدّاد مع كل تكرار. عندما يكون التكرار مرة واحدة يظهر زر إتمام القراءة."],"en":["Read and repeat","This is an example from morning dhikr. Read the text and use the counter for each repetition. An entry recited once shows a mark-as-read button."],"sample":true},{"id":"meaning","anchors":["#readerMeaning > summary + #readerMeaningBody > section:first-child"],"ar":["المصدر والمعنى","يظهر المصدر في أول قسم «عن هذا الذكر». مرّر لقراءة الشرح المتاح."],"en":["Source and meaning","The source appears at the top of About this dhikr. Scroll to read any available explanation."],"sample":true,"details":"#readerMeaning"},{"id":"keep","anchors":["#readerBack + #readerShare + #readerBookmark"],"ar":["حفظ الذكر أو مشاركته","اضغط علامة الحفظ لإضافة الذكر إلى المحفوظات. استخدم «احفظ كصورة» لمعاينته وتنزيله. زر الرجوع يعيدك إلى قائمة الأذكار."],"en":["Save or share dhikr","Use the bookmark to add this entry to Saved, or Save as image to preview and download it. Back returns to the list."],"sample":true},{"id":"saved","anchors":["#savedSearch + #savedList .saved-item:first-child","#savedEmpty","[data-library-view=\"saved\"]"],"ar":["المحفوظات","يمكنك البحث وفتح الأذكار المحفوظة، أو إزالتها. عند الإزالة يظهر زر «تراجع» مدة قصيرة."],"en":["Saved dhikr","Search, open, or remove saved entries. Undo is available briefly after removing an entry."],"view":"saved"},{"id":"create","anchors":["#personalCreate"],"ar":["إضافة ذكر شخصي","اضغط «أضف ذكرًا» لفتح النموذج."],"en":["Add personal dhikr","Select Add dhikr to open the form."],"view":"personal"},{"id":"text","anchors":["[data-i18n=\"personalText\"] + #personalText + [data-i18n=\"personalTitle\"] + #personalTitle + [data-i18n=\"personalNote\"] + #personalNote + [data-i18n=\"personalSource\"] + #personalSource"],"ar":["نص الذكر وتفاصيله","اكتب نص الذكر. يمكنك إضافة عنوان وملاحظة ومصدر إذا أردت."],"en":["Text and details","Enter the dhikr text. A title, note, and source are optional."],"view":"personal","dialog":"personal"},{"id":"repeat","anchors":["[data-i18n=\"personalType\"] + #personalCategory + label[for=\"personalCount\"] + .personal-count-control"],"ar":["النوع والتكرار","اختر نوع الذكر وحدد عدد مرات تكراره."],"en":["Type and repetition","Choose the type and set the repetition count."],"view":"personal","dialog":"personal"},{"id":"show","anchors":[".personal-float + #personalSubmit"],"ar":["حفظ الذكر","اختر إن أردت أن يظهر الذكر في البطاقة العائمة، ثم اضغط «حفظ الذكر»."],"en":["Save your dhikr","Choose whether the entry can appear in the floating card, then save it."],"view":"personal","dialog":"personal"},{"id":"personal","anchors":["#personalList .catalog-item:first-child","#personalCreate"],"ar":["إدارة أذكاري","بعد الحفظ، افتح الذكر لمراجعته أو استخدم «تعديل» لتحديثه أو حذفه من رسالة التأكيد."],"en":["Manage personal dhikr","After saving, open an entry to review it. Use Edit to update it or delete it after confirming."],"view":"personal"}]},{"id":"look","icon":"brush","ar":"المظهر والقراءة","en":"Appearance and reading","route":{"tab":"settings","group":"settings","view":"appearance"},"steps":[{"id":"themes","anchors":["#styleSeg + #themeSeg + #paperSeg"],"ar":["الألوان والخلفية","اختر اليان أو الأسود والذهبي أو ورق البرقية. في اليان يمكنك اختيار الوضع الفاتح أو الداكن أو التلقائي وتغيير الخامة."],"en":["Themes and backgrounds","Choose Yan, Black and Gold, or Telegraph Paper. Yan also offers light, dark, or automatic mode and artwork options."]},{"id":"reading","anchors":["#fontFaceSeg + #fontSeg + #comfortMode"],"ar":["الخط والقراءة","جرّب النسخ أو الرقعة، ثم اختر الحجم المناسب. غيّر «وضع مريح للعين» حسب الإضاءة."],"en":["Font and reading","Try Naskh or Ruqaa and select a comfortable size. Use Eye comfort for your lighting."]},{"id":"icons","anchors":["#iconStyleSeg"],"ar":["الأيقونات","اختر الرسم اليدوي أو الخطوط النظيفة. تعرض الأزرار عيّنة من شكل الأيقونات قبل الاختيار."],"en":["Icons","Choose hand-drawn icons or clean lines. The options show samples of each style."]},{"id":"motion","anchors":["#motionSeg + #popupSizeSeg"],"ar":["عرض النافذة والحركة","اختر عرض نافذة الإضافة من خيارات الحجم. يمكنك تقليل الحركة أو تركها تتبع إعداد جهازك."],"en":["Window width and motion","Pick a popup width in the size controls. Disable motion or let it follow your device setting."]}]},{"id":"card-settings","icon":"categories","ar":"إعدادات بطاقة الأذكار","en":"Dhikr card settings","route":{"tab":"settings","group":"settings","view":"card"},"steps":[{"id":"schedule","anchors":["#cardSchedule .sheet-body"],"ar":["متى تظهر البطاقة؟","اختر وتيرة هادئة أو متوازنة أو مكثّفة لضبط عدة خيارات معًا. أو اضبط ظهور البطاقة والفاصل الزمني بنفسك؛ يزول تمييز الوتيرة عند تغيير أحد خياراتها."],"en":["When the card appears","Choose Calm, Balanced, or Frequent to set several reminder options together. Or customize the card schedule and interval; changing a preset option clears its selection."]},{"id":"behavior","anchors":["label:has(+ #reappearMinutes) + #reappearMinutes + #autoCollapseSeconds + #loadingDhikr + #orderedMode","#reappearMinutes"],"ar":["سلوك البطاقة","اضبط إعادة الظهور والتصغير التلقائي. يمكنك أيضًا إظهار ذكر أثناء تحميل الصفحات واختيار القراءة بالترتيب."],"en":["Card behavior","Set reappearance and automatic minimization. You can also show dhikr while pages load and use ordered reading."]},{"id":"layout","anchors":["#cardLayout .sheet-body"],"ar":["الحجم والمكان","اختر حجم البطاقة وزاويتها. يمكنك عرض الصلاة القادمة في البطاقة عندما تكون المواقيت مفعّلة."],"en":["Size and position","Choose the card size and corner. Show the next prayer on the card when prayer times are on."]},{"id":"categories","anchors":[".settings-categories > summary"],"ar":["فئات البطاقة","اختر الفئات التي تظهر. يمكنك وضع علامة «مقروء» لأذكار الصباح أو المساء عند إكمالها في مكان آخر."],"en":["Card categories","Choose what appears. Mark morning or evening dhikr as read if you completed it elsewhere."]}]},{"id":"reminder-settings","icon":"clock","ar":"إعدادات التذكيرات","en":"Reminder settings","route":{"tab":"settings","group":"settings","view":"reminders"},"steps":[{"id":"prayer","anchors":["#prayerEnabled + #featureChooseCity + #prayerMethod"],"ar":["تفعيل مواقيت الصلاة","فعّل المواقيت ثم اختر مدينة، أو اسمح بتحديد الموقع، أو أدخل الإحداثيات يدويًا. راجع طريقة الحساب إذا اختلف الوقت عن المعتمد لديك."],"en":["Enable prayer times","Turn times on, then choose a city, allow location, or enter coordinates manually. Check the calculation method if times differ from your local source."]},{"id":"location","anchors":["#featureChooseCity","#prayerEnabled"],"ar":["اختيار المكان","اختر مدينة للضبط دون إذن الموقع. إذا رفض المتصفح الوصول إلى الموقع، تظل المدينة والإحداثيات متاحتين."],"en":["Choose a location","Choose a city without granting location access. Manual city and coordinates are still available if permission is denied."]},{"id":"prayer-alert","anchors":["#prayerCueEnabled + #prayerCueLead","#prayerEnabled"],"ar":["التذكير قبل الصلاة","فعّل التذكير وحدد كم دقيقة قبل الصلاة يظهر. اضبط إشعارات النظام وصوت الصلاة من القسم التالي."],"en":["Before-prayer reminder","Turn on the reminder and choose how many minutes early it appears. System notifications and prayer sound are in the next section."]},{"id":"prayer-sound","anchors":["#prayerSystemSetup > summary","#prayerEnabled"],"ar":["إشعارات الصلاة وتوقيت المسجد","اختر الصلوات التي تريد إشعاراتها واضبط فروق التوقيت لتناسب مسجدك. يمكنك تجربة الصوت من القسم نفسه."],"en":["Prayer alerts and mosque times","Choose which prayers notify you and adjust offsets to match your mosque. Test the sound in the same section."]},{"id":"prayer-display","anchors":["#prayerDisplaySetup .sheet-body"],"ar":["طريقة عرض المواقيت","اختر عرض ١٢ أو ٢٤ ساعة. عندما يتاح عدّاد الصلاة على أيقونة الإضافة يمكنك تشغيله من هنا."],"en":["Prayer display","Choose a 12- or 24-hour clock. Turn on the toolbar countdown here when available."]},{"id":"quick","anchors":["#quickEnabled + #quickIntervalCustom + #quickDuration + #quickPosition"],"ar":["إعداد الذكر السريع","حدّد الفاصل بين الأذكار، ومدة بقائها على الشاشة، والزاوية. يمكنك إدخال فاصل مخصّص بالدقائق والثواني."],"en":["Quick dhikr setup","Choose the interval, display duration, and corner. You can enter a custom interval in minutes and seconds."]},{"id":"waiting","anchors":["#aiWaitEnabled + #aiWaitReady"],"ar":["الذكر أثناء انتظار الرد","على صفحات المحادثة المدعومة، يظهر التذكير عند طول انتظار الرد. يمكنك أيضًا تفعيل إشعار اكتمال الرد."],"en":["Dhikr while waiting for a reply","On supported chat pages, get a reminder when a reply takes time. You can also turn on a reply-ready alert."]},{"id":"waiting-options","anchors":["#aiWaitMode + #aiWaitDelay + #aiWaitRepeat","#aiWaitEnabled"],"ar":["تخصيص تذكير الانتظار","اختر نوع التذكير ومدة الانتظار والتكرار. أخفِ التذكير إذا أردت إسكاته حتى انتهاء الرد."],"en":["Customize wait reminders","Choose the type, wait time and repeat interval. Hide a reminder to silence it until the reply ends."]},{"id":"system","anchors":["#sysNotif"],"ar":["التذكيرات المجدولة","فعّل التذكيرات المجدولة ثم اضبط ما تريد تذكّرَه ومتى. قد تحتاج للسماح بالإشعارات في المتصفح والنظام."],"en":["Scheduled reminders","Turn on scheduled reminders, then choose what to receive and when. You may need to allow notifications in your browser and system."]},{"id":"daily","anchors":["#morningTime + #eveningTime","#dailyNoticeSetup > summary"],"ar":["أذكار الصباح والمساء","اضبط وقتًا لكل ورد. ارجع إلى الرئيسية لقراءة ورد اليوم."],"en":["Morning and evening dhikr","Set a time for each routine. Return to Home to read today's dhikr."]},{"id":"fasting","anchors":["#fastMonThu + #fastWhite + #fastTime","#fastingSetup > summary"],"ar":["تذكير الصيام","اختر الاثنين والخميس أو الأيام البيض، واضبط وقت التذكير مساءً."],"en":["Fasting reminders","Choose Mondays and Thursdays or the white days, then set an evening reminder time."]},{"id":"friday","anchors":["#fridayKahf + #kahfTime","#fridaySetup > summary"],"ar":["سورة الكهف يوم الجمعة","فعّل التذكير واختر الوقت المناسب للقراءة كل جمعة."],"en":["Al-Kahf on Friday","Enable the reminder and choose a time to read on Fridays."]},{"id":"occasion","anchors":["#occasionNotifications + #occasionTime","#occasionSetup > summary"],"ar":["المناسبات الهجرية","فعّل تنبيه يوم المناسبة وحدد ساعته. راجع التاريخ والمناسبات القادمة من التقويم."],"en":["Hijri occasions","Enable the reminder on the day of an occasion and set its time. Check dates and upcoming occasions in Calendar."]},{"id":"test","anchors":["#featureNotificationTest"],"ar":["اختبار إشعار النظام","اضغط «اختبار إشعار النظام». إن لم يظهر التنبيه، افتح «لم يظهر التنبيه؟» وراجع إذن المتصفح والنظام."],"en":["Test a system notification","Select Test system notification. If it does not appear, open the help section and check browser and system permission."]}]},{"id":"general","icon":"tools","ar":"الإعدادات العامة والنسخ الاحتياطي","en":"General settings and backup","route":{"tab":"settings","group":"settings","view":"control"},"steps":[{"id":"language","anchors":["#langSeg","#settings-control > section"],"ar":["لغة الواجهة","اختر العربية أو الإنجليزية. تبقى نصوص القرآن والأذكار بلغتها الأصلية."],"en":["Interface language","Choose Arabic or English. Quran and dhikr texts remain in their original language."]},{"id":"shortcut","anchors":["#shortcutKey + #editShortcut"],"ar":["اختصار فتح مُعين","راجع الاختصار الحالي. اضغط «تعديل في كروم» لتغييره في صفحة اختصارات الإضافات."],"en":["Open Mueen with a shortcut","Check your current shortcut. Select Edit in Chrome to change it on the browser's extension shortcuts page."]},{"id":"bead-phrase","anchors":["#beadPhrase + #beadMode"],"ar":["ذكر المسبحة والعدد المعروض","اختر الذكر، ثم اختر إظهار عدد الجلسة الحالية أو اليوم أو الأسبوع أو الإجمالي."],"en":["Tasbeeh phrase and count","Select a phrase, then display the session, day, week, or total count."]},{"id":"bead-reset","anchors":["#beadResetSession + #beadExactValue + #beadPosition + #beadHistory > summary"],"ar":["حفظ وتصفير المسبحة","اضغط «حفظ وتصفير» لبدء جلسة جديدة لهذا الذكر. يمكنك مراجعة العدد الكامل والسجل وضبط زاوية البداية من القسم نفسه."],"en":["Save and reset tasbeeh","Choose Save and reset to start a new session for this phrase. Check the exact count and history, or change the starting corner here."]},{"id":"hijri","anchors":["#hijriOffset + #egyptHijri"],"ar":["تعديل التاريخ الهجري","عدّل التاريخ إذا اختلف عن التقويم المعتمد لديك. يمكنك اختيار مطابقة دار الإفتاء المصرية عند توفر تاريخ مؤكّد."],"en":["Adjust the Hijri date","Adjust the date to match your local calendar. You can use the Egyptian Dar al-Ifta option when a confirmed date is available."]},{"id":"backup","anchors":["#featureBackupExport"],"ar":["تصدير نسخة احتياطية","احفظ ملف النسخة الاحتياطية على جهازك قبل نقل بياناتك أو تغيير المتصفح."],"en":["Export a backup","Keep a backup file on your device before moving data or changing browsers."]},{"id":"restore","anchors":["#featureBackupImport"],"ar":["استرجاع نسخة احتياطية","اختر ملف مُعين السابق، وراجع المعاينة ونطاق الاسترجاع قبل التأكيد."],"en":["Restore a backup","Choose a Mueen backup file and review the preview and restore scope before confirming."]},{"id":"about","anchors":["#aboutSetup > summary"],"ar":["عن مُعين","هنا يمكنك قراءة رسالة مُعين ومعرفة الإصدار. افتح الجولة من زر التشغيل في أي وقت لمراجعة فصل معين."],"en":["About Mueen","Read Mueen's message and see its version. Use the play button whenever you want to revisit a chapter."]}]}],
      firstChapter: "intro", onMenu: releaseSample, handoff: library.adoptGuideSample,
      icon: A.icon, number: (n, language) => A.localizeDigits(String(n), language),
      external: launchOutside,
      preserveDialog: () => sourceDialog?.open ? sourceDialog : null,
      async share(language) {
        const invite = language === "en" ? "Share Mueen to help others remember Allah." : "شارك مُعين لتعين غيرك على الذكر.";
        try {
          await navigator.clipboard.writeText(invite + "\n" + socialLink);
          return language === "en" ? "Share link copied." : "تم نسخ رابط المشاركة.";
        } catch {
          return invite + " " + socialLink;
        }
      },
      capture(source) {
        sourceDialog = source.closest("dialog[open]");
        const tab = currentTab();
        return {tab, library:currentView("library"), settings:currentView("settings"),
          scroll:scroll.scrollTop, opened:[...document.querySelectorAll("#app details[open]")]};
      },
      restore(origin) {
        releaseSample();
        selectTab(origin.tab);
        switchView("library",origin.library);
        switchView("settings",origin.settings);
        for (const details of document.querySelectorAll("#app details[open]")) {
          if (!origin.opened.includes(details)) details.open = false;
        }
        for (const details of origin.opened) if (details.isConnected) details.open = true;
        scroll.scrollTop = origin.scroll;
        sourceDialog = undefined;
      },
      prepare(chapter, step) {
        const route = chapter.route;
        if (!step.sample) releaseSample();
        if (currentTab() !== route.tab) selectTab(route.tab);
        if (route.group) switchView(route.group, step.view || route.view);
        if (step.sample) {
          library.openGuideSample();
          if (step.details) document.querySelector(step.details).open = true;
        }
        if (step.dialog === "calendar") {
          const dialog = document.getElementById("calendarDialog");
          if (!dialog.open) calendar.open();
          return dialog;
        }
        if (step.dialog === "personal") {
          const dialog = document.getElementById("personalDialog");
          if (!dialog.open) document.getElementById("personalCreate").click();
          return dialog;
        }
        if (step.dialog === "reminders") {
          const dialog = document.getElementById("featureDialog");
          if (!dialog.open) void features.openCenter();
          return dialog;
        }
      }
    });
  }

  async function init() {
    const params = new URLSearchParams(location.search);
    const surface = params.get("surface") || document.documentElement.dataset.surface;
    if (["side", "reader"].includes(surface)) document.documentElement.dataset.surface = surface;
    else if (document.documentElement.dataset.surface === "side") document.getElementById("openSidePanel").hidden = true;
    personalRecords = (await chrome.storage.local.get(A.PERSONAL_KEY).catch(() => ({})))[A.PERSONAL_KEY] || [];
    A.setPersonalRecords(personalRecords);
    const loaded = await load();
    document.getElementById("openMushaf").addEventListener("click", openMushaf);
    [currentHost, siteRules] = await Promise.all([
      getCurrentHost(),
      chrome.storage.local.get(A.SITE_MODES_KEY).then(record => record[A.SITE_MODES_KEY]).catch(() => undefined)
    ]);
    document.getElementById("beadPhrase").replaceChildren(...Object.entries(A.BEAD_PHRASES).map(([id, text]) => new Option(text, id)));
    createCategorySettings();
    document.querySelectorAll("[data-icon]").forEach(element => { element.innerHTML = A.icon(element.dataset.icon); });
    applyTheme();
    applyI18n();
    features = A.mountFeatures({current:() => settings,save,format:n => A.localizeDigits(String(n),settings.lang)});
    calendar = A.mountCalendar(() => ({ ...settings, hijriConfirmation }), t, refreshEgyptianDate);
    refreshEgyptianDate();
    void chrome.storage.local.get(A.HIJRI_CONFIRMATION_KEY).then(value => {
      hijriConfirmation = value[A.HIJRI_CONFIRMATION_KEY];
      calendar.refresh();
    }).catch(() => {});
    localizeCategorySettings();
    renderControls();
    renderSaved();
    shareCard = A.mountShareCard(t);
    library = A.mountLibrary({
      shareCard,
      t, getLanguage: () => settings.lang, getDailySession: () => A.dailySessionCategory(settings),
      pageSize: surface === "side" || surface === "reader" ? 6 : 4,
      renderCategoryCompletion() { renderCategoryCompletion(); renderBeadHistory(); },
      showLibrary() {
        selectTab("library");
        selectSubview("library", "browse");
      },
      showHome() { selectTab("home"); },
      hasSaved: id => saved.some(item => item.id === id),
      toggleSaved: item => saveBookmark(item.id, !saved.some(entry => entry.id === item.id))
    });
    personal = A.mountPersonal({ t, language: () => settings.lang, onPreview: openSavedReader });
    document.getElementById("savedReaderClose").addEventListener("click", () => document.getElementById("savedReaderDialog").close());
    document.getElementById("savedReaderShare").addEventListener("click", () => {
      if (savedPreviewItem) void shareCard(savedPreviewItem);
    });
    mountGuidedTour();
    bindEvents();
    document.getElementById("savedSearch").addEventListener("input", () => {
      savedPage = 0;
      renderSaved();
    });
    for (const [id, delta] of [["savedPrevious", -1], ["savedNext", 1]]) {
      document.getElementById(id).addEventListener("click", event => {
        savedPage += delta;
        renderSaved();
        if (event.currentTarget.disabled) {
          document.getElementById(delta === 1 ? "savedPrevious" : "savedNext").focus({ preventScroll: true });
        }
        document.getElementById("panelScroll").scrollTop = 0;
      });
    }
    void setupSurface();
    A.watchReadingDay(() => {
      beadResetNotice = undefined;
      renderBeadHistory();
      renderCategoryCompletion();
    });
    chrome.storage.local.get([A.BEADS_KEY, A.BEAD_PLACEMENT_KEY, A.mushaf.STORAGE_KEY, A.mushaf.BOOKMARK_KEY]).then(records => {
      beadRecord = records[A.BEADS_KEY];
      beadPlacement = records[A.BEAD_PLACEMENT_KEY];
      renderBeadHistory();
      renderBeadPlacement();
      updateMushafProgress({ [A.mushaf.STORAGE_KEY]: records[A.mushaf.STORAGE_KEY], [A.mushaf.BOOKMARK_KEY]: records[A.mushaf.BOOKMARK_KEY] });
    }).catch(() => {});
    if (surface !== "tab") {
      const updateSite = async () => {
        const host = await getCurrentHost();
        if (host !== currentHost) {
          const status = document.getElementById("libraryStatus");
          status.hidden = true;
          status.textContent = "";
          delete status.dataset.reason;
        }
        currentHost = host;
        renderSiteControls();
      };
      chrome.tabs.onActivated?.addListener(updateSite);
      chrome.tabs.onUpdated?.addListener((_id, change, tab) => {
        if (tab.active && change.url) void updateSite();
      });
    }
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && changes[A.PERSONAL_KEY]) {
        personalRecords = changes[A.PERSONAL_KEY].newValue || [];
        A.setPersonalRecords(personalRecords);
        saved = A.savedEntries(savedRecords);
        renderSaved();
        personal?.refresh();
        library.refresh();
        renderCardAvailability();
      }
      if (area === "local" && changes[A.HIJRI_CONFIRMATION_KEY]) {
        hijriConfirmation = changes[A.HIJRI_CONFIRMATION_KEY].newValue;
        calendar.refresh();
      }
      if (area === "local") {
        const keys = [A.mushaf.STORAGE_KEY, A.mushaf.BOOKMARK_KEY].filter(key => changes[key]);
        if (keys.length) updateMushafProgress(Object.fromEntries(keys.map(key => [key, changes[key].newValue])));
      }
      if (area === "local" && changes[A.SITE_MODES_KEY]) {
        siteRules = changes[A.SITE_MODES_KEY].newValue;
        renderSiteControls();
      }
      if (area === "local" && changes[A.BEADS_KEY]) {
        beadRecord = changes[A.BEADS_KEY].newValue;
        renderBeadHistory();
      }
      if (area === "local" && changes[A.BEAD_PLACEMENT_KEY]) {
        beadPlacement = changes[A.BEAD_PLACEMENT_KEY].newValue;
        renderBeadPlacement();
      }
      const locationChanged = area === "local" && changes[A.PRAYER_LOCATION_KEY];
      if (area !== "sync" && !locationChanged) return;
      if (locationChanged || changes[SETTINGS_KEY] || changes[FOCUS_KEY]) {
        if (locationChanged) prayerLocation = locationChanged.newValue;
        if (changes[SETTINGS_KEY]) rawSettings = changes[SETTINGS_KEY].newValue;
        if (changes[FOCUS_KEY]) focusOverride = changes[FOCUS_KEY].newValue;
        const next = A.normalizeSettings(A.withPrayerLocation(rawSettings,prayerLocation),focusOverride);
        if (JSON.stringify(next) !== JSON.stringify(settings)) {
          const languageChanged = next.lang !== settings.lang;
          settings = next;
          applyTheme();
          if (languageChanged) {
            applyI18n();
            localizeCategorySettings();
            library.refresh();
            personal?.refresh();
            renderSaved();
          }
          renderControls();
          library.renderSessions();
        }
      }
      if (changes[SAVED_KEY]) {
        savedRecords = changes[SAVED_KEY].newValue || [];
        saved = A.savedEntries(savedRecords);
        renderControls();
        renderSaved();
        library.syncSaved();
      }
    });
    const tab = params.get("tab") || document.documentElement.dataset.initialTab;
    if (tab === "library" || tab === "saved" || (!tab && params.has("category"))) {
      selectTab("library");
      if (tab === "saved") selectSubview("library", "saved");
    } else if (tab === "settings" || tab === "display") {
      selectTab("settings");
    }
    if (params.get("calendar") === "1") calendar.open();
    if (params.get("center") === "1") void features.openCenter();
    maybeRefreshPrayer();
    startPrayerCountdown();
    if (!loaded) showNotice("settingsLoadError");
  }

  document.addEventListener("DOMContentLoaded", init);
})();
