
(function (global) {
  "use strict";

  const limit = 2 * 1024 * 1024;
  const groups = {
    preferences: ["azkar_settings"],
    bookmarks: ["azkar_saved", "azkar_mushaf_position", "azkar_mushaf_bookmark"],
    personal: ["azkar_personal_entries"],
    progress: ["azkar_beads", "azkar_reading_history", "azkar_session_morning",
      "azkar_session_evening", "azkar_floating_progress", "azkar_general_cycle"]
  };
  const syncKeys = new Set(["azkar_settings", "azkar_saved"]);
  const areaOf = key => syncKeys.has(key) ? "sync" : "local";
  const hiddenSettings = new Set(["focusUntil","completed","excludedSites","prayerLat","prayerLng",
    "prayerCity","prayerCityEn","prayerZone","prayerPlace","prayerDate","prayerTimings","prayerTomorrow","prayerConfig"]);
  const identifier = value => typeof value === "string" && /^[a-zA-Z0-9_-]{1,100}$/.test(value);
  const plain = value => value !== null && typeof value === "object" && !Array.isArray(value);
  const date = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
  const count = value => Number.isSafeInteger(value) && value >= 0;
  const allowed = (value, names) => plain(value) && Object.keys(value).every(key => names.includes(key));

  function safe(value, depth = 0) {
    if (depth > 8) return false;
    if (value === null || typeof value === "boolean") return true;
    if (typeof value === "number") return Number.isFinite(value);
    if (typeof value === "string") return value.length <= 4800;
    if (Array.isArray(value)) return value.length <= 2500 && value.every(item => safe(item, depth + 1));
    return plain(value) && Object.keys(value).length <= 2500 && Object.entries(value).every(([key, item]) =>
      key.length <= 100 && !["__proto__","constructor","prototype"].includes(key) && safe(item, depth + 1));
  }

  function preferenceKeys(A) {
    return Object.keys(A.normalizeSettings({})).filter(key => !hiddenSettings.has(key))
      .concat(["prayerOffsets","prayerRules","prayerSound"]);
  }

  const preferenceRanges = {
    pagesEvery:[1,100], reappearMinutes:[0,600], autoCollapseSeconds:[0,300],
    cardIntervalMinutes:[1,600], quickDuration:[1,30], hijriOffset:[-2,2]
  };

  function validPreferences(A, value) {
    if (!allowed(value, preferenceKeys(A))) return false;
    const defaults = A.normalizeSettings({});
    return Object.entries(value).every(([key, item]) => {
      if (Object.hasOwn(preferenceRanges,key) || key === "quickInterval") {
        const [min,max] = preferenceRanges[key] || [A.QUICK_INTERVAL_MIN,A.QUICK_INTERVAL_MAX];
        return Number.isInteger(item) && item >= min && item <= max;
      }
      if (key === "prayerMethod") return Number.isInteger(item) && Object.hasOwn(A.PRAYER_METHODS,item);
      if (["morningTime","eveningTime","kahfTime","occasionTime"].includes(key)) return A.parseReminderTime(item) === item;
      if (key === "prayerOffsets") return allowed(item,A.PRAYERS) && Object.values(item).every(n => Number.isInteger(n) && Math.abs(n) <= 60);
      if (key === "prayerRules") return allowed(item,A.PRAYERS) && Object.values(item).every(rule =>
        allowed(rule,["at","early"]) && typeof rule.at === "boolean" && [0,5,10,15,30].includes(rule.early));
      if (key === "aiWaitMode") return ["varied","dhikr","quran","tasbih","card"].includes(item);
      if (key === "aiWaitDelay") return Number.isInteger(item) && item >= 0 && item <= 300;
      if (key === "aiWaitRepeat") return Number.isInteger(item) && item >= 0 && item <= 900;
      if (key === "prayerCueLead") return Number.isInteger(item) && item >= 1 && item <= 60;
      if (key === "prayerSound") return typeof item === "boolean";
      if (plain(defaults[key])) return allowed(item, Object.keys(defaults[key])) &&
        Object.entries(item).every(([sub,v]) => sub === "reminderTime" ? A.parseReminderTime(v) === v : typeof v === typeof defaults[key][sub]);
      return typeof item === typeof defaults[key];
    });
  }

  function validRecord(A, key, value) {
    if (value === null) return !syncKeys.has(key);
    const verse = n => Number.isInteger(n) && n >= 0 && n < A.mushaf.VERSES;
    const counts = (obj, keys) => allowed(obj,keys) && Object.values(obj).every(count);
    const phrases = Object.keys(A.BEAD_PHRASES);
    switch (key) {
      case "azkar_settings": return validPreferences(A, value);
      case "azkar_saved": return Array.isArray(value) && value.every(item =>
        typeof item === "string" ? identifier(item) : plain(item) && identifier(item.id) &&
        (item.text === undefined || typeof item.text === "string") &&
        (item.count === undefined || count(item.count)));
      case "azkar_personal_entries": return Array.isArray(value) && value.every(item => {
        if (!allowed(item,["id","text","title","meaning","count","source","reference","category","floating","sourceKind"])) return false;
        return Boolean(A.changePersonal([], "create", item));
      });
      case "azkar_mushaf_position": return allowed(value,["ayah","bookmark","mode","scale","tajweed"]) &&
        verse(value.ayah) && (value.bookmark == null || verse(value.bookmark)) &&
        ["page","verse"].includes(value.mode) && Number.isInteger(value.scale) && !!A.mushaf.ZOOM_LEVELS[value.scale] &&
        typeof value.tajweed === "boolean";
      case "azkar_mushaf_bookmark": return verse(value);
      case "azkar_beads": return allowed(value,["totals","days","sessionStarts"]) &&
        counts(value.totals || {},phrases) && plain(value.days || {}) &&
        Object.entries(value.days || {}).every(([key,v]) => date(key) && counts(v,phrases)) &&
        allowed(value.sessionStarts || {}, phrases) && Object.values(value.sessionStarts || {}).every(v =>
          allowed(v,["date","count"]) && date(v.date) && count(v.count));
      case "azkar_reading_history": return plain(value) && Object.entries(value).every(([key,items]) =>
        date(key) && Array.isArray(items) && items.every(identifier));
      case "azkar_session_morning":
      case "azkar_session_evening": return allowed(value,["date","entryId","index","length","count","target","finished","started"]) &&
        date(value.date) && identifier(value.entryId) && count(value.count) && count(value.target) && value.count <= value.target &&
        count(value.index) && count(value.length) && value.index < value.length &&
        typeof value.finished === "boolean" && typeof value.started === "boolean";
      case "azkar_floating_progress": return allowed(value, ["date","entries"]) && date(value.date) &&
        plain(value.entries) && Object.entries(value.entries).every(([id,n]) => identifier(id) && count(n) && n <= 999);
      case "azkar_general_cycle": return allowed(value,["completed","completedAt","last","seen"]) && count(value.completed) && (value.completedAt === null || count(value.completedAt)) && identifier(value.last) && Array.isArray(value.seen) && value.seen.every(identifier);
      default: return false;
    }
  }

  const ordered = value => Array.isArray(value) ? value.map(ordered) : plain(value) ?
    Object.fromEntries(Object.keys(value).sort().map(k => [k,ordered(value[k])])) : value;
  const equal = (a,b) => JSON.stringify(ordered(a)) === JSON.stringify(ordered(b));

  function exportBackup(A, areas, selected, sparse = false) {
    const data = {};
    for (const [group, keys] of Object.entries(groups)) {
      if (!selected.includes(group)) continue;
      const section = {};
      for (const key of keys) {
        let value = areas[areaOf(key)][key];
        if (sparse && value === undefined) continue;
        if (key === "azkar_settings") {
          const settings = A.normalizeSettings(value);
          value = Object.fromEntries(preferenceKeys(A).filter(k => Object.hasOwn(settings,k) &&
            validPreferences(A,{[k]:settings[k]})).map(k => [k,settings[k]]));
        }
        if (key === "azkar_mushaf_position" && value) value = A.mushaf.position(value);
        if (value !== undefined && safe(value) && validRecord(A,key,value)) section[key] = value;
      }
      data[group] = section;
    }
    return {format:"mueen-backup",schemaVersion:1,exportedAt:new Date().toISOString(),data};
  }

  function parseBackup(A, raw) {
    if (typeof raw !== "string" || new TextEncoder().encode(raw).length > limit) throw new Error("file-size");
    let file;
    try { file = JSON.parse(raw.replace(/^\uFEFF/,"")); } catch { throw new Error("invalid"); }
    if (file?.format !== "mueen-backup") throw new Error("invalid");
    if (Number.isInteger(file.schemaVersion) && file.schemaVersion > 1) throw new Error("future");
    if (file.schemaVersion !== 1 || !allowed(file,["format","schemaVersion","exportedAt","data"]) ||
        typeof file.exportedAt !== "string" || !/^\d{4}-\d{2}-\d{2}T/.test(file.exportedAt) ||
        !date(file.exportedAt.slice(0,10)) || !Number.isFinite(Date.parse(file.exportedAt)) ||
        !allowed(file.data,Object.keys(groups)) || !Object.keys(file.data).length || !safe(file.data)) throw new Error("invalid");
    for (const [group, section] of Object.entries(file.data)) {
      if (!allowed(section,groups[group]) || !Object.entries(section).every(([key,value]) => validRecord(A,key,value))) throw new Error("invalid");
    }
    return file;
  }

  function planBackup(A, areas, file, selected, decisions = {}) {
    const patches = {sync:{}, local:{}};
    const conflicts = [];
    const summary = {};
    const recordsExist = value => Array.isArray(value) ? value.length > 0 : plain(value) ? Object.keys(value).length > 0 : value != null;
    const conflict = (key, current, imported, label) => {
      conflicts.push({key,label});
      return Object.hasOwn(decisions,key) && decisions[key] === "backup" ? imported : current;
    };
    const mergeRecords = (key,current,imported) => {
      const id = item => typeof item === "string" ? item : item.id;
      const merged = new Map((current || []).map(item => [id(item),item]));
      for (const item of imported) {
        const recordId = id(item);
        const old = merged.get(recordId);
        if (!old) merged.set(recordId,item);
        else if (key === "azkar_personal_entries" && !equal(old,item)) {
          merged.set(recordId,conflict(key+"/"+recordId,old,item,item.title || item.text.slice(0,65)));
        }
      }
      return Array.from(merged.values());
    };
    for (const group of selected) {
      if (!Object.hasOwn(file.data,group) || Object.hasOwn(summary,group)) continue;
      const section = file.data[group];
      summary[group] = {items:0, changes:0};
      for (const [key, imported] of Object.entries(section)) {
        summary[group].items += Array.isArray(imported) ? imported.length : key === "azkar_settings" ? Object.keys(imported).length : +(imported !== null);
        const area = areaOf(key), current = areas[area][key];
        if (equal(current,imported)) continue;
        let next = imported;
        if (key === "azkar_settings") next = A.mergeSettings(current || {}, imported);
        else if (key === "azkar_saved" || key === "azkar_personal_entries") next = mergeRecords(key,current,imported);
        else if (key === "azkar_reading_history" && imported) {
          next = {...current};
          for (const [day,items] of Object.entries(imported)) next[day] = [...new Set([...(current?.[day] || []), ...items])];
          next = A.pruneReadingHistory(next);
        } else if (recordsExist(current)) next = conflict(key,current,imported,key);
        if (!equal(current,next)) {
          patches[area][key] = next;
          summary[group].changes++;
        }
      }
    }
    return {patches, summary, conflicts};
  }

  async function restoreBackup(A, io, message, areas) {
    const file = parseBackup(A,message.raw);
    const selected = Array.isArray(message.selected) ? message.selected : Object.keys(file.data);
    const plan = planBackup(A,areas,file,selected,plain(message.decisions) ? message.decisions : {});
    const stamp = await fingerprint(areas, plan, file);
    if (message.type === "MUEEN_BACKUP_PREVIEW") {
      return {ok:true, date:file.exportedAt, summary:plan.summary, conflicts:plan.conflicts, stamp};
    }
    if (message.stamp !== stamp) return {ok:false, reason:"changed"};
    const encoder = new TextEncoder();
    const bytes = ([key,value]) => encoder.encode(key + JSON.stringify(value)).length;
    const syncOnly = records => Object.hasOwn(records,"azkar_settings")
      ? {...records,azkar_settings:A.splitPrayerLocation(records.azkar_settings).sync} : records;
    const syncUpdates = Object.entries(syncOnly(plan.patches.sync));
    if (syncUpdates.some(record => bytes(record) > 8192) ||
        (syncUpdates.length && Object.entries(syncOnly({...areas.sync,...plan.patches.sync}))
          .reduce((sum,record) => sum + bytes(record),0) > 102400)) return {ok:false,reason:"quota"};
    const before = {sync:{},local:{}};
    const keys = {sync:Object.keys(plan.patches.sync),local:Object.keys(plan.patches.local)};
    for (const area of Object.keys(keys)) {
      for (const key of keys[area]) if (Object.hasOwn(areas[area],key)) before[area][key] = areas[area][key];
    }
    const applied = [];
    try {
      for (const area of ["sync","local"]) {
        if (!keys[area].length) continue;
        applied.push(area);
        await io.write(area,plan.patches[area]);
      }
    } catch {
      let recovery = true;
      for (const area of applied.reverse()) {
        try {
          if (Object.keys(before[area]).length) await io.write(area,before[area]);
          const absent = keys[area].filter(key => !Object.hasOwn(before[area],key));
          if (absent.length) await io.remove(area,absent);
        } catch { recovery = false; }
      }
      return {ok:false,reason:recovery ? "rolled-back" : "recovery", recovery:recovery ? undefined : exportBackup(A,before,selected,true)};
    }
    return {ok:true,summary:plan.summary};
  }

  async function fingerprint(areas, plan, file) {
    // Include every field a selected group can overwrite, even when the default keeps it.
    const incomingKeys = Object.keys(plan.summary).flatMap(group => groups[group]);
    const relevant = Object.fromEntries(incomingKeys.map(key => [key,areas[areaOf(key)][key]]));
    const payload = JSON.stringify(ordered({relevant,file,patches:plan.patches,selection:Object.keys(plan.summary)}));
    const bytes = new TextEncoder().encode(payload);
    if (!global.crypto.subtle) return payload;
    return Array.from(new Uint8Array(await global.crypto.subtle.digest("SHA-256",bytes)), b => b.toString(16).padStart(2,"0")).join("");
  }

  function cardEvent(A, settings, local, source) {
    const now = Date.now();
    if (settings.enabled === false || !A.hasCardEntries(settings)) return null;
    const interval = (settings.cardIntervalMinutes || 30) * 60000;
    if (["smart","timer"].includes(settings.frequency) && now - (local.azkar_lastshown || 0) < interval) return null;
    const id = "card/" + A.reminderWindow(settings,now);
    const existing = A.reminderActivity(local[A.REMINDERS_KEY]).find(row => row.id === id);
    const entryId = existing?.entryId || source?.entryId || A.cardReminder(settings,local,now);
    return entryId ? {id,kind:"card",due:now,entryId} : null;
  }

  function quickOffer(A,settings,state,now = Date.now()) {
    const result = A.nextQuickReminder(settings,state,now);
    if (!result.text) return result;
    const due = state?.due || now;
    const event = {id:"quick/"+due,kind:"quick",due,text:result.text,
      expires:now + Math.min(30 * 60000,settings.quickInterval * 1000)};
    return {...result,event,state:{...result.state,offer:event}};
  }

  async function handle(A, io, message, areas) {
    if (!message?.type?.startsWith("MUEEN_")) return null;
    const {local,sync} = areas;
    const settings = A.normalizeSettings(sync.azkar_settings,sync.azkar_focus_until);
    const read = () => A.reminderActivity(local[A.REMINDERS_KEY]);
    const record = event => io.write("local",{[A.REMINDERS_KEY]:A.recordReminder(local[A.REMINDERS_KEY],event)});
    switch (message.type) {
      case "MUEEN_PRAYER_CUE_CLAIM": {
        const now = Date.now();
        const slot = A.nextPrayerCue(settings, new Date(now));
        if (settings.focusUntil > now || !slot || slot.id !== message.id || now < slot.due) return {ok:false,reason:"unavailable"};
        const seen = Object.fromEntries(Object.entries(local.mueen_prayer_cues || {})
          .filter(([,entry]) => entry?.ts > now - 2 * 86400000));
        if (seen[slot.id]) return {ok:false,reason:"seen"};
        const token = crypto.randomUUID();
        await io.write("local",{mueen_prayer_cues:{...seen,[slot.id]:{ts:slot.ts,token}}});
        return {ok:true,slot,token};
      }
      case "MUEEN_PRAYER_CUE_RELEASE": {
        const seen = {...local.mueen_prayer_cues};
        if (typeof message.id !== "string" || typeof message.token !== "string" ||
            !Object.hasOwn(seen,message.id) || seen[message.id].token !== message.token) return {ok:false};
        delete seen[message.id];
        await io.write("local",{mueen_prayer_cues:seen});
        return {ok:true};
      }
      case "MUEEN_BACKUP_EXPORT": {
        const selected = Array.isArray(message.selected) ? message.selected : [];
        const file = exportBackup(A,areas,selected);
        return {ok:Object.keys(file.data).length > 0,file};
      }
      case "MUEEN_BACKUP_PREVIEW":
      case "MUEEN_BACKUP_APPLY":
        try { return await restoreBackup(A,io,message,areas); }
        catch (error) { return {ok:false,reason:["future","invalid","file-size"].includes(error.message) ? error.message : "write"}; }
      case "MUEEN_REMINDER_STATUS": {
        const reminders = read();
        const deferred = reminders.filter(row => ["deferred","opened"].includes(row.state) && (row.kind === "quick" ? row.text : A.findById(row.entryId)));
        const mute = sync.azkar_focus_until || 0;
        const alertSettings = {...settings,hijriConfirmation:local[A.HIJRI_CONFIRMATION_KEY]};
        const next = [...A.prayerAlerts(settings),...A.systemAlerts(alertSettings)]
          .filter(event => event.due > Math.max(Date.now(),mute)).sort((a,b) => a.due - b.due)[0];
        const nextQuick = settings.enabled && settings.quickEnabled && areas.session.quick?.due
          ? {kind:"quick",due:Math.max(areas.session.quick.due,settings.focusUntil,Date.now())} : null;
        const nextCard = settings.enabled && settings.frequency === "timer" && A.hasCardEntries(settings) ?
          Math.max(Date.now(), mute, (local.azkar_lastshown || 0) + settings.cardIntervalMinutes * 60000) : null;
        return {ok:true, reminders, deferred, next, nextCard, nextQuick, paused:Number(sync.azkar_focus_until) > Date.now(), disabled:!settings.enabled};
      }
      case "MUEEN_REMINDER_BLOCKED": {
        const reasons = ["busy","auth","fullscreen","paused","site","restricted","minimized"];
        if (!reasons.includes(message.reason)) return {ok:false};
        let event = cardEvent(A,settings,local);
        const now = Date.now();
        if (!event && settings.enabled && message.id === "card/"+A.reminderWindow(settings,now) &&
          now - (local.azkar_lastshown || 0) < 5000 && A.findById(message.entryId)) {
          event = {id:message.id,kind:"card",due:now,entryId:message.entryId};
        }
        if (event && !read().some(row => row.id === event.id)) {
          const rows = A.recordReminder(local[A.REMINDERS_KEY],{...event,state:"deferred",reason:message.reason});
          await io.write("local",{[A.REMINDERS_KEY]:rows});
          local[A.REMINDERS_KEY] = rows;
        }
        if (settings.enabled && (settings.quickEnabled || message.quick) && areas.session.quick?.due <= now) {
          const quick = quickOffer(A,settings,areas.session.quick,now);
          if (quick.event) {
            if (now - quick.event.due <= quick.retry) await record({...quick.event,state:"deferred",reason:message.reason});
            await io.write("session",{quick:quick.state});
          }
        }
        return {ok:true};
      }
      case "MUEEN_QUICK_OUTCOME": {
        const event = areas.session.quick?.offer;
        if (!event || message.id !== event.id || Date.now() > event.expires) return {ok:false};
        const old = read().find(row => row.id === event.id);
        if (!old || old.state === "deferred") await record({...event,state:message.shown ? "displayed" : "deferred",
          reason:message.shown ? "" : "busy"});
        return {ok:true};
      }
      case "MUEEN_REMINDER_DISPLAYED": {
        const entryId = message.entryId;
        if (!A.findById(entryId) || typeof message.id !== "string" || !/^card\/\d+$/.test(message.id)) return {ok:false};
        const event = /^card\/\d+$/.test(message.id) && Number(message.id.split("/")[1]);
        if (Math.abs(event - A.reminderWindow(settings,Date.now())) > 1) return {ok:false};
        const old = read().find(row => row.id === message.id);
        if (!old || old.state === "deferred") await record({id:message.id,kind:"card",entryId,state:"displayed"});
        return {ok:true};
      }
      case "MUEEN_REMINDER_READ_CARD": {
        const recordEntry = read().find(row => row.id === message.id && row.kind === "card" &&
          row.state === "displayed" && row.entryId === message.entryId);
        const today = A.dateKey();
        const history = local[A.READING_HISTORY_KEY]?.[today];
        if (!recordEntry || A.dateKey(new Date(recordEntry.updated)) !== today ||
            !Array.isArray(history) || !history.includes(recordEntry.entryId)) return {ok:false};
        await record({...recordEntry,state:"read"});
        return {ok:true};
      }
      case "MUEEN_REMINDER_ACTION": {
        const old = read().find(row => row.id === message.id && ["deferred","opened"].includes(row.state));
        if (!old || !["opened","skipped","read"].includes(message.action) || !["card","quick"].includes(old.kind) || (old.kind === "card" && !A.findById(old.entryId))) return {ok:false};
        const event = {...old,state:message.action,reason:""};
        const patch = {[A.REMINDERS_KEY]:A.recordReminder(local[A.REMINDERS_KEY],event)};
        if (message.action === "read" && old.kind === "card") patch[A.READING_HISTORY_KEY] = A.recordReading(local[A.READING_HISTORY_KEY],old.entryId);
        await io.write("local",patch);
        return {ok:true};
      }
      default: return null;
    }
  }

  global.MueenFeatures = {limit,groups,handle,parseBackup,exportBackup,planBackup,cardEvent,quickOffer};
})(globalThis);
