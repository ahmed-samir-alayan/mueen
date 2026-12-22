
(function (global) {
  "use strict";

  const tracks = Object.freeze({
    afasy:{ar:"مشاري راشد العفاسي",en:"Mishary Alafasy",prefix:"https://verses.quran.foundation/Alafasy/mp3/"},
    husary:{ar:"محمود خليل الحصري",en:"Mahmoud Khalil Al-Husary",prefix:"https://mirrors.quranicaudio.com/everyayah/Husary_64kbps/"},
    minshawi:{ar:"محمد صديق المنشاوي",en:"Muhammad Siddiq Al-Minshawi",prefix:"https://verses.quran.foundation/Minshawi/Murattal/mp3/"}
  });
  const counts = [7,286,200,176,120,165,206,75,129,109,123,111,43,52,99,128,111,110,98,135,112,78,118,64,77,227,93,88,69,60,34,30,73,54,45,83,182,88,75,85,54,53,89,59,37,35,38,29,18,45,60,49,62,55,78,96,29,22,24,13,14,11,11,18,12,12,30,52,52,44,28,28,20,56,40,31,50,40,46,42,29,19,36,25,22,17,19,26,30,20,15,21,11,8,8,19,5,8,8,11,11,8,3,9,5,4,7,3,6,3,5,4,5,6];
  const starts = counts.map((count,i) => i ? counts.slice(0,i).reduce((sum,n)=>sum+n,0) : 0);
  const length = starts.at(-1) + counts.at(-1);
  const key = "mueen_quran_listening_v1";
  const preferenceKey = "mueen_quran_playback_preferences_v1";
  const modes = Object.freeze(["continue", "ayah", "surah", "range"]);
  const isOffset = n => Number.isInteger(n) && n >= 0 && n < length;
  const isTrack = id => typeof id === "string" && Object.hasOwn(tracks,id);
  const volumeValue = n => Number.isFinite(n) && n >= 0 && n <= 1;
  const repeats = Object.freeze([1,2,3,5,10]);
  const clamp = (n,min,max) => Math.max(min,Math.min(max,n));

  function locate(offset) {
    if (!isOffset(offset)) return null;
    const index = starts.findLastIndex(n => n <= offset);
    return {surah:index+1,ayah:offset-starts[index]+1,first:starts[index],last:starts[index]+counts[index]-1};
  }

  function trackUrl(id,offset) {
    const verse = locate(offset);
    if (!isTrack(id) || !verse) return "";
    return tracks[id].prefix + [verse.surah,verse.ayah].map(n=>String(n).padStart(3,"0")).join("") + ".mp3";
  }

  function makePlan(mode,from,to,times) {
    const verse = locate(from);
    if (!verse) return null;
    switch (mode) {
      case "ayah": return {mode,start:from,end:from,times:1,pass:1};
      case "surah": return {mode,start:from,end:verse.last,times:1,pass:1};
      case "continue": return {mode,start:from,end:length-1,times:1,pass:1};
      case "range":
        if (!isOffset(to) || to < from || to > verse.last || !repeats.includes(times)) return null;
        return {mode,start:from,end:to,times,pass:1};
      default: return null;
    }
  }

  function normalize(raw) {
    if (!raw || !isOffset(raw.offset) || !isTrack(raw.id)) return null;
    const plan = makePlan(raw.plan?.mode,raw.plan?.start,raw.plan?.end,raw.plan?.times);
    const within = plan && raw.offset >= plan.start && raw.offset <= plan.end;
    if (within && Number.isInteger(raw.plan.pass)) plan.pass = clamp(raw.plan.pass,1,plan.times);
    return {
      id:raw.id,offset:raw.offset,seconds:Number.isFinite(raw.seconds) ? clamp(raw.seconds,0,720) : 0,
      volume:volumeValue(raw.volume) ? raw.volume : .8,
      finished:raw.finished === true,
      plan:within ? plan : makePlan("continue",raw.offset)
    };
  }

  function wordAt(table, ms, duration) {
    if (!Array.isArray(table) || table.length < 6 || !Number.isFinite(duration) ||
        table.at(-1) > duration * 1000 + 350) return null;
    let lo = 0, hi = (table.length - 2) / 4;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (table[4 * mid + 4] <= ms) lo = mid + 1;
      else hi = mid;
    }
    if (lo === 0) return null;
    const start = (lo - 1) * 4 + 2;
    const end = table[start + 3];
    const pause = ms >= end;
    // Short boundary gaps should not flash. Longer gaps in a row with reported
    // recognition issues can contain untimed speech, so only show its last
    // reliably mapped word with the visually distinct held state.
    return { first:table[start], last:table[start + 1], held:pause && (table[1] === 1 || ms - end >= 95 || lo * 4 + 2 === table.length) };
  }

  function create({read,write,asset,emit,makeAudio = () => new Audio(),setTimer = setTimeout,
    clearTimer = clearTimeout,now = Date.now}) {
    let saved;
    let id = "afasy", offset = null, plan = null, volume = .8;
    let current, state = "idle", issue = "", seconds = 0, duration = 0, word = null, coverage = false, words = 0;
    let closed = false;
    let deadline, sampler, lastSaved = 0, revision = 0, lastPublished = "";
    let writes = Promise.resolve(), preferencesChanged = false;
    let storageError = false;
    const datasets = new Map();
    const ready = Promise.resolve().then(read).then(raw => {
      saved = normalize(raw);
      if (!saved || preferencesChanged) return;
      id = saved.id; volume = saved.volume; offset = saved.offset; plan = saved.plan;
      state = saved.finished ? "finished" : "paused";
      seconds = saved.seconds;
    }).catch(() => { storageError = true; });
    const snapshot = () => ({id,offset,plan,volume,seconds,duration,word,coverage,words,state,issue,
      saved:!!saved,storageError});
    function publish(force = false) {
      const value = snapshot();
      const signature = [id,offset,plan?.pass,state,issue,word?.first,word?.last,word?.held,coverage,Math.floor(seconds),
        Math.ceil(duration),volume,value.saved,storageError].join("|");
      if (!force && lastPublished === signature) return;
      lastPublished = signature;
      emit(value);
    }

    function persist(finished = false) {
      if (!isOffset(offset)) return;
      saved = normalize({id,offset,seconds,volume,plan,finished});
      const version = saved;
      lastSaved = now();
      writes = writes.then(() => write(version)).then(() => {
        if (storageError) { storageError = false; publish(); }
      }).catch(() => { storageError = true; publish(); });
    }

    function timing(id) {
      if (!isTrack(id)) return Promise.resolve(null);
      if (!datasets.has(id)) datasets.set(id,(async () => {
        const response = await fetch(asset("mushaf/data/timings-"+id+".json.gz"));
        if (!response.ok || !response.body || typeof DecompressionStream !== "function") throw Error("Timing data unavailable");
        const json = await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).json();
        if (!Array.isArray(json) || json.length !== length) throw Error("Timing data is incomplete");
        return json;
      })().catch(() => { datasets.delete(id); return null; }));
      return datasets.get(id);
    }

    function stopMedia() {
      clearTimer(deadline);
      clearTimer(sampler);
      revision++;
      if (!current) return;
      const previous = current;
      current = null;
      previous.pause();
      previous.removeAttribute("src");
      previous.load();
    }

    function sample() {
      if (!current) return;
      if (Number.isFinite(current.currentTime)) seconds = current.currentTime;
      const table = current.mueenTimings;
      coverage = Boolean(table && Number.isFinite(current.duration) && table.at(-1) <= current.duration * 1000 + 350);
      words = coverage ? table[0] : 0;
      word = state === "playing" && coverage ? wordAt(table,seconds * 1000,current.duration) : null;
      if (state === "playing" && now() - lastSaved >= 5000) persist();
      publish();
    }

    function stopWithError(code) {
      clearTimer(deadline);
      clearTimer(sampler);
      const time = current?.currentTime;
      if (Number.isFinite(time) && (state === "playing" || time > 0)) seconds = time;
      stopMedia();
      state = "error";
      issue = code;
      word = null;
      persist();
      publish(true);
    }

    function watchdog() {
      clearTimer(deadline);
      deadline = setTimer(() => stopWithError("network"),14000);
    }

    function nextEnd() {
      if (offset < plan.end) { startAt(offset+1,0); return; }
      if (plan.pass < plan.times) {
        plan = {...plan,pass:plan.pass+1};
        startAt(plan.start,0);
        return;
      }
      stopMedia();
      state = "finished";
      seconds = 0;
      word = null;
      persist(true);
      publish(true);
    }

    function startAt(target,resume = 0) {
      stopMedia();
      const version = revision;
      const audio = current = makeAudio();
      const active = () => current === audio && revision === version;
      const listen = (event,callback) => audio.addEventListener(event,() => { if (active()) callback(); });
      offset = target;
      seconds = resume;
      duration = 0;
      coverage = false;
      words = 0;
      word = null;
      issue = "";
      state = "loading";
      audio.preload = "auto";
      audio.volume = volume;
      audio.mueenTimings = null;
      listen("loadedmetadata",() => {
        duration = Number.isFinite(audio.duration) ? audio.duration : 0;
        if (resume > 0 && resume < duration - .35) audio.currentTime = resume;
        if (!duration || resume >= duration - .35) seconds = 0;
        if (state === "paused") { publish(); return; }
        publish();
      });
      listen("playing",() => {
        if (state === "paused") { audio.pause(); return; }
        clearTimer(deadline);
        clearTimer(sampler);
        state = "playing";
        sample();
        persist();
        const monitor = () => {
          if (!active() || state !== "playing") return;
          sample(); sampler = setTimer(monitor,45);
        };
        sampler = setTimer(monitor,45);
        publish(true);
      });
      listen("waiting",() => {
        if (state !== "playing") return;
        clearTimer(sampler);
        state = "loading"; word = null; watchdog(); publish();
      });
      listen("timeupdate",() => { if (state === "playing") sample(); });
      listen("error",() => stopWithError(audio.error?.code === 4 ? "media" : "network"));
      listen("ended",() => { if (["playing","loading"].includes(state)) nextEnd(); });
      audio.src = trackUrl(id,offset);
      watchdog();
      const started = audio.play();
      if (started?.catch) started.catch(error => {
        if (active() && state !== "paused") stopWithError(error.name === "NotAllowedError" ? "blocked" : "network");
      });
      void timing(id).then(verses => {
        if (!active()) return;
        audio.mueenTimings = verses?.[target] || null;
        if (state === "playing") sample();
      });
      publish(true);
    }

    async function command(request) {
      await ready;
      if (closed || request?.action === "status") return snapshot();
      if (!request) return {...snapshot(),invalid:true};
      preferencesChanged = true;
      switch (request.action) {
        case "start": {
          const next = makePlan(request.mode,request.from,request.to,request.times);
          if (!next || !isTrack(request.id)) return {...snapshot(),invalid:true};
          id = request.id; plan = next;
          startAt(next.start);
          break;
        }
        case "resume": {
          if (["playing","loading"].includes(state)) break;
          if (!isOffset(offset) || !plan) return {...snapshot(),invalid:true};
          if (state === "finished") {
            plan = {...plan,pass:1};
            startAt(plan.start);
          } else startAt(offset,seconds);
          break;
        }
        case "pause": {
          if (!["playing","loading"].includes(state)) break;
          if (state === "playing") sample();
          stopMedia();
          state = "paused";
          word = null;
          persist();
          break;
        }
        case "stop": {
          if (!["playing","loading","paused","error"].includes(state)) break;
          stopMedia();
          state = "idle";
          issue = "";
          seconds = 0;
          duration = 0;
          word = null;
          words = 0;
          coverage = false;
          if (isOffset(offset)) persist();
          break;
        }
        case "reciter": {
          if (!isTrack(request.id) || request.id === id) break;
          id = request.id;
          const playing = ["playing","loading"].includes(state);
          if (playing) startAt(offset,0);
          else if (isOffset(offset)) { stopMedia(); state = "paused"; issue = ""; seconds = 0; duration = 0; coverage = false; persist(); }
          break;
        }
        case "volume":
          if (volumeValue(request.value)) {
            volume = request.value;
            if (current) current.volume = volume;
            if (saved) persist(state === "finished");
          }
          break;
        case "step": {
          if (!isOffset(offset) || ![-1,1].includes(request.delta)) break;
          const target = offset + request.delta;
          if (!isOffset(target) || (plan.mode === "range" && (target < plan.start || target > plan.end))) break;
          if (plan.mode !== "range" && (target < plan.start || target > plan.end)) plan = makePlan(plan.mode,target);
          if (["playing","loading"].includes(state)) startAt(target);
          else { stopMedia(); offset = target; state = "paused"; issue = ""; seconds = 0; duration = 0; coverage = false; persist(); }
          break;
        }
        default: return {...snapshot(),invalid:true};
      }
      publish(true);
      return snapshot();
    }

    function close() {
      if (closed) return writes;
      closed = true;
      if (current) {
        if (Number.isFinite(current.currentTime) && (state === "playing" || current.currentTime > 0)) seconds = current.currentTime;
        stopMedia();
        state = "paused";
        word = null;
        persist();
      }
      return writes;
    }

    return {command,preload:timing,close};
  }

  global.MueenRecitation = { key,preferenceKey,modes,tracks,counts,starts,length,repeats,locate,trackUrl,makePlan,normalize,wordAt,create };
})(globalThis);

