# Contributing / المساهمة

Thank you for helping improve مُعين (Mueen). The project is an ongoing charity; prioritize accuracy, accessibility, privacy and a calm reading experience over adding features.

## Workflow

1. Open an issue describing the problem or proposed change; check existing issues first.
2. Fork or create a feature branch from `main`. Keep changes focused and avoid unrelated formatting changes.
3. Build and run the checks in [tests/README.md](tests/README.md). Test affected behavior in actual Chrome when the change involves permissions, reminders, audio, extensions APIs or migration. Check Arabic and English and affected themes for interface changes.
4. Open a pull request with a short description, test evidence and screenshots where relevant. Never include credentials, user data, raw API downloads or generated `dist/` files.

## Quran, dhikr and third-party content

- Do not alter Quran text or diacritics. Report possible Tajweed corrections with surah, ayah, rule, a reliable reference and the observed behavior. Optional highlights are guidance, not an authoritative substitute for a qualified teacher.
- Verify the source and redistribution terms of religious content, fonts and assets before adding them. Preserve credits and the copyright notices; see [THIRD-PARTY.md](THIRD-PARTY.md).
- Report security and privacy concerns without publishing personal information, credentials or sensitive reproduction data.

## Release workflow

Maintain versioning in `mueen/manifest.json`; build from a reviewed source tree. Confirm clean installation, upgrade from the published version, permission descriptions and local data preservation in real Chrome before submitting. The Store ZIP is generated, not committed.

نرحّب بمساهماتكم واقتراحاتكم. يُرجى الحفاظ على النص القرآني ومصادر الأذكار وخصوصية المستخدم، وتوثيق الاختبارات قبل إرسال أي تعديل. الكود الأصلي متاح وفق رخصة MIT، والمحتوى الخارجي وفق تراخيصه المستقلة.
