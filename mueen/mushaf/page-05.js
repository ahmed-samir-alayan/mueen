
(function (global) {
  "use strict";

  const R = global.MueenRecitation;
  const get = id => document.getElementById(id);
  const glyphs = {
    play:'<svg viewBox="0 0 24 24"><path d="M8 4.8a1 1 0 0 0-1.5.9v12.6a1 1 0 0 0 1.5.9l11-6.3a1 1 0 0 0 0-1.8z"/></svg>',
    stop:'<svg viewBox="0 0 24 24"><rect x="5" y="5" width="14" height="14" rx="3"/></svg>'
  };
  const copy = {
    heading:["التلاوة","Recitation"], play:["تشغيل","Play"], playFrom:["تشغيل من الآية المحددة","Play from the selected ayah"],
    stop:["إيقاف","Stop"], stopAudio:["إيقاف التلاوة","Stop recitation"], retry:["أعِد المحاولة","Retry"],
    previous:["الآية السابقة","Previous ayah"], next:["الآية التالية","Next ayah"],
    options:["إعدادات التلاوة","Recitation settings"], follow:["تابع الآيات","Follow ayahs"],
    volume:["الصوت","Volume"], jump:["الآية المسموعة","Playing ayah"], selected:["الآية المحددة","Selected ayah"],
    reciter:["القارئ","Reciter"], mode:["طريقة التشغيل","Playback mode"],
    continue:["تلاوة متصلة","Continuous"], ayah:["آية واحدة","Single ayah"],
    surah:["إلى نهاية السورة","To end of surah"], range:["كرر نطاقًا","Repeat a range"],
    from:["من آية","From ayah"], to:["إلى آية","To ayah"], repeat:["التكرار","Repeat"],
    startRange:["شغّل النطاق","Play range"], verse:["آية","Ayah"], loading:["جارٍ تحميل التلاوة…","Loading recitation…"],
    network:["تعذّر تحميل الصوت. راجع الاتصال وأعِد المحاولة.","Audio couldn't load. Check your connection and try again."],
    media:["التسجيل الحالي غير متاح. جرّب قارئًا آخر أو أعِد المحاولة.","This recording is unavailable. Choose another reciter or retry."],
    blocked:["المتصفح منع التشغيل. اضغط «أعِد المحاولة» للبدء.","Playback was blocked. Press Retry to start."],
    invalid:["اختَر نطاقًا صحيحًا داخل السورة.","Choose a valid range within the surah."],
    busy:["تعمل التلاوة في نافذة مصحف أخرى.","Recitation is playing in another Mushaf window."],
    verseOnly:["توقيت الكلمات غير متاح لهذا التسجيل. الآية المسموعة مميزة.","Word timings are unavailable for this recording. The playing ayah is marked."],
    finished:["انتهت التلاوة المطلوبة.","Playback complete."],
    storage:["تعذّر حفظ موضع الاستماع على الجهاز.","Listening position couldn't be saved."],
    preferencesError:["تعذّر حفظ إعدادات التلاوة.","Recitation settings couldn't be saved."],
    pass:["التكرار","Pass"]
  };

  function claimAudio() {
    if (!global.navigator.locks) return Promise.resolve(() => {});
    return new Promise(resolve => {
      global.navigator.locks.request("mueen-mushaf-recitation",{ifAvailable:true},lock => {
        if (!lock) { resolve(null); return; }
        return new Promise(release => resolve(release));
      }).catch(() => resolve(() => {}));
    });
  }

  function attach(api) {
    const panel = get("recitationPanel"), open = get("openRecitation"), play = get("recPlay");
    const settings = get("recOptions"), reciter = get("recReciter"), mode = get("recMode");
    const from = get("recFrom"), to = get("recTo"), count = get("recCount");
    const follow = get("recFollow"), volume = get("recVolume"), progress = get("recProgress");
    const prev = get("recPrevious"), next = get("recNext"), jump = get("recJump");
    const wordRanges = new WeakMap();
    let state = {id:"afasy",state:"idle",offset:null,volume:.8};
    let selected, selectedElement, playingElement, wordKey = "";
    let ready = false, firstDraw = true, rangeChapter, recentAyah;
    let settingsOpen = false, started = false, starting = false, generation = 0, closed = false, issue = "", lease;
    let preferenceWrites = Promise.resolve(), preferenceError = false;
    function savePreferences() {
      if (!ready || closed) return;
      const value = {mode:mode.value,follow:following(),id:reciter.value,volume:Number(volume.value) / 100};
      preferenceWrites = preferenceWrites.then(() => chrome.storage.local.set({[R.preferenceKey]:value})).then(() => {
        if (preferenceError) { preferenceError = false; render(); }
      }).catch(() => { preferenceError = true; render(); });
    }
    const active = () => ["loading","playing"].includes(state.state);
    const following = () => follow.getAttribute("aria-pressed") === "true";
    function renderPreferences() {
      const on = following();
      get("recFollowState").textContent = api.lang() === "en" ? (on ? "On" : "Off") : (on ? "مفعّل" : "متوقف");
      get("recVolumeValue").textContent = new Intl.NumberFormat(api.lang(),{style:"percent"}).format(Number(volume.value) / 100);
      volume.style.setProperty("--volume-fill", volume.value + "%");
    }
    const t = key => copy[key][api.lang() === "en" ? 1 : 0];
    const number = value => global.AZKAR.localizeDigits(value,api.lang());
    const chosen = () => selected ?? api.position();
    const player = R.create({
      read:async () => (await chrome.storage.local.get(R.key))[R.key],
      write:value => chrome.storage.local.set({[R.key]:value}),
      asset:path => chrome.runtime.getURL(path),
      emit:receive
    });
    const set = (el,text) => { if (el.textContent !== text) el.textContent = text; };
    const options = (el,items,preferred = el.value) => {
      el.replaceChildren(...items.map(([key,text]) => new Option(text,key)));
      if ([...el.options].some(option => option.value === preferred)) el.value = preferred;
    };
    function describe(offset) {
      const verse = R.locate(offset);
      return verse ? api.name(verse.surah)+" · "+t("verse")+" "+number(verse.ayah) : "";
    }
    function dropLease() {
      lease?.();
      lease = null;
    }

    function paint() {
      const target = api.verse(chosen());
      const speaking = active() ? api.verse(state.offset) : null;
      if (target !== selectedElement) {
        selectedElement?.classList.remove("rec-selected");
        selectedElement?.removeAttribute("aria-current");
        if (selectedElement) selectedElement.tabIndex = -1;
        selectedElement = target;
        if (target) {
          target.classList.add("rec-selected");
          target.setAttribute("aria-current","true");
          target.tabIndex = 0;
        }
      }
      if (speaking !== playingElement) {
        playingElement?.classList.remove("rec-current");
        playingElement = speaking;
        speaking?.classList.add("rec-current");
        wordKey = "";
      }
      const word = state.state === "playing" ? state.word : null;
      const nextKey = word && speaking ? [state.id,state.offset,word.first,word.last,word.held].join(":") : "-";
      if (nextKey === wordKey) return;
      wordKey = nextKey;
      const highlights = global.CSS?.highlights;
      if (!highlights || typeof Highlight !== "function") return;
      highlights.delete("mueen-spoken-word");
      highlights.delete("mueen-held-word");
      const text = speaking?.firstChild;
      if (!word || text?.nodeType !== Node.TEXT_NODE) return;
      if (!wordRanges.has(text)) {
        wordRanges.set(text,[...text.data.matchAll(/\S+/gu)].filter(match => /\p{L}/u.test(match[0].replace(/ـ/g,""))));
      }
      const words = wordRanges.get(text);
      const first = words[word.first], last = words[word.last - 1];
      if (words.length !== state.words || !first || !last) return;
      const range = new Range();
      range.setStart(text,first.index);
      range.setEnd(text,last.index + last[0].length);
      const highlight = new Highlight(range);
      highlight.priority = 1;
      highlights.set(word.held ? "mueen-held-word" : "mueen-spoken-word",highlight);
    }

    function rangeFields(reset = false) {
      const verse = R.locate(chosen());
      if (!verse || !reset && rangeChapter === verse.surah) return;
      const preferred = String(verse.ayah);
      rangeChapter = verse.surah;
      const items = Array.from({length:R.counts[rangeChapter - 1]},(_,index) => [index+1,number(index+1)]);
      options(from,items,preferred);
      options(to,items,preferred);
    }

    function render() {
      if (closed) return;
      const isActive = active() || starting;
      open.setAttribute("aria-expanded",String(settingsOpen));
      settings.hidden = !settingsOpen;
      if (isActive !== panel.hasAttribute("data-active")) {
        if (isActive) api.verses.style.setProperty("--rec-fit",getComputedStyle(api.verses).fontSize);
        else api.verses.style.removeProperty("--rec-fit");
        panel.toggleAttribute("data-active",isActive);
      }
      get("recRange").hidden = mode.value !== "range";
      const playKind = isActive ? "stop" : "play";
      if (firstDraw || play.dataset.kind !== playKind) {
        play.dataset.kind = playKind;
        get("recPlayIcon").innerHTML = glyphs[playKind];
        firstDraw = false;
      }
      set(get("recPlayText"),t(isActive ? "stop" : state.state === "error" ? "retry" : "play"));
      const label = t(isActive ? "stopAudio" : state.state === "error" ? "retry" : "playFrom");
      play.setAttribute("aria-label",label);
      play.title = label + (isActive ? "" : " · " + describe(chosen()));
      const currentVerse = R.locate(active() ? state.offset : chosen());
      const surahName = currentVerse ? api.name(currentVerse.surah) : "";
      const ayahLabel = currentVerse ? t("verse")+" "+number(currentVerse.ayah) : "";
      set(get("recSurah"),surahName);
      set(get("recAyah"),ayahLabel);
      const verseLabel = currentVerse ? surahName+" · "+ayahLabel : "";
      if (get("recVerse").title !== verseLabel) get("recVerse").title = verseLabel;
      jump.hidden = !active() || Boolean(api.verse(state.offset));
      const range = state.plan?.mode === "range" ? state.plan : null;
      prev.disabled = !active() || state.offset <= (range?.start ?? 0);
      next.disabled = !active() || state.offset >= (range?.end ?? R.length - 1);
      progress.max = state.duration > 0 ? state.duration : 1;
      progress.value = Math.max(0,Math.min(progress.max,state.seconds || 0));
      const seconds = Math.floor(state.seconds || 0);
      set(get("recClock"),number(Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0")));
      if (document.activeElement !== volume) volume.value = String(Math.round(state.volume * 100));
      renderPreferences();
      if (document.activeElement !== reciter) reciter.value = state.id;
      const status = [];
      if (issue) status.push(t(issue));
      else if (starting || state.state === "loading") status.push(t("loading"));
      else if (state.state === "error") status.push(t(copy[state.issue] ? state.issue : "network"));
      else if (started && state.state === "finished") status.push(t("finished"));
      else if (state.state === "playing" && !state.coverage) status.push(t("verseOnly"));
      if (active() && range) status.push(t("pass")+" "+number(range.pass)+" / "+number(range.times));
      if (state.storageError) status.push(t("storage"));
      if (preferenceError) status.push(t("preferencesError"));
      const statusText = status.join(" · ");
      set(get("recStatus"),statusText);
      if (get("recStatus").title !== statusText) get("recStatus").title = statusText;
      paint();
    }

    function receive(update) {
      if (closed || !ready || !update || !Object.hasOwn(R.tracks,update.id)) return;
      state = update;
      if (!active()) {
        recentAyah = null;
        if (!starting) dropLease();
      } else {
        issue = "";
        if (state.offset !== recentAyah && following() && !document.querySelector("dialog[open]")) {
          recentAyah = state.offset;
          api.reveal(state.offset);
        }
      }
      render();
    }
    async function act(action,values = {}) {
      if (closed || !ready) return;
      issue = "";
      if (!["start","resume","stop"].includes(action)) {
        if (action === "reciter" && starting) {
          generation++;
          starting = false;
        }
        await player.command({action,...values});
        return;
      }
      const ticket = ++generation;
      if (action === "stop") {
        starting = false;
        await player.command({action});
        if (ticket === generation) dropLease();
        return;
      }
      if (!lease) {
        starting = true;
        render();
        const release = await claimAudio();
        if (closed || ticket !== generation) { release?.(); return; }
        if (!release) {
          starting = false;
          issue = "busy";
          render();
          return;
        }
        lease = release;
      }
      const result = await player.command({action,...values});
      if (closed || ticket !== generation) return;
      starting = false;
      if (result?.invalid) {
        issue = "invalid";
        if (!active()) dropLease();
        render();
        return;
      }
      render();
    }

    function selectAyah(offset,focus = false) {
      if (!R.locate(offset) || closed) return;
      selected = offset;
      api.select(offset);
      if ((active() || starting || state.state === "error") && offset !== state.offset) void act("stop");
      if (settingsOpen) rangeFields(true);
      render();
      if (focus) api.verse(offset)?.focus({preventScroll:true});
    }

    function start(range = false) {
      if (!ready || closed) return;
      let target = chosen();
      const id = reciter.value;
      if (!range && mode.value === "range") {
        settingsOpen = true;
        rangeFields();
        render();
        from.focus();
        return;
      }
      let args = {id,mode:mode.value,from:target};
      if (range) {
        if (!rangeChapter || Number(from.value) > Number(to.value)) {
          issue = "invalid"; render(); from.focus(); return;
        }
        const base = R.starts[rangeChapter-1] - 1;
        target = base + Number(from.value);
        args = {id,mode:"range",from:target,to:base+Number(to.value),times:Number(count.value)};
        selected = target;
      }
      started = true;
      api.reveal(target,true);
      void act("start",args);
    }

    function localize() {
      document.querySelectorAll("[data-rec]").forEach(el => set(el,t(el.dataset.rec)));
      document.querySelectorAll("[data-rec-aria]").forEach(el => {
        const title = t(el.dataset.recAria);
        el.setAttribute("aria-label",title);
        el.title = title;
      });
      open.title = t("options");
      open.setAttribute("aria-label",open.title);
      options(reciter,Object.entries(R.tracks).map(([id,track])=>[id,track[api.lang()]]),state.id);
      options(mode,R.modes.map(key=>[key,t(key)]));
      options(count,R.repeats.map(n=>[n,number(n)+" ×"]),count.value || "3");
      if (rangeChapter) {
        const selectedValues = [from.value,to.value];
        const items = Array.from({length:R.counts[rangeChapter - 1]},(_,index) => [index+1,number(index+1)]);
        options(from,items,selectedValues[0]); options(to,items,selectedValues[1]);
      }
      render();
    }
    open.addEventListener("click",() => {
      settingsOpen = !settingsOpen;
      if (settingsOpen) rangeFields();
      render();
    });
    play.addEventListener("click",() => {
      if (active() || starting) void act("stop");
      else if (state.state === "error") void act("resume");
      else start();
    });
    prev.addEventListener("click",() => { selected = null; void act("step",{delta:-1}); });
    next.addEventListener("click",() => { selected = null; void act("step",{delta:1}); });
    jump.addEventListener("click",() => { if (active()) api.reveal(state.offset,true); });
    follow.addEventListener("click",() => {
      follow.setAttribute("aria-pressed",String(!following()));
      renderPreferences();
      savePreferences();
      if (following() && active()) api.reveal(state.offset,true);
    });
    reciter.addEventListener("change",() => {
      savePreferences();
      void player.preload(reciter.value);
      void act("reciter",{id:reciter.value});
    });
    volume.addEventListener("input",() => { renderPreferences(); void act("volume",{value:Number(volume.value)/100}); });
    volume.addEventListener("change",savePreferences);
    mode.addEventListener("change",() => {
      savePreferences();
      if (mode.value === "range") rangeFields();
      if (state.state === "error") void act("stop");
      render();
    });
    from.addEventListener("change",() => { if (+to.value < +from.value) to.value = from.value; });
    settings.addEventListener("submit",event => { event.preventDefault(); if (mode.value === "range") start(true); });
    api.verses.addEventListener("click",event => {
      const verse = event.target.closest("[data-ayah]");
      if (verse && global.getSelection()?.isCollapsed !== false) selectAyah(Number(verse.dataset.ayah),true);
    });
    api.verses.addEventListener("keydown",event => {
      const verse = event.target.closest("[data-ayah]");
      if (!verse) return;
      const offset = Number(verse.dataset.ayah);
      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); selectAyah(offset,true); }
      if (["ArrowUp","ArrowDown"].includes(event.key)) {
        const next = offset + (event.key === "ArrowUp" ? -1 : 1);
        if (api.verse(next)) { event.preventDefault(); selectAyah(next,true); }
      }
    });

    let completion;
    function close() {
      if (completion) return completion;
      closed = true;
      generation++;
      starting = false;
      completion = Promise.all([player.close(),preferenceWrites]);
      dropLease();
      return completion;
    }
    global.addEventListener("pagehide",close);
    localize();
    get("recHeader").hidden = false;
    panel.hidden = false;
    play.disabled = true;
    open.disabled = true;
    void Promise.all([
      player.command({action:"status"}),
      chrome.storage.local.get(R.preferenceKey).then(items => items[R.preferenceKey]).catch(() => null)
    ]).then(async ([snapshot,preferences]) => {
      if (closed) return;
      const preferred = preferences?.mode ?? snapshot.plan?.mode;
      if (R.modes.includes(preferred)) mode.value = preferred;
      if (preferences?.follow === false) follow.setAttribute("aria-pressed","false");
      if (Object.hasOwn(R.tracks,preferences?.id) && preferences.id !== snapshot.id) {
        snapshot = await player.command({action:"reciter",id:preferences.id});
      }
      if (Number.isFinite(preferences?.volume) && preferences.volume >= 0 && preferences.volume <= 1 &&
          preferences.volume !== snapshot.volume) {
        snapshot = await player.command({action:"volume",value:preferences.volume});
      }
      if (closed) return;
      ready = true;
      play.disabled = open.disabled = false;
      receive({...snapshot,state:"idle",word:null});
      void player.preload(snapshot.id);
    });
    return {
      localize,
      context() {
        if (selected !== undefined && selected !== null && !api.verse(selected)) selected = null;
        if (settingsOpen && !active()) rangeFields();
        render();
      },
      dismissSettings() {
        if (!settingsOpen) return false;
        settingsOpen = false;
        render();
        open.focus({preventScroll:true});
        return true;
      },
      close
    };
  }

  global.MueenRecitationUI = {attach};
})(globalThis);

