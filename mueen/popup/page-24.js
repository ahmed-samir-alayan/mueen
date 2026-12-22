
(function (A) {
  "use strict";

  A.setPreferenceButton = (button,enabled) => button.setAttribute("aria-pressed",String(Boolean(enabled)));
  A.bindPreferenceButton = (button,onChange) => {
    button.addEventListener("click", () => {
      const enabled = button.getAttribute("aria-pressed") !== "true";
      A.setPreferenceButton(button,enabled);
      onChange(enabled);
    });
  };

  A.setSettingSummary = (key,text,label = "",dir = "") => {
    const title = document.querySelector('#panel-settings summary > [data-i18n="' + key + '"]');
    if (!title) return;
    let value = title.nextElementSibling;
    if (!value?.classList.contains("setting-summary-value")) {
      value = document.createElement("span");
      value.className = "setting-summary-value";
      value.append(document.createElement("bdi"));
      title.after(value);
    }
    const content = value.firstElementChild;
    if (content.textContent !== text) content.textContent = text;
    content.dir = dir || "auto";
    value.title = label || text;
    if (label) value.setAttribute("aria-label",label);
    else value.removeAttribute("aria-label");
  };

  A.mountFeatures = function ({current,save,format}) {
    const $ = id => document.getElementById(id);
    let language;
    const root = $("featureDialog");
    const panel = $("featureDialogBody");
    const title = $("featureDialogTitle");
    const bell = $("reminderCenterButton");
    const place = $("featurePlace");
    const prayerList = $("featurePrayerList");
    const choiceList = $("featureBackupChoices");
    const prayerNote = $("featurePrayerStatus");
    const fileInput = $("featureBackupFile");
    const backupNote = $("featureBackupStatus");
    const restore = {raw:null,selected:[],decisions:{},stamp:null,serial:0};
    const groupNames = {
      preferences:["الإعدادات العامة","General settings"],
      bookmarks:["المحفوظات وموضع المصحف","Bookmarks and Quran position"],
      personal:["الأذكار الشخصية","Personal dhikr"],
      progress:["عدّ المسبحة وسجل القراءة","Tasbeeh counts and reading history"]
    };
    const phases = {
      deferred:["مؤجَّل","Deferred"], displayed:["ظهر على الصفحة","Shown on page"], submitted:["أُرسل للنظام","Sent to system"],
      opened:["فُتح","Opened"], read:["تمت القراءة","Read"], skipped:["تخطّيته","Skipped"],
      expired:["انتهت صلاحيته","Expired"], failed:["تعذّر الإرسال","Delivery failed"]
    };
    const reasons = {
      permission:["إذن إشعارات النظام غير متاح","System notification permission unavailable"],
      unconfirmed:["تعذّر التحقق من التسليم","Delivery couldn’t be confirmed"],
      auth:["صفحة تسجيل دخول","Sign-in page"],
      minimized:["البطاقة العائمة مصغّرة","Floating card is minimized"],
      busy:["كنت تكتب أو تستخدم حقلًا","You were typing or using a field"], fullscreen:["عرض بملء الشاشة","Full-screen view"],
      paused:["التنبيهات متوقفة مؤقتًا","Reminders are paused"], site:["البطاقة غير مسموحة على الصفحة","The page does not allow the card"],
      restricted:["صفحة لا تدعم البطاقة العائمة","Page does not support floating cards"], expired:["انتهت مهلة العرض","Display window passed"],
      superseded:["حلّ تذكير أحدث محلّه","Replaced by a newer reminder"], dismissed:["أُغلق الإشعار","Notification closed"]
    };
    const errors = {
      "file-size":["الملف أكبر من ٢ ميغابايت.","The file is larger than 2 MB."],
      invalid:["الملف غير صالح. اختر نسخة JSON صدّرتها من مُعين.","Invalid file. Choose a JSON backup exported by Mueen."],
      future:["النسخة من إصدار أحدث من مُعين.","This backup requires a newer version of Mueen."],
      quota:["المحفوظات أو الإعدادات تتجاوز حد التخزين. الغِ تحديد الفئة الكبيرة لاسترجاع باقي البيانات.","Bookmarks or settings exceed Chrome's storage limit. Exclude that data group to restore the others."],
      changed:["تغيّرت البيانات. راجع المعاينة الجديدة قبل الاسترجاع.","Your data changed. Review the updated preview before restoring."],
      "rolled-back":["تعذّر الاسترجاع. أُعيدت البيانات إلى حالتها السابقة.","Restore failed. Your previous data was restored."],
      recovery:["تعذّر التراجع الكامل. نزّل ملف الاسترداد للاحتفاظ بالقيم السابقة.","Rollback was incomplete. Download the recovery file to keep the previous values."],
      write:["تعذّر إجراء العملية. جرّب مرة أخرى.","The operation couldn't complete. Try again."]
    };
    const tr = (ar,en) => language === "en" ? en : ar;
    const local = values => values?.[language === "en" ? 1 : 0] || "";
    const el = (tag,cls,content) => {
      const node = document.createElement(tag);
      if (cls) node.className = cls;
      if (content !== undefined) node.textContent = content;
      return node;
    };
    const icon = glyph => {
      const node = el("span","mf-icon");
      node.setAttribute("aria-hidden","true");
      node.innerHTML = A.icon(glyph);
      return node;
    };
    const button = (label,handler,cls = "", glyph) => {
      const node = el("button","mf-btn " + cls);
      node.type = "button";
      if (glyph) node.append(icon(glyph));
      node.append(el("span","",label));
      node.addEventListener("click",handler);
      return node;
    };
    const group = (...nodes) => {
      const node = el("div","mf-actions");
      node.append(...nodes);
      return node;
    };
    const note = (message,cls = "mf-note") => el("p",cls,message);
    const label = (text,input) => {
      const node = el("label","mf-field");
      node.append(el("span","mf-label",text),input);
      return node;
    };
    function select(options,value,onchange,name) {
      const wrap = el("div","mf-select");
      const input = el("select","mf-input");
      if (name) input.setAttribute("aria-label",name);
      input.replaceChildren(...options.map(([key,text]) => new Option(text,key)));
      input.value = value;
      input.addEventListener("change",() => onchange(input.value));
      wrap.append(input,icon("down"));
      return wrap;
    }
    function toggle(text,checked,onchange) {
      const button = el("button","setting-toggle");
      button.type = "button";
      button.append(el("span","",text));
      A.setPreferenceButton(button,checked);
      A.bindPreferenceButton(button,onchange);
      return button;
    }
    const send = message => chrome.runtime.sendMessage(message).catch(() => ({ok:false,reason:"write"}));

    let soundTimer;
    let soundContext;
    async function playSample() {
      if (soundContext) { stopSample(); return; }
      try {
        soundContext = new AudioContext();
        await soundContext.resume();
        if (!soundContext) return;
        const start = soundContext.currentTime;
        ["C","E","G"].forEach((_,i) => {
          const tone = soundContext.createOscillator();
          const gain = soundContext.createGain();
          const on = start + i * .16;
          tone.frequency.value = [523.25,659.25,783.99][i];
          gain.gain.setValueAtTime(.001,on);
          gain.gain.exponentialRampToValueAtTime(.1,on + .035);
          gain.gain.exponentialRampToValueAtTime(.001,on + .34);
          tone.connect(gain).connect(soundContext.destination);
          tone.start(on); tone.stop(on + .36);
        });
        renderSoundText();
        soundTimer = setTimeout(stopSample,780);
      } catch {
        stopSample();
        prayerNote.textContent = tr("تعذّر تشغيل عيّنة الصوت.","Couldn't play the sample.");
      }
    }
    function stopSample() {
      clearTimeout(soundTimer);
      soundContext?.close().catch(() => {});
      soundContext = null;
      renderSoundText();
    }
    function renderSoundText() {
      const node = $("featureSoundTest");
      if (node) node.textContent = soundContext ? tr("إيقاف الصوت","Stop sound") : tr("تجربة الصوت","Preview sound");
    }
    const savePreference = async patch => {
      const ok = await save(patch);
      prayerNote.textContent = ok ? tr("تم حفظ التغيير.","Change saved.") : local(errors.write);
      return ok;
    };

    function renderPlace() {
      const form = $("featurePlaceForm");
      const input = $("featureCitySearch");
      const results = $("featureCityResults");
      const term = A.normalizeSearch(input.value);
      const candidates = A.cities.filter(city => !term || A.normalizeSearch(city.slice(0,4).join(" ")).includes(term)).slice(0,8);
      results.replaceChildren(...candidates.map(city => {
        const cityName = language === "en" ? city[1] : city[0];
        const country = language === "en" ? city[3] : city[2];
        const node = button(cityName + " · " + country,async () => {
          const [, , , ,prayerLat,prayerLng,prayerZone] = city;
          const ok = await savePreference({prayerLat,prayerLng,prayerZone,prayerCity:city[0],prayerCityEn:city[1],prayerPlace:"city"});
          if (ok) { form.hidden = true; $("featureChooseCity").setAttribute("aria-expanded","false"); $("featureChooseCity").focus(); }
        },"mf-search-choice");
        return node;
      }));
      if (!candidates.length) results.append(note(tr("لم يُعثر على هذه المدينة. يمكنك إدخال الإحداثيات يدويًا.","No city found. You can enter its coordinates manually.")));
    }
    function coordinate(id, range) {
      const value = A.localizeDigits($(id).value,"en").replace("٫",".").trim();
      if (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(value)) return null;
      const number = Number(value);
      return Number.isFinite(number) && Math.abs(number) <= range ? Number(number.toFixed(4)) : null;
    }
    function renderPrayerOptions(settings) {
      const schedule = A.calculatePrayerDay(settings);
      const tweaks = A.offsets(settings), rules = A.prayerRules(settings);
      const sig = JSON.stringify([language,schedule?.date,schedule?.timings,schedule?.original,tweaks,rules,settings.prayerClock]);
      if (prayerList.dataset.signature === sig) return;
      prayerList.dataset.signature = sig;
      const focused = prayerList.contains(document.activeElement) ? document.activeElement.id : "";
      const opened = new Set([...prayerList.querySelectorAll("details[open]")].map(node => node.dataset.prayer));
      prayerList.replaceChildren(...A.PRAYERS.map(name => {
        const display = language === "en" ? A.PRAYER_EN[name] : A.PRAYER_AR[name];
        const row = el("details","mf-prayer");
        row.dataset.prayer = name;
        row.open = opened.has(name);
        const head = el("summary","mf-prayer-summary");
        const time = schedule ? A.formatPrayerTime(schedule.timings[name],language,settings.prayerClock) : "—";
        const watch = el("time","mf-time",time);
        watch.dir = "ltr";
        head.append(el("span","mf-label",display),watch,icon("down"));
        const body = el("div","mf-prayer-body");
        const mins = el("input","mf-input mf-offset");
        mins.type = "text"; mins.inputMode = "numeric"; mins.dir = "ltr"; mins.maxLength = 4;
        mins.id = "featureOffset-"+name;
        mins.value = format(tweaks[name]);
        mins.addEventListener("change",async () => {
          const value = A.localizeDigits(mins.value,"en").replace("−","-").trim();
          if (!/^[+-]?\d+$/.test(value) || Math.abs(Number(value)) > 60) {
            mins.setCustomValidity(tr("اختَر رقمًا من ‎−٦٠ إلى ‎+٦٠.","Enter a number from −60 to +60."));
            mins.reportValidity();
            return;
          }
          await savePreference({prayerOffsets:{...A.offsets(current()),[name]:Number(value)}});
        });
        mins.addEventListener("input",() => mins.setCustomValidity(""));
        const updateRule = patch => {
          const latest = A.prayerRules(current());
          return savePreference({prayerRules:{...latest,[name]:{...latest[name],...patch}}});
        };
        const lead = [[0,tr("بدون تنبيه مبكر","No early alert")],...[5,10,15,30].map(n => [
          n, tr(format(n) + " دقيقة قبلها",format(n) + " min before")
        ])];
        const opts = el("div","mf-fields");
        const leadSelect = select(lead,rules[name].early,v => updateRule({early:Number(v)}));
        leadSelect.firstElementChild.id = "featureEarly-"+name;
        opts.append(label(tr("فرق توقيت المسجد (دقيقة)","Mosque offset (minutes)"),mins),
          label(tr("التنبيه المبكر","Early alert"),leadSelect));
        if (schedule) body.append(note(tr("الحساب الأصلي: ","Calculated: ") +
          A.formatPrayerTime(schedule.original[name],language,settings.prayerClock) + " · " +
          tr("بعد الضبط: ","Adjusted: ") + time));
        const atTime = toggle(tr("تنبيه عند دخول الوقت","Alert at prayer time"),rules[name].at,at => updateRule({at}));
        atTime.id = "featureAt-"+name;
        body.append(opts,atTime);
        if (tweaks[name]) body.append(button(tr("استعادة وقت الحساب","Reset to calculated time"),async () => {
          if (await savePreference({prayerOffsets:{...A.offsets(current()),[name]:0}})) $("featureOffset-"+name)?.focus({preventScroll:true});
        }));
        row.append(head,body);
        return row;
      }));
      if (focused) $(focused)?.focus({preventScroll:true});
    }

    function updatePrayer(settings) {
      place.hidden = !settings.prayerEnabled;
      const city = settings.prayerPlace === "gps" ? tr("الموقع الحالي","Current location") :
        settings.prayerPlace === "coords" ? tr("إحداثيات يدوية","Manual coordinates") :
        language === "en" ? settings.prayerCityEn || settings.prayerCity : settings.prayerCity;
      if (!settings.prayerZone && settings.prayerLat == null) $("featurePrayerZone").textContent = tr("اختَر مدينة لعرض المواقيت.","Choose a city to see prayer times.");
      else $("featurePrayerZone").textContent = (city ? city + " · " : "") + A.zoneOf(settings);
      A.setPreferenceButton($("featureSound"),settings.prayerSound);
      if (!place.hidden) renderPrayerOptions(settings);
    }

    let modalReturn;
    let modalView;
    let statusSerial = 0;
    function openDialog(name,view) {
      title.textContent = name;
      panel.replaceChildren();
      modalView = view;
      root.querySelector("[data-local-guide]").hidden = view !== "center";
      if (!root.open) {
        modalReturn = document.activeElement;
        root.showModal();
        $("featureDialogClose").focus();
      }
    }
    root.addEventListener("close",() => {
      modalView = null;
      statusSerial++;
      restore.serial++;
      if (modalReturn?.isConnected) modalReturn.focus();
    });
    $("featureDialogClose").addEventListener("click",() => root.close());
    root.addEventListener("click",event => { if (event.target === root) root.close(); });

    function eventDate(timestamp) {
      return new Intl.DateTimeFormat(language === "en" ? "en-GB" : "ar-EG",{
        month:"short",day:"numeric",hour:"numeric",minute:"2-digit",hour12:current().prayerClock !== "24"
      }).format(timestamp);
    }
    function eventLabel(item) {
      if (item.kind === "prayer") {
        const name = language === "en" ? A.PRAYER_EN[item.prayer] : A.PRAYER_AR[item.prayer];
        return (name || tr("الصلاة","Prayer")) + (item.phase === "early" ? tr(" · قبل الموعد"," · Early alert") : "");
      }
      if (item.kind === "system") {
        const titles = {morning:["أذكار الصباح","Morning azkar"],evening:["أذكار المساء","Evening azkar"],
          fasting:["تذكير الصيام","Fasting reminder"],kahf:["سورة الكهف","Surah Al-Kahf"],
          occasion:["مناسبة هجرية","Hijri occasion"],test:["إشعار تجريبي","Test notification"]};
        return local(titles[item.prayer]) || tr("تنبيه مجدول","Scheduled notification");
      }
      if (item.kind === "quick") return tr("الذكر السريع","Quick dhikr");
      const category = A.CATEGORIES[A.findById(item.entryId)?.category];
      return category?.[language] || tr("بطاقة ذكر","Dhikr card");
    }
    async function updateBadge() {
      const n = ++statusSerial;
      const result = await send({type:"MUEEN_REMINDER_STATUS"});
      if (n !== statusSerial || !result?.ok) return;
      const unread = result.deferred.length;
      const badge = $("reminderCenterBadge");
      badge.hidden = !unread;
      badge.textContent = format(unread);
      const name = tr("مركز التذكيرات","Reminder center");
      A.setSettingSummary("centerTitle",unread
        ? tr(format(unread) + " مؤجّلة",format(unread) + " deferred")
        : tr("لا مؤجّلات","None deferred"));
      bell.setAttribute("aria-label",unread ? name + " · " + format(unread) : name);
    }
    async function openCenter() {
      openDialog(tr("مركز التذكيرات","Reminder center"),"center");
      const loading = note(tr("جارٍ تحميل التذكيرات…","Loading reminders…"));
      panel.append(loading);
      const result = await send({type:"MUEEN_REMINDER_STATUS"});
      if (modalView !== "center" || !loading.isConnected) return;
      if (!result?.ok) { loading.textContent = local(errors.write); return; }
      loading.remove();
      if (result.disabled || result.paused) panel.append(note(result.disabled ?
        tr("مُعين متوقف حاليًا.","Mueen is currently off.") : tr("التنبيهات متوقفة مؤقتًا.","Reminders are paused."),"mf-banner"));
      const next = [result.next,result.nextQuick,result.nextCard ? {due:result.nextCard,kind:"card"} : null]
        .filter(Boolean).sort((a,b) => a.due - b.due)[0];
      const upcoming = note(next ? tr("التذكير المجدول القادم · ","Next scheduled reminder · ") +
        eventLabel(next) + " · " + eventDate(next.due) :
        tr("لا يوجد تذكير مجدول بوقت محدد حاليًا.","No time-based reminder scheduled right now."),"mf-banner");
      const pending = result.deferred;
      panel.append(el("h3","mf-heading",tr("تذكيرات يمكنك قراءتها","Ready to read")));
      if (!pending.length) panel.append(note(tr("لا توجد أذكار مؤجّلة.","No deferred dhikr."),"mf-empty"));
      for (const item of pending) {
        const card = el("article","mf-event");
        const text = el("p","mf-excerpt",item.kind === "quick" ? item.text : A.findById(item.entryId).text);
        text.lang = "ar"; text.dir = "rtl";
        card.append(el("h4","mf-label",eventLabel(item)),text,note(local(reasons[item.reason]) || eventDate(item.due)),
          group(button(tr("اقرأ الذكر","Read dhikr"),() => openReminder(item),"mf-primary","mushaf"),
            button(tr("تخطّي","Skip"),async event => {
              const target = event.currentTarget;
              target.disabled = true;
              const response = await send({type:"MUEEN_REMINDER_ACTION",id:item.id,action:"skipped"});
              if (response?.ok) void openCenter();
              else { target.disabled = false; card.append(note(local(errors.write))); }
            })));
        panel.append(card);
      }
      panel.append(upcoming);
      const history = el("details","mf-history");
      const summary = el("summary","mf-prayer-summary");
      summary.append(el("span","mf-label",tr("آخر التذكيرات","Recent activity")), el("span",""),icon("down"));
      history.append(summary);
      const events = el("div","mf-history-body");
      const visible = format(A.REMINDER_HISTORY_VISIBLE);
      const days = format(A.REMINDER_HISTORY_DAYS);
      events.append(note(tr("أحدث " + visible + " تذكيرًا خلال آخر " + days + " أيام.",
        "Up to " + visible + " recent reminders from the past " + days + " days.")));
      const recent = result.reminders.filter(row => !pending.includes(row)).slice(0,A.REMINDER_HISTORY_VISIBLE);
      if (!recent.length) events.append(note(tr("لا توجد تذكيرات في السجل بعد.","No activity yet.")));
      for (const item of recent) {
        const row = el("div","mf-history-row");
        row.append(el("span","mf-label",eventLabel(item)),el("span","mf-pill",local(phases[item.state])),
          note(eventDate(item.updated) + (local(reasons[item.reason]) ? " · " + local(reasons[item.reason]) : "")));
        events.append(row);
      }
      history.append(events);
      panel.append(history);
      void updateBadge();
    }
    async function openReminder(item) {
      const response = await send({type:"MUEEN_REMINDER_ACTION",id:item.id,action:"opened"});
      if (modalView !== "center") return;
      const entry = item.kind === "quick" ? {text:item.text,count:1} : A.findById(item.entryId);
      if (!response?.ok || !entry) { void openCenter(); return; }
      openDialog(eventLabel(item),"reader");
      const reading = el("p","mf-reading",entry.text);
      reading.dir = "rtl"; reading.lang = "ar";
      panel.append(reading);
      if (entry.reference) {
        const metadata = el("details","mf-history");
        const head = el("summary","mf-prayer-summary");
        head.append(el("span","mf-label",tr("عن هذا الذكر","About this dhikr")),el("span",""),icon("down"));
        metadata.append(head,note(entry.reference,"mf-reference"));
        panel.append(metadata);
      }
      const goal = Math.max(1,Number(entry.count) || 1);
      let count = 0;
      const read = button(goal === 1 ? tr("تمت القراءة","Mark as read") : format(0) + " / " + format(goal),async () => {
        count++;
        if (count < goal) { read.lastElementChild.textContent = format(count) + " / " + format(goal); return; }
        read.disabled = true;
        const done = await send({type:"MUEEN_REMINDER_ACTION",id:item.id,action:"read"});
        if (done?.ok) void openCenter();
        else { count--; read.disabled = false; panel.append(note(local(errors.write))); }
      },"mf-primary",goal === 1 ? "check" : "plus");
      panel.append(group(read,button(tr("رجوع للمركز","Back to reminders"),openCenter)));
      reading.tabIndex = -1; reading.focus();
    }

    function download(data,kind) {
      const uri = URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
      const a = el("a");
      a.href = uri; a.download = "mueen-" + kind + "-" + A.dateKey() + ".json";
      document.body.append(a);
      a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(uri),10000);
    }
    const conflictNames = {
      azkar_beads:["لقطة عدّ المسبحة","Tasbeeh snapshot"], azkar_mushaf_bookmark:["علامة المصحف","Quran bookmark"],
      azkar_mushaf_position:["موضع قراءة المصحف","Quran reading position"], azkar_session_morning:["جلسة أذكار الصباح","Morning session"],
      azkar_session_evening:["جلسة أذكار المساء","Evening session"], azkar_floating_progress:["تقدّم البطاقة العائمة","Floating card progress"],
      azkar_general_cycle:["دورة الأذكار العامة","General rotation progress"]
    };
    async function paintRestore() {
      const serial = ++restore.serial;
      const focused = panel.contains(document.activeElement) ? document.activeElement.id : "";
      panel.querySelector(".mf-primary")?.setAttribute("disabled","");
      const result = await send({type:"MUEEN_BACKUP_PREVIEW",raw:restore.raw});
      if (serial !== restore.serial || modalView !== "restore") return;
      if (!result?.ok) { panel.replaceChildren(note(local(errors[result?.reason] || errors.write),"mf-banner")); return; }
      if (!restore.selected.length && !restore.edited) restore.selected = Object.keys(result.summary);
      const selectedPlan = await send({type:"MUEEN_BACKUP_PREVIEW",raw:restore.raw,selected:restore.selected,decisions:restore.decisions});
      if (serial !== restore.serial || modalView !== "restore") return;
      if (!selectedPlan?.ok) { panel.replaceChildren(note(local(errors.write))); return; }
      restore.stamp = selectedPlan.stamp;
      panel.replaceChildren(note(tr("تاريخ النسخة · ","Backup date · ") + eventDate(new Date(result.date).getTime()),"mf-banner"));
      for (const [key,info] of Object.entries(result.summary)) {
        const check = toggle(local(groupNames[key]) + " · " + format(info.items),restore.selected.includes(key),checked => {
          restore.edited = true;
          restore.selected = checked ? [...restore.selected,key] : restore.selected.filter(value => value !== key);
          void paintRestore();
        });
        check.id = "featureRestore-"+key;
        panel.append(check);
      }
      if (selectedPlan.conflicts.length) {
        panel.append(el("h3","mf-heading",tr("اختيارات التعارض","Resolve conflicts")),
          note(tr("الافتراضي الاحتفاظ بالبيانات الحالية. لقطة المسبحة تُستبدل كوحدة واحدة.","Current data is kept by default. The tasbeeh snapshot is replaced as one unit.")));
        for (const conflict of selectedPlan.conflicts) {
          const choice = select([["current",tr("الاحتفاظ بالحالي","Keep current")],["backup",tr("استخدام النسخة","Use backup")]],
            restore.decisions[conflict.key] || "current",v => { restore.decisions[conflict.key] = v; void paintRestore(); });
          choice.firstElementChild.id = "featureConflict-"+conflict.key;
          panel.append(label(local(conflictNames[conflict.key]) || conflict.label,choice));
        }
      }
      const status = note(restore.notice || "");
      status.setAttribute("role","status");
      const changed = Object.values(selectedPlan.summary).reduce((sum,item) => sum + item.changes,0);
      if (!restore.notice) status.textContent = changed ?
        tr("السجلات التي ستتغيّر · ","Records that will change · ") + format(changed) :
        tr("لن يغيّر الاختيار الحالي أي بيانات.","The current selection has no changes.");
      const apply = button(tr("استرجاع المحدد","Restore selected"),async () => {
        apply.disabled = true;
        const response = await send({type:"MUEEN_BACKUP_APPLY",raw:restore.raw,selected:restore.selected,
          decisions:restore.decisions,stamp:restore.stamp});
        if (response?.ok) { root.close(); backupNote.textContent = tr("تم استرجاع البيانات المحددة.","Selected data restored."); return; }
        status.textContent = local(errors[response?.reason] || errors.write);
        if (response?.reason === "changed") { restore.notice = status.textContent; void paintRestore(); return; }
        apply.disabled = false;
        if (response?.recovery) panel.append(button(tr("تنزيل ملف الاسترداد","Download recovery file"),
          () => download(response.recovery,"recovery")));
      },"mf-primary","check");
      apply.disabled = !changed;
      panel.append(status,group(apply,button(tr("إلغاء","Cancel"),() => root.close())));
      if (focused) $(focused)?.focus({preventScroll:true});
    }

    bell.addEventListener("click",openCenter);
    $("featureGoCenter").addEventListener("click",openCenter);
    $("featureChooseCity").addEventListener("click",() => {
      const form = $("featurePlaceForm");
      form.hidden = !form.hidden;
      $("featureChooseCity").setAttribute("aria-expanded",String(!form.hidden));
      if (!form.hidden) { renderPlace(); $("featureCitySearch").focus(); }
    });
    $("featureCitySearch").addEventListener("input",renderPlace);
    $("featureCoordinates").addEventListener("submit",async e => {
      e.preventDefault();
      const prayerLat = coordinate("featureLat",90), prayerLng = coordinate("featureLng",180);
      const prayerZone = A.validZone($("featureZone").value.trim());
      if (prayerLat === null || prayerLng === null || !prayerZone) {
        prayerNote.textContent = tr("أدخل إحداثيات صحيحة ومنطقة زمنية مثل Africa/Cairo.","Enter valid coordinates and a time zone such as Africa/Cairo.");
        return;
      }
      await savePreference({prayerLat,prayerLng,prayerZone,prayerCity:"",prayerCityEn:"",prayerPlace:"coords"});
    });
    A.bindPreferenceButton($("featureSound"),enabled => savePreference({prayerSound:enabled}));
    $("featureSoundTest").addEventListener("click",playSample);
    $("featureNotificationTest").addEventListener("click",async event => {
      const node = event.currentTarget;
      node.disabled = true;
      const result = await send({type:"AZKAR_TEST_NOTIFICATION"});
      $("featureTestStatus").textContent = result?.preview ? tr("لتجربة إشعارات النظام، استخدم الإضافة المثبّتة.","This is the HTML preview. Test system notifications from the installed extension.") :
        result?.ok ? tr("أُرسل الإشعار إلى النظام. إذا لم يظهر، فتحقق من أذونات الإشعارات ووضع التركيز في جهازك.","Notification submitted. If missing, check your system permissions and focus mode.") :
        result?.muted ? tr("استأنف التذكيرات أولًا.","End the pause first.") :
        result?.reason === "disabled" ? tr("فعّل مُعين أولًا.","Enable Mueen first.") : tr("تعذّر الإرسال. تحقّق من أذونات إشعارات المتصفح.","Couldn't submit the notification. Check Chrome's notification permissions.");
      node.disabled = false;
    });
    $("featureBackupExport").addEventListener("click",async event => {
      const target = event.currentTarget;
      const selected = [...choiceList.querySelectorAll('button[aria-pressed="true"]')].map(button => button.value);
      if (!selected.length) { backupNote.textContent = tr("اختَر نوع بيانات واحد على الأقل.","Choose at least one data group."); return; }
      target.disabled = true;
      const response = await send({type:"MUEEN_BACKUP_EXPORT",selected});
      if (response?.ok) {
        download(response.file,"backup");
        backupNote.textContent = tr("ملف النسخة جاهز للتنزيل.","Your backup file is ready to download.");
      } else backupNote.textContent = local(errors.write);
      target.disabled = false;
    });
    $("featureBackupImport").addEventListener("click",() => fileInput.click());
    fileInput.addEventListener("change",async () => {
      const file = fileInput.files[0];
      fileInput.value = "";
      if (!file) return;
      if (file.size > 2 * 1024 * 1024) { backupNote.textContent = local(errors["file-size"]); return; }
      try {
        Object.assign(restore,{raw:await file.text(),selected:[],decisions:{},edited:false,stamp:null,notice:""});
        backupNote.textContent = "";
        openDialog(tr("معاينة الاسترجاع","Restore preview"),"restore");
        panel.append(note(tr("جارٍ قراءة الملف…","Reading your backup…")));
        void paintRestore();
      } catch { backupNote.textContent = local(errors.invalid); }
    });

    chrome.storage.onChanged.addListener((changes,area) => {
      if (area === "local" && changes[A.REMINDERS_KEY]) void updateBadge();
    });
    function render(settings) {
      const changed = language !== settings.lang;
      language = settings.lang;
      if (changed) {
        for (const node of document.querySelectorAll("[data-mf-en]")) {
          if (!node.dataset.mfAr) node.dataset.mfAr = node.textContent.trim();
          node.textContent = tr(node.dataset.mfAr,node.dataset.mfEn);
        }
        for (const node of document.querySelectorAll("[data-mf-label-en]")) node.setAttribute("aria-label",tr(node.dataset.mfLabelAr,node.dataset.mfLabelEn));
        bell.title = tr("مركز التذكيرات","Reminder center");
        $("featureCitySearch").placeholder = tr("ابحث عن مدينة","Find a city");
        $("featureZone").placeholder = "Africa/Cairo";
        const checked = new Map([...choiceList.querySelectorAll("button")].map(button => [button.value,button.getAttribute("aria-pressed") === "true"]));
        choiceList.replaceChildren(...Object.entries(groupNames).map(([key,name]) => {
          const row = toggle(local(name),checked.get(key) ?? true,() => {});
          row.value = key;
          return row;
        }));
        renderSoundText();
        void updateBadge();
      }
      updatePrayer(settings);
    }
    return {render,openCenter};
  };
})(globalThis.AZKAR);

