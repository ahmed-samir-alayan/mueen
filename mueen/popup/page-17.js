(function (A) {
  "use strict";

  // An occasion or count is a sourced property, not a consequence of the
  // catalog category or of the reader's default one-read progress target.
  const morningEvening = ["في الصباح والمساء.", "In the morning and evening."];
  const bedtime = ["عند الذهاب إلى النوم.", "When going to bed."];
  const afterPrayer = ["بعد الصلاة، عقب التسليم.", "After finishing the prayer."];
  const surahRecitation = {
    context: morningEvening,
    repeats: 3,
    source: "سنن أبي داود 5082"
  };
  const kursi = {
    gloss: [
      ["سِنَةٌ", "النُّعاس، وهو أول النوم.", "Drowsiness, the onset of sleep."],
      ["لَا يَئُودُهُ", "لا يُثقِله ولا يشقّ عليه.", "It does not burden or tire Him."]
    ]
  };
  const sayyid = {
    context: ["في النهار أو الليل، كما جاء في الحديث.", "During the day or night, as described in the hadith."],
    gloss: [["أَبُوءُ", "أُقِرُّ وأعترف.", "I acknowledge and admit."]]
  };
  const dailyTasbeeh = { context: morningEvening, repeats: 100 };
  const morningPraise = { context: ["ورد هذا الذكر في حديث جويرية في الصباح.", "This remembrance is reported in the morning in Juwayriya's narration."], repeats: 3 };
  const morningEveningThree = { context: morningEvening, repeats: 3 };
  const afterPrayerThirtyThree = { context: afterPrayer, repeats: 33 };
  const notes = {
    m_kursi: kursi,
    e_kursi: kursi,
    m_ikhlas: surahRecitation,
    m_falaq: surahRecitation,
    m_nas: surahRecitation,
    e_ikhlas: surahRecitation,
    e_falaq: surahRecitation,
    e_nas: surahRecitation,
    m_sayyid: sayyid,
    e_sayyid: sayyid,
    e_fitrah: {
      note: ["هذه صيغة دعاء للمساء. ورد لفظ الصباح في مسند أحمد 15360.",
        "This is an evening supplication adapted from the morning wording in Musnad Ahmad 15360."]
    },
    m_aafini: morningEveningThree,
    e_aafini: morningEveningThree,
    m_bismillah: morningEveningThree,
    e_bismillah: morningEveningThree,
    e_kalimat: { context: ["في المساء.", "In the evening."], repeats: 3 },
    m_tasbih100: dailyTasbeeh,
    e_tasbih100: dailyTasbeeh,
    t_subhanwabihamdihi_100: { context: ["خلال اليوم.", "During the day."], repeats: 100 },
    m_subhanadad: morningPraise,
    m_thalath: morningPraise,
    t_adada_khalqihi: morningPraise,
    m_tahlil: { repeats: 10, meaning: ["إفراد الله بالعبادة والإقرار بأن له الملك والحمد وأنه على كلّ شيء قدير.", "Affirming that Allah alone is to be worshipped, that all sovereignty and praise belong to Him, and that He has power over all things."] },
    g_sleep: { context: bedtime },
    g_wake: { context: ["عند الاستيقاظ من النوم.", "When waking up from sleep."] },
    sleep_rest: { context: bedtime },
    sleep_surrender: { context: bedtime },
    sleep_gratitude: { context: bedtime },
    sleep_protection: {
      context: bedtime,
      note: ["وردت زيادة «ثلاث مرار» في رواية أبي داود. صحّح الألباني الحديث دون هذه الزيادة.", "Abu Dawud's narration includes ‘three times.’ Al-Albani accepted the narration without that addition."]
    },
    sleep_wellbeing: {
      context: bedtime,
      meaning: ["يسأل الداعي ربّه أن يحفظ نفسه إن أبقاها حيّة، وأن يغفر لها إن أماتها، ويطلب منه العافية.", "The supplicant asks Allah to safeguard their soul if He keeps it alive, forgive it if He takes it, and grant them well-being."],
      gloss: [["مَمَاتُهَا وَمَحْيَاهَا", "موتها وحياتها.", "Its death and its life."]]
    },
    sleep_forgiveness: {
      context: bedtime,
      meaning: ["دعاءٌ بالمغفرة وإبعاد الشيطان، وطلبُ النجاة من تبعة الذنوب والرفعة عند الله.", "A prayer for forgiveness, protection from Satan, release from the burden of sins and a high station with Allah."],
      gloss: [
        ["أَخْسِئْ شَيْطَانِي", "أبعِدْه واطرُدْه.", "Drive Satan away from me."],
        ["فُكَّ رِهَانِي", "خلِّصني ممّا أنا مرتهنٌ به.", "Release me from what holds me in pledge."],
        ["النَّدِيُّ الْأَعْلَى", "المجلس الأعلى.", "The highest assembly."]
      ]
    },
    occasion_visit_sick: {
      context: ["يقال للمريض عند زيارته.", "Said to a sick person when visiting them."],
      meaning: ["تطييبٌ لخاطر المريض، ورجاءُ أن يجعل الله ما أصابه سببًا لتطهيره من الذنوب.", "Words of reassurance, with the hope that Allah will make the illness a means of purification from sins."],
      gloss: [["طَهُورٌ", "ما يكون سببًا في التطهير.", "A means of purification."]]
    },
    occasion_healing: {
      context: ["يقال دعاءً للمريض عند زيارته.", "A prayer said for a sick person when visiting them."],
      meaning: ["يسأل الداعي الله أن يزيل المرض ويمنّ على المريض بشفاء كامل.", "The supplicant asks Allah to lift the illness and grant the person a complete recovery."],
      gloss: [["لَا يُغَادِرُ سَقَمًا", "لا يترك مرضًا.", "Leaves no illness behind."]]
    },
    occasion_after_meal: {
      context: ["عند الفراغ من الطعام.", "When finishing a meal."],
      meaning: ["حمدٌ لله على نعمة الطعام وتذكيرٌ بافتقارنا الدائم إليه.", "Praise for Allah's gift of food and a reminder of our constant need for Him."],
      gloss: [["لَا مُسْتَغْنًى عَنْهُ", "لا غنى لنا عنه.", "We cannot do without Him."]]
    },
    occasion_sneeze_reply: {
      context: ["إذا حمدتَ الله بعد العطاس وقال لك من سمعك: يرحمك الله، فهذا هو الردّ.", "After you sneeze and praise Allah, say this in response to someone who says ‘May Allah have mercy on you.’"],
      meaning: ["دعاءٌ لمن دعا لك بالرحمة، تسأل الله له الهداية وصلاح الحال.", "You ask Allah to guide and improve the affairs of the person who prayed for mercy for you."],
      gloss: [["بَالَكُمْ", "حالكم وشأنكم.", "Your condition and affairs."]]
    },
    g_home_out: { context: ["عند الخروج من المنزل.", "When leaving home."] },
    g_wudu: { context: ["بعد إتمام الوضوء.", "After completing wudu."] },
    mosque_entry: { context: ["عند دخول المسجد.", "When entering the mosque."] },
    mosque_exit: { context: ["عند الخروج من المسجد.", "When leaving the mosque."] },
    mosque_after_adhan: { context: ["عند سماع الأذان.", "On hearing the call to prayer."] },
    mosque_adhan_testimony: { context: ["عند سماع المؤذِّن.", "On hearing the caller to prayer."] },
    prayer_forgiveness: { context: afterPrayer, repeats: 3 },
    prayer_peace: { context: afterPrayer },
    prayer_glorify: afterPrayerThirtyThree,
    prayer_praise: afterPrayerThirtyThree,
    prayer_magnify: afterPrayerThirtyThree,
    prayer_tawhid: { context: ["بعد التسبيح والتحميد والتكبير ثلاثًا وثلاثين لكلٍّ منها، تتمّ المئة بهذا الذكر.", "This completes the hundred after saying each of the three preceding remembrances thirty-three times."] },
    g_hammwahuzn: {
      gloss: [
        ["ضَلَعُ الدَّيْنِ", "ثِقَل الدَّين حين يُرهق صاحبه.", "The weight of debt that overwhelms a person."],
        ["غَلَبَةُ الرِّجَالِ", "أن يقهره الناس أو يتسلّطوا عليه.", "Being overpowered or coerced by others."]
      ]
    }
  };

  function readingNotes(item, language) {
    const locale = language === "en" ? 1 : 0;
    const entry = Object.hasOwn(notes, item.id) ? notes[item.id] : {};
    const isGeneral = item.sourceKind === "general";
    const isUnreviewed = item.sourceKind === "unreviewed";
    const mayBePrescribed = !isGeneral && !isUnreviewed;
    const context = mayBePrescribed ? entry.context?.[locale] : "";
    const repeats = mayBePrescribed && entry.repeats === item.count ? entry.repeats : 0;
    const kind = isGeneral ? "readingGeneral" : isUnreviewed ? "readingUnreviewed" : context ? "readingOccasion" : "";
    const meaning = A.readingMeaning(item, language);
    const plainMeaning = entry.meaning ? { text: entry.meaning[locale], language } : item.meaning ? { text: item.meaning, language: "ar" } : null;
    const note = entry.note ? { text: entry.note[locale], language }
      : item.virtue && item.virtue !== item.meaning && entry !== surahRecitation ? { text: item.virtue, language: "ar" } : null;
    const nameNote = item.nameListOnly ? {
      text: locale
        ? "Included in the traditional list published by the Museum of Islam. The exact enumeration is disputed."
        : "الاسم وارد في القائمة المتداولة التي ينشرها متحف الإسلام. تعيين الأسماء التسعة والتسعين محلّ خلاف."
          + (item.nameContext ? " سياق المعنى: " + item.nameContext + "." : ""),
      language
    } : null;
    return {
      kind, context, repeats, contextSource: context ? entry.source : "",
      meaning, plainMeaning, gloss: (entry.gloss || []).map(g => [g[0], g[locale + 1]]),
      note: note || nameNote
    };
  }

  A.readingNotes = readingNotes;
  A.readingDetailLines = function ({kind, repeats, meaning}, t, language) {
    return [kind && t(kind), repeats && `${t("readingRepeat")} · ${A.localizeDigits(repeats, language)}`,
      meaning?.scope && t("readingExcerptTag")].filter(Boolean);
  };
  A.readingDetailList = function (lines) {
    const list = document.createElement("ul");
    list.className = "reader-traits";
    for (const text of lines) {
      const line = document.createElement("li");
      line.textContent = text;
      list.append(line);
    }
    return list;
  };
})(globalThis.AZKAR);
