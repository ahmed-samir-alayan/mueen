
(function (A) {
  "use strict";

  const cities = [
    ["القاهرة","Cairo","مصر","Egypt",30.0444,31.2357,"Africa/Cairo"],
    ["الإسكندرية","Alexandria","مصر","Egypt",31.2001,29.9187,"Africa/Cairo"],
    ["الجيزة","Giza","مصر","Egypt",30.0131,31.2089,"Africa/Cairo"],
    ["المنصورة","Mansoura","مصر","Egypt",31.04,31.3785,"Africa/Cairo"],
    ["طنطا","Tanta","مصر","Egypt",30.7865,31.0004,"Africa/Cairo"],
    ["أسيوط","Asyut","مصر","Egypt",27.18,31.1837,"Africa/Cairo"],
    ["الأقصر","Luxor","مصر","Egypt",25.6872,32.6396,"Africa/Cairo"],
    ["أسوان","Aswan","مصر","Egypt",24.0889,32.8998,"Africa/Cairo"],
    ["مكة","Mecca","السعودية","Saudi Arabia",21.4225,39.8262,"Asia/Riyadh"],
    ["المدينة","Medina","السعودية","Saudi Arabia",24.4672,39.6111,"Asia/Riyadh"],
    ["الرياض","Riyadh","السعودية","Saudi Arabia",24.7136,46.6753,"Asia/Riyadh"],
    ["جدة","Jeddah","السعودية","Saudi Arabia",21.4858,39.1925,"Asia/Riyadh"],
    ["دبي","Dubai","الإمارات","United Arab Emirates",25.2048,55.2708,"Asia/Dubai"],
    ["أبوظبي","Abu Dhabi","الإمارات","United Arab Emirates",24.4539,54.3773,"Asia/Dubai"],
    ["الدوحة","Doha","قطر","Qatar",25.2854,51.531,"Asia/Qatar"],
    ["الكويت","Kuwait City","الكويت","Kuwait",29.3759,47.9774,"Asia/Kuwait"],
    ["عمّان","Amman","الأردن","Jordan",31.9539,35.9106,"Asia/Amman"],
    ["بغداد","Baghdad","العراق","Iraq",33.3152,44.3661,"Asia/Baghdad"],
    ["بيروت","Beirut","لبنان","Lebanon",33.8938,35.5018,"Asia/Beirut"],
    ["القدس","Jerusalem","فلسطين","Palestine",31.7683,35.2137,"Asia/Jerusalem"],
    ["تونس","Tunis","تونس","Tunisia",36.8065,10.1815,"Africa/Tunis"],
    ["الجزائر","Algiers","الجزائر","Algeria",36.7538,3.0588,"Africa/Algiers"],
    ["الرباط","Rabat","المغرب","Morocco",34.0209,-6.8416,"Africa/Casablanca"],
    ["الدار البيضاء","Casablanca","المغرب","Morocco",33.5731,-7.5898,"Africa/Casablanca"],
    ["الخرطوم","Khartoum","السودان","Sudan",15.5007,32.5599,"Africa/Khartoum"],
    ["إسطنبول","Istanbul","تركيا","Türkiye",41.0082,28.9784,"Europe/Istanbul"],
    ["لندن","London","المملكة المتحدة","United Kingdom",51.5072,-0.1276,"Europe/London"],
    ["باريس","Paris","فرنسا","France",48.8566,2.3522,"Europe/Paris"],
    ["برلين","Berlin","ألمانيا","Germany",52.5200,13.4050,"Europe/Berlin"],
    ["نيويورك","New York","الولايات المتحدة","United States",40.7128,-74.0060,"America/New_York"],
    ["تورونتو","Toronto","كندا","Canada",43.6532,-79.3832,"America/Toronto"],
    ["كراتشي","Karachi","باكستان","Pakistan",24.8607,67.0011,"Asia/Karachi"],
    ["كوالالمبور","Kuala Lumpur","ماليزيا","Malaysia",3.139,101.6869,"Asia/Kuala_Lumpur"],
    ["جاكرتا","Jakarta","إندونيسيا","Indonesia",-6.2088,106.8456,"Asia/Jakarta"]
  ];
  const zoneCache = new Map();
  function validZone(zone) {
    if (typeof zone !== "string" || !/^(UTC|[A-Za-z][\w+-]*(?:\/[\w+-]+)+)$/.test(zone) || zone.length > 80) return "";
    try { return Intl.DateTimeFormat("en", {timeZone:zone}).resolvedOptions().timeZone; }
    catch { return ""; }
  }
  function zoneOf(settings) {
    return validZone(settings.prayerZone) || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  }
  function printer(zone) {
    if (!zoneCache.has(zone)) {
      if (zoneCache.size >= 40) zoneCache.delete(zoneCache.keys().next().value);
      zoneCache.set(zone, new Intl.DateTimeFormat("en-GB-u-ca-gregory-nu-latn", {
        timeZone:zone, year:"numeric", month:"2-digit", day:"2-digit", hour:"2-digit", minute:"2-digit", hourCycle:"h23"
      }));
    }
    return zoneCache.get(zone);
  }
  function zoned(date, zone) {
    return Object.fromEntries(printer(zone).formatToParts(date).map(v => [v.type,v.value]));
  }
  function cityDay(now, zone, offset = 0) {
    const { year, month, day } = zoned(now, zone);
    // Adhan accepts a Date as a calendar-day carrier. The resulting prayer instants are UTC-based.
    return new Date(+year, +month - 1, +day + offset, 12);
  }
  function cityClock(date, zone) {
    const { hour, minute } = zoned(date, zone);
    return hour + ":" + minute;
  }
  function offsets(settings) {
    return Object.fromEntries(A.PRAYERS.map(name => {
      const n = settings.prayerOffsets?.[name];
      return [name, Number.isInteger(n) && Math.abs(n) <= 60 ? n : 0];
    }));
  }
  function prayerRules(settings) {
    return Object.fromEntries(A.PRAYERS.map(name => {
      const value = settings.prayerRules?.[name];
      return [name, { at: value?.at !== false, early: [5,10,15,30].includes(value?.early) ? value.early : 0 }];
    }));
  }

  const originalDay = A.calculatePrayerDay;
  if (originalDay) {
    A.calculatePrayerDay = function (settings, now = new Date(), offset = 0) {
      const zone = zoneOf(settings);
      const date = cityDay(now, zone, offset);
      const result = originalDay(settings, date);
      if (!result) return null;
      const tweaks = offsets(settings);
      const timestamps = Object.fromEntries(Object.entries(result.timestamps).map(([name, ts]) => [name, ts + (tweaks[name] || 0) * 60000]));
      const format = values => Object.fromEntries(Object.entries(values).map(([name, ts]) => [name, cityClock(new Date(ts), zone)]));
      return { ...result, date:A.dateKey(date), zone, timestamps, timings:format(timestamps), original:format(result.timestamps) };
    };
    A.scheduledPrayer = function (settings, now = new Date()) {
      const queue = [-1,0,1].flatMap(offset => {
        const day = A.calculatePrayerDay(settings, now, offset);
        return day ? A.PRAYERS.map(name => ({
          name, ar:A.PRAYER_AR[name], time:day.timings[name], ts:day.timestamps[name], tomorrow:offset > 0
        })) : [];
      });
      const next = queue.filter(v => v.ts > +now).sort((a,b) => a.ts - b.ts)[0];
      return next ? { ...next, minutesUntil:Math.ceil((next.ts - +now) / 60000) } : null;
    };
  }

  function prayerAlerts(settings, now = new Date()) {
    if (settings.enabled === false || !settings.prayerEnabled) return [];
    const rules = prayerRules(settings);
    const items = [];
    for (const d of [-1,0,1]) {
      const plan = A.calculatePrayerDay(settings, now, d);
      if (!plan) continue;
      for (const prayer of A.PRAYERS) {
        const { at, early } = rules[prayer];
        for (const [kind, offset] of [["at", at ? 0 : null], ["early",early || null]]) {
          if (offset === null) continue;
          const due = plan.timestamps[prayer] - offset * 60000;
          const signature = [plan.date, prayer, kind].join("/");
          items.push({ id:"prayer/" + signature, kind:"prayer", prayer, phase:kind, lead:offset, due });
        }
      }
    }
    return items.sort((a,b) => a.due - b.due);
  }

  function nextPrayerCue(settings, now = new Date()) {
    if (!settings.enabled || !settings.prayerEnabled || !settings.prayerCueEnabled) return null;
    const time = +now;
    const lead = settings.prayerCueLead * 60000;
    const queue = [-1,0,1].flatMap(offset => {
      const day = A.calculatePrayerDay(settings, now, offset);
      if (!day) return [];
      return A.PRAYERS.map(name => {
        const ts = day.timestamps[name];
        const due = ts - lead;
        return {id:day.date + "/" + name, name, ts, due, expires:Math.min(ts, due + 90000)};
      });
    });
    return queue.filter(slot => Number.isFinite(slot.due) && time < slot.expires)
      .sort((a,b) => a.due - b.due)[0] || null;
  }
  A.nextPrayerCue = nextPrayerCue;

  const REMINDERS_KEY = "mueen_reminder_activity";
  const REMINDER_HISTORY_DAYS = 7;
  const REMINDER_HISTORY_VISIBLE = 12;
  const validStates = new Set(["deferred","displayed","submitted","opened","read","skipped","expired","failed"]);
  const validKinds = new Set(["card","quick","prayer","system"]);
  function reminderActivity(raw, now = Date.now()) {
    const seen = new Set();
    return (Array.isArray(raw) ? raw : []).filter(row => {
      if (typeof row?.id !== "string" || !validStates.has(row.state) || !validKinds.has(row.kind) ||
        !Number.isFinite(row.due) || now - row.due > REMINDER_HISTORY_DAYS * 86400000 || seen.has(row.id)) return false;
      seen.add(row.id);
      return true;
    }).map(row => ["deferred","opened"].includes(row.state) && ["card","quick"].includes(row.kind) && now > row.expires ? { ...row, state:"expired", reason:"expired" } : row).slice(0,40);
  }
  function recordReminder(raw, event, now = Date.now()) {
    const rows = reminderActivity(raw, now);
    if (typeof event?.id !== "string" || !validKinds.has(event.kind) || !validStates.has(event.state)) return rows;
    const old = rows.find(row => row.id === event.id);
    if (old && ["read","skipped","expired"].includes(old.state)) return rows;
    const eventDue = old?.due ?? event.due ?? now;
    const next = {
      id:event.id.slice(0,130), kind:event.kind, due:eventDue, updated:now,
      expires:event.expires ?? old?.expires ?? eventDue + 2 * 3600000,
      state:event.state, reason:event.reason || "", entryId:event.entryId ?? old?.entryId, text:event.text ?? old?.text,
      prayer:event.prayer ?? old?.prayer, phase:event.phase ?? old?.phase
    };
    return [next, ...rows.filter(row => row.id !== next.id)].map(row =>
      next.state === "deferred" && row !== next && row.kind === next.kind && row.state === "deferred" ?
        { ...row, state:"expired", reason:"superseded" } : row
    ).slice(0,40);
  }
  function cardReminder(settings, local, now = Date.now()) {
    const options = A.rotationFor(settings, new Date(now));
    const pool = A.rotationEntries(options.categories);
    const list = settings.activeCategory === "all" ? A.generalChoices(pool, local[A.GENERAL_CYCLE_KEY]).starts : pool;
    return A.resumeFloating(pool,local[A.FLOATING_PROGRESS_KEY]) || A.pickStart(list, [])?.id;
  }
  const reminderWindow = (settings, now, span = 0) => {
    const interval = Math.max(span, (settings.cardIntervalMinutes || 5) * 60000);
    return Math.floor(now / interval);
  };
  const alertWindow = event => event.phase === "early" ? 120000 : 300000;
  Object.assign(A, { cities, validZone, zoneOf, cityClock, offsets, prayerRules, prayerAlerts,
    REMINDERS_KEY, REMINDER_HISTORY_DAYS, REMINDER_HISTORY_VISIBLE, reminderActivity, recordReminder, cardReminder, reminderWindow, alertWindow });
})(globalThis.AZKAR);

(function (A) {
  "use strict";

  A.prayerTimingsForDate = (settings, date = new Date()) => A.calculatePrayerDay(settings,date)?.timings || null;
  A.dailySessionCategory = (settings, now = new Date()) => {
    const times = A.calculatePrayerDay(settings,now)?.timestamps;
    if (times) return +now >= times.Fajr && +now < times.Asr ? "morning" : "evening";
    return now.getHours() >= 5 && now.getHours() < 16 ? "morning" : "evening";
  };

  if (A.reminderAt) A.systemAlerts = function (settings, now = new Date()) {
    if (!settings.enabled || !settings.systemNotifications) return [];
    const events = [];
    for (const offset of [-1,0,1]) {
      const date = A.civilDay(now,offset);
      const key = A.dateKey(date);
      const tomorrow = A.civilDay(date,1);
      const fasting = settings.categories.fasting ? A.fastingReasons(tomorrow,settings) : [];
      const occasion = settings.occasionNotifications ? A.occasionOn(date, settings.hijriOffset) : null;
      const asEvent = (prayer,time,eligible,detail) => {
        const due = A.reminderAt(date,time);
        if (eligible && Number.isFinite(due)) events.push({id:"system/"+key+"/"+prayer,kind:"system",prayer,due,detail});
      };
      asEvent("morning",settings.morningTime,settings.categories.morning && settings.completed?.morning !== key);
      asEvent("evening",settings.eveningTime,settings.categories.evening && settings.completed?.evening !== key);
      asEvent("fasting",settings.fastingReminders.reminderTime,fasting.length,fasting.join(" · "));
      asEvent("kahf",settings.kahfTime,settings.fridayKahf && date.getDay() === 5);
      asEvent("occasion",settings.occasionTime,occasion,occasion?.[settings.lang]);
    }
    return events.sort((a,b) => a.due - b.due);
  };
})(globalThis.AZKAR);

