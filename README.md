<div align="center">
  <img src="docs/icon.png" width="96" alt="شعار مُعين">

  # مُعين — Mueen

  **مُعينٌ على ما يُعينك.**

  صدقة جارية على نية أموات المسلمين، وعونٌ على ذكر الله وقراءة القرآن والمحافظة على الصلاة أثناء التصفّح.

  [Chrome Web Store](https://chromewebstore.google.com/detail/libagpbppfgncllgoakcnfcoalfohijm) · [الخصوصية](https://ahmed-samir-alayan.github.io/mueen/Privacy-Policy.html) · [English](#english)
</div>

<img src="docs/screenshots/01-purpose.png" alt="مُعين: النافذة الرئيسية ودليل الاستخدام">

## ما هو مُعين؟

مُعين إضافة مفتوحة المصدر لمتصفح Chrome، وهي تطوير لإضافة [أذكار](https://github.com/ahmed-samir-alayan/azkar-store). نسعى إلى أن يكون ذكر الله أقرب إلى المسلم أثناء استخدام المتصفح، بتجربة بسيطة وهادئة تحترم اختياراته وخصوصيته.

### المزايا

- **المصحف:** قراءة القرآن بصفحة أو آية، علامات واستئناف القراءة، تلاوة وتتبع القراءة. التلوين الإرشادي للتجويد من ميزات الإصدار الكامل؛ انظر ملاحظة البيانات أدناه.
- **مواقيت الصلاة والتقويم:** حساب المواقيت على الجهاز بعد اختيار الموقع، متابعة الصلاة القادمة والتقويم الهجري.
- **الأذكار:** بطاقة عائمة، ذكر سريع، مكتبة للقراءة والبحث والمحفوظات والأذكار الشخصية.
- **المسبحة والتذكيرات:** عدّاد تسبيح، خيارات تذكير مرنة، وذكر أثناء انتظار الردود على مواقع الذكاء الاصطناعي المدعومة.
- **دليل مُعين والتخصيص:** دليل تفاعلي يشرح الأدوات خطوة بخطوة داخل الواجهة، ومظاهر اليان الداكن والفاتح والأسود والذهبي وورق البرقية، مع العربية الافتراضية وإنجليزية اختيارية.

<img src="docs/screenshots/02-mushaf.png" alt="المصحف والتلاوة والتجويد في الإصدار الكامل المرشح">

> الصور تعرض الإصدار الكامل المرشح؛ التلوين الإرشادي الظاهر في صورة المصحف غير مفعّل في نسخة المصدر العام لحين حسم حقوق بياناته.

<img src="docs/screenshots/03-prayer.png" alt="مواقيت الصلاة والتقويم">
<img src="docs/screenshots/04-dhikr.png" alt="الأذكار والمسبحة والتذكيرات">
<img src="docs/screenshots/05-themes.png" alt="المظاهر الأربعة">

## التطوير محليًا

1. استنسخ المستودع.
2. افتح `chrome://extensions` في Chrome 116 أو أحدث.
3. فعّل **Developer mode** ثم اختر **Load unpacked** وحدّد مجلد `mueen/`.
4. عدّل ملفات المصدر ثم اضغط Reload على الإضافة.

### البناء والاختبارات

المتطلبات: Python 3.9+ وNode.js 20+ (لا يلزم تنزيل مكتبات البناء).

```sh
git clone https://github.com/ahmed-samir-alayan/mueen.git
cd mueen
git switch -c feature/my-change
python3 tools/build.py
python3 tests/package.test.py
node tests/worker.test.mjs "$PWD/mueen" public
```

- `dist/Mueen-V2.html`: معاينة مستقلة ببيئة Chrome محاكاة؛ ليست اختبار التثبيت الحقيقي.
- `dist/Mueen-Development.zip`: حزمة تطوير من المصدر العام، وليست حزمة إصدار المتجر الكاملة.
- اختبر أيضًا مجلد `mueen/` في Chrome الحقيقي، ثم `git add` و`git commit` و`git push -u origin feature/my-change` وافتح Pull Request. قبل العمل التالي: `git switch main && git pull --ff-only`. لا حاجة إلى الاعتماد على مجلد من جهاز المطوّر الأصلي.
- غيّر رقم الإصدار في manifest بعد اختبار الإصدار التالي، واحفظ الحزمة المعتمدة داخليًا. لا تضف بيانات تجويد غير مرخّصة أو ملفات ZIP إلى المستودع.

الإصدار الحالي على المتجر قد يظل أذكار 1.x إلى أن تتم مراجعة وتوزيع مُعين 2.0.0. هذه الشجرة هي مصدر التطوير المستند إلى 2.0.0، وليست حزمة المتجر المطابقة حرفيًا؛ انظر [حالة بيانات المصدر](SOURCE-STATUS.md).

## الخصوصية والمساهمة

اقرأ [سياسة الخصوصية الخاصة بمُعين 2.0.0](https://ahmed-samir-alayan.github.io/mueen/Privacy-Policy.html). سياسة الإصدار القديم محفوظة في مستودع أذكار. نرحّب بالإبلاغ عن الأخطاء واقتراح التحسينات عبر Issues وPull Requests. لا تُضمّن بيانات المستخدم أو مفاتيح الخدمات أو محتوى غير مرخّص في أي مساهمة. يجب التحقق من النصوص القرآنية ومصادر الأذكار، وعدم تعديل النص القرآني الأصلي.

## الترخيص والنسب

الكود الأصلي للمشروع متاح بترخيص [MIT](LICENSE)، باسم **Eng. Ahmed Samir**. يمكنك استخدامه وتعديله وإعادة توزيعه مع الاحتفاظ بإشعار حقوق النشر والترخيص. لا يلزم الاحتفاظ باسم التطبيق. الهدف من المشروع نشر الخير؛ شاركه وطورّه إن نفعك.

القرآن والتفاسير والخطوط والمكتبات والتوقيتات الصوتية ومزودو التلاوة تخضع لتراخيصها وشروطها المستقلة، لا لترخيص MIT الخاص بالكود. راجع [THIRD-PARTY.md](THIRD-PARTY.md) والإشعارات المرفقة داخل الإضافة.

---

## English

**Mueen is an open-source Chrome extension for daily remembrance, Quran reading, prayer times and tasbih.** It is an evolution of [Azkar](https://github.com/ahmed-samir-alayan/azkar-store), built as an ongoing charity dedicated to deceased Muslims.

- Mushaf reading, recitation, reading tracking and bookmarks.
- On-device prayer time calculations and Hijri calendar.
- Floating and quick dhikr, library and saved items, tasbih and configurable reminders, including supported AI reply waits.
- Interactive guidance, four appearances (YAN Dark, YAN Light, Black & Gold and Telegram Paper), Arabic by default and optional English.

### Develop

Clone this repository, open `chrome://extensions`, enable Developer mode, choose **Load unpacked**, and select `mueen/`. Chrome 116+ is required. Reload after changes. The command sequence above builds an offline preview and a public development ZIP, then checks the package and worker. Use feature branches and pull requests; run real Chrome tests before a release. The Quran screenshot depicts the full candidate with optional annotation colors; this public build intentionally omits that table. See [source status](SOURCE-STATUS.md) for the optional annotation data and the distinction from the full private release. The Store may continue to show Azkar until version 2 is approved and distributed.

Contributions and feedback are welcome. Respect Quran text integrity, source attribution, and each third-party license. Original code is MIT licensed, copyright **Eng. Ahmed Samir**; retain the copyright and license notice. Third-party content is governed separately. See [privacy policy](https://ahmed-samir-alayan.github.io/mueen/Privacy-Policy.html), [third-party notices](THIRD-PARTY.md) and [the Chrome Web Store listing](https://chromewebstore.google.com/detail/libagpbppfgncllgoakcnfcoalfohijm).
