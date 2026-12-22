(function (global) {
  "use strict";

  const A = global.AZKAR;
  const { CalculationMethod, CalculationParameters, Coordinates, PrayerTimes } = global.adhan;
  const methods = {
    1: CalculationMethod.Karachi, 2: CalculationMethod.NorthAmerica,
    3: CalculationMethod.MuslimWorldLeague, 4: CalculationMethod.UmmAlQura,
    5: CalculationMethod.Egyptian, 8: () => new CalculationParameters("Other", 19.5, 0, 90),
    9: CalculationMethod.Kuwait, 10: CalculationMethod.Qatar,
    12: () => new CalculationParameters("Other", 12, 12), 13: CalculationMethod.Turkey
  };
  const entries = ["Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"];
  const days = new Map();
  const clock = date => [date.getHours(), date.getMinutes()].map(n => String(n).padStart(2, "0")).join(":");

  A.calculatePrayerDay = function (settings, date = new Date()) {
    if (!settings.prayerEnabled || !Number.isFinite(settings.prayerLat) || !Number.isFinite(settings.prayerLng)) return null;
    const noon = new Date(date);
    noon.setHours(12, 0, 0, 0);
    const key = [noon.getTime(), Intl.DateTimeFormat().resolvedOptions().timeZone,
      settings.prayerLat, settings.prayerLng, settings.prayerMethod].join("|");
    if (days.has(key)) return days.get(key);

    const params = (methods[settings.prayerMethod] || methods[5])();
    const compute = latitude => {
      const times = new PrayerTimes(new Coordinates(latitude, settings.prayerLng), noon, params);
      return entries.map(name => [name, times[name.toLowerCase()]]);
    };
    const ordered = values => values.every(([, time], i) => Number.isFinite(time?.getTime()) && (!i || time > values[i - 1][1]));
    let values = compute(settings.prayerLat);
    const estimated = !ordered(values);
    if (estimated) {
      const north = Math.sign(settings.prayerLat);
      for (let latitude = Math.abs(settings.prayerLat) - 1; latitude >= 48; latitude--) {
        values = compute(north * latitude);
        if (ordered(values)) break;
      }
      if (!ordered(values)) return null;
    }
    const day = {
      timings: Object.fromEntries(values.map(([name, time]) => [name, clock(time)])),
      timestamps: Object.fromEntries(values.map(([name, time]) => [name, time.getTime()])), estimated
    };
    if (days.size >= 8) days.delete(days.keys().next().value);
    days.set(key, day);
    return day;
  };
})(globalThis);
