importScripts("model.js", "features-service.js");

const A = globalThis.AZKAR;
const notificationPrefix = "mueen:";
const schedulePing = "mueen-schedule";
const focusExpiry = "mueen-focus-end";
const io = {
  write: async (area,patch) => {
    if (area !== "sync" || !Object.hasOwn(patch,"azkar_settings")) return chrome.storage[area].set(patch);
    const {sync,local} = A.splitPrayerLocation(patch.azkar_settings);
    const key = A.PRAYER_LOCATION_KEY;
    const [previous, previousSync] = await Promise.all([chrome.storage.local.get(key),chrome.storage.sync.get(null)]);
    const before = previous[key];
    const next = {...before,...local};
    const syncPatch = {...patch,azkar_settings:sync};
    // Chrome's byte limits count both storage key and JSON value. Do not write anything if the patch cannot fit.
    const bytes = ([key,value]) => new TextEncoder().encode(key+JSON.stringify(value)).length;
    if (Object.entries(syncPatch).some(pair => bytes(pair) > 8192) ||
        Object.entries({...previousSync,...syncPatch}).reduce((sum,pair) => sum+bytes(pair),0) > 102400) throw new Error("quota");
    const changed = JSON.stringify(before) !== JSON.stringify(next);
    if (changed) await chrome.storage.local.set({[key]:next});
    try { await chrome.storage.sync.set(syncPatch); }
    catch (error) {
      if (changed) {
        if (before === undefined) await chrome.storage.local.remove(key);
        else await chrome.storage.local.set({[key]:before});
      }
      throw error;
    }
  },
  remove: (area,keys) => chrome.storage[area].remove(keys)
};
let pending = Promise.resolve();
function enqueue(action) {
  const next = pending.then(action);
  pending = next.catch(error => console.warn("[Mueen]",error?.message || "Background operation failed"));
  return next;
}
async function load({migrate = true} = {}) {
  const [sync,local,session] = await Promise.all([
    chrome.storage.sync.get(null),chrome.storage.local.get(null),chrome.storage.session.get(null)
  ]);
  const key = A.PRAYER_LOCATION_KEY;
  const legacy = A.splitPrayerLocation(sync.azkar_settings);
  if (migrate && Object.keys(legacy.local).length) {
    // Preserve a location already chosen on this device. Copy before removing the cloud copy.
    try {
      if (!Object.hasOwn(local,key)) {
        await chrome.storage.local.set({[key]:legacy.local});
        local[key] = legacy.local;
      }
      await chrome.storage.sync.set({azkar_settings:legacy.sync});
      sync.azkar_settings = legacy.sync;
    } catch (error) { console.warn("[Mueen] Location migration pending:",error?.message); }
  }
  if (Object.hasOwn(sync,"azkar_settings") || Object.hasOwn(local,key))
    sync.azkar_settings = A.withPrayerLocation(sync.azkar_settings,local[key]);
  A.setPersonalRecords(local[A.PERSONAL_KEY]);
  return {sync,local,session};
}
const settingsFor = (areas) => {
  const settings = A.normalizeSettings(areas.sync.azkar_settings,areas.sync.azkar_focus_until);
  return {...settings,hijriConfirmation:areas.local[A.HIJRI_CONFIRMATION_KEY]};
};
const alertEvents = settings => [...A.prayerAlerts(settings),...A.systemAlerts(settings)];
const webPage = url => /^https?:\/\//.test(url || "") && A.siteHost(url) !== "chromewebstore.google.com" &&
  !(A.siteHost(url) === "chrome.google.com" && new URL(url).pathname.startsWith("/webstore"));
const activeTab = async () => (await chrome.tabs.query({active:true,lastFocusedWindow:true}))[0];

function notificationCopy(event, settings) {
  const en = settings.lang === "en";
  if (event.kind === "prayer") {
    const name = (en ? A.PRAYER_EN : A.PRAYER_AR)[event.prayer];
    const title = event.phase === "early" ? (en ? name + " in " + event.lead + " minutes" :
      name + " بعد " + A.localizeDigits(String(event.lead),"ar") + " دقيقة") : en ? name + " prayer" : "حان وقت صلاة " + name;
    const city = en ? settings.prayerCityEn || settings.prayerCity : settings.prayerCity;
    return {title,message:city || (en ? "Mueen prayer reminder" : "تنبيه الصلاة من مُعين")};
  }
  const messages = {
    morning:["أذكار الصباح","Morning dhikr","ابدأ يومك بذكر الله.","Start your day with dhikr."],
    evening:["أذكار المساء","Evening dhikr","حان وقت أذكار المساء.","It’s time for evening dhikr."],
    fasting:["تذكير الصيام","Fasting reminder","تذكير بصيام الغد.","A reminder for tomorrow’s fast."],
    kahf:["سورة الكهف","Surah Al-Kahf","تذكير بقراءة سورة الكهف يوم الجمعة.","A Friday reminder to read Surah Al-Kahf."],
    occasion:["مناسبة هجرية","Hijri occasion","راجع التقويم في مُعين.","See the Mueen calendar."],
    test:["إشعار تجريبي من مُعين","Mueen test notification","وصل طلب إرسال إشعار النظام.","Mueen submitted a system notification."]
  };
  const copy = messages[event.prayer];
  return {title:copy[en ? 1 : 0],message:event.detail || copy[en ? 3 : 2]};
}

let offscreenCreate;
async function playPrayerSound() {
  try {
    offscreenCreate ??= (async () => {
      const url = chrome.runtime.getURL("audio/index.html");
      if ((await chrome.runtime.getContexts({contextTypes:["OFFSCREEN_DOCUMENT"],documentUrls:[url]})).length) return;
      await chrome.offscreen.createDocument({url:"audio/index.html",reasons:["AUDIO_PLAYBACK"],
        justification:"Play the short, opt-in Mueen prayer chime when the popup is closed."});
    })();
    await offscreenCreate;
    await chrome.runtime.sendMessage({target:"mueen-audio"});
  } catch (error) {
    console.warn("[Mueen] Prayer sound unavailable:",error?.message);
  } finally { offscreenCreate = null; }
}

const log = (areas,event) => io.write("local",{
  [A.REMINDERS_KEY]:A.recordReminder(areas.local[A.REMINDERS_KEY],event)
});
async function submit(areas,event,settings) {
  const copy = notificationCopy(event,settings);
  await log(areas,{...event,state:"submitted"});
  try {
    if (await chrome.notifications.getPermissionLevel() === "denied") {
      const current = await load();
      await log(current,{...event,state:"failed",reason:"permission"});
      return {ok:false,reason:"permission"};
    }
    await chrome.notifications.create(notificationPrefix+event.id,{
      type:"basic", iconUrl:chrome.runtime.getURL(A.logoPath(settings,128)),
      title:copy.title, message:copy.message, silent:event.kind === "prayer"
    });
  } catch {
    const current = await load();
    await log(current,{...event,state:"failed",reason:"unconfirmed"});
    return {ok:false,reason:"notification"};
  }
  if (event.kind === "prayer" && event.phase === "at" && settings.prayerSound === true) void playPrayerSound();
  return {ok:true};
}

async function updateBadge(settings) {
  const count = settings.enabled && settings.prayerBadge ? A.scheduledPrayer(settings)?.minutesUntil : null;
  await chrome.action.setBadgeText({text:count == null ? "" : String(count)});
  if (count != null) await chrome.action.setBadgeBackgroundColor({color:"#ab7449"});
}
async function rebuild(areas = null) {
  areas ??= await load();
  const settings = settingsFor(areas);
  const now = Date.now();
  const available = await chrome.alarms.getAll();
  const known = new Map(available.map(item => [item.name,item]));
  const alerts = alertEvents(settings);
  const desired = new Map(alerts.filter(event => event.due > now && event.due > settings.focusUntil &&
    event.due < now + 36 * 3600000).map(event => [notificationPrefix+event.id,event.due]));
  const activeGrace = new Set(alerts.filter(event => event.due <= now &&
    now - event.due <= (event.kind === "prayer" ? A.alertWindow(event) : 300000)).map(event => notificationPrefix+event.id));
  for (const alarm of available) {
    if (alarm.name.startsWith(notificationPrefix) && !desired.has(alarm.name) && !activeGrace.has(alarm.name)) await chrome.alarms.clear(alarm.name);
  }
  for (const [id,when] of desired) if (known.get(id)?.scheduledTime !== when) await chrome.alarms.create(id,{when});
  if (!known.has(schedulePing)) await chrome.alarms.create(schedulePing,{periodInMinutes:3});
  if (settings.focusUntil > now) await chrome.alarms.create(focusExpiry,{when:settings.focusUntil});
  else if (known.has(focusExpiry)) await chrome.alarms.clear(focusExpiry);
  await updateBadge(settings);
}

async function fire(alarm) {
  const areas = await load();
  const settings = settingsFor(areas);
  if (alarm.name === schedulePing || alarm.name === focusExpiry) { await rebuild(areas); return; }
  if (!alarm.name.startsWith(notificationPrefix)) return;
  const id = alarm.name.slice(notificationPrefix.length);
  const event = alertEvents(settings).find(item => item.id === id);
  if (!event || alarm.scheduledTime !== event.due || A.reminderActivity(areas.local[A.REMINDERS_KEY]).some(row => row.id === id)) return;
  const now = Date.now();
  const window = event.kind === "prayer" ? A.alertWindow(event) : 300000;
  if (now < event.due || now - event.due > window || settings.focusUntil > event.due) {
    await log(areas,{...event,state:"expired",reason:settings.focusUntil > event.due ? "paused" : "expired"});
    return;
  }
  await submit(areas,event,settings);
}

let lastHijriAttempt = 0;
let hijriRefresh;

function canConfirmHijri(settings) {
  return settings.egyptHijri && !settings.hijriOffset &&
    Intl.DateTimeFormat().resolvedOptions().timeZone === "Africa/Cairo";
}

async function fetchHijriConfirmation() {
  const areas = await load({migrate:false});
  if (!canConfirmHijri(settingsFor(areas))) return {ok:false};
  const requestedAt = new Date();
  const day = A.dateKey(requestedAt);
  if (areas.local[A.HIJRI_CONFIRMATION_KEY]?.date === day) return {ok:true};
  if (+requestedAt - lastHijriAttempt < 300000) return {ok:false};
  lastHijriAttempt = +requestedAt;

  let confirmation;
  try {
    const response = await fetch(A.CALENDAR_AUTHORITY,{
      credentials:"omit",cache:"no-store",signal:AbortSignal.timeout(4500)
    });
    if (response.ok) confirmation = A.parseAuthorityDate(await response.text(),requestedAt);
  } catch {
    return {ok:false};
  }
  if (confirmation?.date !== day) return {ok:false};

  return enqueue(async () => {
    const current = await load();
    if (!canConfirmHijri(settingsFor(current)) || A.dateKey() !== day) return {ok:false};
    if (current.local[A.HIJRI_CONFIRMATION_KEY]?.date !== day) {
      await io.write("local",{[A.HIJRI_CONFIRMATION_KEY]:confirmation});
    }
    return {ok:true};
  });
}

function refreshHijri() {
  // The network wait runs independently of reminder actions. Only the validated
  // write is serialized with the rest of the worker's state changes.
  hijriRefresh ??= fetchHijriConfirmation().finally(() => { hijriRefresh = undefined; });
  return hijriRefresh;
}

async function pageOpened(areas,settings,mode) {
  if (!settings.enabled || !A.hasCardEntries(settings)) return {show:false};
  const now = Date.now();
  const local = areas.local;
  const muted = settings.focusUntil > now;
  const remaining = Math.max(0, settings.cardIntervalMinutes * 60000 - (now - (local.azkar_lastshown || 0)));
  const timed = ["smart","timer"].includes(settings.frequency);
  const retryAfter = settings.frequency === "timer" ? remaining || settings.cardIntervalMinutes * 60000 : undefined;
  if (muted || mode !== "normal" || (timed && remaining)) return {show:false,muted,retryAfter};
  if (settings.frequency === "first" && local.azkar_last_day === A.dateKey()) return {show:false};
  if (settings.frequency === "pages") {
    const pages = (local.azkar_page_count || 0) + 1;
    await io.write("local",{azkar_page_count:pages});
    if (pages % settings.pagesEvery) return {show:false};
  }
  const event = MueenFeatures.cardEvent(A,settings,local);
  if (!event) return {show:false};
  const previous = A.reminderActivity(local[A.REMINDERS_KEY]).find(row => row.id === event.id);
  if (previous && ["read","skipped"].includes(previous.state)) return {show:false,retryAfter};
  await io.write("local",{azkar_lastshown:now,azkar_last_day:A.dateKey()});
  return {show:true,startId:event.entryId,reminderId:event.id,retryAfter};
}

async function dispatchCard(tab,category) {
  if (!tab?.id || !webPage(tab.url)) return {shown:false,reason:"unavailable"};
  return chrome.tabs.sendMessage(tab.id,{type:"AZKAR_PREVIEW",category}).catch(() => ({shown:false,reason:"unavailable"}));
}

async function dispatch(message,sender) {
  const areas = await load();
  const settings = settingsFor(areas);
  const muted = settings.focusUntil > Date.now();
  const ownPage = sender.url?.startsWith(chrome.runtime.getURL(""));
  const currentTab = !ownPage && sender.tab ? sender.tab : await activeTab();
  const url = currentTab?.url;
  const mode = A.resolveSiteMode(A.siteHost(url),areas.local[A.SITE_MODES_KEY],settings.excludedSites);
  const set = async (area,patch) => {
    await io.write(area,patch);
    Object.assign(areas[area],patch);
  };
  const general = (message,patch) => {
    const previous = areas.local[A.GENERAL_CYCLE_KEY];
    const cycle = A.advanceGeneralCycle(settings,message,previous);
    if (cycle) patch[A.GENERAL_CYCLE_KEY] = cycle;
    return {cycle:cycle || previous,cycleFinished:Boolean(cycle && cycle.completed > message.round)};
  };
  if (message.type.startsWith("MUEEN_")) {
    // A website's content script can submit only page lifecycle events.
    if (!ownPage && !["MUEEN_REMINDER_BLOCKED","MUEEN_REMINDER_DISPLAYED","MUEEN_QUICK_OUTCOME",
      "MUEEN_PRAYER_CUE_CLAIM","MUEEN_PRAYER_CUE_RELEASE","MUEEN_REMINDER_READ_CARD"].includes(message.type)) return {ok:false};

    return MueenFeatures.handle(A,io,message,areas);
  }
  switch (message.type) {
    case "AZKAR_PATCH_SETTINGS":
      if (!message.patch || typeof message.patch !== "object") return {ok:false};
      await set("sync",{azkar_settings:A.mergeSettings(areas.sync.azkar_settings || {},message.patch)});
      return {ok:true};
    case "AZKAR_FETCH_PRAYERS": {
      const timings = A.prayerTimingsForDate(settings);
      return {ok:Boolean(timings),timings};
    }
    case "AZKAR_RESCHEDULE": await rebuild(areas); return {ok:true};
    case "AZKAR_PERSONAL_UPDATE": {
      const entries = A.changePersonal(areas.local[A.PERSONAL_KEY],message.action,message.entry);
      if (!entries) return {ok:false};
      await set("local",{[A.PERSONAL_KEY]:entries}); return {ok:true};
    }
    case "AZKAR_SET_SITE_MODE": {
      const rules = A.changeSiteMode(areas.local[A.SITE_MODES_KEY],message.host,message.mode,settings.excludedSites);
      if (!rules) return {ok:false};
      await set("local",{[A.SITE_MODES_KEY]:rules}); return {ok:true};
    }
    case "AZKAR_CHANGE_SAVED": {
      const saved = A.changeSaved(areas.sync[A.SAVED_KEY],message.id,message.save,message.save ? message.restore : undefined);
      await set("sync",{[A.SAVED_KEY]:saved}); return {ok:true};
    }
    case "AZKAR_PAGE_OPENED": return pageOpened(areas,settings,mode);
    case "AZKAR_QUICK_READY": {
      if (muted || !A.quickOnSite(settings,mode)) return {retry:1000};
      const {state,event,...response} = MueenFeatures.quickOffer(A,settings,areas.session.quick);
      await set("session",{quick:state}); return {...response,reminderId:event?.id};
    }
    case "AZKAR_SET_FOCUS": {
      if (message.untilTomorrow !== true && !A.validFocusDuration(message.minutes)) return {ok:false};
      const until = message.untilTomorrow === true ? new Date().setHours(24,0,0,0) : message.minutes ? Date.now() + message.minutes * 60000 : 0;
      await set("sync",{azkar_focus_until:until}); return {ok:true,until};
    }
    case "AZKAR_PREVIEW_TAB": {
      if (muted || !settings.enabled) return {shown:false,muted,reason:"disabled"};
      if (mode !== "normal") return {shown:false,reason:mode === "quick" ? "quickOnly" : "excluded"};
      const category = message.category && settings.categories[message.category] ? message.category : undefined;
      if (!(category ? A.rotationEntries([category],true).length : A.hasCardEntries(settings))) return {shown:false,reason:"noCategories"};
      return dispatchCard(currentTab,category);
    }
    case "AZKAR_MARK_READ": {
      if (!A.findById(message.entryId) || (message.date && message.date !== A.dateKey())) return {ok:false};
      const patch = {[A.READING_HISTORY_KEY]:A.recordReading(areas.local[A.READING_HISTORY_KEY],message.entryId)};
      const result = general(message,patch);
      await set("local",patch); return {ok:true,...result};
    }
    case "AZKAR_COUNT_FLOATING": {
      if (message.date && message.date !== A.dateKey()) return {ok:false};
      const already = A.completedGeneralCount(message,areas.local[A.GENERAL_CYCLE_KEY]);
      if (already) return already;
      const {patch,...result} = A.countFloating(message.entryId,message.expected,areas.local[A.FLOATING_PROGRESS_KEY],areas.local[A.READING_HISTORY_KEY]);
      const round = patch && result.complete ? general(message,patch) : {};
      if (patch) await set("local",patch);
      return {...result,...round};
    }
    case "AZKAR_COUNT_BEAD": {
      const record = A.incrementBead(areas.local[A.BEADS_KEY],message.phrase);
      if (!record || muted || mode !== "normal" || !settings.enabled || !settings.beadsEnabled) return {ok:false};
      await set("local",{[A.BEADS_KEY]:record}); return {ok:true};
    }
    case "AZKAR_RESET_BEAD_SESSION": {
      if (message.phrase !== settings.beadPhrase || message.date !== A.dateKey()) return {ok:false};
      const previous = areas.local[A.BEADS_KEY];
      const record = A.resetBeadSession(previous,message.phrase,message.date);
      if (!record) return {ok:false};
      await set("local",{[A.BEADS_KEY]:record});
      try { await set("sync",{azkar_settings:A.mergeSettings(areas.sync.azkar_settings || {},{beadMode:"session"})}); }
      catch { await set("local",{[A.BEADS_KEY]:previous}); return {ok:false}; }
      return {ok:true,persisted:true};
    }
    case "AZKAR_READING_SESSION": {
      const key = A.SESSION_KEYS[message.category];
      if (!key) return {ok:false};
      const before = A.readingSession(message.category,areas.local[key]);
      if (!before || message.date !== before.date) return {state:before};
      const session = A.changeSession(message.category,areas.local[key],message.action,message.entryId,message.date);
      const patch = {[key]:session?.started ? session : null};
      if (A.completedReading(before,session,message.action,message.entryId)) {
        patch[A.READING_HISTORY_KEY] = A.recordReading(areas.local[A.READING_HISTORY_KEY],message.entryId,message.date);
      }
      await set("local",patch); return {state:session};
    }
    case "AZKAR_TEST_NOTIFICATION": {
      if (muted || !settings.enabled) return {ok:false,muted,reason:"disabled"};
      const due = Date.now();
      return submit(areas,{id:"test/"+due,kind:"system",prayer:"test",due},settings);
    }
    default: return {ok:false,reason:"unavailable"};
  }
}

const URLIsProduct = url => url?.startsWith(chrome.runtime.getURL(""));
async function checkRestricted(tab,product = false) {
  if (!tab?.active || (!tab.url && tab.status === "loading") || product || URLIsProduct(tab.url) || webPage(tab.url)) return;
  const areas = await load();
  await MueenFeatures.handle(A,io,{type:"MUEEN_REMINDER_BLOCKED",reason:"restricted"},areas);
}

chrome.runtime.onMessage.addListener((message,sender,respond) => {
  if (sender.id !== chrome.runtime.id || typeof message?.type !== "string" || message.target) return false;
  const operation = message.type === "AZKAR_REFRESH_HIJRI"
    ? refreshHijri() : enqueue(() => dispatch(message,sender));
  operation.then(respond,error => respond({ok:false,reason:/quota/i.test(error?.message || "") ? "quota" : "write"}));
  return true;
});
chrome.alarms.onAlarm.addListener(alarm => { void enqueue(() => fire(alarm)); });
chrome.runtime.onStartup.addListener(() => { void enqueue(rebuild); });
// First install and the v1 -> v2 update each open the welcome page once. The marker lives in local storage,
// so a browser restart or a second Chrome update never repeats it.
const welcomeMarker = "mueen_welcome_seen";
const schemaMarker = "mueen_schema";
async function welcomeFlow(details) {
  const areas = await load();
  const previousMajor = Number(String(details.previousVersion || "").split(".")[0]) || 0;
  if (areas.local[schemaMarker] !== 2) {
    const patch = {[schemaMarker]:2};
    const oldCount = areas.local.azkar_pagecount;
    if (!Object.hasOwn(areas.local,"azkar_page_count") && Number.isSafeInteger(oldCount) && oldCount >= 0) patch.azkar_page_count = oldCount;
    const oldDay = areas.local.azkar_lastday;
    if (!Object.hasOwn(areas.local,"azkar_last_day") && typeof oldDay === "string") {
      const date = new Date(oldDay);
      if (Number.isFinite(+date)) patch.azkar_last_day = A.dateKey(date);
    }
    await io.write("local",patch);
  }
  if (areas.local[welcomeMarker] === 2) return;
  const page = details.reason === "install" ? "welcome/index.html?first=1" :
    details.reason === "update" && previousMajor < 2 ? "welcome/index.html?update=1" : null;
  if (!page) return;
  await io.write("local",{[welcomeMarker]:2});
  try { await chrome.tabs.create({url:chrome.runtime.getURL(page)}); }
  catch (error) { await io.remove("local",welcomeMarker); throw error; }
}
chrome.runtime.onInstalled.addListener(details => { void enqueue(async () => { await rebuild(); await welcomeFlow(details); }); });
chrome.storage.onChanged.addListener((changes,area) => {
  if ((area === "sync" && (changes.azkar_settings || changes.azkar_focus_until)) ||
      (area === "local" && (changes[A.HIJRI_CONFIRMATION_KEY] || changes[A.PRAYER_LOCATION_KEY]))) void enqueue(rebuild);
});
chrome.tabs.onActivated.addListener(({tabId}) => {
  void enqueue(async () => checkRestricted(await chrome.tabs.get(tabId).catch(() => null)));
});
chrome.tabs.onUpdated.addListener((_,change,tab) => {
  if (tab.active && (change.status === "complete" || change.url)) void enqueue(() => checkRestricted(tab));
});
chrome.notifications.onClicked.addListener(notification => {
  if (!notification.startsWith(notificationPrefix)) return;
  void enqueue(async () => {
    const areas = await load();
    const item = A.reminderActivity(areas.local[A.REMINDERS_KEY]).find(row => row.id === notification.slice(notificationPrefix.length));
    if (item) await log(areas,{...item,state:"opened"});
    let path = "popup/index.html?center=1";
    if (item?.kind === "system" && ["morning","evening"].includes(item.prayer)) path = "popup/index.html?tab=library&category="+item.prayer;
    else if (item?.prayer === "kahf") path = "mushaf/index.html?surah=18";
    else if (item?.prayer === "occasion") path = "popup/index.html?calendar=1";
    await chrome.tabs.create({url:chrome.runtime.getURL(path)});
  });
});
void enqueue(rebuild);

// Keyboard shortcuts declared in manifest.json. "next" and "hide" are carried out by the card in the active tab.
const cardCommands = {"next-dhikr":"next","hide-card":"hide"};
chrome.commands.onCommand.addListener(command => {
  void enqueue(async () => {
    if (command === "open-mushaf") { await chrome.tabs.create({url:chrome.runtime.getURL("mushaf/index.html")}); return; }
    if (!cardCommands[command]) return;
    const tab = await activeTab();
    if (!tab?.id || !webPage(tab.url)) return;
    await chrome.tabs.sendMessage(tab.id,{type:"MUEEN_COMMAND",command:cardCommands[command]}).catch(() => {});
  });
});
