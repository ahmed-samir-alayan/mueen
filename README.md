<div align="center">
  <a href="https://github.com/ahmed-samir-alayan/mueen/raw/refs/heads/main/docs/promotional/mueen-sunbreak.gif"><img src="https://github.com/ahmed-samir-alayan/mueen/raw/refs/heads/main/docs/promotional/mueen-sunbreak.webp" alt="مُعين — معين على ما يعينك، لوحة زيتية بأمواج متحركة وسحب وانعكاس الشمس." width="100%"></a>

  # مُعين — Mueen

  **مُعينٌ على ما يُعينك.**

  صدقة جارية على نية أموات المسلمين، وعونٌ على ذكر الله وقراءة القرآن والمحافظة على الصلاة أثناء التصفّح.

  [Chrome Web Store](https://chromewebstore.google.com/detail/libagpbppfgncllgoakcnfcoalfohijm) · [الخصوصية](https://ahmed-samir-alayan.github.io/mueen/Privacy-Policy.html) · [English](#english) · [الإبلاغ عن مشكلة](https://github.com/ahmed-samir-alayan/mueen/issues)
</div>

## ما هو مُعين؟

مُعين إضافة مفتوحة المصدر لمتصفح Chrome، تجمع القرآن الكريم ومواقيت الصلاة والذكر والمسبحة والتذكيرات في تجربة واحدة هادئة تحترم اختيارات المسلم وخصوصيته، وتعينه على اغتنام أوقات التصفّح.

### المزايا

- **المصحف:** القراءة بالصفحة أو الآية، البحث في فهرس السور، العلامات واستئناف القراءة، التلاوة وتتبعها، وألوان التجويد الإرشادية الاختيارية.
- **مواقيت الصلاة والتقويم:** حساب المواقيت على الجهاز بعد اختيار الموقع، متابعة الصلاة القادمة، تذكيرات الصلاة والتقويم الهجري والميلادي.
- **الأذكار:** بطاقة عائمة، ذكر سريع، مكتبة للقراءة والبحث والمحفوظات والأذكار الشخصية.
- **المسبحة والتذكيرات:** عداد تسبيح وإعدادات تذكير مرنة، وذكر أثناء انتظار الردود على مواقع الذكاء الاصطناعي المدعومة.
- **التخصيص ودليل مُعين:** دليل تفاعلي خطوة بخطوة، إعدادات قابلة للاستعادة، ومظاهر اليان الداكن والفاتح والأسود والذهبي وورق البرقية. العربية افتراضية والإنجليزية اختيارية.

## لقطات من الإضافة

<p align="center"><img src="docs/screenshots/01-purpose.png" alt="الرئيسية والمكتبة" width="49%"> <img src="docs/screenshots/02-mushaf.png" alt="المصحف والتلاوة" width="49%"></p>
<p align="center"><img src="docs/screenshots/03-prayer.png" alt="الصلاة والتقويم والتخصيص" width="49%"> <img src="docs/screenshots/04-dhikr.png" alt="الأذكار والبطاقة العائمة والدليل" width="49%"></p>
<p align="center"><img src="docs/screenshots/05-themes.png" alt="المظاهر الأربعة" width="75%"></p>

## التثبيت والتطوير

يمكن تثبيت مُعين من [متجر Chrome](https://chromewebstore.google.com/detail/libagpbppfgncllgoakcnfcoalfohijm)، أو تشغيله محليًا من المصدر.

للتطوير المحلي (Chrome 116+):

1. استنسخ المستودع بالأمر أدناه.
2. افتح `chrome://extensions`، فعّل **Developer mode**، ثم اختر **Load unpacked** وحدّد المجلد `mueen/` داخل المستودع.
3. بعد التعديل، اضغط **Reload** من صفحة الإضافات. استخدم ملف المعاينة للاختبارات السريعة وChrome الحقيقي لاختبار الصلاحيات والتثبيت والترقية.

وإذا كانت لديك حزمة ZIP، فكّ الضغط عنها واختر المجلد الذي يحتوي على `manifest.json` في **Load unpacked**.

**التوافق:** الإصدار الحالي مختبَر على Chrome للكمبيوتر. يمكن تجربة الحزمة على المتصفحات المبنية على Chromium، مثل Edge وBrave، لكن لم يُتحقق من كل وظائفها عليها. لا توجد حزمة معتمدة لـFirefox أو Safari.

### البناء والاختبارات

المتطلبات: Python 3.9+ وNode.js 20+. لا يلزم تنزيل تبعيات للبناء الأساسي أو اختبارات الحزمة والعامل.

```sh
git clone https://github.com/ahmed-samir-alayan/mueen.git
cd mueen
python3 tools/build.py
python3 tests/package.test.py
node tests/worker.test.mjs "$PWD/mueen" final
python3 tests/tajweed-contrast.py
```

- `dist/Mueen-V2.html`: معاينة مستقلة ببيئة Chrome محاكاة.
- `dist/Mueen-Chrome.zip`: حزمة Manifest V3 قابلة لإعادة البناء من المصدر؛ لا تُرفع إلى المتجر قبل اعتماد إصدارها.
- [اختبارات الواجهة والتكامل](tests/README.md): تشمل تشغيل Playwright/Chromium الاختياري واختبارات المصحف والبطاقة والإعدادات.

### هيكل المشروع

| المسار | المسؤولية |
|---|---|
| `mueen/` | إضافة Chrome الفعلية: الواجهات، العامل، البيانات والموارد |
| `mueen/popup/` و`mueen/content/` | النافذة واللوحة الجانبية والبطاقة داخل صفحات الويب |
| `mueen/mushaf/` | قارئ المصحف والتلاوة والبيانات المرخصة |
| `mueen/worker.js` و`features-service.js` | الخلفية والتذكيرات والتخزين والتنسيق بين أجزاء الإضافة |
| `tools/` و`tests/` | بناء الحزمة والمعاينة واختبارات الانحدار |
| `docs/` | الصور والهوية المرئية |

## الخصوصية والمساهمة

لا يحتاج مُعين إلى حساب خاص به ولا يحتوي على إعلانات أو تحليلات تتبع. تُعالج وظائف التذكير على الجهاز، وقد يزامن Chrome بعض التفضيلات. تتطلب التلاوة اتصالًا بمزودي الصوت؛ انظر [سياسة الخصوصية](https://ahmed-samir-alayan.github.io/mueen/Privacy-Policy.html) للتفاصيل الدقيقة والأذونات.

نرحب بالاقتراحات والتصحيحات عبر [Issues](https://github.com/ahmed-samir-alayan/mueen/issues) والمساهمات عبر Pull Requests. راجع [إرشادات المساهمة](CONTRIBUTING.md) و[سجل التغييرات](CHANGELOG.md). نرحّب خصوصًا بملاحظات أحكام التجويد مع اسم السورة ورقم الآية والحكم المعني؛ الألوان إرشادية منتقاة آليًا ولم تُراجع جميع مواضعها من مختص. يجب الحفاظ على النص القرآني وتشكيله ومصادر الأذكار.

## الترخيص والنسب

الكود الأصلي للمشروع متاح بترخيص [MIT](LICENSE)، باسم **Eng. Ahmed Samir**. يمكن استخدامه وتعديله وإعادة توزيعه مع الإبقاء على إشعار حقوق النشر والترخيص. يُضمَّن الترخيص أيضًا داخل حزمة الإضافة لضمان بقاء النسب عند التوزيع المستقل. للقرآن والتفاسير والخطوط وبيانات التوقيت والتجويد وغيرها تراخيص مستقلة؛ راجع [THIRD-PARTY.md](THIRD-PARTY.md) و[حالة المصدر](SOURCE-STATUS.md).

---

## English

<img src="docs/promotional/en-marquee.png" alt="Mueen — Your companion in remembrance" width="100%">

**Mueen is an open-source Chrome extension for daily remembrance, Quran reading, prayer times and tasbih.** It brings these practices together in a calm browsing experience that respects personal preferences and privacy. Mueen is an ongoing charity dedicated to deceased Muslims.

- Mushaf reading by page or ayah, surah index search, bookmarks, recitation and optional Tajweed color guidance.
- On-device prayer times, configurable reminders, and Hijri/Gregorian calendars.
- Floating dhikr card, quick dhikr, tasbih, library, saved and personal entries, and reminders during supported AI reply waits.
- Interactive guided tours, category-specific reset controls, four appearances (YAN Dark, YAN Light, Black & Gold, Telegram Paper), and Arabic/English interfaces.

<p align="center"><img src="docs/screenshots/en/01-purpose.png" alt="Home and library" width="49%"> <img src="docs/screenshots/en/02-mushaf.png" alt="Mushaf" width="49%"></p>
<p align="center"><img src="docs/screenshots/en/03-prayer.png" alt="Prayer and customization" width="49%"> <img src="docs/screenshots/en/04-dhikr.png" alt="Dhikr and guided tours" width="49%"></p>
<p align="center"><img src="docs/screenshots/en/05-themes.png" alt="Four appearances" width="75%"></p>

### Install and develop

Install Mueen from the [Chrome Web Store](https://chromewebstore.google.com/detail/libagpbppfgncllgoakcnfcoalfohijm), or run it locally from the source.

For development, clone the repository, open `chrome://extensions` in Chrome 116+, enable **Developer mode**, choose **Load unpacked**, and select `mueen/`. For an extension ZIP, extract it first and select the folder containing `manifest.json`. Reload after changes. The desktop Chrome build is tested; Chromium-based browsers such as Edge and Brave may work but are not fully verified. Firefox and Safari do not have supported builds yet. Run the build commands above with Python 3.9+ and Node.js 20+. They produce an offline preview and a reproducible extension ZIP. See [test instructions](tests/README.md), [contributing guide](CONTRIBUTING.md) and [changelog](CHANGELOG.md).

### Privacy, feedback and license

Mueen uses no developer account, ads or analytics trackers. Reminder processing is local; Chrome may sync certain preferences, and recitation streams from its providers. Read the [privacy policy](https://ahmed-samir-alayan.github.io/mueen/Privacy-Policy.html) for details. Report bugs and suggestions in [GitHub Issues](https://github.com/ahmed-samir-alayan/mueen/issues), including possible Tajweed corrections (surah, ayah, rule). The optional hints are automated selections, not a complete specialist-reviewed edition. Original software is [MIT licensed](LICENSE), copyright **Eng. Ahmed Samir**. The license is also included in the extension package; third-party content has independent terms listed in [THIRD-PARTY.md](THIRD-PARTY.md) and [SOURCE-STATUS.md](SOURCE-STATUS.md).

---

### تاريخ المشروع · Project history

بدأت رحلة مُعين بمشروع [أذكار (Azkar)](https://github.com/ahmed-samir-alayan/azkar-store)، ثم تطوّرت إلى المشروع الحالي.

Mueen grew from this earlier project into the broader extension it is today.
