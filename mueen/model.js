(function (global) {
  "use strict";
  // Preview QA covered the bilingual chapter matrix, exact outlines, both
  // entry points for four windows, reading sample restoration, and the toolbar.
  // The guide can be tested in any palette from the single HTML preview.
  global.mountMueenGuide = function (options) {
    const scope = options.scope || document;
    const get = id => scope.querySelector("#" + id);
    const launcher = get("guidedTourButton"), layer = get("mueenGuide");
    const home = layer.parentNode, card = layer.querySelector(".mueen-guide-card");
    const shade = layer.querySelector(".mueen-guide-shade"), spots = layer.querySelector(".mueen-guide-spots");
    const action = get("guideAction"), feedback = get("guideFeedback");
    const title = get("guideTitle"), note = get("guideNote"), list = get("guideChapterList");
    const exit = get("guideExit"), menu = get("guideChapters"), footer = get("guideFooter");
    const progress = get("guideProgress"), back = get("guideBack"), next = get("guideNext");
    const chapters = options.chapters;
    const activeChapter = id => chapters.find(chapter => chapter.id === id);
    const copy = {
      ar: {
        title: "دليل مُعين", reader: "دليل المصحف",
        close: "إنهاء الجولة", menu: "فهرس الجولة", back: "السابق", next: "التالي", done: "إنهاء الفصل",
        resume: "متابعة من آخر خطوة", completed: "مكتمل", remaining: (n, count) => count === 1 ? "خطوة واحدة" : count === 2 ? "خطوتان" : n + (count <= 10 ? " خطوات" : " خطوة"),
        progress: (a,b) => a + " من " + b,
      },
      en: {
        title: "Mueen guide", reader: "Mushaf guide",
        close: "Exit guide", menu: "Guide chapters", back: "Back", next: "Next", done: "Finish chapter",
        resume: "Continue from last step", completed: "Done", remaining: n => n + (n === "1" ? " step" : " steps"),
        progress: (a,b) => a + " of " + b,
      }
    };
    const localeRoot = options.scope || document.documentElement;
    const lang = () => localeRoot.lang === "en" ? "en" : "ar";
    const number = n => options.number(n, lang());
    const icon = name => options.icon(name);
    const label = (element, text) => { element.setAttribute("aria-label", text); element.title = text; };
    const key = "mueen_guided_tour_2_" + options.surface;
    let record = { completed: [], checkpoint: null }, pendingWrite = Promise.resolve();
    let session, origin, chapter, index, anchors = [], portal, focusReturn, frame = 0, preparing = false;
    let localChapter, firstLocalStep = 0;
    const lifetime = new AbortController();
    const resize = new ResizeObserver(queuePlacement);
    const featureChanges = new MutationObserver(() => {
      if (!session || !chapter || preparing) return;
      const preferred = findAnchors(chapter.steps[index]);
      if (preferred.length === anchors.length && preferred.every((item, i) => item === anchors[i])) return;
      anchors = preferred;
      observeSizes();
      queuePlacement();
    });
    const locale = new MutationObserver(() => {
      decorate();
      if (session) { render(); queuePlacement(); }
    });
    locale.observe(localeRoot, {attributes: true, attributeFilter: ["lang"]});

    const ready = Promise.resolve(chrome.storage.local.get(key)).then(data => {
      if (session || !data[key] || typeof data[key] !== "object") return;
      const { completed, checkpoint, introduced } = data[key];
      const steps = activeChapter(checkpoint?.chapter)?.steps;
      record = {
        completed: Array.isArray(completed) ? completed.filter(id => activeChapter(id)) : [],
        checkpoint: steps?.some(step => step.id === checkpoint.step) ? checkpoint : null,
        introduced: introduced === true || completed?.includes?.("intro") === true
      };
    }).catch(() => {});

    function persist() {
      const snapshot = structuredClone(record);
      pendingWrite = pendingWrite.catch(() => {}).then(() => chrome.storage.local.set({[key]: snapshot}));
    }

    function decorate() {
      const words = copy[lang()];
      label(launcher, options.labels?.[lang()] || (options.surface === "reader" ? words.reader : words.title));
      for (const control of scope.querySelectorAll("[data-local-guide]")) {
        const target = activeChapter(control.dataset.localGuide);
        if (target) label(control, lang() === "en" ? target.en + " guide" : "دليل " + target.ar);
      }
      label(exit, words.close);
      label(menu, words.menu);
    }

    function addChoice(text, glyph, detail, action, resume = false) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "quiet-btn guide-chapter";
      const mark = document.createElement("span");
      mark.innerHTML = icon(glyph);
      mark.setAttribute("aria-hidden", "true");
      const name = document.createElement("span");
      name.textContent = text;
      button.append(mark, name);
      if (resume) {
        const end = document.createElement("span");
        end.className = "guide-chapter-end";
        end.textContent = detail;
        button.dataset.resume = "";
        button.append(end);
      } else {
        button.setAttribute("aria-description", detail);
      }
      button.addEventListener("click", action);
      list.append(button);
    }

    function render() {
      const language = lang(), words = copy[language];
      card.toggleAttribute("data-guide-menu", !chapter);
      list.hidden = Boolean(chapter);
      footer.hidden = !chapter;
      if (chapter) card.setAttribute("aria-describedby",note.id);
      else card.removeAttribute("aria-describedby");
      const step = chapter?.steps[index];
      menu.hidden = Boolean(localChapter);
      action.hidden = !step?.action;
      if (step?.action) action.textContent = step.action[language];
      feedback.textContent = "";
      feedback.hidden = true;
      if (chapter) {
        [title.textContent, note.textContent] = chapter.steps[index][language];
        progress.textContent = words.progress(number(index + 1), number(chapter.steps.length));
        back.disabled = index === (localChapter === chapter.id ? firstLocalStep : 0);
        back.textContent = words.back;
        next.textContent = index + 1 === chapter.steps.length ?
          (chapter.id === "intro" ? (language === "en" ? "Open Home guide" : "ابدأ دليل الرئيسية") : words.done) : words.next;
        return;
      }
      title.textContent = options.labels?.[lang()] || (options.surface === "reader" ? words.reader : words.title);
      note.textContent = "";
      list.replaceChildren();
      const previous = activeChapter(record.checkpoint?.chapter);
      if (previous) {
        const step = previous.steps.findIndex(item => item.id === record.checkpoint.step);
        if (step >= 0) addChoice(words.resume, "refresh", previous[language], () => show(previous, step), true);
      }
      for (const item of chapters) {
        const detail = record.completed.includes(item.id) ? words.completed :
          item.steps ? words.remaining(number(item.steps.length), item.steps.length) : (language === "en" ? "Open" : "فتح");
        addChoice(item[language], item.icon, detail, () => {
          if (item.steps) show(item, 0);
          else runExternal(item.id);
        });
      }
    }

    function scrollParent(node) {
      for (let parent = node?.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
        if (/auto|scroll/.test(getComputedStyle(parent).overflowY)) return parent;
        if (parent.matches("dialog[open]")) break;
      }
      return null;
    }

    function reveal(elements) {
      const first = elements[0];
      const scroll = scrollParent(first);
      if (!scroll) return;
      const view = scroll.getBoundingClientRect();
      const related = elements.filter(element => scrollParent(element) === scroll).map(element => element.getBoundingClientRect());
      const preferred = {
        top: Math.min(...related.map(box => box.top)),
        bottom: Math.max(...related.map(box => box.bottom))
      };
      const bottom = Math.min(view.bottom, innerHeight);
      const box = preferred.bottom - preferred.top <= bottom - view.top - 20
        ? preferred : first.getBoundingClientRect();
      if (box.top < view.top + 10) scroll.scrollTop += box.top - view.top - 10;
      else if (box.bottom > bottom - 10) scroll.scrollTop += box.bottom - bottom + 10;
    }

    function corner(value, width, height) {
      const [horizontal, vertical = horizontal] = value.split(/\s+/);
      const length = (unit, size) => unit.endsWith("%") ? parseFloat(unit) * size / 100 : parseFloat(unit);
      return [length(horizontal, width) || 0, length(vertical, height) || 0];
    }

    function fitCorners(radii, width, height) {
      const [tl,tr,br,bl] = radii;
      const scale = Math.min(1,
        width / (tl[0] + tr[0] || 1), width / (bl[0] + br[0] || 1),
        height / (tl[1] + bl[1] || 1), height / (tr[1] + br[1] || 1));
      return radii.map(radius => radius.map(part => part * scale));
    }

    function overflowArea(element, bounds) {
      const area = {...bounds};
      for (let parent = element.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
        const style = getComputedStyle(parent);
        const clipX = /auto|scroll|hidden|clip/.test(style.overflowX);
        const clipY = /auto|scroll|hidden|clip/.test(style.overflowY);
        if (clipX || clipY) {
          const box = parent.getBoundingClientRect();
          if (clipX) { area.left = Math.max(area.left, box.left); area.right = Math.min(area.right, box.right); }
          if (clipY) { area.top = Math.max(area.top, box.top); area.bottom = Math.min(area.bottom, box.bottom); }
        }
        if (parent.matches("dialog[open]")) break;
      }
      return area;
    }

    function visibleBox(anchor) {
      // A switch label provides a larger hit area than its visible track.
      if (anchor.matches(".master-toggle")) return anchor.querySelector(".track") || anchor;
      if (anchor.matches("summary") && anchor.parentElement.matches("details:not([open])")) {
        const sheet = anchor.parentElement;
        if (["TopLeft","TopRight","BottomRight","BottomLeft"].some(side =>
          parseFloat(getComputedStyle(sheet)["border"+side+"Radius"]) > 0)) return sheet;
      }
      return anchor;
    }

    function textBounds(element) {
      // Measure bare text independently of the row it sits in.
      const isText = element.matches("h1,h2,h3,h4,h5,h6,p,small,span,bdi,output,label");
      if (!isText || element.querySelector("input,select,textarea,button,a[href]")) return null;
      const style = getComputedStyle(element);
      if (parseFloat(style.borderTopWidth) || parseFloat(style.borderInlineStartWidth)) return null;
      if (style.backgroundColor !== "rgba(0, 0, 0, 0)" || style.backgroundImage !== "none") return null;
      const cursor = document.createTreeWalker(element,NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      const lines = [];
      while (cursor.nextNode()) {
        if (!cursor.currentNode.nodeValue.trim()) continue;
        range.selectNodeContents(cursor.currentNode);
        for (const line of range.getClientRects()) if (line.width && line.height) lines.push(line);
      }
      if (!lines.length) return null;
      const left = Math.min(...lines.map(line=>line.left)), top = Math.min(...lines.map(line=>line.top));
      const right = Math.max(...lines.map(line=>line.right)), bottom = Math.max(...lines.map(line=>line.bottom));
      return new DOMRect(left,top,right-left,bottom-top);
    }

    function frameFor(peer, peers, limit, viewport) {
      const {element,rect,text} = peer;
      const clip = overflowArea(element,{
        left:Math.max(viewport.left,limit.left),top:Math.max(viewport.top,limit.top),
        right:Math.min(viewport.right,limit.right),bottom:Math.min(viewport.bottom,limit.bottom)
      });
      if (rect.right <= clip.left || rect.left >= clip.right || rect.bottom <= clip.top || rect.top >= clip.bottom) return null;
      const style = getComputedStyle(element);
      const values = [style.borderTopLeftRadius, style.borderTopRightRadius, style.borderBottomRightRadius, style.borderBottomLeftRadius];
      const outline = {left:rect.left,top:rect.top,right:rect.right,bottom:rect.bottom};

      if (text) {
        const margin = {top:2,right:2,bottom:2,left:2};
        for (const other of peers) {
          if (other === peer) continue;
          const next = other.rect;
          const gap = space => Math.max(0, space / (other.text ? 2 : 1));
          if (rect.right > next.left && rect.left < next.right) {
            if (next.bottom <= rect.top) margin.top = Math.min(margin.top,gap(rect.top-next.bottom));
            if (next.top >= rect.bottom) margin.bottom = Math.min(margin.bottom,gap(next.top-rect.bottom));
          }
          if (rect.bottom > next.top && rect.top < next.bottom) {
            if (next.right <= rect.left) margin.left = Math.min(margin.left,gap(rect.left-next.right));
            if (next.left >= rect.right) margin.right = Math.min(margin.right,gap(next.left-rect.right));
          }
        }
        outline.left = rect.left-margin.left;
        outline.top = rect.top-margin.top;
        outline.right = rect.right+margin.right;
        outline.bottom = rect.bottom+margin.bottom;
      }

      const radii = text ? [[4,4],[4,4],[4,4],[4,4]] :
        fitCorners(values.map(value => corner(value,rect.width,rect.height)),rect.width,rect.height);
      // Preserve the component's original corners, including flush row edges.
      // When scrolled, clip the outline instead of drawing a new edge through text.
      outline.radii = radii;
      const cutout = {
        left:Math.max(clip.left,outline.left), top:Math.max(clip.top,outline.top),
        right:Math.min(clip.right,outline.right), bottom:Math.min(clip.bottom,outline.bottom)
      };
      const insets = [cutout.top-outline.top,outline.right-cutout.right,outline.bottom-cutout.bottom,cutout.left-outline.left];
      const [cutTop,cutRight,cutBottom,cutLeft] = insets;
      const cut = [cutTop || cutLeft,cutTop || cutRight,cutBottom || cutRight,cutBottom || cutLeft];
      cutout.radii = fitCorners(radii.map((radius,i) => cut[i] > .2 ? [0,0] : radius),
        cutout.right-cutout.left,cutout.bottom-cutout.top);
      return {outline,cutout,insets};
    }

    function hole({left:x,top:y,right:r,bottom:b,radii:[tl,tr,br,bl]}) {
      const arc = ([a,c], endX, endY) => a && c ? `A ${a} ${c} 0 0 1 ${endX} ${endY}` : `L ${endX} ${endY}`;
      return `M ${x+tl[0]} ${y} H ${r-tr[0]} ${arc(tr,r,y+tr[1])} V ${b-br[1]} ${arc(br,r-br[0],b)} H ${x+bl[0]} ${arc(bl,x,b-bl[1])} V ${y+tl[1]} ${arc(tl,x+tl[0],y)} Z`;
    }

    function position() {
      if (!session) return;
      const w = document.documentElement.clientWidth, h = document.documentElement.clientHeight;
      const viewport = {left:0,top:0,right:w,bottom:h};
      const limit = options.bounds?.() || viewport;
      const peers = [...new Set(anchors.map(visibleBox))].filter(visible).map(element => {
        const text = textBounds(element);
        return {element,rect:text || element.getBoundingClientRect(),text:Boolean(text)};
      });
      const boxes = peers.map(peer => frameFor(peer,peers,limit,viewport)).filter(Boolean);
      const regions = boxes.map(box => box.cutout);
      const clamp = (value, min, max) => Math.min(Math.max(value,min), Math.max(min,max));
      const visibleNow = boxes.length > 0;
      const left = visibleNow ? Math.min(...regions.map(box=>box.left)) : limit.left;
      const right = visibleNow ? Math.max(...regions.map(box=>box.right)) : limit.right;
      const top = visibleNow ? Math.min(...regions.map(box=>box.top)) : limit.top;
      const bottom = visibleNow ? Math.max(...regions.map(box=>box.bottom)) : limit.bottom;
      if (spots.childElementCount !== boxes.length) {
        spots.replaceChildren(...boxes.map(() => {
          const spot = document.createElement("div");
          spot.className = "mueen-guide-spot";
          return spot;
        }));
      }
      boxes.forEach(({outline:box,insets},i) => {
        Object.assign(spots.children[i].style, {
          left:box.left+"px",top:box.top+"px",width:box.right-box.left+"px",height:box.bottom-box.top+"px",
          borderRadius:box.radii.map(radius=>radius[0]+"px").join(" ") + " / " + box.radii.map(radius=>radius[1]+"px").join(" "),
          clipPath:insets.some(n => n > .2) ? `inset(${insets.map(n => n+"px").join(" ")})` : "none"
        });
      });
      const outer = `M ${limit.left} ${limit.top} H ${limit.right} V ${limit.bottom} H ${limit.left} Z`;
      shade.style.clipPath = `path(evenodd, "${outer} ${regions.map(hole).join(" ")}")`;
      const roomBelow = h - bottom - 18, roomAbove = top - 18;
      card.style.maxBlockSize = visibleNow && Math.max(roomBelow, roomAbove) >= 130
        ? Math.max(roomBelow, roomAbove) + "px" : "";
      const client = card.getBoundingClientRect();
      const x = (left + right - client.width)/2;
      const y = visibleNow
        ? (client.height <= roomBelow || roomBelow >= roomAbove ? bottom + 8 : top - client.height - 8)
        : (limit.top + limit.bottom - client.height)/2;
      Object.assign(card.style, {
        left:clamp(x,10,w-client.width-10)+"px", top:clamp(y,10,h-client.height-10)+"px"
      });
    }

    function queuePlacement() {
      if (!session || frame) return;
      frame = requestAnimationFrame(() => { frame = 0; position(); });
    }

    function visible(element) {
      return element?.isConnected && !element.closest("[hidden]") &&
        Boolean(element.getClientRects().length) && getComputedStyle(element).visibility !== "hidden";
    }

    function findAnchors(step) {
      for (const alternative of step.anchors) {
        const elements = alternative.split(" + ").map(selector => scope.querySelector(selector));
        for (const element of elements.filter(Boolean)) {
          if (element.closest("[hidden]")) continue;
          for (let parent = element.parentElement; parent; parent = parent.parentElement) {
            if (parent.matches("details") && !(parent === element.parentElement && element.matches("summary"))) parent.open = true;
          }
        }
        const found = elements.filter(visible);
        if (found.length) return [...new Set(found)].filter(element => !found.some(other => other !== element && other.contains(element)));
      }
      return [];
    }

    function observeSizes() {
      resize.disconnect();
      resize.observe(card);
      if (options.scope instanceof Element) resize.observe(options.scope);
      for (const anchor of anchors) {
        resize.observe(anchor);
        const element = visibleBox(anchor);
        if (element !== anchor) resize.observe(element);
      }
    }

    function inside(target) { return anchors.some(element => element.contains(target)); }

    function movePortal(dialog, closePrevious = true) {
      if (portal === dialog) return;
      const previous = portal;
      portal = dialog;
      (dialog || home).append(layer);
      if (previous?.open && closePrevious && previous !== options.preserveDialog?.()) previous.close();
      if (dialog) dialog.addEventListener("close", () => {
        if (!dialog.open && portal === dialog && session && !preparing) finish(false);
      }, {signal:session.signal});
    }

    function show(item, stepIndex) {
      if (!session || !item || !item.steps[stepIndex]) return;
      preparing = true;
      try {
        chapter = item;
        index = stepIndex;
        const step = chapter.steps[index];
        const dialog = options.prepare(chapter, step) || null;
        movePortal(dialog);
        anchors = findAnchors(step);
        if (anchors.length && !step.noScroll) reveal(anchors);
        featureChanges.disconnect();
        observeSizes();
        if (dialog) {
          for (const child of dialog.children) {
            if (child !== layer) featureChanges.observe(child, {childList:true,subtree:true});
          }
        }
        record.checkpoint = {chapter: chapter.id, step: step.id};
        persist();
        render();
        position();
        title.focus({preventScroll:true});
        queuePlacement();
      } finally { preparing = false; }
    }

    function openMenu() {
      preparing = true;
      try {
        movePortal(options.preserveDialog?.() || null);
        options.onMenu?.();
        chapter = undefined;
        anchors = [];
        resize.disconnect();
        featureChanges.disconnect();
        resize.observe(card);
        render();
        position();
        title.focus({preventScroll:true});
      } finally { preparing = false; }
    }

    function finish(restore = true) {
      if (!session) return;
      movePortal(null, restore);
      session.abort();
      session = undefined;
      cancelAnimationFrame(frame);
      frame = 0;
      resize.disconnect();
      featureChanges.disconnect();
      layer.hidden = true;
      options.onClose?.();
      launcher.setAttribute("aria-expanded", "false");
      if (!restore) options.handoff?.();
      if (restore) {
        options.restore?.(origin);
        const target = focusReturn?.isConnected && !focusReturn.closest("dialog:not([open])") ? focusReturn : launcher;
        target.focus({preventScroll:true});
      }
    }

    function handleKey(event) {
      if (event.key === "Escape" && (!document.querySelector("dialog[open]") || portal?.open)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        finish();
      }
      if (event.key !== "Tab") return;
      const selector = "button:enabled, input:enabled, select:enabled, textarea:enabled, a[href], summary";
      const focusable = [...card.querySelectorAll(selector)].filter(visible);
      for (const anchor of anchors) {
        for (const element of [anchor, ...anchor.querySelectorAll(selector)]) {
          if (element.matches(selector) && visible(element) && element.tabIndex >= 0) focusable.push(element);
        }
      }
      if (!focusable.length) return;
      const current = focusable.indexOf(document.activeElement);
      const index = current === -1 ? (event.shiftKey ? focusable.length - 1 : 0) :
        (current + (event.shiftKey ? -1 : 1) + focusable.length) % focusable.length;
      event.preventDefault();
      focusable[index].focus();
    }

    async function open(chapterId, source = launcher) {
      await ready;
      if (session) { if (source === launcher) finish(); return; }
      session = new AbortController();
      origin = options.capture?.(source);
      localChapter = source.matches("[data-local-guide]") ? chapterId : undefined;
      firstLocalStep = 0;
      focusReturn = source;
      layer.hidden = false;
      options.onOpen?.();
      launcher.setAttribute("aria-expanded", "true");
      const listeners = {signal:session.signal, capture:true};
      window.addEventListener("resize", queuePlacement, listeners);
      window.addEventListener("scroll", queuePlacement, listeners);
      window.addEventListener("transitionend", queuePlacement, listeners);
      document.addEventListener("keydown", handleKey, listeners);
      document.addEventListener("input", event => {
        if (!preparing && inside(event.target) && !chapter.steps[index].practice) finish(false);
      }, listeners);
      document.addEventListener("click", event => {
        if (preparing || !inside(event.target) || event.target.closest("[data-local-guide]")) return;
        if (event.target.closest("button, a[href], input, select, textarea, label, summary")) {
          if (chapter.steps[index].practice) queuePlacement();
          else finish(false);
        }
      }, listeners);
      const initial = activeChapter(chapterId || (options.firstChapter && !record.introduced ? options.firstChapter : undefined));
      if (initial?.steps) {
        if (initial.id === options.firstChapter) { record.introduced = true; persist(); }
        if (localChapter) firstLocalStep = Math.max(0, initial.steps.findIndex(step => step.dialog));
        show(initial,firstLocalStep);
      } else openMenu();
    }

    function runExternal(id) {
      if (options.external) {
        finish();
        options.external(id);
      }
    }

    action.addEventListener("click", async () => {
      const step = chapter?.steps[index];
      if (!step?.action) return;
      if (step.action.kind === "share") {
        const language = lang();
        const message = await options.share?.(language);
        if (!session || chapter?.steps[index] !== step || !message) return;
        feedback.textContent = message;
        feedback.hidden = false;
        queuePlacement();
      } else {
        finish(false);
        options.external?.(step.action.kind);
      }
    }, {signal:lifetime.signal});

    for (const element of layer.querySelectorAll("[data-guide-icon]")) {
      element.innerHTML = icon(element.dataset.guideIcon);
      element.setAttribute("aria-hidden","true");
    }
    launcher.addEventListener("click", () => void open(options.defaultChapter), {signal:lifetime.signal});
    scope.addEventListener("click", event => {
      const control = event.target.closest("[data-local-guide]");
      if (control) void open(control.dataset.localGuide,control);
    }, {signal:lifetime.signal});
    exit.addEventListener("click", () => finish());
    menu.addEventListener("click", openMenu);
    back.addEventListener("click", () => { if (chapter && !back.disabled) show(chapter,index - 1); });
    next.addEventListener("click", () => {
      if (!chapter) return;
      if (index + 1 < chapter.steps.length) { show(chapter,index + 1); return; }
      const introduction = chapter.id === options.firstChapter;
      if (!record.completed.includes(chapter.id)) record.completed.push(chapter.id);
      record.checkpoint = null;
      persist();
      if (introduction && activeChapter("home")) show(activeChapter("home"),0);
      else if (localChapter || (options.defaultChapter && chapters.length === 1)) finish();
      else openMenu();
    });
    window.addEventListener("pagehide", () => finish(false), {signal:lifetime.signal});
    decorate();
    return {
      open, close: () => finish(false),
      get active() { return Boolean(session); },
      dispose() { finish(false); lifetime.abort(); locale.disconnect(); }
    };
  };
})(globalThis);
;
/* =========================================================================
 *  azkar-data.js
 *  مجموعة الأذكار + دوال التاريخ الهجري
 *  يعمل في سياق الـ content script وفي الـ service worker (importScripts)
 * ========================================================================= */
(function (global) {
  "use strict";

  /* ---------------------------------------------------------------------
   *  الفئات
   * ------------------------------------------------------------------- */
  const CATEGORIES = {
    morning: { id: "morning", ar: "أذكار الصباح", en: "Morning remembrance", icon: "☀️" },
    evening: { id: "evening", ar: "أذكار المساء", en: "Evening remembrance", icon: "🌙" },
    tasbih: { id: "tasbih", ar: "التسابيح", en: "Tasbeeh", icon: "📿" },
    general: { id: "general", ar: "أذكار وأدعية عامة", en: "General remembrance", icon: "🤲" },
    duas: { id: "duas", ar: "جوامع الدعاء", en: "Comprehensive Duas", icon: "🌸" },
    prophets: { id: "prophets", ar: "أدعية الأنبياء", en: "Prophets' Duas", icon: "📖" },
    names: { id: "names", ar: "أسماء الله الحسنى", en: "Names of Allah", icon: "✨" },
    fasting: { id: "fasting", ar: "الصيام", en: "Fasting", icon: "🕌" }
  };

  /* ---------------------------------------------------------------------
   *  أذكار الصباح
   * ------------------------------------------------------------------- */
  const MORNING = [
    {
      id: "m_kursi",
      title: "آية الكرسي",
      text: "اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ ۚ لَا تَأْخُذُهُ سِنَةٌ وَلَا نَوْمٌ ۚ لَهُ مَا فِي السَّمَاوَاتِ وَمَا فِي الْأَرْضِ ۗ مَن ذَا الَّذِي يَشْفَعُ عِندَهُ إِلَّا بِإِذْنِهِ ۚ يَعْلَمُ مَا بَيْنَ أَيْدِيهِمْ وَمَا خَلْفَهُمْ ۖ وَلَا يُحِيطُونَ بِشَيْءٍ مِّنْ عِلْمِهِ إِلَّا بِمَا شَاءَ ۚ وَسِعَ كُرْسِيُّهُ السَّمَاوَاتِ وَالْأَرْضَ ۖ وَلَا يَئُودُهُ حِفْظُهُمَا ۚ وَهُوَ الْعَلِيُّ الْعَظِيمُ",
      count: 1,
      reference: "البقرة: 255",
      virtue: "من قالها حين يصبح أُجير من الجن حتى يمسي."
    },
    {
      id: "m_ikhlas",
      title: "سورة الإخلاص",
      text: "قُلْ هُوَ اللَّهُ أَحَدٌ ۝ اللَّهُ الصَّمَدُ ۝ لَمْ يَلِدْ وَلَمْ يُولَدْ ۝ وَلَمْ يَكُن لَّهُ كُفُوًا أَحَدٌ",
      count: 3,
      reference: "سورة الإخلاص",
      virtue: "تكفيك مع المعوذتين من كل شيء."
    },
    {
      id: "m_falaq",
      title: "سورة الفلق",
      text: "قُلْ أَعُوذُ بِرَبِّ الْفَلَقِ ۝ مِن شَرِّ مَا خَلَقَ ۝ وَمِن شَرِّ غَاسِقٍ إِذَا وَقَبَ ۝ وَمِن شَرِّ النَّفَّاثَاتِ فِي الْعُقَدِ ۝ وَمِن شَرِّ حَاسِدٍ إِذَا حَسَدَ",
      count: 3,
      reference: "سورة الفلق"
    },
    {
      id: "m_nas",
      title: "سورة الناس",
      text: "قُلْ أَعُوذُ بِرَبِّ النَّاسِ ۝ مَلِكِ النَّاسِ ۝ إِلَٰهِ النَّاسِ ۝ مِن شَرِّ الْوَسْوَاسِ الْخَنَّاسِ ۝ الَّذِي يُوَسْوِسُ فِي صُدُورِ النَّاسِ ۝ مِنَ الْجِنَّةِ وَالنَّاسِ",
      count: 3,
      reference: "سورة الناس"
    },
    {
      id: "m_asbahna",
      text: "أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، رَبِّ أَسْأَلُكَ خَيْرَ مَا فِي هَذَا الْيَوْمِ وَخَيْرَ مَا بَعْدَهُ، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِي هَذَا الْيَوْمِ وَشَرِّ مَا بَعْدَهُ، رَبِّ أَعُوذُ بِكَ مِنَ الْكَسَلِ وَسُوءِ الْكِبَرِ، رَبِّ أَعُوذُ بِكَ مِنْ عَذَابٍ فِي النَّارِ وَعَذَابٍ فِي الْقَبْرِ",
      count: 1,
      reference: "رواه مسلم"
    },
    {
      id: "m_bika",
      text: "اللَّهُمَّ بِكَ أَصْبَحْنَا، وَبِكَ أَمْسَيْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ النُّشُورُ",
      count: 1,
      reference: "رواه الترمذي"
    },
    {
      id: "m_sayyid",
      title: "سيد الاستغفار",
      text: "اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَى عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَيَّ، وَأَبُوءُ بِذَنْبِي فَاغْفِرْ لِي، فَإِنَّهُ لَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ",
      count: 1,
      reference: "رواه البخاري",
      virtue: "سيد الاستغفار: من قالها موقنًا بها حين يصبح فمات دخل الجنة."
    },
    {
      id: "m_ashhaduka",
      text: "اللَّهُمَّ إِنِّي أَصْبَحْتُ أُشْهِدُكَ، وَأُشْهِدُ حَمَلَةَ عَرْشِكَ، وَمَلَائِكَتَكَ، وَجَمِيعَ خَلْقِكَ، أَنَّكَ أَنْتَ اللَّهُ لَا إِلَهَ إِلَّا أَنْتَ وَحْدَكَ لَا شَرِيكَ لَكَ، وَأَنَّ مُحَمَّدًا عَبْدُكَ وَرَسُولُكَ",
      count: 4,
      reference: "رواه أبو داود"
    },
    {
      id: "m_aafini",
      text: "اللَّهُمَّ عَافِنِي فِي بَدَنِي، اللَّهُمَّ عَافِنِي فِي سَمْعِي، اللَّهُمَّ عَافِنِي فِي بَصَرِي، لَا إِلَهَ إِلَّا أَنْتَ. اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْكُفْرِ وَالْفَقْرِ، وَأَعُوذُ بِكَ مِنْ عَذَابِ الْقَبْرِ، لَا إِلَهَ إِلَّا أَنْتَ",
      count: 3,
      reference: "رواه أبو داود"
    },
    {
      id: "m_hasbi",
      text: "حَسْبِيَ اللَّهُ لَا إِلَهَ إِلَّا هُوَ، عَلَيْهِ تَوَكَّلْتُ، وَهُوَ رَبُّ الْعَرْشِ الْعَظِيمِ",
      count: 7,
      reference: "رواه أبو داود",
      virtue: "من قالها كفاه الله ما أهمّه من أمر الدنيا والآخرة."
    },
    {
      id: "m_afw",
      text: "اللَّهُمَّ إِنِّي أَسْأَلُكَ الْعَفْوَ وَالْعَافِيَةَ فِي الدُّنْيَا وَالْآخِرَةِ، اللَّهُمَّ إِنِّي أَسْأَلُكَ الْعَفْوَ وَالْعَافِيَةَ فِي دِينِي وَدُنْيَايَ وَأَهْلِي وَمَالِي، اللَّهُمَّ اسْتُرْ عَوْرَاتِي، وَآمِنْ رَوْعَاتِي، اللَّهُمَّ احْفَظْنِي مِنْ بَيْنِ يَدَيَّ وَمِنْ خَلْفِي، وَعَنْ يَمِينِي وَعَنْ شِمَالِي، وَمِنْ فَوْقِي، وَأَعُوذُ بِعَظَمَتِكَ أَنْ أُغْتَالَ مِنْ تَحْتِي",
      count: 1,
      reference: "رواه أبو داود وابن ماجه"
    },
    {
      id: "m_alimalghaib",
      text: "اللَّهُمَّ عَالِمَ الْغَيْبِ وَالشَّهَادَةِ، فَاطِرَ السَّمَاوَاتِ وَالْأَرْضِ، رَبَّ كُلِّ شَيْءٍ وَمَلِيكَهُ، أَشْهَدُ أَنْ لَا إِلَهَ إِلَّا أَنْتَ، أَعُوذُ بِكَ مِنْ شَرِّ نَفْسِي، وَمِنْ شَرِّ الشَّيْطَانِ وَشِرْكِهِ، وَأَنْ أَقْتَرِفَ عَلَى نَفْسِي سُوءًا، أَوْ أَجُرَّهُ إِلَى مُسْلِمٍ",
      count: 1,
      reference: "رواه الترمذي"
    },
    {
      id: "m_bismillah",
      text: "بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ، وَهُوَ السَّمِيعُ الْعَلِيمُ",
      count: 3,
      reference: "رواه أبو داود والترمذي",
      virtue: "من قالها لم يضرّه شيء."
    },
    {
      id: "m_radhitu",
      text: "رَضِيتُ بِاللَّهِ رَبًّا، وَبِالْإِسْلَامِ دِينًا، وَبِمُحَمَّدٍ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ نَبِيًّا",
      count: 3,
      reference: "رواه أبو داود والترمذي",
      virtue: "حقٌّ على الله أن يُرضيه يوم القيامة."
    },
    {
      id: "m_yahayy",
      text: "يَا حَيُّ يَا قَيُّومُ بِرَحْمَتِكَ أَسْتَغِيثُ، أَصْلِحْ لِي شَأْنِي كُلَّهُ، وَلَا تَكِلْنِي إِلَى نَفْسِي طَرْفَةَ عَيْنٍ",
      count: 1,
      reference: "رواه الحاكم والنسائي"
    },
    {
      id: "m_ilm",
      text: "اللَّهُمَّ إِنِّي أَسْأَلُكَ عِلْمًا نَافِعًا، وَرِزْقًا طَيِّبًا، وَعَمَلًا مُتَقَبَّلًا",
      count: 1,
      reference: "رواه ابن ماجه"
    },
    {
      id: "m_tasbih100",
      text: "سُبْحَانَ اللَّهِ وَبِحَمْدِهِ",
      count: 100,
      reference: "رواه مسلم",
      virtue: "حُطّت خطاياه وإن كانت مثل زبد البحر."
    },
    {
      id: "m_tahlil",
      text: "لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ",
      count: 10,
      reference: "رواه البخاري ومسلم"
    },
    {
      id: "m_subhanadad",
      text: "سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، عَدَدَ خَلْقِهِ، وَرِضَا نَفْسِهِ، وَزِنَةَ عَرْشِهِ، وَمِدَادَ كَلِمَاتِهِ",
      count: 3,
      reference: "رواه مسلم"
    },
    {
      id: "m_salat",
      text: "اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَى نَبِيِّنَا مُحَمَّدٍ",
      count: 10,
      reference: "من قالها حين يصبح وحين يمسي أدركته شفاعة النبي ﷺ"
    },
    {
      id: "m_istighfar",
      text: "أَسْتَغْفِرُ اللَّهَ وَأَتُوبُ إِلَيْهِ",
      count: 100,
      reference: "رواه البخاري ومسلم"
    },
    {
      id: "m_fitrah",
      text: "أَصْبَحْنَا عَلَى فِطْرَةِ الْإِسْلَامِ، وَعَلَى كَلِمَةِ الْإِخْلَاصِ، وَعَلَى دِينِ نَبِيِّنَا مُحَمَّدٍ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ، وَعَلَى مِلَّةِ أَبِينَا إِبْرَاهِيمَ حَنِيفًا مُسْلِمًا وَمَا كَانَ مِنَ الْمُشْرِكِينَ",
      count: 1,
      reference: "رواه أحمد"
    },
    {
      id: "m_nimah",
      text: "اللَّهُمَّ مَا أَصْبَحَ بِي مِنْ نِعْمَةٍ أَوْ بِأَحَدٍ مِنْ خَلْقِكَ فَمِنْكَ وَحْدَكَ لَا شَرِيكَ لَكَ، فَلَكَ الْحَمْدُ وَلَكَ الشُّكْرُ",
      count: 1,
      reference: "رواه أبو داود",
      virtue: "من قالها فقد أدّى شكر يومه."
    },
    {
      id: "m_thalath",
      text: "سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، عَدَدَ خَلْقِهِ، وَرِضَا نَفْسِهِ، وَزِنَةَ عَرْشِهِ، وَمِدَادَ كَلِمَاتِهِ",
      count: 3,
      reference: "رواه مسلم — أرجح الذكر"
    }
  ];

  /* ---------------------------------------------------------------------
   *  أذكار المساء
   * ------------------------------------------------------------------- */
  const EVENING = [
    {
      id: "e_kursi",
      title: "آية الكرسي",
      text: "اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ ۚ لَا تَأْخُذُهُ سِنَةٌ وَلَا نَوْمٌ ۚ لَهُ مَا فِي السَّمَاوَاتِ وَمَا فِي الْأَرْضِ ۗ مَن ذَا الَّذِي يَشْفَعُ عِندَهُ إِلَّا بِإِذْنِهِ ۚ يَعْلَمُ مَا بَيْنَ أَيْدِيهِمْ وَمَا خَلْفَهُمْ ۖ وَلَا يُحِيطُونَ بِشَيْءٍ مِّنْ عِلْمِهِ إِلَّا بِمَا شَاءَ ۚ وَسِعَ كُرْسِيُّهُ السَّمَاوَاتِ وَالْأَرْضَ ۖ وَلَا يَئُودُهُ حِفْظُهُمَا ۚ وَهُوَ الْعَلِيُّ الْعَظِيمُ",
      count: 1,
      reference: "البقرة: 255",
      virtue: "من قالها حين يمسي أُجير من الجن حتى يصبح."
    },
    {
      id: "e_ikhlas",
      title: "سورة الإخلاص",
      text: "قُلْ هُوَ اللَّهُ أَحَدٌ ۝ اللَّهُ الصَّمَدُ ۝ لَمْ يَلِدْ وَلَمْ يُولَدْ ۝ وَلَمْ يَكُن لَّهُ كُفُوًا أَحَدٌ",
      count: 3,
      reference: "سورة الإخلاص"
    },
    {
      id: "e_falaq",
      title: "سورة الفلق",
      text: "قُلْ أَعُوذُ بِرَبِّ الْفَلَقِ ۝ مِن شَرِّ مَا خَلَقَ ۝ وَمِن شَرِّ غَاسِقٍ إِذَا وَقَبَ ۝ وَمِن شَرِّ النَّفَّاثَاتِ فِي الْعُقَدِ ۝ وَمِن شَرِّ حَاسِدٍ إِذَا حَسَدَ",
      count: 3,
      reference: "سورة الفلق"
    },
    {
      id: "e_nas",
      title: "سورة الناس",
      text: "قُلْ أَعُوذُ بِرَبِّ النَّاسِ ۝ مَلِكِ النَّاسِ ۝ إِلَٰهِ النَّاسِ ۝ مِن شَرِّ الْوَسْوَاسِ الْخَنَّاسِ ۝ الَّذِي يُوَسْوِسُ فِي صُدُورِ النَّاسِ ۝ مِنَ الْجِنَّةِ وَالنَّاسِ",
      count: 3,
      reference: "سورة الناس"
    },
    {
      id: "e_amsayna",
      text: "أَمْسَيْنَا وَأَمْسَى الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، رَبِّ أَسْأَلُكَ خَيْرَ مَا فِي هَذِهِ اللَّيْلَةِ وَخَيْرَ مَا بَعْدَهَا، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِي هَذِهِ اللَّيْلَةِ وَشَرِّ مَا بَعْدَهَا، رَبِّ أَعُوذُ بِكَ مِنَ الْكَسَلِ وَسُوءِ الْكِبَرِ، رَبِّ أَعُوذُ بِكَ مِنْ عَذَابٍ فِي النَّارِ وَعَذَابٍ فِي الْقَبْرِ",
      count: 1,
      reference: "رواه مسلم"
    },
    {
      id: "e_bika",
      text: "اللَّهُمَّ بِكَ أَمْسَيْنَا، وَبِكَ أَصْبَحْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ الْمَصِيرُ",
      count: 1,
      reference: "رواه الترمذي"
    },
    {
      id: "e_sayyid",
      title: "سيد الاستغفار",
      text: "اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَى عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَيَّ، وَأَبُوءُ بِذَنْبِي فَاغْفِرْ لِي، فَإِنَّهُ لَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ",
      count: 1,
      reference: "رواه البخاري",
      virtue: "سيد الاستغفار: من قالها موقنًا بها حين يمسي فمات دخل الجنة."
    },
    {
      id: "e_ashhaduka",
      text: "اللَّهُمَّ إِنِّي أَمْسَيْتُ أُشْهِدُكَ، وَأُشْهِدُ حَمَلَةَ عَرْشِكَ، وَمَلَائِكَتَكَ، وَجَمِيعَ خَلْقِكَ، أَنَّكَ أَنْتَ اللَّهُ لَا إِلَهَ إِلَّا أَنْتَ وَحْدَكَ لَا شَرِيكَ لَكَ، وَأَنَّ مُحَمَّدًا عَبْدُكَ وَرَسُولُكَ",
      count: 4,
      reference: "رواه أبو داود"
    },
    {
      id: "e_aafini",
      text: "اللَّهُمَّ عَافِنِي فِي بَدَنِي، اللَّهُمَّ عَافِنِي فِي سَمْعِي، اللَّهُمَّ عَافِنِي فِي بَصَرِي، لَا إِلَهَ إِلَّا أَنْتَ. اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْكُفْرِ وَالْفَقْرِ، وَأَعُوذُ بِكَ مِنْ عَذَابِ الْقَبْرِ، لَا إِلَهَ إِلَّا أَنْتَ",
      count: 3,
      reference: "رواه أبو داود"
    },
    {
      id: "e_hasbi",
      text: "حَسْبِيَ اللَّهُ لَا إِلَهَ إِلَّا هُوَ، عَلَيْهِ تَوَكَّلْتُ، وَهُوَ رَبُّ الْعَرْشِ الْعَظِيمِ",
      count: 7,
      reference: "رواه أبو داود"
    },
    {
      id: "e_afw",
      text: "اللَّهُمَّ إِنِّي أَسْأَلُكَ الْعَفْوَ وَالْعَافِيَةَ فِي الدُّنْيَا وَالْآخِرَةِ، اللَّهُمَّ إِنِّي أَسْأَلُكَ الْعَفْوَ وَالْعَافِيَةَ فِي دِينِي وَدُنْيَايَ وَأَهْلِي وَمَالِي، اللَّهُمَّ اسْتُرْ عَوْرَاتِي، وَآمِنْ رَوْعَاتِي، اللَّهُمَّ احْفَظْنِي مِنْ بَيْنِ يَدَيَّ وَمِنْ خَلْفِي، وَعَنْ يَمِينِي وَعَنْ شِمَالِي، وَمِنْ فَوْقِي، وَأَعُوذُ بِعَظَمَتِكَ أَنْ أُغْتَالَ مِنْ تَحْتِي",
      count: 1,
      reference: "رواه أبو داود وابن ماجه"
    },
    {
      id: "e_alimalghaib",
      text: "اللَّهُمَّ عَالِمَ الْغَيْبِ وَالشَّهَادَةِ، فَاطِرَ السَّمَاوَاتِ وَالْأَرْضِ، رَبَّ كُلِّ شَيْءٍ وَمَلِيكَهُ، أَشْهَدُ أَنْ لَا إِلَهَ إِلَّا أَنْتَ، أَعُوذُ بِكَ مِنْ شَرِّ نَفْسِي، وَمِنْ شَرِّ الشَّيْطَانِ وَشِرْكِهِ، وَأَنْ أَقْتَرِفَ عَلَى نَفْسِي سُوءًا، أَوْ أَجُرَّهُ إِلَى مُسْلِمٍ",
      count: 1,
      reference: "رواه الترمذي"
    },
    {
      id: "e_kalimat",
      text: "أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّاتِ مِنْ شَرِّ مَا خَلَقَ",
      count: 3,
      reference: "رواه مسلم",
      virtue: "من قالها حين يمسي لم تضرّه حُمَةٌ تلك الليلة."
    },
    {
      id: "e_bismillah",
      text: "بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ، وَهُوَ السَّمِيعُ الْعَلِيمُ",
      count: 3,
      reference: "رواه أبو داود والترمذي"
    },
    {
      id: "e_radhitu",
      text: "رَضِيتُ بِاللَّهِ رَبًّا، وَبِالْإِسْلَامِ دِينًا، وَبِمُحَمَّدٍ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ نَبِيًّا",
      count: 3,
      reference: "رواه أبو داود والترمذي"
    },
    {
      id: "e_yahayy",
      text: "يَا حَيُّ يَا قَيُّومُ بِرَحْمَتِكَ أَسْتَغِيثُ، أَصْلِحْ لِي شَأْنِي كُلَّهُ، وَلَا تَكِلْنِي إِلَى نَفْسِي طَرْفَةَ عَيْنٍ",
      count: 1,
      reference: "رواه الحاكم والنسائي"
    },
    {
      id: "e_tasbih100",
      text: "سُبْحَانَ اللَّهِ وَبِحَمْدِهِ",
      count: 100,
      reference: "رواه مسلم"
    },
    {
      id: "e_salat",
      text: "اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَى نَبِيِّنَا مُحَمَّدٍ",
      count: 10,
      reference: "من قالها حين يصبح وحين يمسي أدركته شفاعة النبي ﷺ"
    },
    {
      id: "e_istighfar",
      text: "أَسْتَغْفِرُ اللَّهَ وَأَتُوبُ إِلَيْهِ",
      count: 100,
      reference: "رواه البخاري ومسلم"
    },
    {
      id: "e_fitrah",
      text: "أَمْسَيْنَا عَلَى فِطْرَةِ الْإِسْلَامِ، وَعَلَى كَلِمَةِ الْإِخْلَاصِ، وَعَلَى دِينِ نَبِيِّنَا مُحَمَّدٍ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ، وَعَلَى مِلَّةِ أَبِينَا إِبْرَاهِيمَ حَنِيفًا مُسْلِمًا وَمَا كَانَ مِنَ الْمُشْرِكِينَ",
      count: 1,
      reference: "رواه أحمد"
    },
    {
      id: "e_nimah",
      text: "اللَّهُمَّ مَا أَمْسَى بِي مِنْ نِعْمَةٍ أَوْ بِأَحَدٍ مِنْ خَلْقِكَ فَمِنْكَ وَحْدَكَ لَا شَرِيكَ لَكَ، فَلَكَ الْحَمْدُ وَلَكَ الشُّكْرُ",
      count: 1,
      reference: "رواه أبو داود"
    },
    {
      id: "e_sayyidna",
      text: "اللَّهُمَّ صَلِّ وَسَلِّمْ وَبَارِكْ عَلَى نَبِيِّنَا مُحَمَّدٍ وَعَلَى آلِهِ وَصَحْبِهِ أَجْمَعِينَ",
      count: 10,
      reference: "الصلاة على النبي ﷺ"
    }
  ];

  /* ---------------------------------------------------------------------
   *  أذكار وأدعية عامة
   * ------------------------------------------------------------------- */
  const GENERAL = [
    {
      id: "g_baqiyat",
      text: "سُبْحَانَ اللَّهِ، وَالْحَمْدُ لِلَّهِ، وَلَا إِلَهَ إِلَّا اللَّهُ، وَاللَّهُ أَكْبَرُ",
      count: 1,
      reference: "الباقيات الصالحات",
      virtue: "أحبّ الكلام إلى الله."
    },
    {
      id: "g_hawqala",
      text: "لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ",
      count: 1,
      reference: "رواه البخاري ومسلم",
      virtue: "كنز من كنوز الجنة."
    },
    {
      id: "g_tasbih",
      text: "سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، سُبْحَانَ اللَّهِ الْعَظِيمِ",
      count: 1,
      reference: "رواه البخاري ومسلم",
      virtue: "كلمتان خفيفتان على اللسان، ثقيلتان في الميزان، حبيبتان إلى الرحمن."
    },
    {
      id: "g_hasana",
      text: "رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ",
      count: 1,
      reference: "البقرة: 201"
    },
    {
      id: "g_thikr",
      text: "اللَّهُمَّ أَعِنِّي عَلَى ذِكْرِكَ، وَشُكْرِكَ، وَحُسْنِ عِبَادَتِكَ",
      count: 1,
      reference: "رواه أبو داود والنسائي"
    },
    {
      id: "g_karb",
      title: "دعاء الكرب",
      text: "لَا إِلَهَ إِلَّا اللَّهُ الْعَظِيمُ الْحَلِيمُ، لَا إِلَهَ إِلَّا اللَّهُ رَبُّ الْعَرْشِ الْعَظِيمِ، لَا إِلَهَ إِلَّا اللَّهُ رَبُّ السَّمَاوَاتِ وَرَبُّ الْأَرْضِ وَرَبُّ الْعَرْشِ الْكَرِيمِ",
      count: 1,
      reference: "رواه البخاري ومسلم"
    },
    {
      id: "g_thabit",
      text: "يَا مُقَلِّبَ الْقُلُوبِ ثَبِّتْ قَلْبِي عَلَى دِينِكَ",
      count: 1,
      reference: "رواه الترمذي"
    },
    {
      id: "g_jannah",
      text: "اللَّهُمَّ إِنِّي أَسْأَلُكَ الْجَنَّةَ وَأَعُوذُ بِكَ مِنَ النَّارِ",
      count: 1,
      reference: "رواه أبو داود"
    },
    {
      id: "g_dunya",
      text: "اللَّهُمَّ أَصْلِحْ لِي دِينِيَ الَّذِي هُوَ عِصْمَةُ أَمْرِي، وَأَصْلِحْ لِي دُنْيَايَ الَّتِي فِيهَا مَعَاشِي، وَأَصْلِحْ لِي آخِرَتِي الَّتِي فِيهَا مَعَادِي",
      count: 1,
      reference: "رواه مسلم"
    },
    {
      id: "g_huda",
      text: "اللَّهُمَّ إِنِّي أَسْأَلُكَ الْهُدَى وَالتُّقَى وَالْعَفَافَ وَالْغِنَى",
      count: 1,
      reference: "رواه مسلم"
    },
    {
      id: "g_walidayn",
      text: "رَبِّ اغْفِرْ لِي وَلِوَالِدَيَّ وَارْحَمْهُمَا كَمَا رَبَّيَانِي صَغِيرًا",
      count: 1,
      reference: "دعاء للوالدين"
    },
    {
      id: "g_hammwahuzn",
      text: "اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْهَمِّ وَالْحَزَنِ، وَالْعَجْزِ وَالْكَسَلِ، وَالْبُخْلِ وَالْجُبْنِ، وَضَلَعِ الدَّيْنِ، وَغَلَبَةِ الرِّجَالِ",
      count: 1,
      reference: "رواه البخاري"
    },
    {
      id: "g_aafiyah",
      text: "اللَّهُمَّ إِنِّي أَسْأَلُكَ الْعَافِيَةَ فِي الدُّنْيَا وَالْآخِرَةِ",
      count: 1,
      reference: "رواه ابن ماجه"
    },
    {
      id: "g_home_in",
      title: "دعاء دخول المنزل",
      text: "بِسْمِ اللَّهِ وَلَجْنَا، وَبِسْمِ اللَّهِ خَرَجْنَا، وَعَلَى اللَّهِ رَبِّنَا تَوَكَّلْنَا",
      count: 1,
      reference: "رواه أبو داود"
    },
    {
      id: "g_home_out",
      title: "دعاء الخروج من المنزل",
      text: "بِسْمِ اللَّهِ، تَوَكَّلْتُ عَلَى اللَّهِ، وَلَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ",
      count: 1,
      reference: "رواه أبو داود والترمذي",
      virtue: "يُقال له: هُديت وكُفيت ووُقيت."
    },
    {
      id: "g_sleep",
      title: "دعاء النوم",
      text: "بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا",
      count: 1,
      reference: "رواه البخاري"
    },
    {
      id: "g_wake",
      title: "دعاء الاستيقاظ",
      text: "الْحَمْدُ لِلَّهِ الَّذِي أَحْيَانَا بَعْدَ مَا أَمَاتَنَا وَإِلَيْهِ النُّشُورُ",
      count: 1,
      reference: "رواه البخاري"
    },
    {
      id: "g_wudu",
      title: "دعاء بعد الوضوء",
      text: "أَشْهَدُ أَنْ لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، وَأَشْهَدُ أَنَّ مُحَمَّدًا عَبْدُهُ وَرَسُولُهُ، اللَّهُمَّ اجْعَلْنِي مِنَ التَّوَّابِينَ وَاجْعَلْنِي مِنَ الْمُتَطَهِّرِينَ",
      count: 1,
      reference: "رواه مسلم والترمذي"
    },
    {
      id: "g_yunus",
      title: "دعاء ذي النون",
      text: "لَا إِلَهَ إِلَّا أَنْتَ سُبْحَانَكَ إِنِّي كُنْتُ مِنَ الظَّالِمِينَ",
      count: 1,
      reference: "الأنبياء: 87",
      virtue: "ما دعا بها مسلم في شيء قطّ إلا استجاب الله له."
    },
    {
      id: "g_hasbunallah",
      text: "حَسْبُنَا اللَّهُ وَنِعْمَ الْوَكِيلُ",
      count: 1,
      reference: "آل عمران: 173"
    },
    {
      id: "g_sahl",
      text: "اللَّهُمَّ لَا سَهْلَ إِلَّا مَا جَعَلْتَهُ سَهْلًا، وَأَنْتَ تَجْعَلُ الْحَزْنَ إِذَا شِئْتَ سَهْلًا",
      count: 1,
      reference: "رواه ابن حبان"
    },
    {
      id: "g_sharh",
      text: "رَبِّ اشْرَحْ لِي صَدْرِي، وَيَسِّرْ لِي أَمْرِي، وَاحْلُلْ عُقْدَةً مِنْ لِسَانِي، يَفْقَهُوا قَوْلِي",
      count: 1,
      reference: "طه: 25-28"
    },
    {
      id: "g_taqwa",
      text: "اللَّهُمَّ آتِ نَفْسِي تَقْوَاهَا، وَزَكِّهَا أَنْتَ خَيْرُ مَنْ زَكَّاهَا، أَنْتَ وَلِيُّهَا وَمَوْلَاهَا",
      count: 1,
      reference: "رواه مسلم"
    },
    {
      id: "g_rahmatak",
      text: "اللَّهُمَّ رَحْمَتَكَ أَرْجُو فَلَا تَكِلْنِي إِلَى نَفْسِي طَرْفَةَ عَيْنٍ، وَأَصْلِحْ لِي شَأْنِي كُلَّهُ، لَا إِلَهَ إِلَّا أَنْتَ",
      count: 1,
      reference: "رواه أبو داود"
    },
    {
      id: "g_zawal",
      text: "اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنْ زَوَالِ نِعْمَتِكَ، وَتَحَوُّلِ عَافِيَتِكَ، وَفُجَاءَةِ نِقْمَتِكَ، وَجَمِيعِ سَخَطِكَ",
      count: 1,
      reference: "رواه مسلم"
    },
    {
      id: "g_tawbah",
      text: "رَبِّ اغْفِرْ لِي وَتُبْ عَلَيَّ إِنَّكَ أَنْتَ التَّوَّابُ الرَّحِيمُ",
      count: 1,
      reference: "رواه أبو داود والترمذي"
    },
    {
      id: "g_barakah",
      text: "اللَّهُمَّ بَارِكْ لَنَا فِيمَا رَزَقْتَنَا، وَقِنَا عَذَابَ النَّارِ",
      count: 1,
      reference: "دعاء الطعام"
    },
    {
      id: "g_ilm",
      text: "رَبِّ زِدْنِي عِلْمًا",
      count: 1,
      reference: "طه: 114"
    },
    {
      id: "g_shukr",
      text: "رَبِّ أَوْزِعْنِي أَنْ أَشْكُرَ نِعْمَتَكَ الَّتِي أَنْعَمْتَ عَلَيَّ وَعَلَى وَالِدَيَّ وَأَنْ أَعْمَلَ صَالِحًا تَرْضَاهُ",
      count: 1,
      reference: "النمل: 19"
    },
    {
      id: "g_nisyan",
      text: "رَبَّنَا لَا تُؤَاخِذْنَا إِنْ نَسِينَا أَوْ أَخْطَأْنَا، رَبَّنَا وَلَا تَحْمِلْ عَلَيْنَا إِصْرًا كَمَا حَمَلْتَهُ عَلَى الَّذِينَ مِنْ قَبْلِنَا",
      count: 1,
      reference: "البقرة: 286"
    },
    {
      id: "g_sabr",
      text: "رَبَّنَا أَفْرِغْ عَلَيْنَا صَبْرًا وَثَبِّتْ أَقْدَامَنَا وَانْصُرْنَا عَلَى الْقَوْمِ الْكَافِرِينَ",
      count: 1,
      reference: "البقرة: 250"
    },
    {
      id: "g_qurrah",
      text: "رَبَّنَا هَبْ لَنَا مِنْ أَزْوَاجِنَا وَذُرِّيَّاتِنَا قُرَّةَ أَعْيُنٍ وَاجْعَلْنَا لِلْمُتَّقِينَ إِمَامًا",
      count: 1,
      reference: "الفرقان: 74"
    },
    {
      id: "g_salam",
      text: "اللَّهُمَّ أَنْتَ السَّلَامُ، وَمِنْكَ السَّلَامُ، تَبَارَكْتَ يَا ذَا الْجَلَالِ وَالْإِكْرَامِ",
      count: 1,
      reference: "رواه مسلم — بعد الصلاة"
    },
    {
      id: "g_safar",
      title: "دعاء الركوب والسفر",
      text: "سُبْحَانَ الَّذِي سَخَّرَ لَنَا هَذَا وَمَا كُنَّا لَهُ مُقْرِنِينَ، وَإِنَّا إِلَى رَبِّنَا لَمُنْقَلِبُونَ",
      count: 1,
      reference: "الزخرف: 13-14"
    },
    {
      id: "g_qabool",
      text: "رَبَّنَا تَقَبَّلْ مِنَّا إِنَّكَ أَنْتَ السَّمِيعُ الْعَلِيمُ",
      count: 1,
      reference: "البقرة: 127"
    },
    {
      id: "g_sayyidna",
      text: "اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَى نَبِيِّنَا مُحَمَّدٍ، وَعَلَى آلِهِ وَصَحْبِهِ أَجْمَعِينَ",
      count: 1,
      reference: "فضل الصلاة على النبي ﷺ"
    }
  ];

  /* ---------------------------------------------------------------------
   *  الصيام
   * ------------------------------------------------------------------- */
  const FASTING = [
    {
      id: "f_iftar",
      title: "دعاء الإفطار",
      text: "ذَهَبَ الظَّمَأُ، وَابْتَلَّتِ الْعُرُوقُ، وَثَبَتَ الْأَجْرُ إِنْ شَاءَ اللَّهُ",
      count: 1,
      reference: "رواه أبو داود"
    },
    {
      id: "f_niyyah",
      title: "نية الصيام",
      text: "اللَّهُمَّ إِنِّي نَوَيْتُ صِيَامَ غَدٍ تَطَوُّعًا لِوَجْهِكَ الْكَرِيمِ، فَتَقَبَّلْهُ مِنِّي",
      count: 1,
      reference: "النية محلها القلب، وهذا تذكير بها."
    },
    {
      id: "f_mondaythursday",
      title: "صيام الاثنين والخميس",
      text: "تُعْرَضُ الْأَعْمَالُ يَوْمَ الِاثْنَيْنِ وَالْخَمِيسِ، فَأُحِبُّ أَنْ يُعْرَضَ عَمَلِي وَأَنَا صَائِمٌ. اللَّهُمَّ بَلِّغْنَا صِيَامَهُمَا.",
      count: 1,
      reference: "تذكير بسنّة صيام الاثنين والخميس — رواه الترمذي"
    },
    {
      id: "f_white",
      title: "الأيام البيض",
      text: "غَدًا مِنَ الْأَيَّامِ الْبِيضِ (13، 14، 15)، وَصِيَامُهَا كَصِيَامِ الدَّهْرِ. اللَّهُمَّ أَعِنَّا عَلَى صِيَامِهَا.",
      count: 1,
      reference: "تذكير بسنّة صيام الأيام البيض — متفق عليه"
    },
    {
      id: "f_virtue",
      text: "مَنْ صَامَ يَوْمًا فِي سَبِيلِ اللَّهِ بَاعَدَ اللَّهُ وَجْهَهُ عَنِ النَّارِ سَبْعِينَ خَرِيفًا.",
      count: 1,
      reference: "رواه البخاري ومسلم — في فضل الصيام"
    },
    {
      id: "f_rayyan",
      text: "إِنَّ فِي الْجَنَّةِ بَابًا يُقَالُ لَهُ الرَّيَّانُ، يَدْخُلُ مِنْهُ الصَّائِمُونَ يَوْمَ الْقِيَامَةِ.",
      count: 1,
      reference: "رواه البخاري ومسلم"
    },
    {
      id: "f_lakasumtu",
      title: "عند الإفطار",
      text: "اللَّهُمَّ لَكَ صُمْتُ، وَعَلَى رِزْقِكَ أَفْطَرْتُ، فَتَقَبَّلْ مِنِّي إِنَّكَ أَنْتَ السَّمِيعُ الْعَلِيمُ.",
      count: 1,
      reference: "تذكير بدعاء الإفطار"
    },
    {
      id: "f_junnah",
      text: "الصِّيَامُ جُنَّةٌ، فَإِذَا كَانَ يَوْمُ صَوْمِ أَحَدِكُمْ فَلَا يَرْفُثْ وَلَا يَصْخَبْ.",
      count: 1,
      reference: "رواه البخاري ومسلم"
    },
    {
      id: "f_suhoor",
      text: "تَسَحَّرُوا فَإِنَّ فِي السُّحُورِ بَرَكَةً.",
      count: 1,
      reference: "رواه البخاري ومسلم — تذكير بفضل السحور"
    },
    {
      id: "f_arafah",
      text: "صِيَامُ يَوْمِ عَرَفَةَ يُكَفِّرُ السَّنَةَ الْمَاضِيَةَ وَالْبَاقِيَةَ.",
      count: 1,
      reference: "رواه مسلم"
    },
    {
      id: "f_ashura",
      text: "صِيَامُ يَوْمِ عَاشُورَاءَ يُكَفِّرُ السَّنَةَ الَّتِي قَبْلَهُ.",
      count: 1,
      reference: "رواه مسلم"
    },
    {
      id: "f_shawwal",
      text: "مَنْ صَامَ رَمَضَانَ ثُمَّ أَتْبَعَهُ سِتًّا مِنْ شَوَّالٍ كَانَ كَصِيَامِ الدَّهْرِ.",
      count: 1,
      reference: "رواه مسلم"
    }
  ];

  /* ---------------------------------------------------------------------
   *  أدعية وابتهالات (من ملف أدعية يوم عرفة — أدعية عامة جامعة)
   * ------------------------------------------------------------------- */
  const DUAS = [
    {
      id: "d_qareeb",
      text: "وَإِذَا سَأَلَكَ عِبَادِي عَنِّي فَإِنِّي قَرِيبٌ ۖ أُجِيبُ دَعْوَةَ الدَّاعِ إِذَا دَعَانِ ۖ فَلْيَسْتَجِيبُوا لِي وَلْيُؤْمِنُوا بِي لَعَلَّهُمْ يَرْشُدُونَ",
      count: 1,
      reference: "البقرة: 186"
    },
    {
      id: "d_noor",
      text: "اللَّهُمَّ لَكَ الْحَمْدُ أَنْتَ نُورُ السَّمَوَاتِ وَالْأَرْضِ، وَلَكَ الْحَمْدُ أَنْتَ قَيُّومُ السَّمَوَاتِ وَالْأَرْضِ، وَلَكَ الْحَمْدُ أَنْتَ رَبُّ السَّمَوَاتِ وَالْأَرْضِ وَمَنْ فِيهِنَّ، أَنْتَ الْحَقُّ، وَوَعْدُكَ الْحَقُّ، وَقَوْلُكَ الْحَقُّ. اللَّهُمَّ لَكَ أَسْلَمْتُ، وَبِكَ آمَنْتُ، وَعَلَيْكَ تَوَكَّلْتُ، وَإِلَيْكَ أَنَبْتُ، وَبِكَ خَاصَمْتُ، وَإِلَيْكَ حَاكَمْتُ، فَاغْفِرْ لِي مَا قَدَّمْتُ وَأَخَّرْتُ وَأَسْرَرْتُ وَأَعْلَنْتُ، أَنْتَ إِلَهِي لَا إِلَهَ إِلَّا أَنْتَ",
      count: 1,
      reference: "متفق عليه — من دعاء النبي ﷺ في قيام الليل"
    },
    {
      id: "d_astaghfir1",
      text: "اللَّهُمَّ إِنِّي أَسْتَغْفِرُكَ مِمَّا تُبْتُ إِلَيْكَ مِنْهُ ثُمَّ عُدْتُ فِيهِ، وَأَسْتَغْفِرُكَ مِمَّا جَعَلْتُهُ لَكَ عَلَى نَفْسِي وَلَمْ أُوفِ لَكَ بِهِ، وَأَسْتَغْفِرُكَ لِمَا أَرَدْتُ بِهِ وَجْهَكَ فَخَالَطَنِي فِيهِ مَا لَيْسَ لَكَ، وَأَسْتَغْفِرُكَ لِلنِّعَمِ الَّتِي مَنَنْتَ بِهَا عَلَيَّ فَتَقَوَّيْتُ بِهَا عَلَى مَعَاصِيكَ",
      count: 1,
      reference: "من أدعية الاستغفار المأثورة عن السلف"
    },
    {
      id: "d_maghfirah",
      text: "رَبِّ اغْفِرْ لِي خَطِيئَتِي وَجَهْلِي وَإِسْرَافِي فِي أَمْرِي كُلِّهِ، وَمَا أَنْتَ أَعْلَمُ بِهِ مِنِّي. اللَّهُمَّ اغْفِرْ لِي خَطَايَايَ وَعَمْدِي وَجَهْلِي وَهَزْلِي، وَكُلُّ ذَلِكَ عِنْدِي. اللَّهُمَّ اغْفِرْ لِي مَا قَدَّمْتُ وَمَا أَخَّرْتُ، وَمَا أَسْرَرْتُ وَمَا أَعْلَنْتُ، أَنْتَ الْمُقَدِّمُ وَأَنْتَ الْمُؤَخِّرُ، وَأَنْتَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ",
      count: 1,
      reference: "متفق عليه"
    },
    {
      id: "d_tadarru",
      text: "اللَّهُمَّ ارْحَمْ تَضَرُّعَنَا بَيْنَ يَدَيْكَ، وَقَوِّمْنَا إِذَا اعْوَجَجْنَا، وَقَوِّنَا إِذَا اسْتَقَمْنَا، وَكُنْ لَنَا وَلَا تَكُنْ عَلَيْنَا. اللَّهُمَّ نَسْأَلُكَ يَا غَفُورُ يَا رَحْمَنُ يَا رَحِيمُ أَنْ تَفْتَحَ لِأَدْعِيَتِنَا أَبْوَابَ الْإِجَابَةِ، يَا مَنْ إِذَا سَأَلَهُ الْمُضْطَرُّ أَجَابَ، يَا مَنْ يَقُولُ لِلشَّيْءِ كُنْ فَيَكُونُ، اللَّهُمَّ لَا تَرُدَّنَا خَائِبِينَ، وَآتِنَا أَفْضَلَ مَا يُؤْتَى عِبَادُكَ الصَّالِحِينَ",
      count: 1
    },
    {
      id: "d_khayr",
      text: "اللَّهُمَّ إِنِّي أَسْأَلُكَ خَيْرَ الْمَسْأَلَةِ، وَخَيْرَ الدُّعَاءِ، وَخَيْرَ النَّجَاحِ، وَخَيْرَ الْعِلْمِ، وَخَيْرَ الْعَمَلِ، وَخَيْرَ الثَّوَابِ، وَخَيْرَ الْحَيَاةِ، وَخَيْرَ الْمَمَاتِ، وَثَبِّتْنِي، وَثَقِّلْ مَوَازِينِي، وَحَقِّقْ إِيمَانِي، وَارْفَعْ دَرَجَتِي، وَتَقَبَّلْ صَلَاتِي، وَاغْفِرْ خَطِيئَتِي، وَأَسْأَلُكَ الْعُلَا مِنَ الْجَنَّةِ",
      count: 1,
      reference: "من جوامع الدعاء"
    },
    {
      id: "d_ziyadah",
      text: "اللَّهُمَّ إِنَّا نَسْأَلُكَ زِيَادَةً فِي الدِّينِ، وَبَرَكَةً فِي الْعُمُرِ، وَصِحَّةً فِي الْجَسَدِ، وَسَعَةً فِي الرِّزْقِ، وَتَوْبَةً قَبْلَ الْمَوْتِ، وَشَهَادَةً عِنْدَ الْمَوْتِ، وَمَغْفِرَةً بَعْدَ الْمَوْتِ، وَعَفْوًا عِنْدَ الْحِسَابِ، وَأَمَانًا مِنَ الْعَذَابِ، وَنَصِيبًا مِنَ الْجَنَّةِ. اللَّهُمَّ لَا تَحْرِمْنَا لَذَّةَ النَّظَرِ إِلَى وَجْهِكَ الْكَرِيمِ",
      count: 1
    },
    {
      id: "d_ladhdhah",
      text: "اللَّهُمَّ إِنِّي أَسْأَلُكَ لَذَّةَ النَّظَرِ إِلَى وَجْهِكَ، وَالشَّوْقَ إِلَى لِقَائِكَ، فِي غَيْرِ ضَرَّاءَ مُضِرَّةٍ، وَلَا فِتْنَةٍ مُضِلَّةٍ. اللَّهُمَّ زَيِّنَّا بِزِينَةِ الْإِيمَانِ، وَاجْعَلْنَا هُدَاةً مُهْتَدِينَ",
      count: 1,
      reference: "رواه النسائي — أصل الدعاء"
    },
    {
      id: "d_sitr",
      text: "نَسْأَلُكَ يَا اللَّهُ سِتْرَكَ الَّذِي لَا يَنْكَشِفُ، وَعَفْوَكَ الَّذِي لَا تُعْقِبُهُ عُقُوبَةٌ، وَمَغْفِرَتَكَ الَّتِي لَا تَتْرُكُ ذَنْبًا، وَرَحْمَتَكَ الَّتِي تُغْنِينَا بِهَا عَنْ رَحْمَةِ مَنْ سِوَاكَ",
      count: 1
    },
    {
      id: "d_bayt",
      text: "يَا رَبِّ ابْنِ لِي عِنْدَكَ بَيْتًا فِي الْجَنَّةِ يُظِلُّهُ عَرْشُكَ وَيُنِيرُهُ وَجْهُكَ، وَتَجْمَعُنِي فِيهِ بِمَنْ أُحِبُّ. يَا رَبِّ ازْرَعْ فِي قَلْبِي حُبَّكَ، اشْغَلْنِي بِكَ وَحْدَكَ، قَرِّبْنِي إِلَيْكَ أَكْثَرَ، كَيْ لَا أَبْكِيَ إِلَّا مِنْ أَجْلِ شَوْقِي لِنُورِ وَجْهِكَ. اللَّهُمَّ حُبَّكَ وَعَوْنَكَ وَرِضَاكَ وَلُطْفَكَ، اللَّهُمَّ الْحَاجَةَ كُلَّ الْحَاجَةِ إِلَيْكَ",
      count: 1
    },
    {
      id: "d_ghafir",
      text: "اللَّهُمَّ اغْفِرْ لِي مَا رَأَتْهُ عَيْنِي وَأَنْتَ لَا تَرْضَاهُ، وَمَا سَمِعَتْهُ أُذُنِي وَأَنْتَ لَا تَرْضَاهُ، وَمَا نَطَقَ بِهِ لِسَانِي وَأَنْتَ لَا تَرْضَاهُ. أَسْتَغْفِرُ اللَّهَ الْعَظِيمَ وَأَتُوبُ إِلَيْهِ",
      count: 1
    },
    {
      id: "d_arafah_best",
      title: "أفضل الدعاء يوم عرفة",
      text: "لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ",
      count: 1,
      reference: "رواه الترمذي",
      virtue: "قال ﷺ: «أفضلُ الدعاءِ دعاءُ يومِ عرفة، وأفضلُ ما قلتُ أنا والنبيون من قبلي» ثم ذكرها."
    },
    {
      id: "d_jannah_items",
      text: "يَا رَبِّ الْجَنَّةَ وَبَرْدَ الْجَنَّةِ وَلِبَاسَ الْجَنَّةِ وَطَعَامَ الْجَنَّةِ وَشَرَابَ الْجَنَّةِ وَبُيُوتَ الْجَنَّةِ وَضِيَاءَ الْجَنَّةِ وَصُحْبَةَ الْجَنَّةِ وَرُؤْيَةَ خَالِقِ الْجَنَّةِ. اللَّهُمَّ صَلِّ عَلَى قُرَّةِ أَعْيُنِنَا مُحَمَّدٍ، وَاحْشُرْنَا فِي زُمْرَتِهِ، وَاجْعَلْنَا مِنْ أَهْلِ شَفَاعَتِهِ، وَأَحْيِنَا عَلَى سُنَّتِهِ، وَتَوَفَّنَا عَلَى مِلَّتِهِ، وَأَوْرِدْنَا حَوْضَهُ يَا حَيُّ يَا قَيُّومُ",
      count: 1
    },
    {
      id: "d_yawm_atheem",
      text: "اللَّهُمَّ لَا تَدَعْ لَنَا فِي هَذَا الْيَوْمِ الْعَظِيمِ ذَنْبًا إِلَّا غَفَرْتَهُ، وَلَا مَرِيضًا إِلَّا شَفَيْتَهُ، وَلَا مَيِّتًا إِلَّا رَحِمْتَهُ، وَلَا دُعَاءً إِلَّا اسْتَجَبْتَهُ، وَلَا تَائِبًا إِلَّا قَبِلْتَهُ، وَلَا عَارِيًا إِلَّا كَسَوْتَهُ، وَلَا فَقِيرًا إِلَّا أَغْنَيْتَهُ، وَلَا مُؤْمِنًا إِلَّا ثَبَّتَّهُ، وَلَا عَاصِيًا إِلَّا هَدَيْتَهُ، وَلَا مَظْلُومًا إِلَّا نَصَرْتَهُ",
      count: 1
    },
    {
      id: "d_masaib",
      text: "اللَّهُمَّ اصْرِفْ عَنَّا الْمَصَائِبَ، وَرُدَّ عَنَّا النَّوَائِبَ، وَكُفَّ عَنَّا كُلَّ الْمِحَنِ مَا ظَهَرَ مِنْهَا وَمَا بَطَنَ. اللَّهُمَّ احْلُلِ الْحِبَالَ الْمُعَقَّدَةَ، وَسَهِّلِ الْأُمُورَ الْمُشَدَّدَةَ، وَاجْعَلْ لَنَا مِنْ كُلِّ ضِيقٍ مَخْرَجًا، وَمِنْ كُلِّ هَمٍّ فَرَجًا، وَمِنْ كُلِّ بَلَاءٍ عَافِيَةً",
      count: 1
    },
    {
      id: "d_afawt",
      text: "اللَّهُمَّ اجْعَلْنَا مِمَّنْ عَفَوْتَ عَنْهُمْ وَرَضِيتَ عَنْهُمْ وَغَفَرْتَ لَهُمْ وَحَرَّمْتَ عَلَيْهِمُ النَّارَ، وَكَتَبْتَ لَهُمُ الْجَنَّةَ. اللَّهُمَّ لَا تَجْعَلِ الدُّنْيَا أَكْبَرَ هَمِّنَا، وَلَا مَبْلَغَ عِلْمِنَا، وَلَا إِلَى النَّارِ مَصِيرَنَا، وَاجْعَلِ الْجَنَّةَ هِيَ دَارَنَا وَقَرَارَنَا يَا رَبَّ الْعَالَمِينَ",
      count: 1
    },
    {
      id: "d_akhrijni",
      text: "اللَّهُمَّ أَخْرِجْنِي مِنْ أَشَدِّ الضِّيقِ إِلَى أَوْسَعِ الْفَرَجِ، اللَّهُمَّ لَا تُبْلِنِي فِيمَا لَا أَسْتَطِيعُ عَلَيْهِ صَبْرًا. اللَّهُمَّ زِدْ قَلْبِي أَمْنًا وَأَمَانًا، وَزِدْ عَلَيْهِ سَكِينَةً وَاطْمِئْنَانًا. اللَّهُمَّ إِنِّي أَسْأَلُكَ أَنْ تَصْرِفَ عَنِّي شَتَاتَ الْعَقْلِ وَالْأَمْرِ وَالتَّفْكِيرِ، اللَّهُمَّ ارْزُقْنِي لَذَّةَ طَاعَتِكَ",
      count: 1
    },
    {
      id: "d_ataaak",
      text: "رَبِّي أَجْعَلْ لَنَا مِنْ عَطَائِكَ مَا يَسُدُّ عَنَّا أَبْوَابَ الْحُزْنِ وَالضِّيقِ، وَيَفْتَحُ لَنَا أَبْوَابَ السَّعَادَةِ. اللَّهُمَّ اغْسِلْ قُلُوبَنَا مِنْ أَوْجَاعِهَا، وَارْزُقْنَا مِنْ فَيْضِ كَرَمِكَ سَعَادَةً لَا تَنْقَطِعُ، وَاشْرَحْ صُدُورَنَا، وَيَسِّرْ أُمُورَنَا يَا أَكْرَمَ الْأَكْرَمِينَ",
      count: 1
    },
    {
      id: "d_sutoor",
      text: "اللَّهُمَّ اسْتُرْنَا فَوْقَ الْأَرْضِ، وَتَحْتَ الْأَرْضِ، وَيَوْمَ الْعَرْضِ. اللَّهُمَّ اغْفِرْ لَنَا مَا قَدَّمْنَا وَمَا أَخَّرْنَا، وَمَا أَسْرَرْنَا وَمَا أَعْلَنَّا، أَنْتَ الْمُقَدِّمُ وَأَنْتَ الْمُؤَخِّرُ، وَأَنْتَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، وَلَا حَوْلَ وَلَا قُوَّةَ لَنَا إِلَّا بِكَ",
      count: 1
    },
    {
      id: "d_muhlik",
      text: "يَا اللَّهُ إِنِّي أَدْعُوكَ دَعْوَةَ الْمُهْلَكِ، دَعْوَةَ مَنْ يَئِسَ مِنْ جَمِيعِ مَنْ حَوْلَهُ، لَيْسَ لِي مَنْ أَشْكُو إِلَيْهِ غَيْرُكَ. اللَّهُمَّ ازْرَعِ السَّعَادَةَ فِي قَلْبِي، وَأَلْطِفْ بِي، وَيَسِّرْ لِي أَمْرِي، وَحَقِّقْ مُبْتَغَايَ، أَنْتَ أَمَلِي وَرَجَائِي، وَبِكَ أَسْتَعِينُ، وَعَلَيْكَ أَتَوَكَّلُ، سُبْحَانَكَ إِنَّكَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ",
      count: 1
    },
    {
      id: "d_ayyam",
      text: "اللَّهُمَّ إِنَّنَا لَا نَعْلَمُ مَا تَحْمِلُهُ الْأَيَّامُ لَنَا فِي بُطُونِ الْغَيْبِ، وَلَكِنَّنَا نُؤْمِنُ بِأَنَّكَ أَنْتَ السَّمِيعُ الْعَلِيمُ الْقَدِيرُ الْكَرِيمُ، فَاجْعَلْ مَا سَيَأْتِي خَيْرًا مِمَّا قَدْ أَتَى، وَمَا سَنَسْتَقْبِلُهُ مِنَ الْأَيَّامِ أَسْعَدَ مِمَّا قَدْ مَضَى",
      count: 1
    },
    {
      id: "d_buyut",
      text: "اللَّهُمَّ احْفَظْ بُيُوتَنَا وَامْلَأْهَا سَكِينَةً وَطُمَأْنِينَةً، وَاصْرِفْ عَنْهَا الْحَسَدَ وَالشُّرُورَ. اللَّهُمَّ أَلِّفْ بَيْنَ قُلُوبِنَا، وَأَصْلِحْ ذَاتَ بَيْنِنَا، وَاهْدِنَا سُبُلَ السَّلَامِ، وَنَجِّنَا مِنَ الظُّلُمَاتِ إِلَى النُّورِ، وَبَارِكْ لَنَا فِي أَسْمَاعِنَا وَأَبْصَارِنَا وَقُلُوبِنَا وَأَزْوَاجِنَا وَذُرِّيَّاتِنَا، وَتُبْ عَلَيْنَا إِنَّكَ أَنْتَ التَّوَّابُ الرَّحِيمُ",
      count: 1
    },
    {
      id: "d_adhab_qabr",
      text: "اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنْ عَذَابِ النَّارِ، وَأَعُوذُ بِكَ مِنْ عَذَابِ الْقَبْرِ، وَأَعُوذُ بِكَ مِنَ الْفِتَنِ مَا ظَهَرَ مِنْهَا وَمَا بَطَنَ، وَأَعُوذُ بِكَ مِنْ فِتْنَةِ الدَّجَّالِ. اللَّهُمَّ زِدْنَا وَلَا تُنْقِصْنَا، وَأَكْرِمْنَا وَلَا تُهِنَّا، وَأَعْطِنَا وَلَا تَحْرِمْنَا، وَآثِرْنَا وَلَا تُؤْثِرْ عَلَيْنَا، وَأَرْضِنَا وَارْضَ عَنَّا",
      count: 1,
      reference: "صدر الدعاء متفق عليه"
    },
    {
      id: "d_mahshar",
      text: "اللَّهُمَّ إِنِّي اسْتَوْدَعْتُكَ مَحْشَرِي فَاجْعَلْهُ تَحْتَ ظِلِّ عَرْشِكَ يَوْمَ لَا ظِلَّ إِلَّا ظِلُّكَ. اللَّهُمَّ إِنِّي اسْتَوْدَعْتُكَ مِيزَانِي فَثَقِّلْهُ بِمَا شِئْتَ، لِأَنَّ حَسَنَاتِي لَا تَكْفِي، وَدَبِّرْنِي لِمَا فِيهِ خَيْرٌ لِي وَصَلَاحٌ، فَإِنِّي لَا أُحْسِنُ التَّدْبِيرَ. اللَّهُمَّ إِنِّي اسْتَوْدَعْتُكَ كِتَابِي فَيَمِّنْهُ، اللَّهُمَّ إِنِّي اسْتَوْدَعْتُكَ وَجْهِي فَبَيِّضْهُ يَوْمَ تَسْوَدُّ وُجُوهٌ",
      count: 1
    },
    {
      id: "d_umniyat",
      text: "يَا رَبِّ الْأُمْنِيَاتِ قَرِّبْهَا، هَوِّنْهَا، يَسِّرْهَا، بَارِكْهَا، وَأَنْسِنَا بِهَا. يَا رَبِّ اجْعَلْ كُلَّ مَا نَتَمَنَّاهُ قَرِيبًا مِنْ أَعْيُنِنَا كَقُرْبِ قُلُوبِنَا لِأَنْفُسِنَا. يَا رَبِّ اجْعَلْ كُلَّ مَا نَخْشَاهُ بَعِيدًا عَنْ أَعْيُنِنَا كَبُعْدِ السَّمَاءِ عَنِ الْأَرْضِ. اللَّهُمَّ أُمْنِيَاتِنَا وَدَعَوَاتِنَا، اللَّهُمَّ مَا فِي صُدُورِنَا، اللَّهُمَّ الْجَنَّةَ وَالنَّعِيمَ الْأَبَدِيَّ",
      count: 1
    },
    {
      id: "d_waliyy",
      text: "اللَّهُمَّ إِنِّي وَلَّيْتُكَ أَمْرِي فَأَعُوذُ بِكَ مِنْ ضِيقِ صَدْرِي، وَمِنْ فَرَاغِ صَبْرِي، وَاجْعَلْنِي يَا رَبِّ مِمَّنْ نَظَرْتَ إِلَيْهِ فَرَحِمْتَهُ، وَسَمِعْتَ دُعَاءَهُ فَأَجَبْتَهُ. اللَّهُمَّ جَدِّدْ فِيَّ رُوحَ التَّفَاؤُلِ، وَلَا تَجْعَلْنِي ضَعِيفًا أَمَامَ ظُرُوفِ الْحَيَاةِ، ازْرَعْ فِيَّ الطَّاقَةَ الدَّائِمَةَ، وَحَبِّبْ لِي أَيَّامِي كَيْفَمَا كَانَتْ يَا رَبِّ",
      count: 1
    },
    {
      id: "d_hasana_afu",
      title: "حسنة الدنيا والآخرة",
      text: "رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ",
      count: 1,
      reference: "البقرة: 201",
      sourceKind: "quran"
    },
    {
      id: "d_rahma_walafw",
      text: "اللَّهُمَّ رَحْمَتَكَ أَرْجُو فَلَا تَكِلْنِي إِلَى نَفْسِي طَرْفَةَ عَيْنٍ، وَأَصْلِحْ لِي شَأْنِي كُلَّهُ، لَا إِلَهَ إِلَّا أَنْتَ. اللَّهُمَّ إِنَّكَ عَفُوٌّ تُحِبُّ الْعَفْوَ فَاعْفُ عَنَّا",
      count: 1,
      sourceKind: "general"
    },
    {
      id: "d_istajib",
      text: "اللَّهُمَّ اسْتَجِبْ لَنَا مَا نَعْجِزُ عَنْ قَوْلِهِ، مَا يَصْعُبُ عَلَيْنَا صِيَاغَتُهُ وَأَنْتَ تَعْلَمُهُ. اللَّهُمَّ وَتَقَبَّلْ كُلَّ دَعْوَةٍ سَاكِنَةٍ فِي صُدُورِنَا وَلَا نَعْلَمُ كَيْفَ نَرْفَعُهَا إِلَيْكَ",
      count: 1
    },
    {
      id: "d_la_tuakhidhna",
      title: "الدعاء عند النسيان والخطأ",
      text: "رَبَّنَا لَا تُؤَاخِذْنَا إِن نَّسِينَا أَوْ أَخْطَأْنَا",
      count: 1,
      reference: "البقرة: 286",
      sourceKind: "quran",
      verseNumbers: [286]
    },
    {
      id: "d_nuh_47",
      title: "دعاء نوح عليه السلام",
      text: "رَبِّ إِنِّي أَعُوذُ بِكَ أَنْ أَسْأَلَكَ مَا لَيْسَ لِي بِهِ عِلْمٌ ۖ وَإِلَّا تَغْفِرْ لِي وَتَرْحَمْنِي أَكُن مِّنَ الْخَاسِرِينَ",
      count: 1,
      reference: "هود: 47",
      sourceKind: "quran",
      verseNumbers: [47]
    },
    {
      id: "d_tawakkul_yunus",
      title: "الدعاء عند التوكّل",
      text: "رَبَّنَا لَا تَجْعَلْنَا فِتْنَةً لِّلْقَوْمِ الظَّالِمِينَ ۝ وَنَجِّنَا بِرَحْمَتِكَ مِنَ الْقَوْمِ الْكَافِرِينَ",
      count: 1,
      reference: "يونس: 85–86",
      sourceKind: "quran",
      verseNumbers: [85, 86]
    },
    {
      id: "d_labbayk",
      text: "لَبَّيْكَ اللَّهُمَّ عَفْوًا وَعَافِيَةً، لَبَّيْكَ اللَّهُمَّ إِجَابَةً بَعْدَ إِجَابَةٍ، لَبَّيْكَ رِضًا وَحُسْنَ خَاتِمَةٍ، لَبَّيْكَ رَبِّي وَإِنْ لَمْ أَكُنْ بَيْنَ الْحُجَّاجِ مُلَبِّيًا. فَاللَّهُمَّ بَدِّلْ أَقْدَارَنَا إِلَى أَجْمَلِهَا، فَإِنَّكَ الْقَادِرُ الَّذِي لَا يُعْجِزُهُ شَيْءٌ. اللَّهُمَّ كُنْ لِأُمْنِيَاتِنَا مُجِيبًا، وَلِضَعْفِنَا سَنَدًا، وَلِانْكِسَارَاتِنَا جَابِرًا",
      count: 1
    },
    {
      id: "d_taltuf",
      text: "اللَّهُمَّ أَسْأَلُكَ أَنْ تَلْطُفَ بِحَالِي، وَأَنْ تَرْحَمَ ضَعْفِي وَقِلَّةَ حِيلَتِي. أَسْأَلُكَ يَا رَبِّ قُرْبَ الْإِجَابَةِ، أَسْأَلُكَ أَنْ تُبَشِّرَ قَلْبِي بِمَا أَرْجُوهُ، وَأَنْ تُبْعِدَ عَنِّي مَا أَخْشَى وُقُوعَهُ. يَا رَبِّ أَنْتَ الْمُعْطِي الْوَهَّابُ الرَّحِيمُ، لَا تَرُدَّنِي يَا رَبِّ، فَرِّحْ قَلْبِي يَا رَبِّ، وَاجْبُرْ كَسْرَ قَلْبِي يَا جَبَّارُ",
      count: 1
    },
    {
      id: "d_haqqiq",
      text: "يَا رَبِّ بِرَحْمَتِكَ يَا رَحِيمُ حَقِّقْ لِي مَا أُرِيدُ، وَلَا تَفْجَعْنِي بِمَا لَا أُرِيدُ. اللَّهُمَّ كَمَا أَحْيَيْتَ الْأَمَلَ فِي قَلْبِي مُجَدَّدًا، اجْعَلْ إِجَابَتَكَ لِدُعَائِي قَرِيبَةً، وَاجْعَلْ مَا أَصَابَنِي مِنْ حُزْنٍ تَدْبِيرًا مِنْكَ لِلْإِجَابَةِ، لِتَجْعَلَ الْفَرْحَةَ أَعْظَمَ. اللَّهُمَّ إِنَّ رَحْمَتَكَ وَسِعَتْ كُلَّ شَيْءٍ وَأَنَا شَيْءٌ، فَارْحَمْنِي رَحْمَةً أَسْعَدُ بِهَا",
      count: 1
    },
    {
      id: "d_khawf_mawt",
      text: "اللَّهُمَّ إِنَّا نَخَافُ الْمَوْتَ عَلَى غَفْلَةٍ، وَنَخَافُ الْمَوْتَ عَلَى مَعْصِيَةٍ، وَنَخَافُ مِنْ ظُلْمَةِ وَوَحْدَةِ الْقَبْرِ. اللَّهُمَّ اهْدِ قُلُوبَنَا، وَاغْفِرْ لَنَا يَا رَحْمَنُ يَا رَحِيمُ وَلِمَنْ سَبَقُونَا، وَاهْدِنَا، وَأَحْسِنْ خَاتِمَتَنَا يَا اللَّهُ",
      count: 1
    },
    {
      id: "d_khayr_umri",
      text: "اللَّهُمَّ اجْعَلْ خَيْرَ عُمُرِي آخِرَهُ، وَخَيْرَ عَمَلِي خَوَاتِمَهُ، وَخَيْرَ أَيَّامِي يَوْمَ أَلْقَاكَ فِيهِ. اللَّهُمَّ إِنِّي أَسْأَلُكَ عِيشَةً هَنِيَّةً، وَمِيتَةً سَوِيَّةً، وَمَرَدًّا غَيْرَ مُخْزٍ وَلَا فَاضِحٍ",
      count: 1
    },
    {
      id: "d_jannatak",
      text: "يَا رَبِّ جَنَّتَكَ حِينَ يَجِفُّ الدَّمُ بِجَسَدِي، حِينَ تَتَوَقَّفُ نَبَضَاتُ قَلْبِي، حِينَ تَنْقَطِعُ أَنْفَاسِي، حِينَ تَجْمُدُ أَطْرَافِي. اللَّهُمَّ ارْزُقْنِي حُسْنَ الْخَاتِمَةِ، وَهَوِّنْ عَلَيَّ سَكَرَاتِ الْمَوْتِ",
      count: 1
    },
    {
      id: "d_quboor",
      text: "اللَّهُمَّ ارْحَمْ قُبُورًا ضَمَّتْ فِي جَوْفِهَا مَنْ نُحِبُّ، وَاجْعَلْهَا بَرْدًا وَسَلَامًا يَا اللَّهُ. اللَّهُمَّ ارْحَمْ جَمِيعَ مَوْتَانَا وَمَوْتَى الْمُسْلِمِينَ، وَاغْفِرْ لَهُمْ، وَاجْمَعْنَا بِهِمْ فِي الْفِرْدَوْسِ الْأَعْلَى مِنَ الْجَنَّةِ",
      count: 1
    },
    {
      id: "d_arafah_shams",
      text: "يَا رَبِّ لَا تَجْعَلْ شَمْسَ يَوْمِ عَرَفَةَ تَغِيبُ إِلَّا وَقَدْ سَتَرْتَ عَوْرَاتِنَا، وَمَحَوْتَ سَيِّئَاتِنَا، وَقَبِلْتَ تَوْبَتَنَا، وَفَرَّجْتَ هُمُومَنَا، وَشَفَيْتَ مَرْضَانَا، وَغَفَرْتَ لِمَوْتَانَا، وَحَقَّقْتَ أَحْلَامَنَا وَأُمْنِيَاتِنَا وَمَا نُرِيدُ. وَنَرْجُو اللَّهُمَّ آمِينَ بِقُدْرَتِكَ يَا رَزَّاقُ يَا كَرِيمُ يَا قَرِيبُ يَا مُجِيبُ",
      count: 1
    },
    {
      id: "d_ashr_dhulhijjah",
      text: "اللَّهُمَّ لَا تُخْرِجْنَا مِنْ عَشْرِ ذِي الْحِجَّةِ إِلَّا وَقَدْ غَفَرْتَ ذُنُوبَنَا، وَسَتَرْتَ عُيُوبَنَا، وَأَعْتَقْتَ رِقَابَنَا، وَرِقَابَ آبَائِنَا وَأُمَّهَاتِنَا وَإِخْوَانِنَا وَأَخَوَاتِنَا وَأَهْلِنَا وَأَرْحَامِنَا وَأَحِبَّائِنَا وَجَمِيعِ الْمُسْلِمِينَ مِنَ النَّارِ. اللَّهُمَّ إِنَّكَ عَفُوٌّ تُحِبُّ الْعَفْوَ فَاعْفُ عَنَّا، وَآخِرُ دَعْوَانَا أَنِ الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ",
      count: 1
    },
    {
      id: "d_salat_ibrahimiyyah",
      title: "الصلاة الإبراهيمية",
      text: "اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ وَعَلَى آلِ مُحَمَّدٍ، كَمَا صَلَّيْتَ عَلَى إِبْرَاهِيمَ وَعَلَى آلِ إِبْرَاهِيمَ، إِنَّكَ حَمِيدٌ مَجِيدٌ، وَبَارِكْ عَلَى مُحَمَّدٍ وَعَلَى آلِ مُحَمَّدٍ، كَمَا بَارَكْتَ عَلَى إِبْرَاهِيمَ وَعَلَى آلِ إِبْرَاهِيمَ، إِنَّكَ حَمِيدٌ مَجِيدٌ",
      count: 1,
      reference: "متفق عليه"
    },
    {
      id: "d_taqabbal",
      text: "تَقَبَّلَ اللَّهُ مِنَّا وَمِنْكُمْ صَالِحَ الْقَوْلِ وَالْعَمَلِ، وَعَفَا عَنَّا وَعَنْكُمُ التَّقْصِيرَ وَالزَّلَلَ، وَجَعَلَ عِيدَكُمْ بِالْمَسَرَّاتِ مَوْصُولًا، وَعَمَلَكُمْ عِنْدَهُ مَقْبُولًا. أَعَادَهُ اللَّهُ عَلَيْنَا وَعَلَيْكُمْ بِالْخَيْرِ وَالْبَرَكَةِ وَالْعِزِّ وَالتَّمْكِينِ، وَجَعَلَنَا وَإِيَّاكُمْ مِنْ عِبَادِهِ الْفَائِزِينَ",
      count: 1
    }
  ];

  /* ---------------------------------------------------------------------
   *  التسابيح (أذكار يسيرة عظيمة)
   * ------------------------------------------------------------------- */
  const TASBIH = [
    {
      id: "t_subhanwabihamdihi_azim",
      text: "سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، سُبْحَانَ اللَّهِ الْعَظِيمِ",
      count: 1,
      reference: "متفق عليه",
      virtue: "كلمتان خفيفتان على اللسان، ثقيلتان في الميزان، حبيبتان إلى الرحمن."
    },
    {
      id: "t_subhanwabihamdihi_100",
      text: "سُبْحَانَ اللَّهِ وَبِحَمْدِهِ",
      count: 100,
      reference: "متفق عليه",
      virtue: "من قالها في يوم مئة مرة حُطّت خطاياه وإن كانت مثل زبد البحر."
    },
    {
      id: "t_baqiyat",
      text: "سُبْحَانَ اللَّهِ، وَالْحَمْدُ لِلَّهِ، وَلَا إِلَهَ إِلَّا اللَّهُ، وَاللَّهُ أَكْبَرُ",
      count: 1,
      reference: "رواه مسلم",
      virtue: "أحبُّ الكلام إلى الله أربع، لا يضرُّك بأيّهنّ بدأت."
    },
    {
      id: "t_adada_khalqihi",
      text: "سُبْحَانَ اللَّهِ عَدَدَ خَلْقِهِ، سُبْحَانَ اللَّهِ رِضَا نَفْسِهِ، سُبْحَانَ اللَّهِ زِنَةَ عَرْشِهِ، سُبْحَانَ اللَّهِ مِدَادَ كَلِمَاتِهِ",
      count: 3,
      reference: "رواه مسلم",
      virtue: "تعدل ما قيل من تسبيحٍ طويل (قالها النبي ﷺ لجويرية)."
    },
    {
      id: "t_tahlil_yuhyi",
      text: "لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، يُحْيِي وَيُمِيتُ، وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ",
      count: 10,
      reference: "رواه الترمذي"
    },
    {
      id: "t_hawqala",
      text: "لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ",
      count: 1,
      reference: "متفق عليه",
      virtue: "كنزٌ من كنوز الجنة."
    },
    {
      id: "t_dubur_salat",
      title: "التسبيح دبر الصلوات",
      text: "سُبْحَانَ اللَّهِ (٣٣)، الْحَمْدُ لِلَّهِ (٣٣)، اللَّهُ أَكْبَرُ (٣٣)، وتمام المئة: لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ",
      count: 1,
      reference: "رواه مسلم",
      virtue: "من قالها دبر كل صلاة غُفرت خطاياه وإن كانت مثل زبد البحر."
    },
    {
      id: "t_salat_nabi",
      text: "اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَى نَبِيِّنَا مُحَمَّدٍ",
      count: 10,
      reference: "رواه مسلم",
      virtue: "من صلّى عليّ صلاةً صلّى الله عليه بها عشراً."
    }
  ];

  /* ---------------------------------------------------------------------
   *  أدعية الأنبياء من القرآن الكريم
   * ------------------------------------------------------------------- */
  const PROPHETS = [
    {
      id: "p_adam",
      title: "آدم وحواء عليهما السلام",
      text: "رَبَّنَا ظَلَمْنَا أَنْفُسَنَا وَإِنْ لَمْ تَغْفِرْ لَنَا وَتَرْحَمْنَا لَنَكُونَنَّ مِنَ الْخَاسِرِينَ",
      count: 1,
      reference: "الأعراف: 23"
    },
    {
      id: "p_nuh1",
      title: "نوح عليه السلام",
      text: "رَبِّ إِنِّي أَعُوذُ بِكَ أَنْ أَسْأَلَكَ مَا لَيْسَ لِي بِهِ عِلْمٌ، وَإِلَّا تَغْفِرْ لِي وَتَرْحَمْنِي أَكُنْ مِنَ الْخَاسِرِينَ",
      count: 1,
      reference: "هود: 47"
    },
    {
      id: "p_nuh2",
      title: "نوح عليه السلام",
      text: "رَبِّ اغْفِرْ لِي وَلِوَالِدَيَّ وَلِمَنْ دَخَلَ بَيْتِيَ مُؤْمِناً وَلِلْمُؤْمِنِينَ وَالْمُؤْمِنَاتِ",
      count: 1,
      reference: "نوح: 28"
    },
    {
      id: "p_ibrahim1",
      title: "إبراهيم عليه السلام",
      text: "رَبَّنَا تَقَبَّلْ مِنَّا إِنَّكَ أَنْتَ السَّمِيعُ الْعَلِيمُ",
      count: 1,
      reference: "البقرة: 127"
    },
    {
      id: "p_ibrahim2",
      title: "إبراهيم عليه السلام",
      text: "رَبِّ اجْعَلْنِي مُقِيمَ الصَّلَاةِ وَمِنْ ذُرِّيَّتِي، رَبَّنَا وَتَقَبَّلْ دُعَاءِ، رَبَّنَا اغْفِرْ لِي وَلِوَالِدَيَّ وَلِلْمُؤْمِنِينَ يَوْمَ يَقُومُ الْحِسَابُ",
      count: 1,
      reference: "إبراهيم: 40-41"
    },
    {
      id: "p_yusuf",
      title: "يوسف عليه السلام",
      text: "فَاطِرَ السَّمَاوَاتِ وَالْأَرْضِ أَنْتَ وَلِيِّي فِي الدُّنْيَا وَالْآخِرَةِ، تَوَفَّنِي مُسْلِماً وَأَلْحِقْنِي بِالصَّالِحِينَ",
      count: 1,
      reference: "يوسف: 101"
    },
    {
      id: "p_shuayb",
      title: "شعيب عليه السلام",
      text: "رَبَّنَا افْتَحْ بَيْنَنَا وَبَيْنَ قَوْمِنَا بِالْحَقِّ وَأَنْتَ خَيْرُ الْفَاتِحِينَ",
      count: 1,
      reference: "الأعراف: 89"
    },
    {
      id: "p_musa1",
      title: "موسى عليه السلام",
      text: "رَبِّ اشْرَحْ لِي صَدْرِي، وَيَسِّرْ لِي أَمْرِي، وَاحْلُلْ عُقْدَةً مِنْ لِسَانِي، يَفْقَهُوا قَوْلِي",
      count: 1,
      reference: "طه: 25-28"
    },
    {
      id: "p_musa2",
      title: "موسى عليه السلام",
      text: "رَبِّ إِنِّي لِمَا أَنْزَلْتَ إِلَيَّ مِنْ خَيْرٍ فَقِيرٌ",
      count: 1,
      reference: "القصص: 24"
    },
    {
      id: "p_ayyub",
      title: "أيوب عليه السلام",
      text: "أَنِّي مَسَّنِيَ الضُّرُّ وَأَنْتَ أَرْحَمُ الرَّاحِمِينَ",
      count: 1,
      reference: "الأنبياء: 83"
    },
    {
      id: "p_yunus",
      title: "يونس (ذو النون) عليه السلام",
      text: "لَا إِلَهَ إِلَّا أَنْتَ سُبْحَانَكَ إِنِّي كُنْتُ مِنَ الظَّالِمِينَ",
      count: 1,
      reference: "الأنبياء: 87",
      virtue: "ما دعا بها مسلمٌ في شيءٍ قط إلا استجاب الله له."
    },
    {
      id: "p_zakariya1",
      title: "زكريا عليه السلام",
      text: "رَبِّ هَبْ لِي مِنْ لَدُنْكَ ذُرِّيَّةً طَيِّبَةً إِنَّكَ سَمِيعُ الدُّعَاءِ",
      count: 1,
      reference: "آل عمران: 38"
    },
    {
      id: "p_zakariya2",
      title: "زكريا عليه السلام",
      text: "رَبِّ لَا تَذَرْنِي فَرْداً وَأَنْتَ خَيْرُ الْوَارِثِينَ",
      count: 1,
      reference: "الأنبياء: 89"
    },
    {
      id: "p_sulayman",
      title: "سليمان عليه السلام",
      text: "رَبِّ أَوْزِعْنِي أَنْ أَشْكُرَ نِعْمَتَكَ الَّتِي أَنْعَمْتَ عَلَيَّ وَعَلَى وَالِدَيَّ، وَأَنْ أَعْمَلَ صَالِحاً تَرْضَاهُ، وَأَدْخِلْنِي بِرَحْمَتِكَ فِي عِبَادِكَ الصَّالِحِينَ",
      count: 1,
      reference: "النمل: 19"
    },
    {
      id: "p_isa",
      title: "عيسى عليه السلام",
      text: "اللَّهُمَّ رَبَّنَا أَنْزِلْ عَلَيْنَا مَائِدَةً مِنَ السَّمَاءِ تَكُونُ لَنَا عِيداً لِأَوَّلِنَا وَآخِرِنَا وَآيَةً مِنْكَ، وَارْزُقْنَا وَأَنْتَ خَيْرُ الرَّازِقِينَ",
      count: 1,
      reference: "المائدة: 114"
    },
    {
      id: "p_muhammad1",
      title: "نبينا محمد ﷺ",
      text: "رَبِّ زِدْنِي عِلْماً",
      count: 1,
      reference: "طه: 114"
    },
    {
      id: "p_muhammad2",
      title: "نبينا محمد ﷺ",
      text: "رَبِّ أَدْخِلْنِي مُدْخَلَ صِدْقٍ وَأَخْرِجْنِي مُخْرَجَ صِدْقٍ، وَاجْعَلْ لِي مِنْ لَدُنْكَ سُلْطَاناً نَصِيراً",
      count: 1,
      reference: "الإسراء: 80"
    },
    {
      id: "p_muhammad3",
      title: "نبينا محمد ﷺ",
      text: "رَبِّ اغْفِرْ وَارْحَمْ وَأَنْتَ خَيْرُ الرَّاحِمِينَ",
      count: 1,
      reference: "المؤمنون: 118"
    },
    {
      id: "p_kahf",
      title: "أصحاب الكهف",
      text: "رَبَّنَا آتِنَا مِنْ لَدُنْكَ رَحْمَةً وَهَيِّئْ لَنَا مِنْ أَمْرِنَا رَشَداً",
      count: 1,
      reference: "الكهف: 10"
    },
    {
      id: "p_thabit_qulub",
      title: "من جوامع دعاء المؤمنين",
      text: "رَبَّنَا لَا تُزِغْ قُلُوبَنَا بَعْدَ إِذْ هَدَيْتَنَا وَهَبْ لَنَا مِنْ لَدُنْكَ رَحْمَةً إِنَّكَ أَنْتَ الْوَهَّابُ",
      count: 1,
      reference: "آل عمران: 8"
    },
    {
      id: "p_nasr",
      title: "من جوامع دعاء المؤمنين",
      text: "رَبَّنَا اغْفِرْ لَنَا ذُنُوبَنَا وَإِسْرَافَنَا فِي أَمْرِنَا وَثَبِّتْ أَقْدَامَنَا وَانْصُرْنَا عَلَى الْقَوْمِ الْكَافِرِينَ",
      count: 1,
      reference: "آل عمران: 147"
    }
  ];

  /* ---------------------------------------------------------------------
   *  أسماء الله الحسنى (الاسم وشرحه)
   * ------------------------------------------------------------------- */
  const NAMES = [
    {
      id: "n_1",
      title: "الله",
      text: "الله",
      count: 1,
      virtue: "اسمُ الذات الجامع، المألوه المعبود بحق، تتبعه جميع الأسماء."
    },
    {
      id: "n_2",
      title: "الرَّحْمَن",
      text: "الرَّحْمَن",
      count: 1,
      virtue: "ذو الرحمة الواسعة التي وسعت كل شيء."
    },
    {
      id: "n_3",
      title: "الرَّحِيم",
      text: "الرَّحِيم",
      count: 1,
      virtue: "الموصِل رحمتَه لمن يشاء من خلقه، خاصةً المؤمنين."
    },
    {
      id: "n_4",
      title: "الْمَلِك",
      text: "الْمَلِك",
      count: 1,
      virtue: "المالك المتصرّف في الملك كله، له الأمر والنهي."
    },
    {
      id: "n_5",
      title: "الْقُدُّوس",
      text: "الْقُدُّوس",
      count: 1,
      virtue: "المنزَّه عن كل نقصٍ وعيب، الكامل في صفاته."
    },
    {
      id: "n_6",
      title: "السَّلَام",
      text: "السَّلَام",
      count: 1,
      virtue: "السالم من كل عيب، ومنه السلامة لخلقه."
    },
    {
      id: "n_7",
      title: "الْمُؤْمِن",
      text: "الْمُؤْمِن",
      count: 1,
      virtue: "المصدِّق رسلَه، المؤمِّن عبادَه من ظلمه."
    },
    {
      id: "n_8",
      title: "الْمُهَيْمِن",
      text: "الْمُهَيْمِن",
      count: 1,
      virtue: "الرقيب الحافظ الشاهد على خلقه."
    },
    {
      id: "n_9",
      title: "الْعَزِيز",
      text: "الْعَزِيز",
      count: 1,
      virtue: "الغالب الذي لا يُغلَب، ذو العزة التامة."
    },
    {
      id: "n_10",
      title: "الْجَبَّار",
      text: "الْجَبَّار",
      count: 1,
      virtue: "العالي على خلقه، القاهر، جابرُ الكسير."
    },
    {
      id: "n_11",
      title: "الْمُتَكَبِّر",
      text: "الْمُتَكَبِّر",
      count: 1,
      virtue: "المتعالي عن صفات الخلق ونقائصهم."
    },
    {
      id: "n_12",
      title: "الْخَالِق",
      text: "الْخَالِق",
      count: 1,
      virtue: "الموجِد للأشياء من العدم على غير مثال."
    },
    {
      id: "n_13",
      title: "الْبَارِئ",
      text: "الْبَارِئ",
      count: 1,
      virtue: "المنشئ المبدع للخلق بريئاً من التفاوت."
    },
    {
      id: "n_14",
      title: "الْمُصَوِّر",
      text: "الْمُصَوِّر",
      count: 1,
      virtue: "مُصوِّر خلقه في أحسن صورةٍ شاءها."
    },
    {
      id: "n_15",
      title: "الْغَفَّار",
      text: "الْغَفَّار",
      count: 1,
      virtue: "كثير المغفرة، يستر الذنوب ويعفو عنها."
    },
    {
      id: "n_16",
      title: "الْقَهَّار",
      text: "الْقَهَّار",
      count: 1,
      virtue: "القاهر لكل شيء، الذي دانت له الخلائق."
    },
    {
      id: "n_17",
      title: "الْوَهَّاب",
      text: "الْوَهَّاب",
      count: 1,
      virtue: "كثير العطاء بلا عوض ولا غرض."
    },
    {
      id: "n_18",
      title: "الرَّزَّاق",
      text: "الرَّزَّاق",
      count: 1,
      virtue: "المتكفّل بأرزاق خلقه أجمعين."
    },
    {
      id: "n_19",
      title: "الْفَتَّاح",
      text: "الْفَتَّاح",
      count: 1,
      virtue: "الحاكم بين عباده، الفاتح أبواب الرحمة والرزق."
    },
    {
      id: "n_20",
      title: "الْعَلِيم",
      text: "الْعَلِيم",
      count: 1,
      virtue: "المحيط علمُه بكل شيء، ظاهره وباطنه."
    },
    {
      id: "n_21",
      title: "الْقَابِض",
      text: "الْقَابِض",
      count: 1,
      virtue: "الذي يقبض الرزق والأرواح بحكمته."
    },
    {
      id: "n_22",
      title: "الْبَاسِط",
      text: "الْبَاسِط",
      count: 1,
      virtue: "الذي يبسط الرزق ويوسّعه لمن يشاء."
    },
    {
      id: "n_23",
      title: "الْخَافِض",
      text: "الْخَافِض",
      count: 1,
      virtue: "الذي يخفض أهل الكفر والمعصية."
    },
    {
      id: "n_24",
      title: "الرَّافِع",
      text: "الرَّافِع",
      count: 1,
      virtue: "الذي يرفع أولياءه بالطاعة والإيمان."
    },
    {
      id: "n_25",
      title: "الْمُعِز",
      text: "الْمُعِز",
      count: 1,
      virtue: "الذي يُعزّ من يشاء من خلقه."
    },
    {
      id: "n_26",
      title: "الْمُذِل",
      text: "الْمُذِل",
      count: 1,
      virtue: "الذي يُذلّ من يشاء بعدله وحكمته."
    },
    {
      id: "n_27",
      title: "السَّمِيع",
      text: "السَّمِيع",
      count: 1,
      virtue: "السامع لكل صوتٍ سرّاً وجهراً."
    },
    {
      id: "n_28",
      title: "الْبَصِير",
      text: "الْبَصِير",
      count: 1,
      virtue: "المبصِر لكل شيءٍ وإن دقّ وخفِي."
    },
    {
      id: "n_29",
      title: "الْحَكَم",
      text: "الْحَكَم",
      count: 1,
      virtue: "الحاكم العدل الذي لا رادّ لحكمه."
    },
    {
      id: "n_30",
      title: "الْعَدْل",
      text: "الْعَدْل",
      count: 1,
      virtue: "الذي عدلُه في أقواله وأفعاله وأحكامه."
    },
    {
      id: "n_31",
      title: "اللَّطِيف",
      text: "اللَّطِيف",
      count: 1,
      virtue: "البرّ بعباده، الرفيق العالم بدقائق الأمور."
    },
    {
      id: "n_32",
      title: "الْخَبِير",
      text: "الْخَبِير",
      count: 1,
      virtue: "العالم ببواطن الأمور وخفاياها."
    },
    {
      id: "n_33",
      title: "الْحَلِيم",
      text: "الْحَلِيم",
      count: 1,
      virtue: "الذي لا يعاجل العصاة بالعقوبة."
    },
    {
      id: "n_34",
      title: "الْعَظِيم",
      text: "الْعَظِيم",
      count: 1,
      virtue: "ذو العظمة في ذاته وصفاته."
    },
    {
      id: "n_35",
      title: "الْغَفُور",
      text: "الْغَفُور",
      count: 1,
      virtue: "الساتر للذنوب، العافي عن عباده."
    },
    {
      id: "n_36",
      title: "الشَّكُور",
      text: "الشَّكُور",
      count: 1,
      virtue: "الذي يجزي على القليل بالكثير."
    },
    {
      id: "n_37",
      title: "الْعَلِي",
      text: "الْعَلِي",
      count: 1,
      virtue: "العالي بذاته وقدره وقهره فوق خلقه."
    },
    {
      id: "n_38",
      title: "الْكَبِير",
      text: "الْكَبِير",
      count: 1,
      virtue: "الكبير في ذاته وصفاته، أكبر من كل شيء."
    },
    {
      id: "n_39",
      title: "الْحَفِيظ",
      text: "الْحَفِيظ",
      count: 1,
      virtue: "الحافظ لخلقه وأعمالهم، لا يفوته شيء."
    },
    {
      id: "n_40",
      title: "الْمُقِيت",
      text: "الْمُقِيت",
      count: 1,
      virtue: "المتكفّل بالأقوات، المقتدر على كل شيء."
    },
    {
      id: "n_41",
      title: "الْحَسِيب",
      text: "الْحَسِيب",
      count: 1,
      virtue: "الكافي عباده، المحاسب لهم على أعمالهم."
    },
    {
      id: "n_42",
      title: "الْجَلِيل",
      text: "الْجَلِيل",
      count: 1,
      virtue: "الموصوف بصفات الجلال والعظمة."
    },
    {
      id: "n_43",
      title: "الْكَرِيم",
      text: "الْكَرِيم",
      count: 1,
      virtue: "كثير الخير والعطاء، الجواد الذي لا ينفد ما عنده."
    },
    {
      id: "n_44",
      title: "الرَّقِيب",
      text: "الرَّقِيب",
      count: 1,
      virtue: "المراقب لخلقه، المطّلع على أحوالهم."
    },
    {
      id: "n_45",
      title: "الْمُجِيب",
      text: "الْمُجِيب",
      count: 1,
      virtue: "الذي يجيب دعاء الداعين إذا دعوه."
    },
    {
      id: "n_46",
      title: "الْوَاسِع",
      text: "الْوَاسِع",
      count: 1,
      virtue: "الواسع في علمه ورحمته وفضله."
    },
    {
      id: "n_47",
      title: "الْحَكِيم",
      text: "الْحَكِيم",
      count: 1,
      virtue: "ذو الحكمة في خلقه وأمره، يضع الأشياء مواضعها."
    },
    {
      id: "n_48",
      title: "الْوَدُود",
      text: "الْوَدُود",
      count: 1,
      virtue: "المحبّ لأوليائه، المحبوب في قلوبهم."
    },
    {
      id: "n_49",
      title: "الْمَجِيد",
      text: "الْمَجِيد",
      count: 1,
      virtue: "ذو المجد والشرف والكمال التام."
    },
    {
      id: "n_50",
      title: "الْبَاعِث",
      text: "الْبَاعِث",
      count: 1,
      virtue: "باعث الرسل، وباعث الخلق بعد الموت."
    },
    {
      id: "n_51",
      title: "الشَّهِيد",
      text: "الشَّهِيد",
      count: 1,
      virtue: "الحاضر المطّلع الشاهد على كل شيء."
    },
    {
      id: "n_52",
      title: "الْحَق",
      text: "الْحَق",
      count: 1,
      virtue: "الثابت الذي لا يتغيّر، وعبادته هي الحق."
    },
    {
      id: "n_53",
      title: "الْوَكِيل",
      text: "الْوَكِيل",
      count: 1,
      virtue: "المتكفّل بأمور خلقه، المعتمَد عليه."
    },
    {
      id: "n_54",
      title: "الْقَوِي",
      text: "الْقَوِي",
      count: 1,
      virtue: "كامل القوة الذي لا يلحقه عجز."
    },
    {
      id: "n_55",
      title: "الْمَتِين",
      text: "الْمَتِين",
      count: 1,
      virtue: "شديد القوة الذي لا يُنال بمشقة."
    },
    {
      id: "n_56",
      title: "الْوَلِي",
      text: "الْوَلِي",
      count: 1,
      virtue: "الناصر المتولّي لأمور عباده المؤمنين."
    },
    {
      id: "n_57",
      title: "الْحَمِيد",
      text: "الْحَمِيد",
      count: 1,
      virtue: "المحمود على كل حال، المستحق للحمد."
    },
    {
      id: "n_58",
      title: "الْمُحْصِي",
      text: "الْمُحْصِي",
      count: 1,
      virtue: "الذي أحصى كل شيءٍ عدداً وعلماً."
    },
    {
      id: "n_59",
      title: "الْمُبْدِئ",
      text: "الْمُبْدِئ",
      count: 1,
      virtue: "البادئ بخلق الأشياء ابتداءً."
    },
    {
      id: "n_60",
      title: "الْمُعِيد",
      text: "الْمُعِيد",
      count: 1,
      virtue: "المعيد للخلق بعد فنائهم."
    },
    {
      id: "n_61",
      title: "الْمُحْيِي",
      text: "الْمُحْيِي",
      count: 1,
      virtue: "واهب الحياة، يحيي الموتى والأرض."
    },
    {
      id: "n_62",
      title: "الْمُمِيت",
      text: "الْمُمِيت",
      count: 1,
      virtue: "الذي يميت الأحياء بحكمته."
    },
    {
      id: "n_63",
      title: "الْحَي",
      text: "الْحَي",
      count: 1,
      virtue: "الحيُّ الذي لا يموت، كامل الحياة."
    },
    {
      id: "n_64",
      title: "الْقَيُّوم",
      text: "الْقَيُّوم",
      count: 1,
      virtue: "القائم بنفسه، المقيم لغيره، المدبّر لشؤون خلقه."
    },
    {
      id: "n_65",
      title: "الْوَاجِد",
      text: "الْوَاجِد",
      count: 1,
      virtue: "الغني الذي لا يعوزه شيء، الواجد لكل ما يريد."
    },
    {
      id: "n_66",
      title: "الْمَاجِد",
      text: "الْمَاجِد",
      count: 1,
      virtue: "ذو المجد والكرم والشرف العظيم."
    },
    {
      id: "n_67",
      title: "الْوَاحِد",
      text: "الْوَاحِد",
      count: 1,
      virtue: "المنفرد بالألوهية، لا شريك له."
    },
    {
      id: "n_68",
      title: "الْأَحَد",
      text: "الْأَحَد",
      count: 1,
      virtue: "الفرد الذي لا نظير له ولا مثيل."
    },
    {
      id: "n_69",
      title: "الصَّمَد",
      text: "الصَّمَد",
      count: 1,
      virtue: "السيّد المقصود في الحوائج، الكامل في صفاته."
    },
    {
      id: "n_70",
      title: "الْقَادِر",
      text: "الْقَادِر",
      count: 1,
      virtue: "القادر على كل شيء، لا يعجزه شيء."
    },
    {
      id: "n_71",
      title: "الْمُقْتَدِر",
      text: "الْمُقْتَدِر",
      count: 1,
      virtue: "كامل القدرة، الذي قهر كل شيء."
    },
    {
      id: "n_72",
      title: "الْمُقَدِّم",
      text: "الْمُقَدِّم",
      count: 1,
      virtue: "المقدِّم لما يشاء من خلقه."
    },
    {
      id: "n_73",
      title: "الْمُؤَخِّر",
      text: "الْمُؤَخِّر",
      count: 1,
      virtue: "المؤخِّر لما يشاء بحكمته."
    },
    {
      id: "n_74",
      title: "الْأَوَّل",
      text: "الْأَوَّل",
      count: 1,
      virtue: "الذي ليس قبله شيء."
    },
    {
      id: "n_75",
      title: "الْآخِر",
      text: "الْآخِر",
      count: 1,
      virtue: "الذي ليس بعده شيء."
    },
    {
      id: "n_76",
      title: "الظَّاهِر",
      text: "الظَّاهِر",
      count: 1,
      virtue: "الذي ليس فوقه شيء، الظاهر بآياته."
    },
    {
      id: "n_77",
      title: "الْبَاطِن",
      text: "الْبَاطِن",
      count: 1,
      virtue: "الذي ليس دونه شيء، العالم بالخفايا."
    },
    {
      id: "n_78",
      title: "الْوَالِي",
      text: "الْوَالِي",
      count: 1,
      virtue: "المالك للأشياء، المتصرّف فيها المدبّر لها."
    },
    {
      id: "n_79",
      title: "الْمُتَعَالِي",
      text: "الْمُتَعَالِي",
      count: 1,
      virtue: "المنزّه عن صفات النقص، العالي على خلقه."
    },
    {
      id: "n_80",
      title: "الْبَر",
      text: "الْبَر",
      count: 1,
      virtue: "المحسن إلى عباده، الواسع البر واللطف."
    },
    {
      id: "n_81",
      title: "التَّوَّاب",
      text: "التَّوَّاب",
      count: 1,
      virtue: "الذي يقبل توبة عباده ويتجاوز عنهم."
    },
    {
      id: "n_82",
      title: "الْمُنْتَقِم",
      text: "الْمُنْتَقِم",
      count: 1,
      virtue: "الذي يقصم الظالمين المعاندين بعد الإمهال."
    },
    {
      id: "n_83",
      title: "الْعَفُو",
      text: "الْعَفُو",
      count: 1,
      virtue: "الذي يمحو الذنوب ويتجاوز عن السيئات."
    },
    {
      id: "n_84",
      title: "الرَّؤُوف",
      text: "الرَّؤُوف",
      count: 1,
      virtue: "شديد الرحمة والرأفة بعباده."
    },
    {
      id: "n_85",
      title: "مَالِكُ الْمُلْك",
      text: "مَالِكُ الْمُلْك",
      count: 1,
      virtue: "المتصرّف في ملكه كيف يشاء، يؤتيه من يشاء."
    },
    {
      id: "n_86",
      title: "ذُو الْجَلَالِ وَالْإِكْرَام",
      text: "ذُو الْجَلَالِ وَالْإِكْرَام",
      count: 1,
      virtue: "ذو العظمة والكبرياء، المكرِم لأوليائه."
    },
    {
      id: "n_87",
      title: "الْمُقْسِط",
      text: "الْمُقْسِط",
      count: 1,
      virtue: "العادل في حكمه، المنصِف للمظلوم."
    },
    {
      id: "n_88",
      title: "الْجَامِع",
      text: "الْجَامِع",
      count: 1,
      virtue: "جامع الخلائق ليوم القيامة، الجامع للكمالات."
    },
    {
      id: "n_89",
      title: "الْغَنِي",
      text: "الْغَنِي",
      count: 1,
      virtue: "المستغني عن كل شيء، المفتقَر إليه كل شيء."
    },
    {
      id: "n_90",
      title: "الْمُغْنِي",
      text: "الْمُغْنِي",
      count: 1,
      virtue: "الذي يغني من يشاء من عباده بفضله."
    },
    {
      id: "n_91",
      title: "الْمَانِع",
      text: "الْمَانِع",
      count: 1,
      virtue: "الذي يمنع العطاء عمّن يشاء بحكمته."
    },
    {
      id: "n_92",
      title: "الضَّار",
      text: "الضَّار",
      count: 1,
      virtue: "الذي يقدّر الضرّ على من يشاء بعدله."
    },
    {
      id: "n_93",
      title: "النَّافِع",
      text: "النَّافِع",
      count: 1,
      virtue: "الذي يقدّر النفع لمن يشاء بفضله."
    },
    {
      id: "n_94",
      title: "النُّور",
      text: "النُّور",
      count: 1,
      virtue: "نور السماوات والأرض، الهادي إلى الحق."
    },
    {
      id: "n_95",
      title: "الْهَادِي",
      text: "الْهَادِي",
      count: 1,
      virtue: "الذي يهدي عباده إلى الحق والصراط المستقيم."
    },
    {
      id: "n_96",
      title: "الْبَدِيع",
      text: "الْبَدِيع",
      count: 1,
      virtue: "الذي أبدع خلق الأشياء على غير مثالٍ سابق."
    },
    {
      id: "n_97",
      title: "الْبَاقِي",
      text: "الْبَاقِي",
      count: 1,
      virtue: "الدائم الذي لا يفنى ولا يزول."
    },
    {
      id: "n_98",
      title: "الْوَارِث",
      text: "الْوَارِث",
      count: 1,
      virtue: "الباقي بعد فناء خلقه، الذي يرث الأرض ومن عليها."
    },
    {
      id: "n_99",
      title: "الرَّشِيد",
      text: "الرَّشِيد",
      count: 1,
      virtue: "الذي أرشد خلقه ودبّر أمورهم بحكمته."
    },
    {
      id: "n_100",
      title: "الصَّبُور",
      text: "الصَّبُور",
      count: 1,
      virtue: "الذي لا يعاجل العصاة بالعقوبة، يحلم ويمهل."
    }
  ];

  /* ---------------------------------------------------------------------
   *  تجميع
   * ------------------------------------------------------------------- */
  const DATA = {
    morning: MORNING,
    evening: EVENING,
    tasbih: TASBIH,
    general: GENERAL,
    duas: DUAS,
    prophets: PROPHETS,
    names: NAMES,
    fasting: FASTING
  };

  /* ---------------------------------------------------------------------
   *  التاريخ الهجري (حساب تقريبي تبويبي — مناسب للتذكيرات)
   *  يُرجع { y, m, d } بالتقويم الهجري
   * ------------------------------------------------------------------- */

  const PERSONAL_KEY = "azkar_personal_entries";
  const PERSONAL_CATEGORIES = Object.freeze(["general", "duas", "tasbih"]);
  const personalRecords = new Map();

  function personalRecord(input) {
    const value = (key, limit) => typeof input?.[key] === "string" ? input[key].trim().slice(0, limit) : "";
    const text = value("text", 2400);
    const count = input?.count;
    if (!text || !/^p_[a-f0-9]{32}$/u.test(input?.id || "") || !PERSONAL_CATEGORIES.includes(input.category) ||
        !Number.isInteger(count) || count < 1 || count > 999) return null;
    const source = value("source", 200);
    return { id:input.id, text, title:value("title", 90), meaning:value("meaning", 500), count,
      source, reference:source ? "إضافة شخصية · " + source : "إضافة شخصية", category:input.category,
      floating:input.floating === true, sourceKind:"personal" };
  }

  function personalMap(records) {
    const map = new Map();
    if (Array.isArray(records)) for (const value of records) {
      const item = personalRecord(value);
      if (item) map.set(item.id, item);
    }
    return map;
  }

  function setPersonalRecords(records) {
    personalRecords.clear();
    for (const [id, item] of personalMap(records)) personalRecords.set(id, item);
  }
  function personalEntries() { return [...personalRecords.values()]; }

  function changePersonal(records, action, value) {
    const entries = personalMap(records);
    if (action === "delete") {
      if (!entries.delete(value?.id)) return null;
    } else if (action === "create" || action === "update") {
      const entry = personalRecord(value);
      if (!entry || (action === "create") === entries.has(entry.id)) return null;
      entries.set(entry.id, entry);
    } else return null;
    return [...entries.values()];
  }
  const byId = new Map();
  function collect(categoryIds, includeSupplemental = false) {
    return categoryIds.flatMap(category =>
      (DATA[category] || []).filter(item => includeSupplemental || !item.nameSupplemental)
        .map(item => ({ category, ...item }))
    );
  }
  function findById(id) {
    if (!byId.size) {
      for (const item of collect(Object.keys(DATA), true)) byId.set(item.id, item);
    }
    return byId.get(id) || personalRecords.get(id) || null;
  }
  global.AZKAR = { CATEGORIES, DATA, collect, findById, PERSONAL_KEY, PERSONAL_CATEGORIES, setPersonalRecords,
    personalEntries, changePersonal };
})(globalThis);
;
/* Locally bundled content. Keep IDs stable so saved items survive updates. */
(function (A) {
  "use strict";

  const hadith = (number, label) => ({
    reference: label + " " + number,
    sourceKind: "hadith"
  });
  const verse = (ayah, label) => ({
    reference: label + " · " + ayah,
    sourceKind: "quran"
  });
  const bukhari = number => hadith(number, "صحيح البخاري");
  const muslim = number => hadith(number, "صحيح مسلم");

  function extract(id) {
    const items = A.DATA.general;
    return items.splice(items.findIndex(item => item.id === id), 1)[0];
  }

  Object.assign(A.CATEGORIES, {
    sleep: { id: "sleep", ar: "النوم والاستيقاظ", en: "Sleep & waking", intentional: true },
    mosque: { id: "mosque", ar: "المسجد والأذان", en: "Mosque & adhan", intentional: true },
    prayerDhikr: { id: "prayerDhikr", ar: "أذكار الصلاة", en: "Prayer remembrance", intentional: true }
  });

  A.DATA.sleep = [
    { ...extract("g_sleep"), ...bukhari("6324") },
    { ...extract("g_wake"), ...bukhari("6324") },
    {
      id: "sleep_rest", title: "وضع الجنب", count: 1,
      text: "بِاسْمِكَ رَبِّي وَضَعْتُ جَنْبِي، وَبِكَ أَرْفَعُهُ، إِنْ أَمْسَكْتَ نَفْسِي فَارْحَمْهَا، وَإِنْ أَرْسَلْتَهَا فَاحْفَظْهَا بِمَا تَحْفَظُ بِهِ عِبَادَكَ الصَّالِحِينَ.",
      ...bukhari("6320")
    },
    {
      id: "sleep_surrender", title: "التفويض قبل النوم", count: 1,
      text: "اللَّهُمَّ أَسْلَمْتُ نَفْسِي إِلَيْكَ، وَفَوَّضْتُ أَمْرِي إِلَيْكَ، وَأَلْجَأْتُ ظَهْرِي إِلَيْكَ، رَغْبَةً وَرَهْبَةً إِلَيْكَ، لَا مَلْجَأَ وَلَا مَنْجَا مِنْكَ إِلَّا إِلَيْكَ، اللَّهُمَّ آمَنْتُ بِكِتَابِكَ الَّذِي أَنْزَلْتَ، وَبِنَبِيِّكَ الَّذِي أَرْسَلْتَ.",
      ...bukhari("247")
    },
    {
      id: "sleep_gratitude", title: "الحمد قبل النوم", count: 1,
      text: "الْحَمْدُ لِلَّهِ الَّذِي أَطْعَمَنَا وَسَقَانَا وَكَفَانَا وَآوَانَا، فَكَمْ مِمَّنْ لَا كَافِيَ لَهُ وَلَا مُؤْوِيَ.",
      ...muslim("2715")
    },
    {
      id: "sleep_protection", title: "الاستعاذة قبل النوم", count: 1,
      text: "اللَّهُمَّ قِنِي عَذَابَكَ يَوْمَ تَبْعَثُ عِبَادَكَ.",
      ...hadith("3877", "سنن ابن ماجه")
    },
    {
      id: "sleep_wellbeing", title: "سؤال العافية قبل النوم", count: 1,
      text: "اللَّهُمَّ خَلَقْتَ نَفْسِي وَأَنْتَ تَوَفَّاهَا، لَكَ مَمَاتُهَا وَمَحْيَاهَا، إِنْ أَحْيَيْتَهَا فَاحْفَظْهَا، وَإِنْ أَمَتَّهَا فَاغْفِرْ لَهَا، اللَّهُمَّ إِنِّي أَسْأَلُكَ الْعَافِيَةَ.",
      ...muslim("2712")
    },
    {
      id: "sleep_forgiveness", title: "طلب المغفرة قبل النوم", count: 1,
      text: "بِسْمِ اللَّهِ وَضَعْتُ جَنْبِي، اللَّهُمَّ اغْفِرْ لِي ذَنْبِي، وَأَخْسِئْ شَيْطَانِي، وَفُكَّ رِهَانِي، وَاجْعَلْنِي فِي النَّدِيِّ الْأَعْلَى.",
      ...hadith("5054", "سنن أبي داود")
    }
  ];

  A.DATA.occasions = [
    {
      id: "occasion_visit_sick", title: "ما يقال للمريض عند زيارته", count: 1,
      text: "لَا بَأْسَ، طَهُورٌ إِنْ شَاءَ اللَّهُ.",
      ...bukhari("5656")
    },
    {
      id: "occasion_healing", title: "الدعاء للمريض بالشفاء", count: 1,
      text: "أَذْهِبِ الْبَأْسَ رَبَّ النَّاسِ، اشْفِهِ أَنْتَ الشَّافِي، لَا شِفَاءَ إِلَّا شِفَاؤُكَ، شِفَاءً لَا يُغَادِرُ سَقَمًا.",
      ...muslim("2191c")
    },
    {
      id: "occasion_after_meal", title: "الحمد بعد الطعام", count: 1,
      text: "الْحَمْدُ لِلَّهِ كَثِيرًا طَيِّبًا مُبَارَكًا فِيهِ، غَيْرَ مَكْفِيٍّ، وَلَا مُوَدَّعٍ وَلَا مُسْتَغْنًى عَنْهُ، رَبَّنَا.",
      ...bukhari("5458")
    },
    {
      id: "occasion_sneeze_reply", title: "الردّ على التشميت بعد العطاس", count: 1,
      text: "يَهْدِيكُمُ اللَّهُ وَيُصْلِحُ بَالَكُمْ.",
      ...bukhari("6224")
    }
  ];

  A.DATA.mosque = [
    {
      id: "mosque_entry", title: "دخول المسجد", count: 1,
      text: "اللَّهُمَّ افْتَحْ لِي أَبْوَابَ رَحْمَتِكَ.",
      ...muslim("713a")
    },
    {
      id: "mosque_exit", title: "الخروج من المسجد", count: 1,
      text: "اللَّهُمَّ إِنِّي أَسْأَلُكَ مِنْ فَضْلِكَ.",
      ...muslim("713a")
    },
    {
      id: "mosque_after_adhan", title: "الدعاء بعد الأذان", count: 1,
      text: "اللَّهُمَّ رَبَّ هَذِهِ الدَّعْوَةِ التَّامَّةِ، وَالصَّلَاةِ الْقَائِمَةِ، آتِ مُحَمَّدًا الْوَسِيلَةَ وَالْفَضِيلَةَ، وَابْعَثْهُ مَقَامًا مَحْمُودًا الَّذِي وَعَدْتَهُ.",
      ...bukhari("614")
    },
    {
      id: "mosque_adhan_testimony", title: "عند سماع المؤذّن", count: 1,
      text: "أَشْهَدُ أَنْ لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، وَأَنَّ مُحَمَّدًا عَبْدُهُ وَرَسُولُهُ، رَضِيتُ بِاللَّهِ رَبًّا، وَبِمُحَمَّدٍ رَسُولًا، وَبِالْإِسْلَامِ دِينًا.",
      ...muslim("386")
    }
  ];

  A.DATA.prayerDhikr = [
    { id: "prayer_forgiveness", title: "الاستغفار بعد الصلاة", text: "أَسْتَغْفِرُ اللَّهَ.", count: 3, ...muslim("591") },
    {
      id: "prayer_peace", title: "الدعاء بعد التسليم", count: 1,
      text: "اللَّهُمَّ أَنْتَ السَّلَامُ، وَمِنْكَ السَّلَامُ، تَبَارَكْتَ يَا ذَا الْجَلَالِ وَالْإِكْرَامِ.",
      ...muslim("591")
    },
    { id: "prayer_glorify", title: "التسبيح بعد الصلاة", text: "سُبْحَانَ اللَّهِ.", count: 33, ...muslim("597a") },
    { id: "prayer_praise", title: "التحميد بعد الصلاة", text: "الْحَمْدُ لِلَّهِ.", count: 33, ...muslim("597a") },
    { id: "prayer_magnify", title: "التكبير بعد الصلاة", text: "اللَّهُ أَكْبَرُ.", count: 33, ...muslim("597a") },
    {
      id: "prayer_tawhid", title: "تمام المئة", count: 1,
      text: "لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ.",
      ...muslim("597a")
    },
    {
      id: "prayer_help", title: "العون على العبادة", count: 1,
      text: "اللَّهُمَّ أَعِنِّي عَلَى ذِكْرِكَ، وَشُكْرِكَ، وَحُسْنِ عِبَادَتِكَ.",
      ...hadith("1522", "سنن أبي داود")
    }
  ];

  A.DATA.duas.push(
    { id: "q_darajat", title: "الدعاء للمؤمنين", text: "رَبَّنَا اغْفِرْ لَنَا وَلِإِخْوَانِنَا الَّذِينَ سَبَقُونَا بِالْإِيمَانِ وَلَا تَجْعَلْ فِي قُلُوبِنَا غِلًّا لِلَّذِينَ آمَنُوا رَبَّنَا إِنَّكَ رَءُوفٌ رَحِيمٌ.", count: 1, ...verse("10", "الحشر") },
    { id: "q_witnesses", title: "الدعاء مع الإيمان", text: "رَبَّنَا آمَنَّا بِمَا أَنْزَلْتَ وَاتَّبَعْنَا الرَّسُولَ فَاكْتُبْنَا مَعَ الشَّاهِدِينَ.", count: 1, ...verse("53", "آل عمران") },
    { id: "q_patience", title: "الصبر عند الشدّة", text: "رَبَّنَا أَفْرِغْ عَلَيْنَا صَبْرًا وَتَوَفَّنَا مُسْلِمِينَ.", count: 1, ...verse("126", "الأعراف") },
    { id: "q_waswasa", title: "الاستعاذة من الشياطين", text: "رَبِّ أَعُوذُ بِكَ مِنْ هَمَزَاتِ الشَّيَاطِينِ وَأَعُوذُ بِكَ رَبِّ أَنْ يَحْضُرُونِ.", count: 1, ...verse("97-98", "المؤمنون") },
    { id: "q_tawakkul", title: "الدعاء عند التوكل", text: "رَبَّنَا عَلَيْكَ تَوَكَّلْنَا وَإِلَيْكَ أَنَبْنَا وَإِلَيْكَ الْمَصِيرُ.", count: 1, ...verse("4", "الممتحنة") },
    { id: "q_tammim", title: "إتمام النور والمغفرة", text: "رَبَّنَا أَتْمِمْ لَنَا نُورَنَا وَاغْفِرْ لَنَا إِنَّكَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ.", count: 1, ...verse("8", "التحريم") }
  );
})(globalThis.AZKAR);
;
(function (A) {
  "use strict";

  // Tanzil Quran Text (Simple), © 2007–2021 Tanzil Project, CC BY 3.0.
  // Exact words from the cited ayahs; ۝ separates excerpts for display.
  // https://tanzil.net/docs/text_license · assets/licenses/Tanzil-Text.txt
  const quran = {
    m_kursi: {"text": "اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ ۚ لَا تَأْخُذُهُ سِنَةٌ وَلَا نَوْمٌ ۚ لَّهُ مَا فِي السَّمَاوَاتِ وَمَا فِي الْأَرْضِ ۗ مَن ذَا الَّذِي يَشْفَعُ عِندَهُ إِلَّا بِإِذْنِهِ ۚ يَعْلَمُ مَا بَيْنَ أَيْدِيهِمْ وَمَا خَلْفَهُمْ ۖ وَلَا يُحِيطُونَ بِشَيْءٍ مِّنْ عِلْمِهِ إِلَّا بِمَا شَاءَ ۚ وَسِعَ كُرْسِيُّهُ السَّمَاوَاتِ وَالْأَرْضَ ۖ وَلَا يَئُودُهُ حِفْظُهُمَا ۚ وَهُوَ الْعَلِيُّ الْعَظِيمُ", "reference": "البقرة: 255", "sourceKind": "quran"},
    m_ikhlas: {"text": "قُلْ هُوَ اللَّهُ أَحَدٌ ۝ اللَّهُ الصَّمَدُ ۝ لَمْ يَلِدْ وَلَمْ يُولَدْ ۝ وَلَمْ يَكُن لَّهُ كُفُوًا أَحَدٌ", "reference": "الإخلاص: 1–4", "sourceKind": "quran", "verseNumbers": [1, 2, 3, 4]},
    m_falaq: {"text": "قُلْ أَعُوذُ بِرَبِّ الْفَلَقِ ۝ مِن شَرِّ مَا خَلَقَ ۝ وَمِن شَرِّ غَاسِقٍ إِذَا وَقَبَ ۝ وَمِن شَرِّ النَّفَّاثَاتِ فِي الْعُقَدِ ۝ وَمِن شَرِّ حَاسِدٍ إِذَا حَسَدَ", "reference": "الفلق: 1–5", "sourceKind": "quran", "verseNumbers": [1, 2, 3, 4, 5]},
    m_nas: {"text": "قُلْ أَعُوذُ بِرَبِّ النَّاسِ ۝ مَلِكِ النَّاسِ ۝ إِلَٰهِ النَّاسِ ۝ مِن شَرِّ الْوَسْوَاسِ الْخَنَّاسِ ۝ الَّذِي يُوَسْوِسُ فِي صُدُورِ النَّاسِ ۝ مِنَ الْجِنَّةِ وَالنَّاسِ", "reference": "الناس: 1–6", "sourceKind": "quran", "verseNumbers": [1, 2, 3, 4, 5, 6]},
    m_hasbi: {"text": "حَسْبِيَ اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ ۖ عَلَيْهِ تَوَكَّلْتُ ۖ وَهُوَ رَبُّ الْعَرْشِ الْعَظِيمِ", "reference": "التوبة: 129", "sourceKind": "quran", "count": 1},
    e_kursi: {"text": "اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ ۚ لَا تَأْخُذُهُ سِنَةٌ وَلَا نَوْمٌ ۚ لَّهُ مَا فِي السَّمَاوَاتِ وَمَا فِي الْأَرْضِ ۗ مَن ذَا الَّذِي يَشْفَعُ عِندَهُ إِلَّا بِإِذْنِهِ ۚ يَعْلَمُ مَا بَيْنَ أَيْدِيهِمْ وَمَا خَلْفَهُمْ ۖ وَلَا يُحِيطُونَ بِشَيْءٍ مِّنْ عِلْمِهِ إِلَّا بِمَا شَاءَ ۚ وَسِعَ كُرْسِيُّهُ السَّمَاوَاتِ وَالْأَرْضَ ۖ وَلَا يَئُودُهُ حِفْظُهُمَا ۚ وَهُوَ الْعَلِيُّ الْعَظِيمُ", "reference": "البقرة: 255", "sourceKind": "quran"},
    e_ikhlas: {"text": "قُلْ هُوَ اللَّهُ أَحَدٌ ۝ اللَّهُ الصَّمَدُ ۝ لَمْ يَلِدْ وَلَمْ يُولَدْ ۝ وَلَمْ يَكُن لَّهُ كُفُوًا أَحَدٌ", "reference": "الإخلاص: 1–4", "sourceKind": "quran", "verseNumbers": [1, 2, 3, 4]},
    e_falaq: {"text": "قُلْ أَعُوذُ بِرَبِّ الْفَلَقِ ۝ مِن شَرِّ مَا خَلَقَ ۝ وَمِن شَرِّ غَاسِقٍ إِذَا وَقَبَ ۝ وَمِن شَرِّ النَّفَّاثَاتِ فِي الْعُقَدِ ۝ وَمِن شَرِّ حَاسِدٍ إِذَا حَسَدَ", "reference": "الفلق: 1–5", "sourceKind": "quran", "verseNumbers": [1, 2, 3, 4, 5]},
    e_nas: {"text": "قُلْ أَعُوذُ بِرَبِّ النَّاسِ ۝ مَلِكِ النَّاسِ ۝ إِلَٰهِ النَّاسِ ۝ مِن شَرِّ الْوَسْوَاسِ الْخَنَّاسِ ۝ الَّذِي يُوَسْوِسُ فِي صُدُورِ النَّاسِ ۝ مِنَ الْجِنَّةِ وَالنَّاسِ", "reference": "الناس: 1–6", "sourceKind": "quran", "verseNumbers": [1, 2, 3, 4, 5, 6]},
    e_hasbi: {"text": "حَسْبِيَ اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ ۖ عَلَيْهِ تَوَكَّلْتُ ۖ وَهُوَ رَبُّ الْعَرْشِ الْعَظِيمِ", "reference": "التوبة: 129", "sourceKind": "quran", "count": 1},
    g_hasana: {"text": "رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ", "reference": "البقرة: 201", "sourceKind": "quran"},
    g_yunus: {"text": "لَّا إِلَٰهَ إِلَّا أَنتَ سُبْحَانَكَ إِنِّي كُنتُ مِنَ الظَّالِمِينَ", "reference": "الأنبياء: 87", "sourceKind": "quran"},
    g_hasbunallah: {"text": "حَسْبُنَا اللَّهُ وَنِعْمَ الْوَكِيلُ", "reference": "آل عمران: 173", "sourceKind": "quran"},
    g_sharh: {"text": "رَبِّ اشْرَحْ لِي صَدْرِي ۝ وَيَسِّرْ لِي أَمْرِي ۝ وَاحْلُلْ عُقْدَةً مِّن لِّسَانِي ۝ يَفْقَهُوا قَوْلِي", "reference": "طه: 25-28", "sourceKind": "quran", "verseNumbers": [25, 26, 27, 28]},
    g_ilm: {"text": "رَّبِّ زِدْنِي عِلْمًا", "reference": "طه: 114", "sourceKind": "quran"},
    g_shukr: {"text": "رَبِّ أَوْزِعْنِي أَنْ أَشْكُرَ نِعْمَتَكَ الَّتِي أَنْعَمْتَ عَلَيَّ وَعَلَىٰ وَالِدَيَّ وَأَنْ أَعْمَلَ صَالِحًا تَرْضَاهُ", "reference": "النمل: 19", "sourceKind": "quran"},
    g_nisyan: {"text": "رَبَّنَا لَا تُؤَاخِذْنَا إِن نَّسِينَا أَوْ أَخْطَأْنَا ۚ رَبَّنَا وَلَا تَحْمِلْ عَلَيْنَا إِصْرًا كَمَا حَمَلْتَهُ عَلَى الَّذِينَ مِن قَبْلِنَا", "reference": "البقرة: 286", "sourceKind": "quran"},
    g_sabr: {"text": "رَبَّنَا أَفْرِغْ عَلَيْنَا صَبْرًا وَثَبِّتْ أَقْدَامَنَا وَانصُرْنَا عَلَى الْقَوْمِ الْكَافِرِينَ", "reference": "البقرة: 250", "sourceKind": "quran"},
    g_qurrah: {"text": "رَبَّنَا هَبْ لَنَا مِنْ أَزْوَاجِنَا وَذُرِّيَّاتِنَا قُرَّةَ أَعْيُنٍ وَاجْعَلْنَا لِلْمُتَّقِينَ إِمَامًا", "reference": "الفرقان: 74", "sourceKind": "quran"},
    g_safar: {"text": "سُبْحَانَ الَّذِي سَخَّرَ لَنَا هَٰذَا وَمَا كُنَّا لَهُ مُقْرِنِينَ ۝ وَإِنَّا إِلَىٰ رَبِّنَا لَمُنقَلِبُونَ", "reference": "الزخرف: 13-14", "sourceKind": "quran", "verseNumbers": [13, 14]},
    g_qabool: {"text": "رَبَّنَا تَقَبَّلْ مِنَّا ۖ إِنَّكَ أَنتَ السَّمِيعُ الْعَلِيمُ", "reference": "البقرة: 127", "sourceKind": "quran"},
    d_qareeb: {"text": "وَإِذَا سَأَلَكَ عِبَادِي عَنِّي فَإِنِّي قَرِيبٌ ۖ أُجِيبُ دَعْوَةَ الدَّاعِ إِذَا دَعَانِ ۖ فَلْيَسْتَجِيبُوا لِي وَلْيُؤْمِنُوا بِي لَعَلَّهُمْ يَرْشُدُونَ", "reference": "البقرة: 186", "sourceKind": "quran"},
    q_darajat: {"text": "رَبَّنَا اغْفِرْ لَنَا وَلِإِخْوَانِنَا الَّذِينَ سَبَقُونَا بِالْإِيمَانِ وَلَا تَجْعَلْ فِي قُلُوبِنَا غِلًّا لِّلَّذِينَ آمَنُوا رَبَّنَا إِنَّكَ رَءُوفٌ رَّحِيمٌ", "reference": "الحشر · 10", "sourceKind": "quran"},
    q_witnesses: {"text": "رَبَّنَا آمَنَّا بِمَا أَنزَلْتَ وَاتَّبَعْنَا الرَّسُولَ فَاكْتُبْنَا مَعَ الشَّاهِدِينَ", "reference": "آل عمران · 53", "sourceKind": "quran"},
    q_patience: {"text": "رَبَّنَا أَفْرِغْ عَلَيْنَا صَبْرًا وَتَوَفَّنَا مُسْلِمِينَ", "reference": "الأعراف · 126", "sourceKind": "quran"},
    q_waswasa: {"text": "رَّبِّ أَعُوذُ بِكَ مِنْ هَمَزَاتِ الشَّيَاطِينِ ۝ وَأَعُوذُ بِكَ رَبِّ أَن يَحْضُرُونِ", "reference": "المؤمنون · 97-98", "sourceKind": "quran", "verseNumbers": [97, 98]},
    q_tawakkul: {"text": "رَّبَّنَا عَلَيْكَ تَوَكَّلْنَا وَإِلَيْكَ أَنَبْنَا وَإِلَيْكَ الْمَصِيرُ", "reference": "الممتحنة · 4", "sourceKind": "quran"},
    q_tammim: {"text": "رَبَّنَا أَتْمِمْ لَنَا نُورَنَا وَاغْفِرْ لَنَا ۖ إِنَّكَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ", "reference": "التحريم · 8", "sourceKind": "quran"},
    p_adam: {"text": "رَبَّنَا ظَلَمْنَا أَنفُسَنَا وَإِن لَّمْ تَغْفِرْ لَنَا وَتَرْحَمْنَا لَنَكُونَنَّ مِنَ الْخَاسِرِينَ", "reference": "الأعراف: 23", "sourceKind": "quran"},
    p_nuh1: {"text": "رَبِّ إِنِّي أَعُوذُ بِكَ أَنْ أَسْأَلَكَ مَا لَيْسَ لِي بِهِ عِلْمٌ ۖ وَإِلَّا تَغْفِرْ لِي وَتَرْحَمْنِي أَكُن مِّنَ الْخَاسِرِينَ", "reference": "هود: 47", "sourceKind": "quran"},
    p_nuh2: {"text": "رَّبِّ اغْفِرْ لِي وَلِوَالِدَيَّ وَلِمَن دَخَلَ بَيْتِيَ مُؤْمِنًا وَلِلْمُؤْمِنِينَ وَالْمُؤْمِنَاتِ", "reference": "نوح: 28", "sourceKind": "quran"},
    p_ibrahim1: {"text": "رَبَّنَا تَقَبَّلْ مِنَّا ۖ إِنَّكَ أَنتَ السَّمِيعُ الْعَلِيمُ", "reference": "البقرة: 127", "sourceKind": "quran"},
    p_ibrahim2: {"text": "رَبِّ اجْعَلْنِي مُقِيمَ الصَّلَاةِ وَمِن ذُرِّيَّتِي ۚ رَبَّنَا وَتَقَبَّلْ دُعَاءِ ۝ رَبَّنَا اغْفِرْ لِي وَلِوَالِدَيَّ وَلِلْمُؤْمِنِينَ يَوْمَ يَقُومُ الْحِسَابُ", "reference": "إبراهيم: 40-41", "sourceKind": "quran", "verseNumbers": [40, 41]},
    p_yusuf: {"text": "فَاطِرَ السَّمَاوَاتِ وَالْأَرْضِ أَنتَ وَلِيِّي فِي الدُّنْيَا وَالْآخِرَةِ ۖ تَوَفَّنِي مُسْلِمًا وَأَلْحِقْنِي بِالصَّالِحِينَ", "reference": "يوسف: 101", "sourceKind": "quran"},
    p_shuayb: {"text": "رَبَّنَا افْتَحْ بَيْنَنَا وَبَيْنَ قَوْمِنَا بِالْحَقِّ وَأَنتَ خَيْرُ الْفَاتِحِينَ", "reference": "الأعراف: 89", "sourceKind": "quran"},
    p_musa1: {"text": "رَبِّ اشْرَحْ لِي صَدْرِي ۝ وَيَسِّرْ لِي أَمْرِي ۝ وَاحْلُلْ عُقْدَةً مِّن لِّسَانِي ۝ يَفْقَهُوا قَوْلِي", "reference": "طه: 25-28", "sourceKind": "quran", "verseNumbers": [25, 26, 27, 28]},
    p_musa2: {"text": "رَبِّ إِنِّي لِمَا أَنزَلْتَ إِلَيَّ مِنْ خَيْرٍ فَقِيرٌ", "reference": "القصص: 24", "sourceKind": "quran"},
    p_ayyub: {"text": "أَنِّي مَسَّنِيَ الضُّرُّ وَأَنتَ أَرْحَمُ الرَّاحِمِينَ", "reference": "الأنبياء: 83", "sourceKind": "quran"},
    p_yunus: {"text": "لَّا إِلَٰهَ إِلَّا أَنتَ سُبْحَانَكَ إِنِّي كُنتُ مِنَ الظَّالِمِينَ", "reference": "الأنبياء: 87", "sourceKind": "quran"},
    p_zakariya1: {"text": "رَبِّ هَبْ لِي مِن لَّدُنكَ ذُرِّيَّةً طَيِّبَةً ۖ إِنَّكَ سَمِيعُ الدُّعَاءِ", "reference": "آل عمران: 38", "sourceKind": "quran"},
    p_zakariya2: {"text": "رَبِّ لَا تَذَرْنِي فَرْدًا وَأَنتَ خَيْرُ الْوَارِثِينَ", "reference": "الأنبياء: 89", "sourceKind": "quran"},
    p_sulayman: {"text": "رَبِّ أَوْزِعْنِي أَنْ أَشْكُرَ نِعْمَتَكَ الَّتِي أَنْعَمْتَ عَلَيَّ وَعَلَىٰ وَالِدَيَّ وَأَنْ أَعْمَلَ صَالِحًا تَرْضَاهُ وَأَدْخِلْنِي بِرَحْمَتِكَ فِي عِبَادِكَ الصَّالِحِينَ", "reference": "النمل: 19", "sourceKind": "quran"},
    p_isa: {"text": "اللَّهُمَّ رَبَّنَا أَنزِلْ عَلَيْنَا مَائِدَةً مِّنَ السَّمَاءِ تَكُونُ لَنَا عِيدًا لِّأَوَّلِنَا وَآخِرِنَا وَآيَةً مِّنكَ ۖ وَارْزُقْنَا وَأَنتَ خَيْرُ الرَّازِقِينَ", "reference": "المائدة: 114", "sourceKind": "quran"},
    p_muhammad1: {"text": "رَّبِّ زِدْنِي عِلْمًا", "reference": "طه: 114", "sourceKind": "quran"},
    p_muhammad2: {"text": "رَّبِّ أَدْخِلْنِي مُدْخَلَ صِدْقٍ وَأَخْرِجْنِي مُخْرَجَ صِدْقٍ وَاجْعَل لِّي مِن لَّدُنكَ سُلْطَانًا نَّصِيرًا", "reference": "الإسراء: 80", "sourceKind": "quran"},
    p_muhammad3: {"text": "رَّبِّ اغْفِرْ وَارْحَمْ وَأَنتَ خَيْرُ الرَّاحِمِينَ", "reference": "المؤمنون: 118", "sourceKind": "quran"},
    p_kahf: {"text": "رَبَّنَا آتِنَا مِن لَّدُنكَ رَحْمَةً وَهَيِّئْ لَنَا مِنْ أَمْرِنَا رَشَدًا", "reference": "الكهف: 10", "sourceKind": "quran"},
    p_thabit_qulub: {"text": "رَبَّنَا لَا تُزِغْ قُلُوبَنَا بَعْدَ إِذْ هَدَيْتَنَا وَهَبْ لَنَا مِن لَّدُنكَ رَحْمَةً ۚ إِنَّكَ أَنتَ الْوَهَّابُ", "reference": "آل عمران: 8", "sourceKind": "quran"},
    p_nasr: {"text": "رَبَّنَا اغْفِرْ لَنَا ذُنُوبَنَا وَإِسْرَافَنَا فِي أَمْرِنَا وَثَبِّتْ أَقْدَامَنَا وَانصُرْنَا عَلَى الْقَوْمِ الْكَافِرِينَ", "reference": "آل عمران: 147", "sourceKind": "quran"},
    q_rahimin: {"title": "المغفرة والرحمة", "count": 1, "text": "رَبَّنَا آمَنَّا فَاغْفِرْ لَنَا وَارْحَمْنَا وَأَنتَ خَيْرُ الرَّاحِمِينَ", "reference": "المؤمنون: 109", "sourceKind": "quran"},
    q_salihin: {"title": "اللحاق بالصالحين", "count": 1, "text": "رَبِّ هَبْ لِي حُكْمًا وَأَلْحِقْنِي بِالصَّالِحِينَ", "reference": "الشعراء: 83", "sourceKind": "quran"},
    q_ghafirin: {"title": "العفو والرحمة", "count": 1, "text": "أَنتَ وَلِيُّنَا فَاغْفِرْ لَنَا وَارْحَمْنَا ۖ وَأَنتَ خَيْرُ الْغَافِرِينَ", "reference": "الأعراف: 155", "sourceKind": "quran"},
  };

  const collections = {
    muslim: "صحيح مسلم", bukhari: "صحيح البخاري", tirmidhi: "جامع الترمذي",
    abudawud: "سنن أبي داود", ibnmajah: "سنن ابن ماجه", nasai: "سنن النسائي",
  };
  const hadiths = new Map();
  function hadithCitation(reference) {
    const book = Object.keys(collections).find(key => reference?.startsWith(collections[key] + " "));
    const number = book && /^\d+[a-z]?\b/.exec(reference.slice(collections[book].length + 1))?.[0];
    return number ? { book, number } : undefined;
  }

  function citeSource(ids, source) {
    for (const id of ids.split(" ")) hadiths.set(id, { sourceKind: "hadith", ...source });
  }

  function cite(ids, book, number, edits = {}) {
    citeSource(ids, {
      reference: collections[book] + " " + number,
      hadithCitation: { book, number },
      ...edits,
    });
  }

  function citeDisputed(ids, book, number, virtue, text) {
    cite(ids, book, number, { sourceKind: "unreviewed", count: 1, virtue, ...(text ? { text } : {}) });
  }

  cite("g_hawqala t_hawqala", "muslim", "2704a", { virtue: "كنزٌ من كنوز الجنّة." });
  cite("g_tasbih t_subhanwabihamdihi_azim", "bukhari", "6406", {
    text: "سُبْحَانَ اللَّهِ الْعَظِيمِ، سُبْحَانَ اللَّهِ وَبِحَمْدِهِ",
    virtue: "كلمتان خفيفتان على اللسان، ثقيلتان في الميزان، حبيبتان إلى الرحمن.",
  });
  cite("g_baqiyat t_baqiyat", "muslim", "2137a", { virtue: "أحبّ الكلام إلى الله أربعٌ، بأيّهنّ بدأت." });
  cite("t_subhanwabihamdihi_100", "bukhari", "6405", { virtue: "من قالها في يوم مئة مرة حُطّت خطاياه وإن كانت مثل زبد البحر." });
  cite("m_tasbih100 e_tasbih100", "muslim", "2692", { virtue: "من قالها صباحًا ومساءً مئة مرة لم يأتِ أحد بأفضل منه إلا من قال مثلها أو زاد." });
  cite("m_sayyid e_sayyid", "bukhari", "6306", {
    text: "اللَّهُمَّ أَنْتَ رَبِّي، لَا إِلَهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَى عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَيَّ، وَأَبُوءُ لَكَ بِذَنْبِي، فَاغْفِرْ لِي، فَإِنَّهُ لَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ",
    virtue: "من قاله موقنًا به نهارًا أو ليلًا ثم مات في وقته، فهو من أهل الجنّة.",
  });
  cite("m_asbahna", "muslim", "2723b", { reference: "صحيح مسلم 2723b · صيغة الصباح" });
  cite("e_amsayna", "muslim", "2723b");
  const fitrah = "أَصْبَحْنَا عَلَى فِطْرَةِ الْإِسْلَامِ، وَعَلَى كَلِمَةِ الْإِخْلَاصِ، وَعَلَى دِينِ نَبِيِّنَا مُحَمَّدٍ ﷺ، وَعَلَى مِلَّةِ أَبِينَا إِبْرَاهِيمَ حَنِيفًا مُسْلِمًا، وَمَا كَانَ مِنَ الْمُشْرِكِينَ";
  const fitrahReference = "https://dorar.net/h/KRHM2Ekv/osoul";
  citeSource("m_fitrah", {
    text: fitrah, reference: "مسند أحمد 15360", hadithURL: fitrahReference,
    hadithGrade: { ar: "إسناده صحيح على شرط الشيخين عند شعيب الأرناؤوط", en: "Sahih chain according to Shuayb al-Arna’ut" },
  });
  citeSource("e_fitrah", {
    text: fitrah.replace("أَصْبَحْنَا", "أَمْسَيْنَا"), count: 1, sourceKind: "general",
    reference: "دعاء عام",
  });
  const radhitu = "رَضِيتُ بِاللَّهِ رَبًّا، وَبِالْإِسْلَامِ دِينًا، وَبِمُحَمَّدٍ نَبِيًّا";
  citeSource("m_radhitu", {
    text: radhitu, count: 1, reference: "المعجم الكبير للطبراني 838", hadithURL: "https://dorar.net/h/7zOUK5Uc?osoul=1",
    hadithGrade: { ar: "إسناده صحيح عند الألباني", en: "Sahih chain according to Al-Albani" },
  });
  citeDisputed("e_radhitu", "tirmidhi", "3389", "حسّنه الترمذي وضعّفه الألباني.", radhitu);
  const attestationNote = "حسّنه شعيب الأرناؤوط، وضعّفه الألباني.";
  citeDisputed("m_ashhaduka e_ashhaduka", "abudawud", "5078", attestationNote);
  const gratitude = "اللَّهُمَّ مَا أَصْبَحَ بِي مِنْ نِعْمَةٍ، فَمِنْكَ وَحْدَكَ لَا شَرِيكَ لَكَ، فَلَكَ الْحَمْدُ وَلَكَ الشُّكْرُ";
  citeDisputed("m_nimah", "abudawud", "5073", "ضعّف إسناده الألباني.", gratitude);
  citeDisputed("e_nimah", "abudawud", "5073", "صيغة المساء. ضعّف إسناده الألباني.", gratitude.replace("أَصْبَحَ", "أَمْسَى"));
  citeDisputed("t_tahlil_yuhyi", "tirmidhi", "3474", "ورد في دُبُر صلاة الفجر. حسّنه الترمذي وصحّحه، وضعّفه الألباني.");
  cite("m_bika", "abudawud", "5068");
  cite("e_bika", "tirmidhi", "3391", {
    text: "اللَّهُمَّ بِكَ أَمْسَيْنَا وَبِكَ أَصْبَحْنَا، وَبِكَ نَحْيَا وَبِكَ نَمُوتُ، وَإِلَيْكَ النُّشُورُ",
  });
  cite("m_aafini e_aafini", "abudawud", "5090", {
    hadithGrade: { ar: "حسن الإسناد عند الألباني", en: "Hasan in chain, according to Al-Albani" },
    count: 3,
    text: "اللَّهُمَّ عَافِنِي فِي بَدَنِي، اللَّهُمَّ عَافِنِي فِي سَمْعِي، اللَّهُمَّ عَافِنِي فِي بَصَرِي، لَا إِلَهَ إِلَّا أَنْتَ. اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْكُفْرِ وَالْفَقْرِ، اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنْ عَذَابِ الْقَبْرِ، لَا إِلَهَ إِلَّا أَنْتَ",
  });
  cite("m_afw e_afw", "abudawud", "5074", {
    hadithGrade: { ar: "صحيح عند الألباني", en: "Sahih, according to Al-Albani" },
    text: "اللَّهُمَّ إِنِّي أَسْأَلُكَ الْعَافِيَةَ فِي الدُّنْيَا وَالْآخِرَةِ، اللَّهُمَّ إِنِّي أَسْأَلُكَ الْعَفْوَ وَالْعَافِيَةَ فِي دِينِي وَدُنْيَايَ وَأَهْلِي وَمَالِي، اللَّهُمَّ اسْتُرْ عَوْرَاتِي وَآمِنْ رَوْعَاتِي، اللَّهُمَّ احْفَظْنِي مِنْ بَيْنِ يَدَيَّ وَمِنْ خَلْفِي، وَعَنْ يَمِينِي وَعَنْ شِمَالِي وَمِنْ فَوْقِي، وَأَعُوذُ بِعَظَمَتِكَ أَنْ أُغْتَالَ مِنْ تَحْتِي",
  });
  cite("m_alimalghaib e_alimalghaib", "abudawud", "5067", {
    text: "اللَّهُمَّ فَاطِرَ السَّمَاوَاتِ وَالْأَرْضِ، عَالِمَ الْغَيْبِ وَالشَّهَادَةِ، رَبَّ كُلِّ شَيْءٍ وَمَلِيكَهُ، أَشْهَدُ أَنْ لَا إِلَهَ إِلَّا أَنْتَ، أَعُوذُ بِكَ مِنْ شَرِّ نَفْسِي وَشَرِّ الشَّيْطَانِ وَشِرْكِهِ",
  });
  cite("m_bismillah e_bismillah", "tirmidhi", "3388", { virtue: "ورد في الحديث فضل قول هذا الذكر ثلاث مرات صباحًا ومساءً." });
  cite("m_istighfar e_istighfar", "bukhari", "6307", { count: 1, reference: "صحيح البخاري 6307 · صيغة مختصرة" });
  citeSource("m_yahayy e_yahayy", {
    reference: "المستدرك للحاكم 2026", hadithURL: "https://dorar.net/h/QCaAwszt",
    hadithGrade: { ar: "صحيح على شرط الشيخين عند الحاكم", en: "Sahih according to Al-Hakim" },
  });
  cite("m_ilm", "ibnmajah", "925");
  cite("m_tahlil", "muslim", "2693", {
    count: 10,
    virtue: "ورد فضل قول هذا الذكر عشر مرات دون تخصيصه بالصباح في هذه الرواية.",
    text: "لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ",
  });
  cite("m_subhanadad m_thalath", "muslim", "2726a", {
    count: 3,
    text: "سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، عَدَدَ خَلْقِهِ، وَرِضَا نَفْسِهِ، وَزِنَةَ عَرْشِهِ، وَمِدَادَ كَلِمَاتِهِ",
  });
  cite("t_adada_khalqihi", "muslim", "2726b", {
    text: "سُبْحَانَ اللَّهِ عَدَدَ خَلْقِهِ، سُبْحَانَ اللَّهِ رِضَا نَفْسِهِ، سُبْحَانَ اللَّهِ زِنَةَ عَرْشِهِ، سُبْحَانَ اللَّهِ مِدَادَ كَلِمَاتِهِ",
    virtue: "أخبر النبي ﷺ جويريةَ رضي الله عنها أن هذه الكلمات لو وُزنت بما قالت منذ الصباح لوزنتهنّ.",
  });
  cite("e_kalimat", "tirmidhi", "3604", { count: 3, virtue: "من قالها حين يمسي ثلاث مرات لم تضرّه لَدغةٌ تلك الليلة." });
  cite("g_thabit", "tirmidhi", "2140");
  cite("g_huda", "muslim", "2721a");
  cite("g_dunya", "muslim", "2720");
  cite("g_taqwa", "muslim", "2722");
  cite("g_jannah", "abudawud", "792");
  cite("g_hammwahuzn", "bukhari", "6369", {
    text: "اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْهَمِّ وَالْحَزَنِ، وَالْعَجْزِ وَالْكَسَلِ، وَالْجُبْنِ وَالْبُخْلِ، وَضَلَعِ الدَّيْنِ، وَغَلَبَةِ الرِّجَالِ",
  });
  cite("g_karb", "bukhari", "6346", {
    text: "لَا إِلَهَ إِلَّا اللَّهُ الْعَظِيمُ الْحَلِيمُ، لَا إِلَهَ إِلَّا اللَّهُ رَبُّ الْعَرْشِ الْعَظِيمِ، لَا إِلَهَ إِلَّا اللَّهُ رَبُّ السَّمَاوَاتِ، وَرَبُّ الْأَرْضِ، وَرَبُّ الْعَرْشِ الْكَرِيمِ",
  });
  cite("g_aafiyah", "abudawud", "5074", { reference: "سنن أبي داود 5074" });
  citeSource("g_sahl", {
    reference: "صحيح ابن حبان 974 · عمل اليوم والليلة لابن السني 351",
    hadithURL: "https://dorar.net/h/4eOOsue7?osoul=1",
  });
  cite("g_tawbah", "abudawud", "1516");
  cite("g_rahmatak", "abudawud", "5090", {
    reference: "سنن أبي داود 5090",
  });
  cite("g_zawal", "muslim", "2739");
  cite("g_home_out", "abudawud", "5095", { text: "بِسْمِ اللَّهِ تَوَكَّلْتُ عَلَى اللَّهِ، لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ", virtue: "يُقال له: هُديت وكُفيت ووُقيت." });
  citeDisputed("g_home_in", "abudawud", "5096", "ضعّف إسناده الألباني.",
    "اللَّهُمَّ إِنِّي أَسْأَلُكَ خَيْرَ الْمَوْلَجِ وَخَيْرَ الْمَخْرَجِ، بِسْمِ اللَّهِ وَلَجْنَا، وَبِسْمِ اللَّهِ خَرَجْنَا، وَعَلَى اللَّهِ رَبِّنَا تَوَكَّلْنَا");
  cite("g_thikr", "abudawud", "1522");
  cite("g_wudu", "muslim", "234a", {
    text: "أَشْهَدُ أَنْ لَا إِلَهَ إِلَّا اللَّهُ، وَأَنَّ مُحَمَّدًا عَبْدُ اللَّهِ وَرَسُولُهُ.",
    virtue: "من أسبغ الوضوء ثم قالها فُتحت له أبواب الجنّة الثمانية، يدخل من أيّها شاء.",
  });
  cite("g_salam prayer_peace", "muslim", "591", {
    text: "اللَّهُمَّ أَنْتَ السَّلَامُ، وَمِنْكَ السَّلَامُ، تَبَارَكْتَ ذَا الْجَلَالِ وَالْإِكْرَامِ.",
  });
  cite("t_dubur_salat", "muslim", "597a", { virtue: "من أتى بهذا الذكر دُبر كل صلاة غُفرت خطاياه وإن كانت مثل زبد البحر." });
  cite("d_noor", "bukhari", "1120", {
    text: "اللَّهُمَّ لَكَ الْحَمْدُ أَنْتَ قَيِّمُ السَّمَاوَاتِ وَالْأَرْضِ وَمَنْ فِيهِنَّ، وَلَكَ الْحَمْدُ لَكَ مُلْكُ السَّمَاوَاتِ وَالْأَرْضِ وَمَنْ فِيهِنَّ، وَلَكَ الْحَمْدُ أَنْتَ نُورُ السَّمَاوَاتِ وَالْأَرْضِ، وَلَكَ الْحَمْدُ أَنْتَ الْحَقُّ، وَوَعْدُكَ الْحَقُّ، وَلِقَاؤُكَ حَقٌّ، وَقَوْلُكَ حَقٌّ، وَالْجَنَّةُ حَقٌّ، وَالنَّارُ حَقٌّ، وَالنَّبِيُّونَ حَقٌّ، وَمُحَمَّدٌ ﷺ حَقٌّ، وَالسَّاعَةُ حَقٌّ. اللَّهُمَّ لَكَ أَسْلَمْتُ، وَبِكَ آمَنْتُ، وَعَلَيْكَ تَوَكَّلْتُ، وَإِلَيْكَ أَنَبْتُ، وَبِكَ خَاصَمْتُ، وَإِلَيْكَ حَاكَمْتُ، فَاغْفِرْ لِي مَا قَدَّمْتُ وَمَا أَخَّرْتُ، وَمَا أَسْرَرْتُ وَمَا أَعْلَنْتُ، أَنْتَ الْمُقَدِّمُ وَأَنْتَ الْمُؤَخِّرُ، لَا إِلَهَ إِلَّا أَنْتَ",
  });
  cite("d_salat_ibrahimiyyah", "bukhari", "3370", {
    text: "اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ، وَعَلَى آلِ مُحَمَّدٍ، كَمَا صَلَّيْتَ عَلَى إِبْرَاهِيمَ وَعَلَى آلِ إِبْرَاهِيمَ، إِنَّكَ حَمِيدٌ مَجِيدٌ. اللَّهُمَّ بَارِكْ عَلَى مُحَمَّدٍ، وَعَلَى آلِ مُحَمَّدٍ، كَمَا بَارَكْتَ عَلَى إِبْرَاهِيمَ وَعَلَى آلِ إِبْرَاهِيمَ، إِنَّكَ حَمِيدٌ مَجِيدٌ",
  });
  cite("d_maghfirah", "muslim", "2719a", {
    text: "اللَّهُمَّ اغْفِرْ لِي خَطِيئَتِي وَجَهْلِي وَإِسْرَافِي فِي أَمْرِي، وَمَا أَنْتَ أَعْلَمُ بِهِ مِنِّي. اللَّهُمَّ اغْفِرْ لِي جِدِّي وَهَزْلِي وَخَطَئِي وَعَمْدِي، وَكُلُّ ذَلِكَ عِنْدِي. اللَّهُمَّ اغْفِرْ لِي مَا قَدَّمْتُ وَمَا أَخَّرْتُ، وَمَا أَسْرَرْتُ وَمَا أَعْلَنْتُ، وَمَا أَنْتَ أَعْلَمُ بِهِ مِنِّي. أَنْتَ الْمُقَدِّمُ وَأَنْتَ الْمُؤَخِّرُ، وَأَنْتَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ",
  });
  cite("d_ladhdhah", "nasai", "1305", {
    reference: "سنن النسائي 1305 · مقتطف",
    hadithGrade: { ar: "حسن في طبعة دار السلام", en: "Hasan in the Darussalam edition" },
    text: "اللَّهُمَّ أَسْأَلُكَ لَذَّةَ النَّظَرِ إِلَى وَجْهِكَ، وَالشَّوْقَ إِلَى لِقَائِكَ فِي غَيْرِ ضَرَّاءَ مُضِرَّةٍ وَلَا فِتْنَةٍ مُضِلَّةٍ. اللَّهُمَّ زَيِّنَّا بِزِينَةِ الْإِيمَانِ، وَاجْعَلْنَا هُدَاةً مُهْتَدِينَ",
  });
  cite("d_adhab_qabr", "muslim", "588a", {
    title: "الاستعاذة في الصلاة",
    text: "اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنْ عَذَابِ جَهَنَّمَ، وَمِنْ عَذَابِ الْقَبْرِ، وَمِنْ فِتْنَةِ الْمَحْيَا وَالْمَمَاتِ، وَمِنْ شَرِّ فِتْنَةِ الْمَسِيحِ الدَّجَّالِ",
  });
  cite("f_mondaythursday", "tirmidhi", "747", {
    text: "تُعْرَضُ الْأَعْمَالُ يَوْمَ الِاثْنَيْنِ وَالْخَمِيسِ، فَأُحِبُّ أَنْ يُعْرَضَ عَمَلِي وَأَنَا صَائِمٌ.",
  });
  cite("f_white", "tirmidhi", "761", {
    text: "يَا أَبَا ذَرٍّ، إِذَا صُمْتَ مِنَ الشَّهْرِ ثَلَاثَةَ أَيَّامٍ، فَصُمْ ثَلَاثَ عَشْرَةَ، وَأَرْبَعَ عَشْرَةَ، وَخَمْسَ عَشْرَةَ.",
  });
  cite("f_iftar", "abudawud", "2357");
  cite("f_virtue", "bukhari", "2840", { text: "مَنْ صَامَ يَوْمًا فِي سَبِيلِ اللَّهِ بَعَّدَ اللَّهُ وَجْهَهُ عَنِ النَّارِ سَبْعِينَ خَرِيفًا." });
  cite("f_suhoor", "bukhari", "1923");
  cite("sleep_rest", "bukhari", "6320", {
    text: "بِاسْمِكَ رَبِّ وَضَعْتُ جَنْبِي، وَبِكَ أَرْفَعُهُ، إِنْ أَمْسَكْتَ نَفْسِي فَارْحَمْهَا، وَإِنْ أَرْسَلْتَهَا فَاحْفَظْهَا بِمَا تَحْفَظُ بِهِ عِبَادَكَ الصَّالِحِينَ.",
  });
  cite("sleep_protection", "abudawud", "5045");
  cite("sleep_surrender", "bukhari", "247", {
    text: "اللَّهُمَّ أَسْلَمْتُ وَجْهِي إِلَيْكَ، وَفَوَّضْتُ أَمْرِي إِلَيْكَ، وَأَلْجَأْتُ ظَهْرِي إِلَيْكَ، رَغْبَةً وَرَهْبَةً إِلَيْكَ، لَا مَلْجَأَ وَلَا مَنْجَا مِنْكَ إِلَّا إِلَيْكَ، اللَّهُمَّ آمَنْتُ بِكِتَابِكَ الَّذِي أَنْزَلْتَ، وَبِنَبِيِّكَ الَّذِي أَرْسَلْتَ",
  });
  cite("f_shawwal", "muslim", "1164a");
  cite("f_junnah", "bukhari", "1904", { text: "وَالصِّيَامُ جُنَّةٌ، وَإِذَا كَانَ يَوْمُ صَوْمِ أَحَدِكُمْ فَلَا يَرْفُثْ وَلَا يَصْخَبْ." });
  cite("f_rayyan", "bukhari", "1896");
  cite("f_arafah f_ashura", "muslim", "1162b", { reference: "صحيح مسلم 1162b · خلاصة الحديث" });
  cite("d_arafah_best", "tirmidhi", "3585", { virtue: "خيرُ الدعاءِ دعاءُ يومِ عرفة." });
  cite("season_qadr", "ibnmajah", "3850");

  A.CATEGORIES.occasions = { ar: "أذكار الأحوال", en: "Dhikr for different occasions" };
  A.CATEGORIES.seasonal = { ar: "المواسم والمناسبات", en: "Seasonal Duas" };
  A.DATA.seasonal = [
    { id: "season_qadr", title: "دعاء ليلة القدر", text: "اللَّهُمَّ إِنَّكَ عَفُوٌّ تُحِبُّ الْعَفْوَ فَاعْفُ عَنِّي.", count: 1 },
  ];
  A.DATA.duas.push({ id: "q_rahimin" }, { id: "q_salihin" }, { id: "q_ghafirin" });

  const occasionGroups = {
    occasions: ["g_home_in", "g_home_out", "g_wudu", "g_barakah", "g_safar"],
    prayerDhikr: ["g_thikr", "g_salam", "t_dubur_salat", "d_noor", "d_salat_ibrahimiyyah", "d_adhab_qabr"],
    seasonal: ["d_arafah_best", "d_arafah_shams", "d_ashr_dhulhijjah", "d_yawm_atheem", "d_labbayk", "d_taqabbal", "f_arafah", "f_ashura", "f_shawwal"],
  };
  for (const [destination, ids] of Object.entries(occasionGroups)) {
    for (const id of ids) {
      const origin = Object.values(A.DATA).find(items => items.some(item => item.id === id));
      const [item] = origin.splice(origin.findIndex(entry => entry.id === id), 1);
      A.DATA[destination].push(item);
    }
  }

  // Give a reading reference for the name or wording where applicable. Other entries
  // remain identified as part of a traditional list rather than a single hadith.
  const nameReferences = {
    1: "الإخلاص: 1", 2: "الفاتحة: 3", 3: "الفاتحة: 3",
    4: "الحشر: 23", 5: "الحشر: 23", 6: "الحشر: 23", 7: "الحشر: 23",
    8: "الحشر: 23", 9: "الحشر: 23", 10: "الحشر: 23", 11: "الحشر: 23",
    12: "الحشر: 24", 13: "الحشر: 24", 14: "الحشر: 24", 15: "الزمر: 5",
    16: "الرعد: 16", 17: "آل عمران: 8", 18: "الذاريات: 58", 19: "سبأ: 26", 20: "سبأ: 26",
    21: "سنن أبي داود 3451", 22: "سنن أبي داود 3451", 27: "الشورى: 11", 28: "الشورى: 11",
    29: "سنن أبي داود 4955", 31: "الملك: 14", 32: "الملك: 14", 33: "البقرة: 225", 34: "البقرة: 255",
    35: "فاطر: 30", 36: "فاطر: 30", 37: "البقرة: 255", 38: "الرعد: 9", 39: "هود: 57",
    40: "النساء: 85", 41: "النساء: 86", 43: "الانفطار: 6", 44: "المائدة: 117", 45: "هود: 61",
    46: "البقرة: 115", 47: "البقرة: 32", 48: "البروج: 14", 49: "هود: 73", 51: "فصلت: 53",
    52: "الحج: 6", 53: "آل عمران: 173", 54: "هود: 66", 55: "الذاريات: 58", 56: "الشورى: 28",
    57: "الشورى: 28", 63: "البقرة: 255", 64: "البقرة: 255", 67: "الرعد: 16",
    68: "الإخلاص: 1", 69: "الإخلاص: 2", 70: "الأنعام: 65", 71: "القمر: 55",
    72: "صحيح البخاري 1120", 73: "صحيح البخاري 1120", 74: "الحديد: 3", 75: "الحديد: 3",
    76: "الحديد: 3", 77: "الحديد: 3", 79: "الرعد: 9", 80: "الطور: 28", 81: "البقرة: 37",
    83: "النساء: 43", 84: "البقرة: 143", 85: "آل عمران: 26", 86: "الرحمن: 27",
    88: "آل عمران: 9", 89: "فاطر: 15", 94: "النور: 35", 96: "البقرة: 117",
  };
  // These are passages about a related action or qualified description.
  // A previous bookmark can still show the distinction and the passage.
  const nameContexts = {
    23: "صحيح مسلم 179a", 24: "صحيح مسلم 179a", 25: "آل عمران: 26", 26: "آل عمران: 26",
    42: "الرحمن: 27", 50: "الحج: 7", 58: "يس: 12", 59: "البروج: 13", 60: "البروج: 13",
    61: "الروم: 50", 62: "الحجر: 23", 82: "الزخرف: 55", 90: "النجم: 48",
    91: "صحيح البخاري 844", 95: "الفرقان: 31", 97: "الرحمن: 27", 98: "الحجر: 23", 100: "صحيح البخاري 6099",
  };
  const nameMeanings = {
    n_4: "له الملك كلّه، يتصرّف في خَلْقه بأمره.",
    n_13: "المُنْشِئُ للخلق، المُكوِّنُ لهم على ما شاء.",
    n_14: "الذي أعطى كلَّ مخلوقٍ صورتَه التي شاءها.",
    n_51: "الذي لا يغيبُ عن علمِه شيءٌ، الشاهدُ على أعمال العباد.",
    n_55: "شديدُ القوّة، الذي لا يلحقُه عجزٌ ولا تعبٌ.",
  };
  const stoppedNames = {
    n_1: "اللَّه", n_25: "الْمُعِزّ", n_26: "الْمُذِلّ", n_37: "الْعَلِيّ",
    n_52: "الْحَقّ", n_54: "الْقَوِيّ", n_56: "الْوَلِيّ", n_63: "الْحَيّ",
    n_79: "الْمُتَعَال", n_80: "الْبَرّ", n_83: "الْعَفُوّ", n_89: "الْغَنِيّ", n_92: "الضَّارّ",
  };
  for (const item of A.DATA.names) {
    item.title = item.text = (stoppedNames[item.id] || item.text).normalize("NFC");
    item.meaning = nameMeanings[item.id] || item.virtue;
    delete item.virtue;
    item.sourceKind = "name";

    const number = Number(item.id.slice(2));
    const reference = nameReferences[number];
    // Use the 99-card published museum enumeration. Keep the older entry for saved IDs.
    item.nameSupplemental = number === 1;
    item.nameContext = nameContexts[number];
    item.nameListOnly = !reference;
    item.reference = reference || "القائمة المتداولة · متحف الإسلام";
  }

  const common = new Set(["g_walidayn", "g_barakah", "d_astaghfir1", "d_khayr", "f_niyyah", "f_lakasumtu", "m_salat", "e_salat", "t_salat_nabi", "g_sayyidna", "e_sayyidna"]);
  const quls = /^(m|e)_(ikhlas|falaq|nas)$/;
  for (const [category, items] of Object.entries(A.DATA)) {
    if (category === "names") continue;
    for (const item of items) {
      const review = quran[item.id] || hadiths.get(item.id);
      delete item.virtue;
      if (review) {
        Object.assign(item, review);
        if (quls.test(item.id)) {
          item.virtue = "وردت قراءة الإخلاص والمعوّذتين ثلاث مرات صباحًا ومساءً في سنن أبي داود 5082.";
        }
      } else if (!item.sourceKind) {
        item.count = 1;
        if (!item.reference || common.has(item.id)) {
          item.sourceKind = "general";
          delete item.reference;
        } else {
          item.sourceKind = "unreviewed";
          item.reference = "العزو غير مؤكّد";
        }
      }
      if (item.sourceKind === "hadith" && !item.hadithCitation) {
        const citation = hadithCitation(item.reference);
        if (citation) item.hadithCitation = citation;
      }
      if (item.sourceKind === "general" && !item.reference) item.reference = "دعاء عام";
      if (item.sourceKind !== "quran") item.text = item.text.normalize("NFC");
    }
  }
})(globalThis.AZKAR);
;
(function (A) {
  "use strict";

  const BEADS_KEY = "azkar_beads";
  const BEAD_PLACEMENT_KEY = "azkar_bead_placement";
  const BEAD_PHRASES = Object.freeze({
    tasbih: "سُبْحَانَ اللَّهِ", hamd: "الْحَمْدُ لِلَّهِ", takbir: "اللَّهُ أَكْبَرُ",
    tahlil: "لَا إِلَهَ إِلَّا اللَّهُ", istighfar: "أَسْتَغْفِرُ اللَّهَ", salawat: "اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ"
  });

  function pruneBeads(record, now = new Date()) {
    if (!record) return record;
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6, 12);
    const today = A.dateKey(now);
    const cutoff = A.dateKey(start);
    const days = Object.entries(record.days || {});
    const kept = days.filter(([date]) => date >= cutoff && date <= today);
    return kept.length === days.length ? record : { ...record, days: Object.fromEntries(kept) };
  }

  function incrementBead(record, phrase, now = new Date()) {
    if (!Object.hasOwn(BEAD_PHRASES, phrase)) return null;
    const date = A.dateKey(now);
    const kept = pruneBeads(record, now) || {};
    const { totals = {}, days = {} } = kept;
    const day = days?.[date] || {};
    return {
      ...kept,
      totals: { ...totals, [phrase]: nextCount(totals?.[phrase]) },
      days: { ...days, [date]: { ...day, [phrase]: nextCount(day[phrase]) } }
    };
  }

  function storedCount(value) {
    const count = typeof value === "string" ? Number(value) : value;
    return Number.isSafeInteger(count) && count > 0 ? count : 0;
  }

  function nextCount(value) {
    return Math.min(Number.MAX_SAFE_INTEGER, storedCount(value) + 1);
  }

  const BEAD_PERIODS = Object.freeze({
    session: ["الجلسة الحالية", "Current session"], today: ["اليوم", "Today"],
    week: ["آخر ٧ أيام", "Last 7 days"], total: ["الإجمالي الكلي", "All time"]
  });

  function beadPeriodLabel(mode, lang) {
    return (BEAD_PERIODS[mode] || BEAD_PERIODS.today)[lang === "en" ? 1 : 0];
  }

  function beadCount(record, phrase, mode, date = A.dateKey()) {
    if (!Object.hasOwn(BEAD_PHRASES, phrase)) return 0;
    if (mode === "total") return storedCount(record?.totals?.[phrase]);
    if (mode === "week") {
      const end = new Date(date + "T12:00:00");
      const first = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 6, 12);
      const cutoff = A.dateKey(first);
      return Object.entries(record?.days || {}).reduce((sum, [day, counts]) =>
        day >= cutoff && day <= date ? Math.min(Number.MAX_SAFE_INTEGER, sum + storedCount(counts?.[phrase])) : sum, 0);
    }
    const today = storedCount(record?.days?.[date]?.[phrase]);
    const start = record?.sessionStarts?.[phrase];
    return mode === "session" && start?.date === date ? Math.max(0, today - storedCount(start.count)) : today;
  }

  function resetBeadSession(record, phrase, date = A.dateKey()) {
    if (!beadCount(record, phrase, "session", date)) return null;
    return {
      ...record,
      sessionStarts: {
        ...record.sessionStarts, [phrase]: { date, count: beadCount(record, phrase, "today", date) }
      }
    };
  }

  const beadFormats = {
    ar: { exact: new Intl.NumberFormat("ar-EG-u-nu-arab"), short: new Intl.NumberFormat("ar-EG-u-nu-arab", { maximumFractionDigits: 1, useGrouping: false }) },
    en: { exact: new Intl.NumberFormat("en"), short: new Intl.NumberFormat("en", { maximumFractionDigits: 1, useGrouping: false }) }
  };
  const beadUnits = [
    { base: 1e15, ar: "كوادريليون", en: "Q" }, { base: 1e12, ar: "تريليون", en: "T" },
    { base: 1e9, ar: "مليار", en: "B" }, { base: 1e6, ar: "مليون", en: "M" }, { base: 1e3, ar: "ألف", en: "K" }
  ];

  function formatBeadCount(count, lang) {
    const locale = lang === "en" ? "en" : "ar";
    const value = storedCount(count);
    const formats = beadFormats[locale];
    const exact = formats.exact.format(value);
    if (value < 10_000) return { exact, display: exact };
    const unit = beadUnits.find(({ base }) => value >= base);
    const decimals = value < unit.base * 100 ? 10 : 1;
    const amount = Math.floor(value / (unit.base / decimals)) / decimals;
    const display = formats.short.format(amount) + (locale === "ar" ? "\u00a0" : "") + unit[locale];
    return { exact, display };
  }

  Object.assign(A, { BEADS_KEY, BEAD_PLACEMENT_KEY, BEAD_PHRASES, BEAD_PERIODS, pruneBeads,
    incrementBead, beadCount, beadPeriodLabel, resetBeadSession, formatBeadCount });
})(globalThis.AZKAR);
;
(function (global) {
  "use strict";

  function gregorianToHijri(date) {
    const day = date.getDate();
    const month = date.getMonth() + 1;
    const year = date.getFullYear();

    let jd =
      Math.floor((1461 * (year + 4800 + Math.floor((month - 14) / 12))) / 4) +
      Math.floor((367 * (month - 2 - 12 * Math.floor((month - 14) / 12))) / 12) -
      Math.floor((3 * Math.floor((year + 4900 + Math.floor((month - 14) / 12)) / 100)) / 4) +
      day - 32075;

    const l0 = jd - 1948440 + 10632;
    const n = Math.floor((l0 - 1) / 10631);
    let l = l0 - 10631 * n + 354;
    const j =
      Math.floor((10985 - l) / 5316) * Math.floor((50 * l) / 17719) +
      Math.floor(l / 5670) * Math.floor((43 * l) / 15238);
    l =
      l -
      Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) -
      Math.floor(j / 16) * Math.floor((15238 * j) / 43) +
      29;
    const hMonth = Math.floor((24 * l) / 709);
    const hDay = l - Math.floor((709 * hMonth) / 24);
    const hYear = 30 * n + j - 30;

    return { y: hYear, m: hMonth, d: hDay };
  }

  const HIJRI_MONTHS = [
    "محرّم", "صفر", "ربيع الأول", "ربيع الآخر", "جمادى الأولى", "جمادى الآخرة",
    "رجب", "شعبان", "رمضان", "شوّال", "ذو القعدة", "ذو الحجّة"
  ];

  function formatHijri(date) {
    const h = gregorianToHijri(date || new Date());
    return `${h.d} ${HIJRI_MONTHS[h.m - 1] || ""} ${h.y}هـ`;
  }

  /* ---------------------------------------------------------------------
   *  واجهة عامة
   * ------------------------------------------------------------------- */
  /* ---------------------------------------------------------------------
   *  الإعدادات الافتراضية (مصدر واحد للحقيقة)
   * ------------------------------------------------------------------- */
  function dateKey(date = new Date()) {
    return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
      .map(value => String(value).padStart(2, "0")).join("-");
  }

  const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";
  const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

  function localizeDigits(value, language) {
    const western = String(value ?? "").replace(/[٠-٩۰-۹]/g, digit => {
      const index = ARABIC_DIGITS.indexOf(digit);
      return index >= 0 ? index : PERSIAN_DIGITS.indexOf(digit);
    });
    return language === "en" ? western : western.replace(/[0-9]/g, digit => ARABIC_DIGITS[Number(digit)]);
  }

  function formatReference(text, language) {
    const display = localizeDigits(text, "en")
      .replace(/^([^:·،]+?) (?=\d)/, "$1 · ").replace(/\s*:\s*(?=\d)/g, " :\u00a0");
    return localizeDigits(display, language);
  }

  function formatPrayerRemaining(minutes, language) {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    if (language === "en") return hours ? `in ${hours}h ${rest}m` : `in ${rest}m`;
    return hours ? localizeDigits(`بعد ${hours} س ${rest} د`, language) : localizeDigits(`بعد ${rest} د`, language);
  }

  function parseReminderTime(value) {
    const time = localizeDigits(value, "en").trim();
    const match = time.match(/^(\d{1,2}):(\d{2})$/) || time.match(/^(\d{2})(\d{2})$/);
    if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) return null;
    return match[1].padStart(2, "0") + ":" + match[2];
  }

  function formatPrayerTime(value, language, clock = "24") {
    const time = parseReminderTime(value);
    if (!time) return "—";
    if (clock !== "12") return localizeDigits(time, language);

    const [hours, minutes] = time.split(":");
    const hour = Number(hours);
    const afternoon = hour >= 12;
    const period = language === "en" ? (afternoon ? "PM" : "AM") : (afternoon ? "م" : "ص");
    return localizeDigits((hour % 12 || 12) + ":" + minutes, language) + " " + period;
  }

  const QUICK_INTERVAL_MIN = 2;
  const QUICK_INTERVAL_MAX = 3600;
  const FOCUS_MAX_MINUTES = 1440;

  function validFocusDuration(minutes) {
    return Number.isInteger(minutes) && minutes >= 0 && minutes <= FOCUS_MAX_MINUTES;
  }

  const CARD_PRESETS = Object.freeze({ sm: 320, md: 380, lg: 440, xl: 520 });
  const POPUP_WIDTHS = Object.freeze({ compact: 360, standard: 440, wide: 500 });

  function nearestCardSize(width, preference) {
    const fallback = Object.hasOwn(CARD_PRESETS, preference) ? preference : "md";
    const pixels = Number(width);
    if (!Number.isFinite(pixels) || pixels <= 0) return fallback;
    return Object.keys(CARD_PRESETS).reduce((nearest, size) =>
      Math.abs(CARD_PRESETS[size] - pixels) < Math.abs(CARD_PRESETS[nearest] - pixels) ? size : nearest, fallback);
  }

  const DEFAULT_SETTINGS = {
    enabled: true,
    lang: "ar",                 // ar | en  (لغة الواجهة)
    style: "watercolor",
    theme: "dark",              // dark | light | auto
    comfort: false,             // وضع مريح للعين (دافئ ومنخفض التباين) فوق أي ثيم
    fontFace: "naskh",
    iconStyle: "painted",
    fontSize: "md",             // sm | md | lg
    popupSize: "standard",
    paper: "linen",
    motion: "system",
    cardSize: "md",             // sm | md | lg | xl  (حجم البطاقة)
    position: "bottom-right",   // bottom-right | bottom-left | top-right | top-left
    frequency: "smart",         // every | smart | pages | first | timer
    pagesEvery: 5,              // يُستخدم مع frequency = pages
    cardIntervalMinutes: 30,
    reappearMinutes: 0,        // إعادة الظهور في الصفحة نفسها بعد الإغلاق أو التصغير (0 = إيقاف)
    autoCollapseSeconds: 45,   // تصغير البطاقة تلقائيًّا بعد الخمول (0 = إيقاف)
    activeCategory: "all",      // all (عشوائي من الكل، الافتراضي) | auto | morning | evening | general | duas | ...
    ordered: false,             // true = ترتيب تسلسلي كما في المصدر، false = عشوائي
    focusUntil: 0,              // طابع زمني: إيقاف مؤقّت للبطاقة والتنبيهات حتى هذا الوقت (وضع التركيز)
    completed: {},              // إكمال فئة اليوم: { morning:"YYYY-MM-DD", evening:"..." } — لا تُنبّه/تُعلّم مكتملة
    // ----- مواقيت الصلاة (AlAdhan API) -----
    prayerEnabled: true,        // تفعيل مواقيت الصلاة افتراضيًا؛ يلزم اختيار الموقع
    prayerBadge: false,
    prayerClock: "12",
    prayerTomorrow: null,
    prayerCard: true,           // إظهار «الصلاة القادمة» في البطاقة
    prayerLat: null,            // خط العرض
    prayerLng: null,            // خط الطول
    prayerCity: "",             // اسم المكان (للعرض)
    prayerMethod: 5,            // طريقة الحساب (5 = الهيئة المصرية العامة للمساحة)
    prayerTimings: null,        // التوقيتات المخزّنة لليوم {Fajr:"05:23",...}
    prayerDate: "",             // تاريخ التوقيتات المخزّنة (YYYY-MM-DD محلي)
    categories: {               // أي الأذكار تظهر
      morning: true,
      evening: true,
      tasbih: true,
      general: true,
      duas: true,
      prophets: true,
      names: true,
      fasting: true,
      sleep: true,
      mosque: true,
      prayerDhikr: true,
      seasonal: true,
      occasions: true
    },
    morningTime: "06:00",       // وقت تذكير الصباح (تنبيه نظام)
    eveningTime: "18:00",       // وقت تذكير المساء (تنبيه نظام)
    systemNotifications: true,  // تنبيهات نظام التشغيل للصباح/المساء/الصيام
    fastingReminders: {
      mondayThursday: true,     // تذكير الاثنين/الخميس
      whiteDays: true,          // تذكير الأيام البيض 13-14-15
      reminderTime: "20:00"     // وقت التذكير في الليلة السابقة
    },
    occasionNotifications: true,
    occasionTime: "09:00",
    hijriOffset: 0,
    egyptHijri: false,
    loadingDhikr: true,
    fridayKahf: true,           // تذكير قراءة سورة الكهف يوم الجمعة
    kahfTime: "10:00",          // وقت تذكير الكهف يوم الجمعة
    excludedSites: [],          // قائمة النطاقات المستبعدة
    minimized: false,
    prayerCueEnabled: true,
    prayerCueLead: 10,
    aiWaitEnabled: true,
    aiWaitMode: "varied",
    aiWaitDelay: 6,
    aiWaitRepeat: 10,
    aiWaitReady: false,
    quickEnabled: false,
    quickInterval: 1200,
    quickDuration: 7,
    quickPosition: "top-left",
    beadsEnabled: false,
    beadPhrase: "tasbih",
    beadMode: "today",
    beadPosition: "bottom-left"
  };

  const positions = ["bottom-right", "bottom-left", "top-right", "top-left"];
  const boundedNumber = (value, min, max, fallback) =>
    Number.isFinite(Number(value)) && value != null ? Math.min(max, Math.max(min, Math.trunc(Number(value)))) : fallback;

  const paperVariant = value => value === "margin" ? "margin" : "linen";

  function savedRecords(items) {
    const seen = new Set();
    return (Array.isArray(items) ? items : []).flatMap(value => {
      const entry = typeof value === "string" ? { id: value } : value;
      const id = entry?.id;
      if (typeof id !== "string" || !id || seen.has(id)) return [];
      seen.add(id);
      return [entry];
    });
  }

  function savedEntries(items) {
    return savedRecords(items).flatMap(record => {
      const entry = global.AZKAR.findById(record.id) || (typeof record.text === "string" ? record : null);
      return entry ? [entry] : [];
    });
  }

  function changeSaved(items, id, keep, restore) {
    const entries = savedRecords(items);
    if (restore && entries.some(item => item.id === id)) return entries;
    const next = entries.filter(item => item.id !== id);
    const legacy = restore?.legacy?.id === id && typeof restore.legacy.text === "string" ? restore.legacy : null;
    const selected = global.AZKAR.findById(id) || legacy;
    const index = Number.isSafeInteger(restore?.index) ? Math.max(0, restore.index) : 0;
    if (keep && selected) next.splice(index, 0, selected);
    return next.map(item => global.AZKAR.findById(item.id) ? { id: item.id } : item);
  }

  const PRAYER_LOCATION_KEY = "mueen_prayer_location";
  const PRAYER_LOCATION_FIELDS = ["prayerLat","prayerLng","prayerCity","prayerCityEn","prayerZone","prayerPlace",
    "prayerDate","prayerTimings","prayerTomorrow","prayerConfig"];
  function splitPrayerLocation(settings) {
    const sync = {...settings}, local = {};
    for (const key of PRAYER_LOCATION_FIELDS) if (Object.hasOwn(sync,key)) {
      local[key] = sync[key]; delete sync[key];
    }
    return {sync,local};
  }
  function withPrayerLocation(settings, location) {
    return location && typeof location === "object" && !Array.isArray(location)
      ? {...splitPrayerLocation(settings).sync,...splitPrayerLocation(location).local} : settings;
  }

  function mergeSettings(current, patch) {
    const next = { ...current, ...patch };
    for (const key of ["categories", "fastingReminders", "completed"]) {
      if (Object.hasOwn(patch, key)) next[key] = { ...current[key], ...patch[key] };
    }
    return normalizeSettings(next);
  }

  function coordinate(value, limit) {
    if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return null;
    const number = Number(value);
    return Number.isFinite(number) && Math.abs(number) <= limit ? number : null;
  }

  function normalizeSettings(stored, focusUntil) {
    const { cardWidth, cardHeight, ...preferences } = stored || {};
    const choice = (key, allowed) => allowed.includes(preferences[key]) ? preferences[key] : DEFAULT_SETTINGS[key];
    const pause = Number.isFinite(focusUntil) ? focusUntil : Number(preferences.focusUntil);
    const categories = Object.fromEntries(Object.entries(DEFAULT_SETTINGS.categories).map(([key, value]) => [
      key, typeof preferences.categories?.[key] === "boolean" ? preferences.categories[key] : value
    ]));
    return {
      ...DEFAULT_SETTINGS,
      ...preferences,
      lang: stored?.lang === "en" ? "en" : "ar",
      prayerClock: preferences.prayerClock === "24" ? "24" : DEFAULT_SETTINGS.prayerClock,
      focusUntil: Number.isFinite(pause) ? Math.max(0, pause) : 0,
      enabled: preferences.enabled !== false,
      systemNotifications: preferences.systemNotifications !== false,
      style: choice("style", ["watercolor", "classic", "telegram"]),
      theme: choice("theme", ["dark", "light", "auto"]),
      paper: choice("paper", ["linen", "margin"]),
      fontSize: choice("fontSize", ["xs", "sm", "md", "lg"]),
      motion: choice("motion", ["system", "off"]),
      position: choice("position", positions),
      frequency: choice("frequency", ["every", "smart", "pages", "first", "timer"]),
      fontFace: preferences.fontFace === "ruqaa" ? "ruqaa" : DEFAULT_SETTINGS.fontFace,
      iconStyle: choice("iconStyle", ["painted", "clean"]),
      popupSize: Object.hasOwn(POPUP_WIDTHS, preferences.popupSize) ? preferences.popupSize : DEFAULT_SETTINGS.popupSize,
      cardSize: nearestCardSize(cardWidth, preferences.cardSize),
      cardIntervalMinutes: boundedNumber(preferences.cardIntervalMinutes
        ?? (preferences.frequency === "timer" && preferences.reappearMinutes > 0 ? preferences.reappearMinutes : undefined),
        1, 600, DEFAULT_SETTINGS.cardIntervalMinutes),
      occasionNotifications: preferences.occasionNotifications !== false,
      occasionTime: parseReminderTime(preferences.occasionTime) || DEFAULT_SETTINGS.occasionTime,
      hijriOffset: boundedNumber(preferences.hijriOffset, -2, 2, 0),
      egyptHijri: preferences.egyptHijri === true,
      loadingDhikr: preferences.loadingDhikr !== false,
      prayerCueEnabled: preferences.prayerCueEnabled !== false,
      prayerCueLead: boundedNumber(preferences.prayerCueLead, 1, 60, DEFAULT_SETTINGS.prayerCueLead),
      aiWaitEnabled: preferences.aiWaitEnabled !== false,
      aiWaitMode: choice("aiWaitMode", ["varied","dhikr","quran","tasbih","card"]),
      aiWaitDelay: boundedNumber(preferences.aiWaitDelay, 0, 300, DEFAULT_SETTINGS.aiWaitDelay),
      aiWaitRepeat: boundedNumber(preferences.aiWaitRepeat, 0, 900, DEFAULT_SETTINGS.aiWaitRepeat),
      aiWaitReady: preferences.aiWaitReady === true,
      quickEnabled: preferences.quickEnabled === true,
      quickInterval: boundedNumber(preferences.quickInterval, QUICK_INTERVAL_MIN, QUICK_INTERVAL_MAX, DEFAULT_SETTINGS.quickInterval),
      quickDuration: boundedNumber(preferences.quickDuration, 1, 30, DEFAULT_SETTINGS.quickDuration),
      quickPosition: positions.includes(preferences.quickPosition) ? preferences.quickPosition : DEFAULT_SETTINGS.quickPosition,
      beadsEnabled: preferences.beadsEnabled === true,
      beadPhrase: Object.hasOwn(global.AZKAR.BEAD_PHRASES || {}, preferences.beadPhrase) ? preferences.beadPhrase : DEFAULT_SETTINGS.beadPhrase,
      beadMode: ["session", "today", "week", "total"].includes(preferences.beadMode) ? preferences.beadMode : DEFAULT_SETTINGS.beadMode,
      beadPosition: positions.includes(preferences.beadPosition) ? preferences.beadPosition : DEFAULT_SETTINGS.beadPosition,
      prayerLat: coordinate(preferences.prayerLat, 90),
      prayerLng: coordinate(preferences.prayerLng, 180),
      excludedSites: Array.isArray(preferences.excludedSites)
        ? preferences.excludedSites.filter(site => typeof site === "string" && site) : [],
      morningTime: parseReminderTime(preferences.morningTime) || DEFAULT_SETTINGS.morningTime,
      eveningTime: parseReminderTime(preferences.eveningTime) || DEFAULT_SETTINGS.eveningTime,
      kahfTime: parseReminderTime(preferences.kahfTime) || DEFAULT_SETTINGS.kahfTime,
      categories,
      fastingReminders: { ...DEFAULT_SETTINGS.fastingReminders, ...stored?.fastingReminders,
        reminderTime: parseReminderTime(stored?.fastingReminders?.reminderTime) || DEFAULT_SETTINGS.fastingReminders.reminderTime }
    };
  }

  const SITE_MODES_KEY = "azkar_site_modes";
  const SITE_MODES = ["normal", "quick", "muted"];

  function siteHost(url) {
    try {
      const parsed = new URL(url);
      return ["http:", "https:"].includes(parsed.protocol)
        ? parsed.hostname.toLowerCase().replace(/^www\./, "").replace(/\.$/, "") : "";
    } catch {
      return "";
    }
  }

  function resolveSiteMode(host, rules, excluded = []) {
    for (let domain = host; domain;) {
      const mode = Object.hasOwn(rules ?? {}, domain) && rules[domain];
      if (SITE_MODES.includes(mode)) return mode;
      if (excluded.includes(domain)) return "muted";
      const dot = domain.indexOf(".");
      domain = dot < 0 ? "" : domain.slice(dot + 1);
    }
    return "normal";
  }

  function changeSiteMode(rules, host, mode, excluded) {
    if (typeof host !== "string" || !host || host !== siteHost("https://" + host) || !SITE_MODES.includes(mode)) return null;
    const next = { ...rules };
    delete next[host];
    if (mode !== resolveSiteMode(host, next, excluded)) {
      Object.defineProperty(next, host, { value: mode, enumerable: true, configurable: true, writable: true });
    }
    return next;
  }

  function quickOnSite(settings, mode) {
    return settings.enabled && (mode === "quick" || (mode === "normal" && settings.quickEnabled));
  }

  function logoFolder({ style }, theme) {
    if (style === "watercolor" && theme === "light") return "assets/icons/yan-light/";
    return "assets/icons/" + (style === "classic" || style === "telegram" ? style + "/" : "");
  }

  Object.assign(global.AZKAR, {
    DEFAULT_SETTINGS,
    normalizeSettings,
    savedEntries, changeSaved, mergeSettings, PRAYER_LOCATION_KEY, splitPrayerLocation, withPrayerLocation,
    dateKey, localizeDigits, formatReference, formatPrayerRemaining, formatPrayerTime, parseReminderTime,
    CARD_PRESETS,
    QUICK_INTERVAL_MIN, QUICK_INTERVAL_MAX, FOCUS_MAX_MINUTES, validFocusDuration,
    paperVariant,
    POPUP_WIDTHS,
    prayerConfig(settings) {
      return [settings.enabled, settings.prayerEnabled, settings.prayerLat, settings.prayerLng, settings.prayerMethod].join("|");
    },
    LOGO_SIZES: [16, 20, 24, 32, 40, 48, 64, 128],
    logoPath(settings, size = 128, theme) {
      return logoFolder(settings, theme) + "icon" + size + ".png";
    },
    logoMarkPath(settings, theme) {
      const lightYan = settings.style === "watercolor" && theme === "light";
      return logoFolder(settings) + (lightYan ? "wordmark-light.png" : "wordmark.png");
    },
    logoTilePath(settings, theme) {
      return logoFolder(settings, theme) + "tile.png";
    },
    getVisualTheme(settings, prefersLight) {
      const { style, theme } = settings;
      if (style === "classic") return { style, theme: "dark", artwork: "paper-onyx.webp" };
      if (style === "telegram") return { style, theme: "light", artwork: "paper-telegram.webp" };
      const light = theme === "light" || (theme === "auto" && prefersLight);
      return { style: "watercolor", theme: light ? "light" : "dark",
        artwork: light && paperVariant(settings.paper) === "linen" ? "paper-linen-light.webp" :
          "paper-" + paperVariant(settings.paper) + ".webp" };
    },
    SITE_MODES_KEY, siteHost, resolveSiteMode, changeSiteMode, quickOnSite,
    SETTINGS_KEY: "azkar_settings",
    FOCUS_KEY: "azkar_focus_until",
    SAVED_KEY: "azkar_saved",
    gregorianToHijri,
    formatHijri,
    HIJRI_MONTHS,

    // الصلوات الخمس (المفاتيح كما تُرجعها AlAdhan) + الأسماء العربية
    PRAYERS: ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"],
    PRAYER_AR: { Fajr: "الفجر", Dhuhr: "الظهر", Asr: "العصر", Maghrib: "المغرب", Isha: "العشاء", Sunrise: "الشروق" },
    PRAYER_EN: { Fajr: "Fajr", Dhuhr: "Dhuhr", Asr: "Asr", Maghrib: "Maghrib", Isha: "Isha", Sunrise: "Sunrise" },

    // طرق الحساب الشائعة في AlAdhan
    PRAYER_METHODS: {
      5: "الهيئة المصرية العامة للمساحة",
      4: "أم القرى (مكة)",
      3: "رابطة العالم الإسلامي",
      2: "الجمعية الإسلامية لأمريكا الشمالية",
      1: "جامعة العلوم الإسلامية بكراتشي",
      8: "منطقة الخليج",
      9: "الكويت",
      10: "قطر",
      12: "الاتحاد الإسلامي بفرنسا",
      13: "الديانة التركية"
    },

    PRAYER_METHODS_EN: {
      5: "Egyptian General Authority of Survey", 4: "Umm al-Qura (Mecca)",
      3: "Muslim World League", 2: "Islamic Society of North America (ISNA)",
      1: "University of Islamic Sciences, Karachi", 8: "Gulf region",
      9: "Kuwait", 10: "Qatar", 12: "Union of Islamic Organisations of France", 13: "Türkiye Diyanet"
    },

    // "HH:MM" -> طابع زمني اليوم (محلي). يقبل صيغة AlAdhan مثل "05:23 (EET)"
    prayerTimeToTs(hhmm, baseDate) {
      if (!hhmm) return null;
      const m = String(hhmm).match(/(\d{1,2}):(\d{2})/);
      if (!m) return null;
      if (Number(m[1]) > 23 || Number(m[2]) > 59) return null;
      const d = baseDate ? new Date(baseDate) : new Date();
      d.setHours(parseInt(m[1], 10), parseInt(m[2], 10), 0, 0);
      return d.getTime();
    },

    // يُرجع { name, ar, time, ts, minutesUntil } لأقرب صلاة قادمة من توقيتات اليوم
    nextPrayer(timings, now, tomorrowTimings = null) {
      if (!timings) return null;
      const current = now ? new Date(now) : new Date();
      for (const name of this.PRAYERS) {
        const ts = this.prayerTimeToTs(timings[name], current);
        if (ts && ts > current.getTime()) {
          return {
            name, ar: this.PRAYER_AR[name], time: this._hm(timings[name]), ts,
            minutesUntil: Math.ceil((ts - current.getTime()) / 60000), tomorrow: false
          };
        }
      }
      if (!tomorrowTimings?.Fajr) return null;
      const tomorrow = new Date(current);
      tomorrow.setDate(tomorrow.getDate() + 1);
      const ts = this.prayerTimeToTs(tomorrowTimings.Fajr, tomorrow);
      return ts ? {
        name: "Fajr", ar: this.PRAYER_AR.Fajr, time: this._hm(tomorrowTimings.Fajr), ts,
        minutesUntil: Math.ceil((ts - current.getTime()) / 60000), tomorrow: true
      } : null;
    },

    prayerTimingsForDate(settings, date = new Date()) {
      if (this.calculatePrayerDay) return this.calculatePrayerDay(settings, date)?.timings || null;
      if (settings.prayerConfig && settings.prayerConfig !== this.prayerConfig(settings)) return null;
      const key = dateKey(date);
      if (settings.prayerDate === key) return settings.prayerTimings || null;
      return settings.prayerTomorrow?.date === key ? settings.prayerTomorrow.timings || null : null;
    },

    scheduledPrayer(settings, now = new Date()) {
      if (this.calculatePrayerDay) {
        const days = [-1, 0, 1].map(offset => {
          const date = new Date(now);
          date.setDate(date.getDate() + offset);
          return this.calculatePrayerDay(settings, date);
        });
        const candidates = days.flatMap((day, index) => day ? this.PRAYERS.map(name => ({
          name, ar: this.PRAYER_AR[name], time: day.timings[name], ts: day.timestamps[name], tomorrow: index === 2
        })) : []);
        const next = candidates.filter(item => item.ts > now.getTime()).sort((a, b) => a.ts - b.ts)[0];
        return next ? { ...next, minutesUntil: Math.ceil((next.ts - now.getTime()) / 60000) } : null;
      }
      const today = this.prayerTimingsForDate(settings, now);
      const tomorrow = new Date(now);
      tomorrow.setDate(tomorrow.getDate() + 1);
      const next = this.prayerTimingsForDate(settings, tomorrow);
      return this.nextPrayer(today, now, next);
    },

    badgeText(minutes, language = "en") {
      if (!Number.isFinite(minutes) || minutes < 1) return "";
      if (minutes < 60) return localizeDigits(minutes + (language === "en" ? "m" : "د"), language);
      const hours = Math.floor(minutes / 60);
      const rest = minutes % 60;
      const text = hours < 10 ? hours + ":" + String(rest).padStart(2, "0") : hours + (language === "en" ? "h" : "س");
      return localizeDigits(text, language);
    },

    _hm(s) { const m = String(s || "").match(/(\d{1,2}):(\d{2})/); return m ? m[1].padStart(2,"0")+":"+m[2] : ""; }
  });
})(globalThis);
;
(function (A) {
  "use strict";

  const formatters = new Map();
  function formatter(language, calendar, options) {
    const key = JSON.stringify([language, calendar, options]);
    if (!formatters.has(key)) {
      formatters.set(key, new Intl.DateTimeFormat(language === "ar" ? "ar-EG" : "en-GB", {
        ...options, calendar, timeZone: "UTC", numberingSystem: language === "ar" ? "arab" : "latn"
      }));
    }
    return formatters.get(key);
  }

  function civilDay(date, offset = 0) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset, 12);
  }

  function calendarDay(date, offset) {
    return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate() + (A.effectiveHijriOffset?.(date, offset) ?? offset), 12));
  }

  function hijriParts(date, offset = 0) {
    const parts = Object.fromEntries(formatter("en", "islamic-umalqura", {
      year: "numeric", month: "numeric", day: "numeric"
    }).formatToParts(calendarDay(date, offset)).map(({ type, value }) => [type, value]));
    return { y: Number(parts.year), m: Number(parts.month), d: Number(parts.day) };
  }

  function calendarLabel(date, language, calendar, options, offset = 0) {
    return formatter(language, calendar, options).format(calendarDay(date, offset));
  }

  // Single source for calendar markers, occasion alerts and fasting exclusions.
  const events = [
    { id: "newYear", month: 1, day: 1, ar: "رأس السنة الهجرية", en: "Hijri New Year" },
    { id: "ashura", month: 1, day: 10, ar: "عاشوراء", en: "Ashura" },
    { id: "ramadan", month: 9, day: 1, ar: "بداية رمضان", en: "Start of Ramadan" },
    { id: "fitr", month: 10, day: 1, ar: "عيد الفطر", en: "Eid al-Fitr" },
    { id: "dhulHijjah", month: 12, day: 1, ar: "بداية ذي الحجّة", en: "Start of Dhul Hijjah" },
    { id: "arafah", month: 12, day: 9, ar: "يوم عرفة", en: "Day of Arafah" },
    { id: "adha", month: 12, day: 10, ar: "عيد الأضحى", en: "Eid al-Adha" },
    { id: "tashriq", month: 12, day: 11, end: 13, ar: "أيام التشريق", en: "Days of Tashriq" }
  ];

  function occasionOn(date, offset) {
    const { m, d } = hijriParts(date, offset);
    return events.find(event => event.month === m && d >= event.day && d <= (event.end ?? event.day));
  }

  function upcomingOccasions(date, offset, limit = 3) {
    const upcoming = [];
    for (let i = 0; i < 370 && upcoming.length < limit; i++) {
      const day = civilDay(date, i);
      const event = occasionOn(day, offset);
      if (event && (i === 0 || occasionOn(civilDay(day, -1), offset)?.id !== event.id)) {
        upcoming.push({ day, event });
      }
    }
    return upcoming;
  }

  function fastingReasons(date, settings) {
    const hijri = hijriParts(date, A.effectiveHijriOffset?.(date, settings) ?? settings.hijriOffset);
    const { m, d } = hijri;
    if (m === 9 || (m === 10 && d === 1) || (m === 12 && d >= 10 && d <= 13)) return [];
    const weekday = date.getDay();
    const reasons = [];
    if (settings.fastingReminders.mondayThursday && [1, 4].includes(weekday)) {
      reasons.push(calendarLabel(date, settings.lang, "gregory", { weekday: "long" }));
    }
    if (settings.fastingReminders.whiteDays && [13, 14, 15].includes(d)) {
      reasons.push(settings.lang === "en" ? "White Days" : "الأيام البيض");
    }
    return reasons;
  }

  function reminderAt(date, time) {
    const normalized = A.parseReminderTime(time);
    if (!normalized) return NaN;
    const [hour, minute] = normalized.split(":").map(Number);
    return civilDay(date).setHours(hour, minute, 0, 0);
  }

  function nextReminderAt(time, now = new Date(), eligible = () => true, days = 370) {
    for (let offset = 0; offset < days; offset++) {
      const day = civilDay(now, offset);
      const timestamp = reminderAt(day, time);
      if (timestamp > +now && eligible(day)) return timestamp;
    }
    return null;
  }

  function currentReminder(scheduledTime, time, now = new Date(), maxDelay = 90 * 60000) {
    const scheduled = new Date(scheduledTime);
    return A.dateKey(scheduled) === A.dateKey(now) && scheduledTime === reminderAt(scheduled, time) &&
      +now - scheduledTime >= 0 && +now - scheduledTime <= maxDelay;
  }

  Object.assign(A, { civilDay, hijriParts, calendarLabel, occasionOn, upcomingOccasions, fastingReasons,
    reminderAt, nextReminderAt, currentReminder });
})(globalThis.AZKAR);
;
(function (A) {
  "use strict";

  const CALENDAR_AUTHORITY = "https://www.dar-alifta.org/en/service/lunar-months-moon-sighting";
  const HIJRI_CONFIRMATION_KEY = "azkar_hijri_confirmation";
  const CAIRO_TIME_ZONE = "Africa/Cairo";
  const publishedConfirmation = {
    date: "2026-12-10", offset: 0,
    source: "https://www.dar-alifta.org/ar/articles/details/12627"
  };
  const months = [
    /muharram/, /safar/, /rabi\s+al\s+awwal/, /rabi\s+al\s+(?:akhir|thani)/,
    /jumad[aa]+\s+al\s+(?:ula|awwal)/, /jumad[aa]+\s+al\s+(?:akhirah?|thaniyah)/,
    /rajab/, /sha\s*ban/, /ramadan/, /shawwal/, /dhu(?:\s+al|l)?\s+q[ai]\s*dah?/, /dhu(?:\s+al|l)?\s+hijjah/
  ];
  const gregorianMonths = "january february march april may june july august september october november december".split(" ");

  function parseAuthorityDate(html, today) {
    if (typeof html !== "string" || html.length > 1000000) return null;
    const text = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
      .replace(/<[^>]*>/g, " ").replace(/&nbsp;|&#160;/gi, " ")
      .replace(/&(?:apos|#39);|[’'\u2010-\u2014-]/g, " ").replace(/\uFEFF/g, " ").replace(/\s+/g, " ").toLowerCase();
    const pair = /hijri date\s+(\d{1,2}) ([a-z ]{3,38}) (\d{4})(?:\s+ah)?\s+gregorian date\s+(?:[a-z]+,?\s+)?(\d{1,2}) ([a-z]+) (\d{4})\b/.exec(text);
    if (!pair) return null;
    const [, hijriDay, monthName, year, day, month, gregorianYear] = pair;
    const gregorianMonth = gregorianMonths.indexOf(month) + 1;
    const hijriMonth = months.findIndex(pattern => pattern.test(monthName)) + 1;
    const h = { y: Number(year), m: hijriMonth, d: Number(hijriDay) };
    if (!gregorianMonth || !hijriMonth || h.d < 1 || h.d > 30) return null;
    const key = [gregorianYear, gregorianMonth, day].map(value => String(Number(value)).padStart(2, "0")).join("-");
    if (key !== A.dateKey(today)) return null;
    const offset = [-2, -1, 0, 1, 2].find(delta => {
      const proposed = A.hijriParts(today, delta);
      return proposed.y === h.y && proposed.m === h.m && proposed.d === h.d;
    });
    return offset === undefined ? null : { date: key, offset };
  }

  function confirmedHijri(date, preference) {
    if (!preference?.egyptHijri || preference.hijriOffset ||
      Intl.DateTimeFormat().resolvedOptions().timeZone !== CAIRO_TIME_ZONE) return null;
    const key = A.dateKey(date);
    const recorded = preference.hijriConfirmation;
    const live = /^\d{4}-\d{2}-\d{2}$/u.test(recorded?.date || "") &&
      Number.isInteger(recorded.offset) && Math.abs(recorded.offset) <= 2
      ? { date: recorded.date, offset: recorded.offset } : null;
    for (const confirmation of [live, publishedConfirmation]) {
      if (!confirmation) continue;
      if (confirmation.date === key) return confirmation;
      const [year, month, day] = confirmation.date.split("-").map(Number);
      const anchor = new Date(year, month - 1, day, 12);
      const difference = Math.abs((Date.parse(key) - Date.parse(confirmation.date)) / 86400000);
      if (difference > 28) continue;
      const confirmed = A.hijriParts(anchor, confirmation.offset);
      const candidate = A.hijriParts(date, confirmation.offset);
      // After day 29 a new month depends on sighting.
      if (candidate.y === confirmed.y && candidate.m === confirmed.m && candidate.d <= 29) return confirmation;
    }
    return null;
  }

  function effectiveHijriOffset(date, preference = 0) {
    if (typeof preference === "number") return preference;
    return preference.hijriOffset || confirmedHijri(date, preference)?.offset || 0;
  }

  Object.assign(A, { CALENDAR_AUTHORITY, HIJRI_CONFIRMATION_KEY, parseAuthorityDate, confirmedHijri, effectiveHijriOffset });
})(globalThis.AZKAR);
;
!function(t,e){"object"==typeof exports&&"undefined"!=typeof module?e(exports):"function"==typeof define&&define.amd?define(["exports"],e):e((t="undefined"!=typeof globalThis?globalThis:t||self).adhan={})}(this,(function(t){"use strict";function e(t,e){var n=Object.keys(t);if(Object.getOwnPropertySymbols){var r=Object.getOwnPropertySymbols(t);e&&(r=r.filter((function(e){return Object.getOwnPropertyDescriptor(t,e).enumerable}))),n.push.apply(n,r)}return n}function n(t){for(var n=1;n<arguments.length;n++){var r=null!=arguments[n]?arguments[n]:{};n%2?e(Object(r),!0).forEach((function(e){s(t,e,r[e])})):Object.getOwnPropertyDescriptors?Object.defineProperties(t,Object.getOwnPropertyDescriptors(r)):e(Object(r)).forEach((function(e){Object.defineProperty(t,e,Object.getOwnPropertyDescriptor(r,e))}))}return t}function r(t,e){if(!(t instanceof e))throw new TypeError("Cannot call a class as a function")}function a(t,e){for(var n=0;n<e.length;n++){var r=e[n];r.enumerable=r.enumerable||!1,r.configurable=!0,"value"in r&&(r.writable=!0),Object.defineProperty(t,r.key,r)}}function i(t,e,n){return e&&a(t.prototype,e),n&&a(t,n),Object.defineProperty(t,"prototype",{writable:!1}),t}function s(t,e,n){return e in t?Object.defineProperty(t,e,{value:n,enumerable:!0,configurable:!0,writable:!0}):t[e]=n,t}var o={Shafi:"shafi",Hanafi:"hanafi"};var h={MiddleOfTheNight:"middleofthenight",SeventhOfTheNight:"seventhofthenight",TwilightAngle:"twilightangle",recommended:function(t){return t.latitude>48?h.SeventhOfTheNight:h.MiddleOfTheNight}},u=i((function t(e,n){r(this,t),this.latitude=e,this.longitude=n})),l={Nearest:"nearest",Up:"up",None:"none"};function d(t,e){var n=t.getFullYear(),r=t.getMonth(),a=t.getDate()+e,i=t.getHours(),s=t.getMinutes(),o=t.getSeconds();return new Date(n,r,a,i,s,o)}function c(t,e){return g(t,60*e)}function g(t,e){return new Date(t.getTime()+1e3*e)}function f(t){var e=arguments.length>1&&void 0!==arguments[1]?arguments[1]:l.Nearest,n=t.getUTCSeconds(),r=n>=30?60-n:-1*n;return e===l.Up?r=60-n:e===l.None&&(r=0),g(t,r)}function m(t){for(var e=0,n=[31,j.isLeapYear(t.getFullYear())?29:28,31,30,31,30,31,31,30,31,30,31],r=0;r<t.getMonth();r++)e+=n[r];return e+=t.getDate()}function M(t){return t instanceof Date&&!isNaN(t.valueOf())}function v(t){return t*Math.PI/180}function p(t){return 180*t/Math.PI}function b(t,e){return t-e*Math.floor(t/e)}function w(t){return b(t,360)}var A={General:"general",Ahmer:"ahmer",Abyad:"abyad"},j={meanSolarLongitude:function(t){var e=t;return w(280.4664567+36000.76983*e+3032e-7*Math.pow(e,2))},meanLunarLongitude:function(t){return w(218.3165+481267.8813*t)},ascendingLunarNodeLongitude:function(t){var e=t;return w(125.04452-1934.136261*e+.0020708*Math.pow(e,2)+Math.pow(e,3)/45e4)},meanSolarAnomaly:function(t){var e=t;return w(357.52911+35999.05029*e-1537e-7*Math.pow(e,2))},solarEquationOfTheCenter:function(t,e){var n=t,r=v(e);return(1.914602-.004817*n-14e-6*Math.pow(n,2))*Math.sin(r)+(.019993-101e-6*n)*Math.sin(2*r)+289e-6*Math.sin(3*r)},apparentSolarLongitude:function(t,e){var n=t,r=125.04-1934.136*n;return w(e+j.solarEquationOfTheCenter(n,j.meanSolarAnomaly(n))-.00569-.00478*Math.sin(v(r)))},meanObliquityOfTheEcliptic:function(t){var e=t;return 23.439291-.013004167*e-1.639e-7*Math.pow(e,2)+5.036e-7*Math.pow(e,3)},apparentObliquityOfTheEcliptic:function(t,e){var n=125.04-1934.136*t;return e+.00256*Math.cos(v(n))},meanSiderealTime:function(t){var e=t;return w(280.46061837+360.98564736629*(36525*e+2451545-2451545)+387933e-9*Math.pow(e,2)-Math.pow(e,3)/3871e4)},nutationInLongitude:function(t,e,n,r){var a=e,i=n,s=r;return-17.2/3600*Math.sin(v(s))-1.32/3600*Math.sin(2*v(a))-.23/3600*Math.sin(2*v(i))+.21/3600*Math.sin(2*v(s))},nutationInObliquity:function(t,e,n,r){var a=e,i=n,s=r;return 9.2/3600*Math.cos(v(s))+.57/3600*Math.cos(2*v(a))+.1/3600*Math.cos(2*v(i))-.09/3600*Math.cos(2*v(s))},altitudeOfCelestialBody:function(t,e,n){var r=t,a=e,i=n,s=Math.sin(v(r))*Math.sin(v(a)),o=Math.cos(v(r))*Math.cos(v(a))*Math.cos(v(i));return p(Math.asin(s+o))},approximateTransit:function(t,e,n){return b((n+-1*t-e)/360,1)},correctedTransit:function(t,e,n,r,a,i){var s,o=t,h=r,u=a,l=i,d=-1*e,c=w(n+360.985647*o),g=w(j.interpolateAngles(h,u,l,o));return 24*(o+((s=c-d-g)>=-180&&s<=180?s:s-360*Math.round(s/360))/-360)},correctedHourAngle:function(t,e,n,r,a,i,s,o,h,u,l){var d=t,c=e,g=a,f=i,m=s,M=o,b=h,A=u,y=l,T=-1*n.longitude,S=Math.sin(v(c))-Math.sin(v(n.latitude))*Math.sin(v(b)),O=Math.cos(v(n.latitude))*Math.cos(v(b)),D=p(Math.acos(S/O)),N=r?d+D/360:d-D/360,P=w(g+360.985647*N),L=w(j.interpolateAngles(f,m,M,N)),C=j.interpolate(b,A,y,N),Y=P-T-L;return 24*(N+(j.altitudeOfCelestialBody(n.latitude,C,Y)-c)/(360*Math.cos(v(C))*Math.cos(v(n.latitude))*Math.sin(v(Y))))},interpolate:function(t,e,n,r){var a=t-e,i=n-t;return t+r/2*(a+i+r*(i-a))},interpolateAngles:function(t,e,n,r){var a=w(t-e),i=w(n-t);return t+r/2*(a+i+r*(i-a))},julianDay:function(t,e,n){var r=arguments.length>3&&void 0!==arguments[3]?arguments[3]:0,a=Math.trunc,i=a(e>2?t:t-1),s=a(e>2?e:e+12),o=n+r/24,h=a(i/100),u=a(2-h+a(h/4)),l=a(365.25*(i+4716)),d=a(30.6001*(s+1));return l+d+o+u-1524.5},julianCentury:function(t){return(t-2451545)/36525},isLeapYear:function(t){return t%4==0&&(t%100!=0||t%400==0)},seasonAdjustedMorningTwilight:function(t,e,n,r){var a,i=75+28.65/55*Math.abs(t),s=75+19.44/55*Math.abs(t),o=75+32.74/55*Math.abs(t),h=75+48.1/55*Math.abs(t),u=(a=j.daysSinceSolstice(e,n,t))<91?i+(s-i)/91*a:a<137?s+(o-s)/46*(a-91):a<183?o+(h-o)/46*(a-137):a<229?h+(o-h)/46*(a-183):a<275?o+(s-o)/46*(a-229):s+(i-s)/91*(a-275);return g(r,Math.round(-60*u))},seasonAdjustedEveningTwilight:function(t,e,n,r,a){var i,s,o,h;a===A.Ahmer?(i=62+17.4/55*Math.abs(t),s=62-7.16/55*Math.abs(t),o=62+5.12/55*Math.abs(t),h=62+19.44/55*Math.abs(t)):a===A.Abyad?(i=75+25.6/55*Math.abs(t),s=75+7.16/55*Math.abs(t),o=75+36.84/55*Math.abs(t),h=75+1.488*Math.abs(t)):(i=75+25.6/55*Math.abs(t),s=75+2.05/55*Math.abs(t),o=75-9.21/55*Math.abs(t),h=75+6.14/55*Math.abs(t));var u,l=(u=j.daysSinceSolstice(e,n,t))<91?i+(s-i)/91*u:u<137?s+(o-s)/46*(u-91):u<183?o+(h-o)/46*(u-137):u<229?h+(o-h)/46*(u-183):u<275?o+(s-o)/46*(u-229):s+(i-s)/91*(u-275);return g(r,Math.round(60*l))},daysSinceSolstice:function(t,e,n){var r=0,a=j.isLeapYear(e)?173:172,i=j.isLeapYear(e)?366:365;return n>=0?(r=t+10,r>=i&&(r-=i)):(r=t-a,r<0&&(r+=i)),r}},y=i((function t(e){r(this,t);var n=j.julianCentury(e),a=j.meanSolarLongitude(n),i=j.meanLunarLongitude(n),s=j.ascendingLunarNodeLongitude(n),o=v(j.apparentSolarLongitude(n,a)),h=j.meanSiderealTime(n),u=j.nutationInLongitude(n,a,i,s),l=j.nutationInObliquity(n,a,i,s),d=j.meanObliquityOfTheEcliptic(n),c=v(j.apparentObliquityOfTheEcliptic(n,d));this.declination=p(Math.asin(Math.sin(c)*Math.sin(o))),this.rightAscension=w(p(Math.atan2(Math.cos(c)*Math.sin(o),Math.cos(o)))),this.apparentSiderealTime=h+3600*u*Math.cos(v(d+l))/3600})),T=function(){function t(e,n){r(this,t);var a=j.julianDay(e.getFullYear(),e.getMonth()+1,e.getDate(),0);this.observer=n,this.solar=new y(a),this.prevSolar=new y(a-1),this.nextSolar=new y(a+1);var i=j.approximateTransit(n.longitude,this.solar.apparentSiderealTime,this.solar.rightAscension),s=-50/60;this.approxTransit=i,this.transit=j.correctedTransit(i,n.longitude,this.solar.apparentSiderealTime,this.solar.rightAscension,this.prevSolar.rightAscension,this.nextSolar.rightAscension),this.sunrise=j.correctedHourAngle(i,s,n,!1,this.solar.apparentSiderealTime,this.solar.rightAscension,this.prevSolar.rightAscension,this.nextSolar.rightAscension,this.solar.declination,this.prevSolar.declination,this.nextSolar.declination),this.sunset=j.correctedHourAngle(i,s,n,!0,this.solar.apparentSiderealTime,this.solar.rightAscension,this.prevSolar.rightAscension,this.nextSolar.rightAscension,this.solar.declination,this.prevSolar.declination,this.nextSolar.declination)}return i(t,[{key:"hourAngle",value:function(t,e){return j.correctedHourAngle(this.approxTransit,t,this.observer,e,this.solar.apparentSiderealTime,this.solar.rightAscension,this.prevSolar.rightAscension,this.nextSolar.rightAscension,this.solar.declination,this.prevSolar.declination,this.nextSolar.declination)}},{key:"afternoon",value:function(t){var e=Math.abs(this.observer.latitude-this.solar.declination),n=t+Math.tan(v(e)),r=p(Math.atan(1/n));return this.hourAngle(r,!0)}}]),t}(),S={AqrabBalad:"AqrabBalad",AqrabYaum:"AqrabYaum",Unresolved:"Unresolved"},O=function(t){return!isNaN(t.sunrise)&&!isNaN(t.sunset)},D=function t(e,n){var r=arguments.length>2&&void 0!==arguments[2]?arguments[2]:1,a=arguments.length>3&&void 0!==arguments[3]?arguments[3]:1;if(r>Math.ceil(182.5))return null;var i=new Date(n.getTime());i.setDate(i.getDate()+a*r);var s=d(i,1),o=new T(i,e),h=new T(s,e);return O(o)&&O(h)?{date:n,tomorrow:s,coordinates:e,solarTime:o,tomorrowSolarTime:h}:t(e,n,r+(a>0?0:1),-a)},N=function t(e,r,a){var i=new T(r,n(n({},e),{},{latitude:a})),s=d(r,1),o=new T(s,n(n({},e),{},{latitude:a}));return O(i)&&O(o)?{date:r,tomorrow:s,coordinates:new u(a,e.longitude),solarTime:i,tomorrowSolarTime:o}:Math.abs(a)>=65?t(e,r,a-.5*Math.sign(a)):null},P=function(t,e,n){var r={date:e,tomorrow:d(e,1),coordinates:n,solarTime:new T(e,n),tomorrowSolarTime:new T(d(e,1),n)};switch(t){case S.AqrabYaum:return D(n,e)||r;case S.AqrabBalad:var a=n.latitude;return N(n,e,a-.5*Math.sign(a))||r;default:return r}},L=function(){function t(e){var n=arguments.length>1&&void 0!==arguments[1]?arguments[1]:0,a=arguments.length>2&&void 0!==arguments[2]?arguments[2]:0,i=arguments.length>3&&void 0!==arguments[3]?arguments[3]:0,u=arguments.length>4&&void 0!==arguments[4]?arguments[4]:0;r(this,t),s(this,"madhab",o.Shafi),s(this,"highLatitudeRule",h.MiddleOfTheNight),s(this,"adjustments",{fajr:0,sunrise:0,dhuhr:0,asr:0,maghrib:0,isha:0}),s(this,"methodAdjustments",{fajr:0,sunrise:0,dhuhr:0,asr:0,maghrib:0,isha:0}),s(this,"polarCircleResolution",S.Unresolved),s(this,"rounding",l.Nearest),s(this,"shafaq",A.General),this.method=e,this.fajrAngle=n,this.ishaAngle=a,this.ishaInterval=i,this.maghribAngle=u,null===this.method&&(this.method="Other")}return i(t,[{key:"nightPortions",value:function(){switch(this.highLatitudeRule){case h.MiddleOfTheNight:return{fajr:.5,isha:.5};case h.SeventhOfTheNight:return{fajr:1/7,isha:1/7};case h.TwilightAngle:return{fajr:this.fajrAngle/60,isha:this.ishaAngle/60};default:throw"Invalid high latitude rule found when attempting to compute night portions: ".concat(this.highLatitudeRule)}}}]),t}(),C={MuslimWorldLeague:function(){var t=new L("MuslimWorldLeague",18,17);return t.methodAdjustments.dhuhr=1,t},Egyptian:function(){var t=new L("Egyptian",19.5,17.5);return t.methodAdjustments.dhuhr=1,t},Karachi:function(){var t=new L("Karachi",18,18);return t.methodAdjustments.dhuhr=1,t},UmmAlQura:function(){return new L("UmmAlQura",18.5,0,90)},Dubai:function(){var t=new L("Dubai",18.2,18.2);return t.methodAdjustments=n(n({},t.methodAdjustments),{},{sunrise:-3,dhuhr:3,asr:3,maghrib:3}),t},MoonsightingCommittee:function(){var t=new L("MoonsightingCommittee",18,18);return t.methodAdjustments=n(n({},t.methodAdjustments),{},{dhuhr:5,maghrib:3}),t},NorthAmerica:function(){var t=new L("NorthAmerica",15,15);return t.methodAdjustments.dhuhr=1,t},Kuwait:function(){return new L("Kuwait",18,17.5)},Qatar:function(){return new L("Qatar",18,0,90)},Singapore:function(){var t=new L("Singapore",20,18);return t.methodAdjustments.dhuhr=1,t.rounding=l.Up,t},Tehran:function(){return new L("Tehran",17.7,14,0,4.5)},Turkey:function(){var t=new L("Turkey",18,17);return t.methodAdjustments=n(n({},t.methodAdjustments),{},{sunrise:-7,dhuhr:5,asr:4,maghrib:7}),t},Other:function(){return new L("Other",0,0)}},Y={Fajr:"fajr",Sunrise:"sunrise",Dhuhr:"dhuhr",Asr:"asr",Maghrib:"maghrib",Isha:"isha",None:"none"},F=function(){function t(e){return r(this,t),this.hours=Math.floor(e),this.minutes=Math.floor(60*(e-this.hours)),this.seconds=Math.floor(60*(e-(this.hours+this.minutes/60))*60),this}return i(t,[{key:"utcDate",value:function(t,e,n){return new Date(Date.UTC(t,e,n,this.hours,this.minutes,this.seconds))}}]),t}(),q=function(){function t(e,n,a){r(this,t),this.coordinates=e,this.date=n,this.calculationParameters=a;var i,s,h,u,l,v,p,b=new T(n,e);h=new F(b.transit).utcDate(n.getFullYear(),n.getMonth(),n.getDate()),s=new F(b.sunrise).utcDate(n.getFullYear(),n.getMonth(),n.getDate()),l=new F(b.sunset).utcDate(n.getFullYear(),n.getMonth(),n.getDate());var w=d(n,1),A=new T(w,e),y=a.polarCircleResolution;if((!M(s)||!M(l)||isNaN(A.sunrise))&&y!==S.Unresolved){var O,D,N,L=P(y,n,e);b=L.solarTime,A=L.tomorrowSolarTime;var C=[n.getFullYear(),n.getMonth(),n.getDate()];h=(O=new F(b.transit)).utcDate.apply(O,C),s=(D=new F(b.sunrise)).utcDate.apply(D,C),l=(N=new F(b.sunset)).utcDate.apply(N,C)}u=new F(b.afternoon(function(t){switch(t){case o.Shafi:return 1;case o.Hanafi:return 2;default:throw"Invalid Madhab"}}(a.madhab))).utcDate(n.getFullYear(),n.getMonth(),n.getDate());var Y=new F(A.sunrise).utcDate(w.getFullYear(),w.getMonth(),w.getDate()),q=(Number(Y)-Number(l))/1e3;i=new F(b.hourAngle(-1*a.fajrAngle,!1)).utcDate(n.getFullYear(),n.getMonth(),n.getDate()),"MoonsightingCommittee"===a.method&&e.latitude>=55&&(i=g(s,-(q/7)));var x=function(){if("MoonsightingCommittee"===a.method)return j.seasonAdjustedMorningTwilight(e.latitude,m(n),n.getFullYear(),s);var t=a.nightPortions().fajr;return g(s,-(t*q))}();if((isNaN(i.getTime())||x>i)&&(i=x),a.ishaInterval>0)p=c(l,a.ishaInterval);else{p=new F(b.hourAngle(-1*a.ishaAngle,!0)).utcDate(n.getFullYear(),n.getMonth(),n.getDate()),"MoonsightingCommittee"===a.method&&e.latitude>=55&&(p=g(l,q/7));var I=function(){if("MoonsightingCommittee"===a.method)return j.seasonAdjustedEveningTwilight(e.latitude,m(n),n.getFullYear(),l,a.shafaq);var t=a.nightPortions().isha;return g(l,t*q)}();(isNaN(p.getTime())||I<p)&&(p=I)}if(v=l,a.maghribAngle){var E=new F(b.hourAngle(-1*a.maghribAngle,!0)).utcDate(n.getFullYear(),n.getMonth(),n.getDate());l<E&&p>E&&(v=E)}var k=(a.adjustments.fajr||0)+(a.methodAdjustments.fajr||0),U=(a.adjustments.sunrise||0)+(a.methodAdjustments.sunrise||0),H=(a.adjustments.dhuhr||0)+(a.methodAdjustments.dhuhr||0),R=(a.adjustments.asr||0)+(a.methodAdjustments.asr||0),B=(a.adjustments.maghrib||0)+(a.methodAdjustments.maghrib||0),Q=(a.adjustments.isha||0)+(a.methodAdjustments.isha||0);this.fajr=f(c(i,k),a.rounding),this.sunrise=f(c(s,U),a.rounding),this.dhuhr=f(c(h,H),a.rounding),this.asr=f(c(u,R),a.rounding),this.sunset=f(l,a.rounding),this.maghrib=f(c(v,B),a.rounding),this.isha=f(c(p,Q),a.rounding)}return i(t,[{key:"timeForPrayer",value:function(t){return t===Y.Fajr?this.fajr:t===Y.Sunrise?this.sunrise:t===Y.Dhuhr?this.dhuhr:t===Y.Asr?this.asr:t===Y.Maghrib?this.maghrib:t===Y.Isha?this.isha:null}},{key:"currentPrayer",value:function(){var t=arguments.length>0&&void 0!==arguments[0]?arguments[0]:new Date;return t>=this.isha?Y.Isha:t>=this.maghrib?Y.Maghrib:t>=this.asr?Y.Asr:t>=this.dhuhr?Y.Dhuhr:t>=this.sunrise?Y.Sunrise:t>=this.fajr?Y.Fajr:Y.None}},{key:"nextPrayer",value:function(){var t=arguments.length>0&&void 0!==arguments[0]?arguments[0]:new Date;return t>=this.isha?Y.None:t>=this.maghrib?Y.Isha:t>=this.asr?Y.Maghrib:t>=this.dhuhr?Y.Asr:t>=this.sunrise?Y.Dhuhr:t>=this.fajr?Y.Sunrise:Y.Fajr}}]),t}();var x=i((function t(e){r(this,t);var n=d(e.date,1),a=(new q(e.coordinates,n,e.calculationParameters).fajr.getTime()-e.maghrib.getTime())/1e3;this.middleOfTheNight=f(g(e.maghrib,a/2)),this.lastThirdOfTheNight=f(g(e.maghrib,a*(2/3)))}));t.CalculationMethod=C,t.CalculationParameters=L,t.Coordinates=u,t.HighLatitudeRule=h,t.Madhab=o,t.PolarCircleResolution=S,t.Prayer=Y,t.PrayerTimes=q,t.Qibla=function(t){var e=new u(21.4225241,39.8261818),n=Math.sin(v(e.longitude)-v(t.longitude)),r=Math.cos(v(t.latitude))*Math.tan(v(e.latitude)),a=Math.sin(v(t.latitude))*Math.cos(v(e.longitude)-v(t.longitude));return w(p(Math.atan2(n,r-a)))},t.Rounding=l,t.Shafaq=A,t.SunnahTimes=x,Object.defineProperty(t,"__esModule",{value:!0})}));
//# sourceMappingURL=adhan.umd.min.js.map
;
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
;
(function (A) {
  "use strict";

  function normalizeSearch(value) {
    return A.localizeDigits(value, "en").normalize("NFKD").replace(/\p{M}|ـ/gu, "").replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").toLowerCase();
  }

  function rotationKey(text) {
    return normalizeSearch(text).replace(/[^\p{L}\p{N}]/gu, "");
  }

  function shuffled(items, random = Math.random) {
    const result = items.slice();
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  function uniqueTexts(items) {
    const keys = new Set();
    return items.filter(item => {
      const key = rotationKey(item.text);
      if (keys.has(key)) return false;
      keys.add(key);
      return true;
    });
  }

  function balanced(items) {
    const groups = new Map();
    for (const item of items) {
      if (!groups.has(item.category)) groups.set(item.category, []);
      groups.get(item.category).push(item);
    }
    let queues = shuffled([...groups.values()]).map(items => shuffled(items));
    const out = [];
    while (queues.length) {
      for (const queue of queues) out.push(queue.pop());
      queues = queues.filter(queue => queue.length);
    }
    return uniqueTexts(out);
  }

  // Each group has the same chance of leading, even with differently sized catalogs.
  function pickStart(items, recent, preferred = null, random = Math.random) {
    if (!items.length) return null;
    const preferredItems = items.filter(item => item.category === preferred);
    const pool = preferredItems.length ? preferredItems : items;
    const recentKeys = new Set(recent);
    const unseen = pool.filter(item => !recentKeys.has(rotationKey(item.text)));
    let eligible = unseen;
    if (!eligible.length) {
      const recency = new Map(recent.map((key, index) => [key, index]));
      const oldest = Math.max(...pool.map(item => recency.get(rotationKey(item.text))));
      eligible = pool.filter(item => recency.get(rotationKey(item.text)) === oldest);
    }
    const categories = [...new Set(eligible.map(item => item.category))];
    const category = categories[Math.floor(random() * categories.length)];
    const group = eligible.filter(item => item.category === category);
    return group[Math.floor(random() * group.length)];
  }

  const onDemand = new Set(["prayerDhikr", "mosque", "fasting", "seasonal", "occasions", "sleep"]);

  // The general pool deliberately excludes worship and date-specific occasions.
  function rotationFor(settings, date = new Date()) {
    const selected = settings.activeCategory;
    const enabled = category => Object.hasOwn(A.CATEGORIES, category) && settings.categories[category];
    if (enabled(selected) && !onDemand.has(selected)) {
      return { categories: [selected], preferred: null, ordered: Boolean(settings.ordered) };
    }
    const categories = ["general", "duas", "tasbih", "prophets", "names"].filter(enabled);
    const hour = date.getHours();
    const period = hour >= 3 && hour < 11 ? "morning" : hour >= 16 && hour < 23 ? "evening" : null;
    const preferred = selected === "auto" && period && enabled(period)
      && settings.completed?.[period] !== A.dateKey(date) ? period : null;
    if (preferred) categories.unshift(preferred);
    return { categories, preferred, ordered: false };
  }

  function hasCardEntries(settings, date = new Date()) {
    return rotationEntries(rotationFor(settings, date).categories).length > 0;
  }

  function rotationEntries(categories, explicit = false) {
    const items = A.collect(categories);
    if (explicit) return items;
    return items.filter(item => item.sourceKind !== "unreviewed").concat(A.personalEntries().filter(item => item.floating && categories.includes(item.category)));
  }

  const GENERAL_CYCLE_KEY = "azkar_general_cycle";

  function generalCycle(items, stored) {
    const completed = Number.isSafeInteger(stored?.completed) && stored.completed >= 0 ? stored.completed : 0;
    const seen = Array.isArray(stored?.seen) ? stored.seen : [];
    const keys = new Set(seen.map(id => A.findById(id)).filter(Boolean).map(item => rotationKey(item.text)));
    const distinct = uniqueTexts(items);
    const remaining = distinct.filter(item => !keys.has(rotationKey(item.text)));
    return { completed, seen, remaining, total: distinct.length, read: distinct.length - remaining.length };
  }

  function generalChoices(items, stored, previous) {
    const { remaining } = generalCycle(items, stored);
    const candidates = remaining.length ? remaining : uniqueTexts(items);
    const latest = previous || A.findById(stored?.last);
    if (!latest) return { candidates, starts: candidates };
    const differentText = candidates.filter(item => rotationKey(item.text) !== rotationKey(latest.text));
    const choices = differentText.length ? differentText : candidates;
    const differentCategory = choices.filter(item => item.category !== latest.category);
    return { candidates, starts: differentCategory.length ? differentCategory : choices };
  }

  function advanceGeneralCycle(settings, message, stored, now = Date.now()) {
    if (settings.activeCategory !== "all" || !Number.isSafeInteger(message.round)) return null;
    const items = rotationEntries(rotationFor(settings).categories);
    const current = A.findById(message.entryId);
    const cycle = generalCycle(items, stored);
    if (!current || message.round !== cycle.completed) return null;
    const key = rotationKey(current.text);
    const remaining = cycle.remaining.length ? cycle.remaining : uniqueTexts(items);
    if (!remaining.some(item => rotationKey(item.text) === key)) return null;
    const finished = remaining.length === 1;
    return {
      completed: cycle.completed + Number(finished),
      completedAt: finished ? now : stored?.completedAt ?? null,
      last: current.id,
      seen: finished ? [] : [...(cycle.remaining.length ? cycle.seen : []), current.id],
    };
  }

  function completedGeneralCount(message, stored) {
    if (!stored || !Number.isSafeInteger(message.round)) return null;
    if (message.round > stored.completed ||
        (message.round === stored.completed && !stored.seen?.includes(message.entryId))) return null;
    const count = A.findById(message.entryId)?.count;
    return count > 1 ? { ok: true, count, complete: true, cycle: stored } : null;
  }

  function entryTitle(item) {
    return item.title && rotationKey(item.title) !== rotationKey(item.text) ? item.title : "";
  }

  Object.assign(A, { normalizeSearch, rotationKey, shuffled, uniqueTexts, balanced, pickStart, rotationFor,
    rotationEntries, hasCardEntries, entryTitle, onDemand, GENERAL_CYCLE_KEY, generalCycle, generalChoices, advanceGeneralCycle,
    completedGeneralCount });
})(globalThis.AZKAR);
;
(function (A) {
  "use strict";

  // Surahs cited in the catalog. Keep the canonical verse limits here so a
  // misnumbered reference cannot produce a verse badge or open commentary.
  const surahs = {
    "البقرة": [2, 286], "آل عمران": [3, 200], "المائدة": [5, 120], "الأعراف": [7, 206],
    "التوبة": [9, 129], "يونس": [10, 109], "هود": [11, 123], "يوسف": [12, 111],
    "إبراهيم": [14, 52], "الإسراء": [17, 111], "الكهف": [18, 110], "طه": [20, 135],
    "الأنبياء": [21, 112], "المؤمنون": [23, 118], "الفرقان": [25, 77], "الشعراء": [26, 227],
    "النمل": [27, 93], "القصص": [28, 88], "الزخرف": [43, 89], "الحشر": [59, 24],
    "الممتحنة": [60, 13], "التحريم": [66, 12], "نوح": [71, 28],
    "الإخلاص": [112, 4], "الفلق": [113, 5], "الناس": [114, 6]
  };

  function quranReference(item) {
    if (item.sourceKind !== "quran") return null;
    const reference = A.localizeDigits(item.reference, "en").match(/^([^:·،,\d\n]+)[:·]\s*(\d+)(?:\s*[-–]\s*(\d+))?$/);
    if (!reference) return null;
    const surah = reference[1].trim();
    if (!Object.hasOwn(surahs, surah)) return null;
    const [surahNumber, lastAyah] = surahs[surah];
    const first = Number(reference[2]);
    const last = Number(reference[3] || first);
    if (!Number.isSafeInteger(first) || !Number.isSafeInteger(last) || first < 1 || last < first || last > lastAyah) return null;
    return { surah, surahNumber, first, last };
  }

  function verseParts(item) {
    const reference = quranReference(item);
    if (!reference) return null;
    const { first, last } = reference;
    const parts = item.text.trim().split(/\s*۝\s*/);
    if (parts.length !== last - first + 1 || parts.some(part => !part)) return null;
    if (item.verseNumbers && (parts.length !== item.verseNumbers.length ||
      parts.some((_, index) => item.verseNumbers[index] !== first + index))) return null;
    return parts.map((text, index) => ({ text, number: first + index }));
  }

  function readingText(item, language) {
    const parts = verseParts(item);
    if (!parts) return item.text.replaceAll("۝", "•");
    return parts.map(({ text, number }) => text + " (" + A.localizeDigits(number, language) + ")").join(" ");
  }

  function renderReadingText(target, item, language) {
    const parts = verseParts(item);
    // Aref Ruqaa omits these small Qur'anic stop signs. Keep the passage in one face.
    target.classList.toggle("azk-quran-stops", item.sourceKind === "quran" && /[\u06D6-\u06DC]/u.test(item.text));
    if (!parts) {
      target.textContent = readingText(item, language);
      return;
    }
    const nodes = [];
    for (let index = 0; index < parts.length; index++) {
      if (index) nodes.push(" ");
      const { text, number: verse } = parts[index];
      const number = A.localizeDigits(verse, language);
      const badge = document.createElement("span");
      badge.className = "azk-ayah-number";
      badge.dir = "ltr";
      badge.lang = language;
      badge.textContent = number;
      badge.title = language === "en" ? "Verse " + number : "الآية " + number;
      const ending = text.match(/\S+$/u)[0];
      const end = document.createElement("span");
      end.className = "azk-verse-end";
      end.append(ending + "\u00a0", badge);
      nodes.push(text.slice(0, -ending.length), end);
    }
    target.replaceChildren(...nodes);
  }

  function renderReference(target, reference, language) {
    const formatted = A.formatReference(reference, language);
    const parts = formatted.split(/(:|[0-9٠-٩]+(?:\s*[-–]\s*[0-9٠-٩]+|[a-z]\b)?)/i);
    target.replaceChildren(...parts.map((part, index) => {
      if (index % 2 === 0) return part;
      if (part === ":") {
        const separator = document.createElement("span");
        separator.className = "azk-reference-colon";
        separator.textContent = part;
        return separator;
      }
      const number = document.createElement("bdi");
      number.className = "azk-reference-number";
      number.dir = "ltr";
      number.textContent = part;
      return number;
    }));
    return Boolean(formatted);
  }

  Object.assign(A, { quranReference, readingText, renderReadingText, renderReference });
})(globalThis.AZKAR);
;
// Generated by tools/draw-icons.py from the original pen gestures.
(function (A) {
  "use strict";

  const names = [
    "general", "mosque", "bookmark", "bookmarkSolid", "display", "settings", "morning", "evening",
    "tasbih", "clock", "bell", "calendar", "brush", "panel", "heart", "search",
    "shuffle", "next", "prev", "copy", "close", "minimize", "info", "grow",
    "shrink", "resize", "down", "external", "focus", "globe", "keyboard", "sunset",
    "duas", "names", "sleep", "prayerDhikr", "prophets", "fasting", "language", "corner",
    "check", "plus", "home", "prayerFajr", "prayerSunrise", "prayerDhuhr", "prayerAsr", "prayerMaghrib",
    "prayerIsha", "library", "dhikrCard", "pauseReminders", "tools", "categories", "systemNotice", "friday",
    "mushaf", "readerClose", "readerInfo", "history", "verification", "seasonal", "occasions", "textStyle",
    "excerpt", "palette", "prayerSetup", "folderTags", "download", "refresh", "quickDhikr",
    "iconStyle", "dhikrAbout", "minus",
  ];
  const positions = new Map(names.map((name, index) => [name,
    "--ink-x:" + (index % 8) * 100 / 7 + "%;--ink-y:" + Math.floor(index / 8) * 100 / 9 + "%"
  ]));
  const corners = new Map([
    ["cornerTL", "none"], ["cornerTR", "flip-x"], ["cornerBR", "half-turn"], ["cornerBL", "flip-y"],
  ]);

  A.setIconTheme = function (root, settings, resolveAsset) {
    const clean = settings.iconStyle === "clean";
    root.dataset.guideIcons = clean ? "clean" : "painted";
    const atlas = settings.style === "telegram"
      ? (clean ? "paper-clean-mask.png" : "paper-ink-mask.png")
      : (clean ? "clean-mask.png" : "ink-mask.webp");
    root.style.setProperty("--ink-atlas", 'url("' + resolveAsset("assets/icons/" + atlas) + '")');
  };

  A.icon = function (name, appearance = "") {
    const corner = corners.get(name);
    const glyph = corner ? "corner" : name === "bookmark" && appearance === "filled" ? "bookmarkSolid" : name;
    const style = positions.get(glyph);
    if (!style) return "";
    const transform = corner ? ' data-ink-transform="' + corner + '"' : "";
    return '<span class="azk-icon" data-glyph="' + glyph + '" aria-hidden="true" style="--ink-grid:800% 1000%;' +
      style + '"' + transform + '></span>';
  };
})(globalThis.AZKAR);
;
(function (A) {
  "use strict";

  const SESSION_KEYS = Object.freeze({ morning: "azkar_session_morning", evening: "azkar_session_evening" });

  function savedCount(value) {
    const count = typeof value === "string" ? Number(value) : value;
    return Number.isSafeInteger(count) && count > 0 ? count : 0;
  }

  function readingSession(category, stored, today = A.dateKey()) {
    if (!Object.hasOwn(SESSION_KEYS, category)) return null;
    const entries = A.rotationEntries([category]);
    const index = stored?.date === today ? entries.findIndex(item => item.id === stored.entryId) : -1;
    const item = entries[Math.max(0, index)];
    const target = Math.max(1, item.count || 1);
    return {
      date: today, entryId: item.id, index: Math.max(0, index), length: entries.length,
      count: index >= 0 ? Math.min(target, savedCount(stored.count)) : 0,
      target, finished: index >= 0 && index === entries.length - 1 && stored.finished === true,
      started: index >= 0
    };
  }

  function changeSession(category, stored, action, expectedId, today = A.dateKey()) {
    const state = readingSession(category, stored, today);
    if (!state) return null;
    if (action === "restart") return readingSession(category, null, today);
    if (expectedId !== state.entryId || state.finished) return state;
    if (action === "start") return { ...state, started: true };
    if (action === "count") {
      if (state.target <= 1 || state.count >= state.target) return state;
      if (state.count + 1 < state.target) return { ...state, count: state.count + 1, started: true };
    }
    if (action === "next" && state.target > 1 && state.count < state.target) return state;
    const step = action === "next" || action === "count" ? 1 : action === "previous" ? -1 : 0;
    if (!step || state.index + step < 0) return state;
    if (state.index + step === state.length) return { ...state, count: state.target, finished: true, started: true };
    const item = A.rotationEntries([category])[state.index + step];
    return readingSession(category, { date: today, entryId: item.id }, today);
  }

  const READING_HISTORY_KEY = "azkar_reading_history";

  const FLOATING_PROGRESS_KEY = "azkar_floating_progress";

  function floatingProgress(record, date = A.dateKey()) {
    if (record?.date !== date) return {};
    return Object.fromEntries(Object.entries(record.entries || {}).flatMap(([id, saved]) => {
      const count = savedCount(saved);
      const target = A.findById(id)?.count;
      return count > 0 && count < target ? [[id, count]] : [];
    }));
  }

  function countFloating(entryId, expected, record, history, date = A.dateKey()) {
    const item = A.findById(entryId);
    if (!item || !(item.count > 1) || !Number.isInteger(expected) || expected < 0 || expected >= item.count) return { ok: false };
    const entries = floatingProgress(record, date);
    const previous = entries[entryId] || 0;
    // A second tab may have finished the same set while this request was queued.
    if (!previous && expected > 0) {
      const readings = history?.[date];
      return Array.isArray(readings) && readings.includes(entryId) ? { ok: true, count: item.count, complete: true } : { ok: false };
    }
    const count = previous + 1;
    const complete = count >= item.count;
    delete entries[entryId];
    if (!complete) entries[entryId] = count;
    const patch = { [FLOATING_PROGRESS_KEY]: { date, entries } };
    if (complete) patch[READING_HISTORY_KEY] = recordReading(history, entryId, date);
    return { ok: true, count, complete, patch };
  }

  function resumeFloating(items, record, date = A.dateKey()) {
    const entries = Object.keys(floatingProgress(record, date)).reverse();
    return entries.find(id => items.some(item => item.id === id && item.count > 1));
  }

  function readingWeek(history, end = new Date()) {
    const day = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 6, 12);
    return Array.from({ length: 7 }, () => {
      const date = A.dateKey(day);
      const ids = Array.isArray(history?.[date]) ? history[date] : [];
      const entries = [...new Set(ids)].map(A.findById).filter(Boolean);
      day.setDate(day.getDate() + 1);
      return { date, count: entries.length, entries };
    });
  }

  function pruneReadingHistory(history, date = A.dateKey()) {
    const records = history || {};
    const end = new Date(date + "T12:00:00");
    const cutoff = A.dateKey(new Date(end.getFullYear(), end.getMonth(), end.getDate() - 6, 12));
    const retained = Object.entries(records).filter(([day, ids]) =>
      /^\d{4}-\d{2}-\d{2}$/.test(day) && day >= cutoff && day <= date && Array.isArray(ids) && ids.length
    );
    return retained.length === Object.keys(records).length ? records : Object.fromEntries(retained);
  }

  function sessionReadCount(category, history, date = A.dateKey()) {
    const ids = new Set(Array.isArray(history?.[date]) ? history[date] : []);
    return A.rotationEntries([category]).filter(item => ids.has(item.id)).length;
  }

  function recordReading(history, entryId, date = A.dateKey()) {
    const retained = pruneReadingHistory(history, date);
    const entries = retained[date] || [];
    if (!A.findById(entryId) || entries.includes(entryId)) return retained;
    return { ...retained, [date]: [...entries, entryId] };
  }

  function nextReadingDay(date = new Date()) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime();
  }

  function staleReadingProgress(records, today = A.dateKey()) {
    return [FLOATING_PROGRESS_KEY, ...Object.values(SESSION_KEYS)]
      .filter(key => records[key] && records[key].date !== today);
  }

  function watchReadingDay(onChange) {
    let date = A.dateKey();
    let timer;
    function check() {
      clearTimeout(timer);
      const today = A.dateKey();
      if (today !== date) {
        date = today;
        onChange();
      }
      timer = setTimeout(check, Math.max(20, nextReadingDay() - Date.now() + 20));
    }
    window.addEventListener("focus", check);
    window.addEventListener("pageshow", check);
    document.addEventListener("visibilitychange", check);
    check();
  }

  function completedReading(before, after, action, expectedId) {
    if (!before || !after || before.finished || expectedId !== before.entryId) return false;
    if (action === "count") {
      return before.target > 1 && before.count === before.target - 1 && (after.entryId !== before.entryId || after.finished);
    }
    return action === "next" && before.target === 1 && (after.finished || after.entryId !== before.entryId);
  }

  function dailySessionCategory(settings, now = new Date()) {
    const times = settings.prayerEnabled ? A.prayerTimingsForDate(settings, now) : null;
    const fajr = A.prayerTimeToTs(times?.Fajr, now);
    const asr = A.prayerTimeToTs(times?.Asr, now);
    if (fajr && asr && fajr < asr) return now.getTime() >= fajr && now.getTime() < asr ? "morning" : "evening";
    return now.getHours() >= 5 && now.getHours() < 16 ? "morning" : "evening";
  }

  Object.assign(A, { SESSION_KEYS, READING_HISTORY_KEY, FLOATING_PROGRESS_KEY, floatingProgress, countFloating, resumeFloating, readingSession, changeSession, recordReading, readingWeek, sessionReadCount, pruneReadingHistory, nextReadingDay, staleReadingProgress, watchReadingDay, completedReading, dailySessionCategory });
})(globalThis.AZKAR);
;
(function (global) {
  "use strict";

  global.AZKAR ||= {};
  const VERSES = 6236;
  const PAGES = 604;
  const STORAGE_KEY = "azkar_mushaf_position";
  const BOOKMARK_KEY = "azkar_mushaf_bookmark";
  const ZOOM_LEVELS = [0.86, 1, 1.16, 1.34, 1.56];

  function indexFor(boundaries, verse) {
    let start = 0;
    let end = boundaries.length;
    while (end - start > 1) {
      const mid = Math.floor((start + end) / 2);
      if (boundaries[mid] > verse) end = mid;
      else start = mid;
    }
    return start;
  }

  function parseCorpus(text, metadata) {
    if (metadata?.surahs?.length !== 114 || metadata.pages?.length !== PAGES || metadata.juz?.length !== 30) {
      throw new Error("Invalid Mushaf index");
    }
    const lines = text.split(/\r?\n/u).filter(line => line && !line.startsWith("#"));
    if (lines.length !== VERSES) throw new Error("Incomplete Mushaf text");
    const verses = [];
    const surahs = metadata.surahs.map(([name, transliteration, length], index) => {
      const start = verses.length;
      if (!name || !transliteration || !Number.isInteger(length) || length < 1) throw new Error("Invalid surah");
      for (let number = 1; number <= length; number++) {
        const key = `${index + 1}|${number}|`;
        const line = lines[verses.length];
        if (!line?.startsWith(key) || line.length === key.length) throw new Error("Invalid ayah order");
        const chapter = index + 1;
        let reading = line.slice(key.length);
        let basmala = "";
        if (number === 1 && chapter !== 1 && chapter !== 9) {
          const opening = /^(\S+ \S+ \S+ \S+) (\S.*)$/u.exec(reading);
          const canonical = verses[0].text;
          const expected = chapter === 95 || chapter === 97 ? canonical.replace("بِ", "بِّ") : canonical;
          if (!opening || opening[1] !== expected) throw new Error("Invalid surah opening");
          [, basmala, reading] = opening;
        }
        verses.push({ chapter, number, text: reading, basmala });
      }
      return { name, transliteration, start };
    });
    if (verses.length !== VERSES) throw new Error("Invalid ayah count");
    for (const boundaries of [metadata.pages, metadata.juz]) {
      if (boundaries[0] !== 0 || boundaries.some((x, i) => !Number.isInteger(x) || x < 0 || x >= VERSES || (i && x <= boundaries[i - 1]))) {
        throw new Error("Invalid Mushaf pagination");
      }
    }
    if (metadata.sajdahs?.length !== 15 || new Set(metadata.sajdahs).size !== 15 ||
        metadata.sajdahs.some(offset => !verses[offset]?.text.includes("۩"))) {
      throw new Error("Invalid Mushaf prostration index");
    }
    return { surahs, verses, pages: metadata.pages, juz: metadata.juz, sajdahs: new Set(metadata.sajdahs) };
  }

  const validOffset = offset => Number.isInteger(offset) && offset >= 0 && offset < VERSES;

  function position(value) {
    return {
      ayah: validOffset(value?.ayah) ? value.ayah : 0,
      bookmark: validOffset(value?.bookmark) ? value.bookmark : null,
      mode: value?.mode === "verse" ? "verse" : "page",
      scale: Number.isInteger(value?.scale) && ZOOM_LEVELS[value.scale] ? value.scale : 1,
      tajweed: value?.tajweed === true
    };
  }

  function readingBookmark(records) {
    const offset = records[BOOKMARK_KEY];
    if (offset === undefined) return position(records[STORAGE_KEY]).bookmark;
    return validOffset(offset) ? offset : null;
  }

  function parsePage(raw) {
    const value = global.AZKAR.localizeDigits(raw, "en").trim();
    if (!/^\d{1,3}$/.test(value)) return null;
    const number = Number(value);
    return number > 0 && number <= PAGES ? number - 1 : null;
  }

  function reviewKey(value) {
    return value.toLowerCase().normalize("NFKD").replace(/\p{M}|ـ/gu, "").replace(/[أإآٱ]/g, "ا")
      .replace(/ى/g, "ي").replace(/[^\p{L}\p{N}]+/gu, "");
  }

  async function sha256(text) {
    const bytes = new TextEncoder().encode(text);
    const hash = await global.crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
  }

  global.AZKAR.mushaf = { VERSES, PAGES, STORAGE_KEY, BOOKMARK_KEY, ZOOM_LEVELS, indexFor, parseCorpus, position, readingBookmark, parsePage, reviewKey, sha256 };
})(globalThis);
;
(function (A) {
  "use strict";

  // Al-Mukhtasar, Tafsir Center for Quranic Studies, CC BY 4.0.
  // These Arabic and English passages were selected verbatim from QuranTafseer.
  // See ../assets/licenses/al-mukhtasar.txt for the pinned source and terms.
  const passages = {
    "2:127": ["واذكر - أيها النبي - حين كان يرفع إبراهيم وإسماعيل _أسس الكعبة_، وهما يقولان - في خضوع وتذلل -: ربنا تقبل منا أعمالنا - ومنها بناء هذا البيت- إنك أنت السميع لدعائنا، العليم بنياتنا وأعمالنا.", "Remember, O Prophet, when Abraham and Ishmael were raising the foundations of the Kaaba. As they did so, they asked with humility for Allah to accept all they did, including building the Kaaba. Allah hears what we say and knows our intentions and everything that we do."],
    "2:186": ["وإذا سألك - أيها النبي - عبادي عن قربي وإجابتي لدعائهم؛ فإني قريب منهم، عالم بأحوالهم، سامع لدعائهم، فلا يحتاجون إلى وسطاء، ولا إلى رفع أصواتهم، أُجيب دعوة الداعي إذا دعاني مخلصًا في دعائه، _فلينقادوا لي_ ولأوامري، وليثبتوا على إيمانهم؛ فإن ذلك أنفع وسيلة لإجابتي، لعلهم يسلكون بذلك سبيل الرشد في شؤونهم الدينية والدنيوية.", "If they ask you, O Prophet, about how close Allah is and about His answering of prayers, Allah is close to them and knows everything about them. He hears their prayer, and they do not need intermediaries or to raise their voices. Allah responds to the call of whoever calls Him sincerely, praying to Him; so, let them be devoted to Him and His sacred law, firm in their faith, as that is the best route to Allah’s response – perhaps in that way they might be rightly guided in worldly and sacred matters."],
    "2:201": ["وفريق من الناس مؤمن بالله يؤمن بالآخرة، فيسأل ربه _نعيم الدنيا والعمل الصالح_ فيها، كما يسأله الفوز _بالجنة_ والسلامة من عذاب النار.", "Yet there is another group of people who have faith in Allah and the Afterlife who ask their Lord for blessing in this world and the ability to do good, just as they ask Him for entry into Paradise and safety from the punishment of the fire of Hell."],
    "2:250": ["ولما _خرجوا ظاهرين_ لجالوت وجنوده توجهوا إلى الله بالدعاء قائلين: ربنا صُبَّ على قلوبنا الصبر صبًّا، وثبت أقدامنا حتى لا نَفِرّ ولا ننهزم أمام عدونا، وانصرنا بقوتك وتأييدك على القوم الكافرين.", "When they came out to face Goliath and his army, they prayed to Allah, saying: Our Lord, grant us patience in our hearts, make our feet firm so that we do not flee or lose courage before our enemies, and give us Your assistance and support against the disbelieving people."],
    "2:255": ["الله الذي لا إله يُعبد بحقٍّ إلا هو وحده دون سواه، الحي حياة كاملة لا موت فيها ولا نقص، القيوم الذي قام بنفسه فاستغنى عن جميع خلقه، وبه قامت جميع المخلوقات فلا تستغني عنه في كل أحوالها، لا يأخذه _نعاس_ ولا نوم؛ لكمال حياته وقيوميته، له وحده ملك ما في السماوات وما في الأرض، لا يملك أحد أن يشفع عنده لأحد إلا بعد إذنه ورضاه، يعلم ما مضى من أمور خلقه مما وقع، وما يستقبلونه مما لم يقع، ولا يحيطون بشيء من علمه تعالى إلا بما شاء أن يطلعهم عليه، أحاط كرسيه - وهو: _موضع قَدَمي الرب_ - بالسماوات والأرض على سَعَتِهما وعِظَمِهما، _ولا يُثْقِلُه أو يشق عليه_ حفظهما، وهو العَليُّ بذاته وقَدْرِه وقَهْرِه، العظيم في ملكه وسلطانه.", "Allah is the One Who alone deserves to be worshipped. He is the One who lives perfectly without any death or deficiency. He exists by Himself and is not in need of any of His creation. The creation only exists through Him and is always in need of Him. Drowsiness or sleep does not come upon Him due to the perfection of His life and existence. He alone controls the heavens and the earth. No one can intercede before Him without His acceptance and permission. He knows what has happened in the past and what will happen in the future. The creation has no share in His knowledge unless He wills to grant them some of it. His Throne covers the vastness of the heavens and the earth. It is not difficult for Him to preserve the heaven and the earth. He is High in His essence and attributes and Great in His dominion and authority."],
    "2:286": ["لا يكلف الله نفسًا إلا _ما تطيق_ من الأعمال؛ لأن دين الله مبني على اليسر فلا مشقة فيه، فمن كسب خيرًا فله ثواب ما عمل لا يُنْقَصُ منه شيء، ومن كسب شرًّا فعليه جزاء ما اكتسب من ذنب لا يحمله عنه غيره. وقال الرسول والمؤمنون: ربنا لا _تعاقبنا_ إن نسينا أو أخطأنا في فعل أو قول بلا قصد منا، ربنا ولا _تكلِّفنا_ ما يشق علينا ولا نطيقه، كما _كلَّفت_ من قبلنا ممن عاقبتهم على ظلمهم كاليهود، ولا تحمِّلنا ما يشق علينا ولا نطيقه من الأوامر والنواهي، _وتجاوز_ عن ذنوبنا، واغفر لنا، وارحمنا بفضلك، أنت _ولينا وناصرنا_ فانصرنا على القوم الكافرين.", "Allah only burdens a person with actions that he is able to do. Allah’s religion is based on ease and not difficulty. If any person does good, he will receive the reward for it in full. If any person does evil, he will receive the punishment for the sin he committed and no one will carry it for him. The Messenger and the believers said, ‘O Lord, do not punish us if we forget or make a mistake in doing something or saying something unintentionally. O Lord, do not burden us with that which is difficult for us and which we are unable to do as you had tasked those before us who were punished for their wrongs. Do not give us such instructions and prohibitions which are difficult for us and which we are unable to fulfil. By Your grace, overlook our sins, forgive us and have mercy on us. You are our guardian and helper, so give us victory over the disbelievers’."],
    "3:8": ["وهؤلاء الراسخون يقولون: ربنا لا _تُمِل_ قلوبنا عن الحق بعد أن هديتنا إليه، وسلِّمنا مما أصاب المنحرفين المائلين عن الحق، وهب لنا رحمة واسعة من عندك تهدي بها قلوبنا، وتعصمنا بها من الضلال، إنك - يا ربنا - الوهاب _كثير العطاء_.", "The ones firm in knowledge say, ‘O Lord, do not let our hearts move away from the truth after you have shown it to us. Save us from what happened to those who moved away from the truth. Give us, from Your vast mercy, that which will guide our hearts and protect us from misguidance. Our Lord, You are the One who gives much’."],
    "3:38": ["_عند ذلك_ الذي رآه زكريا من رزق الله تعالى لمريم بنت عمران على غير المعتاد من سُننه تعالى في الرزق؛ رجا أن يرزقه الله ولدًا مع الحال التي هو عليها من تقدم سنِّه وعُقْم امرأته، فقال: يا رب، هب لي _ولدًا طيبًا_، إنك سميعٌ لدعاء من دعاك، مجيب له.", "When Zachariah saw the food that Allah was miraculously giving to Mary, he became hopeful that Allah would give him a child despite being very old and his wife being unable to bear children. He said: O Lord, give me a good child. You hear the prayer of the person who prays to You and You know his condition."],
    "3:53": ["وقال الحواريون كذلك: ربنا آمنا بما أنزلت من الإنجيل، واتبعنا عيسى عليه السلام، فاجعلنا مع الشاهدين بالحق الذين آمنوا بك وبرسلك.", "The disciples also said: Our Lord, we have believed in the Gospel that you revealed and we have followed the messenger, Jesus (peace be upon him), so make us of those who are witnesses to the truth and who have faith in You and Your messengers."],
    "3:147": ["وما كان قول هؤلاء الصابرين لمَّا نزل بهم هذا البلاء إلا أن قالوا: ربنا اغفر لنا ذنوبنا _وتجاوُزَنا_ الحدود في أمرنا، وثبت أقدامنا عند ملاقاة عدونا، وانصرنا على القوم الكافرين بك.", "When they were given these trials, these patient people asked Allah to forgive them for their disobedience and for overstepping the limits in what they did, to make their feet firm when they meet their enemy, and to help them against those who disbelieved in Him."],
    "3:173": ["الذين قال لهم بعض المشركين: إن قريشًا بقيادة أبي سفيان قد جمعوا لكم جموعًا كثيرة لقتالكم والقضاء عليكم، _فاحذروهم_ واتقوا لقاءهم، فزادهم هذا الكلام والتخويف _تصديقًا_ بالله وثقة بوعده، فخرجوا إلى لقائهم وهم يقولون: _يكفينا_ الله تعالى، وهو نِعْمَ من نفوِّض إليه أمرنا.", "Some of the idolaters said to them that the Quraysh, led by Abū Sufyān, had come together in great numbers to fight against them and to finish them off, warning them against meeting them. But their words and attempts to scare them only increased their reliance on Allah and their trust in His promise. So they went out to meet them, saying that Allah was enough for them and that He is the best Protector, while committing their lives to Him."],
    "5:114": ["فأجاب عيسى طلبهم، ودعا الله قائلًا: ربنا أنزل علينا مائدةَ طعامٍ نتخذ من يوم نزولها عيدًا نعظمه شكرًا لك، للأحياء منا اليوم، ومن يجيء بعدنا منا وتكون _علامة وبرهانًا_ على وحدانيتك، وعلى صدق ما بُعِثْتُ به، وارزقنا رزقًا يعيننا على عبادتك، وأنت - يا ربنا - خير الرازقين.", "Jesus gave in to their request and prayed to Allah saying, ‘Our Lord, send down to us a table of food, so that we can hold a festival on the day it comes down in order to honour You out of gratitude. It will also be a sign and proof of Your Oneness and of the truth of what I have been sent with. Give us such provision that will help us worship You. You, O our Lord, are the best provider’."],
    "7:23": ["قال آدم وحواء: يا ربنا، ظلمنا أنفسنا بارتكاب ما نهيتنا عنه من الأكل من الشجرة، وإن لم تغفر لنا ذنوبنا وترحمنا برحمتك، لنكوننَّ من الخاسرين بإضاعتنا حظنا في الدنيا والآخرة.", "Adam and Eve said: 'O our Lord! We have wronged ourselves by doing what You forbade us from, and surely If You do not forgive us and have mercy on us we will be amongst the losers, losing our share of the worldly life and Hereafter.'"],
    "7:89": ["_قد اختلقنا_ على الله كذبًا إن نحن اعتقدنا ما أنتم عليه من شرك وكفر بعد أن سلَّمَنا الله بفضله منه، وما يصح ولا يستقيم لنا أن نرجع إلى ملَّتكم الباطلة إلا أن يشاء الله ربنا، لخضوع الجميع لمشيئته سبحانه، أحاط ربنا بعلم كل شيء، لا يخفى عليه منه شيء، على الله وحده اعتمدنا ليثبتنا على الصراط المستقيم، ويعصمنا من طرق الجحيم، يا ربنا، احكم بيننا وبين قومنا الكافرين بالحق، فانصر صاحب الحق المظلوم على الظالم المعاند، فأنت - يا ربنا - خير الحاكمين.", "'If we follow what you believe of disbelief and polytheism after we have been saved from it by Allah’s grace, we would have invented a lie against Him. It would not be appropriate or right for us to return to your false religion unless Allah wills us to do so – as we will do whatever He wills. Allah surrounds everything in knowledge, and so He knows what is right for His slaves. Nothing is hidden from Him. We put our trust in Allah alone, so He will make us firm on the right path and protect us from the ways leading to Hell. O our Lord! Judge between us and these disbelieving people with the truth, and help those who hold to the truth and those who are wronged against those who are wrongdoers. You O Lord are the best of Judges.'."],
    "7:126": ["ولست _تنكر منا وتجد علينا_ - يا فرعون - إلا تصديقنا بآيات ربنا لَمَّا جاءتنا على يد موسى، فإن كان هذا ذنبًا يُعَابُ به فهو ذنبنا، ثم توجهوا إلى الله بالدعاء قائلين في تضرع: يا ربنا، _صُبَّ_ علينا الصبر حتى _يغمرنا_ لنثبت على الحق، وأَمِتْنَا مسلمين لك، منقادين لأمرك، متبعين لرسولك.", "'You are only finding fault in us because we had faith in the signs of our Lord when they came to us through Moses. If this is our crime, then we stand firmly by it.' Then they turned to Allah in prayer: 'O our Lord! Pour upon us patience so that we will be able to stand firmly for the truth and let us die in a state of surrendering in devotion to You, doing as You command, and following Your Messenger.'"],
    "7:155": ["واصطفى موسى سبعين رجلًا من خيار قومه ليعتذروا إلى ربهم مما فعله سفهاؤهم من عبادة العجل، ووعدهم الله ميقاتًا يحضرون فيه، فلما حضروا تجرؤوا على الله، وطلبوا من موسى أن يريهم الله عيانًا، فأخذتهم الزلزلة فصعقوا من هولها وهلكوا، فتضرَّع موسى إلى ربه، فقال: يا رب، لو شئت إهلاكهم وإهلاكي معهم من قبل مجيئهم لأهلكتهم، أتهلكنا بسبب ما فعله _خفاف العقول منا_؟ فما قام به قومي من عبادة العجل ما هو إلا ابتلاء واختبار تضل به من تشاء، وتهدي من تشاء، أنت متولي أمرنا فاغفر لنا ذنوبنا، وارحمنا برحمتك الواسعة، وأنت خير من غفر ذنبًا، وعفا عن إثم.", "Moses chose seventy of the best men among his people to ask for forgiveness for what the foolish among them had done in worshipping the calf. Allah appointed a time and place for them, though when they reached there they became bold and asked Moses to let them see Allah with their eyes. So an earthquake seized them, and they were struck down and killed by the strength of it. So Moses begged his Lord, saying: 'O Lord, if You had willed to destroy them and myself before they had come to You, You could have done so. Would You destroy us because of what the foolish amongst us have done. What my people have done in worshipping the calf, was only a trial and test by which You led astray whom You willed, and guided whom you willed. You are our Protector, so forgive us our sins, and have mercy on us, for You are the best of those who forgive and overlook.'"],
    "9:129": ["فإن أعرضوا عنك، ولم يؤمنوا بما جئت به، فقل لهم - أيها الرسول -: _يكفيني_ الله الذي لا معبود بحقٍّ سواه، عليه وحده اعتمدت، وهو سبحانه رب العرش العظيم.", "If they reject you O Messenger, not believing in what you come with, then say: 'Allah is sufficient for me, there is nothing worthy of worship except Him. I rely on Him alone, and He, Glory be to Him, is the Lord of the Great Throne.'"],
    "10:85": ["فأجابوا موسى عليه السلام، فقالوا: على الله وحده توكلنا، ربنا لا تسلط علينا الظالمين، فيفتنونا عن ديننا بالتعذيب والقتل والإغراء.", "They responded to Moses (peace be upon him) and said to him: In Allah alone we place our trust. O our Lord, do not give the wrongdoers power over us because they will try to take us away from our religion by inflicting punishments on us, by killing us and by tempting us."],
    "10:86": ["_وخلِّصنا_ برحمتك - ربنا - من أيدي قوم فرعون الكافرين، فقد استعبدونا وآذونا بالتعذيب والقتل.", "Rescue us through Your mercy, O our Lord, from the hands of the people of Pharaoh who are disbelievers, because they have made us into slaves and have harmed us by inflicting punishments on us and by killing us."],
    "11:47": ["قال نوح عليه السلام: رب، _إني ألتجئ وأعتصم بك_ من أن أسألك ما لا علم لي به، وإن لم تغفر لي ذنبي، وترحمني برحمتك، أكن من الخاسرين الذين خسروا حظوظهم في الآخرة.", "Noah (peace be upon him) asked his Lord to help him by preventing him from asking Him for what he had no knowledge about. He said that if Allah did not forgive him his sin, and have mercy on him, then he would be among the losers who lost their share in the Afterlife."],
    "12:101": ["ثم دعا يوسف ربه، فقال: يا رب، قد أعطيتني من ملك مصر، وعلّمتني من _تعبير الرؤى_، يا خالق السماوات والأرض ومبدعهما على غير مثال سابق، أنت متولي جميع أموري في الحياة الدنيا، ومتولي جميعها في الآخرة، اقبضني عند انتهاء أجلي مسلمًا، وألحقني بالأنبياء الصالحين من آبائي وغيرهم في الفردوس الأعلى من الجنة.", "Then Joseph called upon his Lord, saying that He had given him power in Egypt and had taught him the interpretation of dreams; and that He is the Creator of the heavens and the earth, originating them when there was nothing like them, the Protector of all his affairs in the life of this world and the Protector of all of them in the Afterlife. Joseph asked Him to take his soul at the end of his life whilst being in a state of submission to God, and to join him with the righteous prophets from his fathers and others in the highest level of Paradise."],
    "14:40": ["يا رب، اجعلني مؤديًا للصلاة على أكمل وجه، واجعل ذريتي ممن يؤديها كذلك، يا ربنا، وأجب دعائي واجعله مقبولًا عندك.", "O Lord, make me able to perform my prayer with perfection, and make my descendants people who do that also. Our Lord, answer and accept our prayer."],
    "14:41": ["ربنا، اغفر لي ذنوبي، واغفر ذنوب والديَّ (قالها قبل أن يعلم أن أباه عدو لله، فلما تبين له أنه عدو لله تبرأ منه)، واغفر للمؤمنين ذنوبهم يوم يقوم الناس لحسابهم أمام ربهم.", "“Our Lord, forgive me my sins, and forgive the sins of my father (he said that before he knew that his father was an enemy of Allah. When it became clear to him that his father was Allah’s enemy, he repudiated his father). And forgive the sins of the believers on the day that mankind goes forth to be taken to account in front of their Lord.”"],
    "17:80": ["وقل - أيها الرسول -: رب، اجعل مداخلي ومخارجي كلها في طاعتك وعلى مرضاتك، واجعل لي من _عندك حجة ظاهرة تنصرني_ بها على عدوي.", "And say, O Messenger: O my Lord, make all my entrances and exits in Your obedience and for Your pleasure. And give me from Yourself a clear proof through which You help me against my enemy."],
    "18:10": ["اذكر - أيها الرسول - حين _التجأ_ الشبان المؤمنون إلى الكهف فرارًا بدينهم، فقالوا في دعائهم لربهم: ربنا، أعطنا من _عندك_ رحمة بأن تغفر ذنوبنا، وتنجينا من أعدائنا، واجعل لنا من أمرِ الهجرة عن الكفار، والإيمانِ، _اهتداءً_ إلى طريق الحق وسدادًا.", "Remember, O Messenger, when the believing youngsters took refuge in the cave, fleeing with their religion. Then they said in their supplication to their Lord: Our Lord, give us mercy from Yourself, by forgiving our sins and saving us from our enemies, and grant us guidance towards the right path and correctness in the matter of migrating from the disbelievers and in faith."],
    "20:25": ["قال موسى عليه السلام: رب، وسّع لي صدري لأتحمّل الأذى.", "Moses (peace be upon him) said: Lord, expand my breast for me so that I can bear the difficulty."],
    "20:26": ["وسهّل لي أمري.", "Make my task easy."],
    "20:27": ["_وأقدرني_ على النطق بالفصيح من الكلام.", "Give me the ability to speak eloquently."],
    "20:28": ["_ليفهموا_ كلامي إذا بلّغتهم رسالتك.", "So that they understand my speech when I convey Your message to them."],
    "20:114": ["فتعالى الله وتقدّس وجَلَّ، الملك الذي له ملك كل شيء، الذي هو حق وقوله حق، تعالى عما يصفه به المشركون، _ولا تسرع_ - أيها الرسول - بقراءة القرآن مع جبريل قبل أن ينهي إليك إبلاغه، وقل: رب زدني علمًا إلى ما علّمتني.", "Allah is High above and Exalted from what the idolaters describe Him with of deficiencies and from what they attribute as partners to Him. He is the Majestic King, to whom belongs the kingdom of everything, and who is the Truth and speaks the truth. Do not hasten, O Messenger, in reciting the Qur’ān with Gabriel before it is completely conveyed to you, and say: O Lord, increase me in knowledge, on top of what You have already taught me."],
    "21:83": ["واذكر - أيها الرسول - قصة أيوب عليه السلام، إذ دعا ربه سبحانه حين أصابه البلاء قائلًا: يا رب، إني _أُصِبْت بالمرض_ وفَقْدِ الأهل، وأنت أرحم الراحمين جميعًا، فاصرف عنّي ما أصابني من ذلك.", "O Messenger! Mention the story of Job, when he prayed to his Lord at the time of affliction, saying, “O my Lord! I have been afflicted with an illness and loss of family, yet you are the most merciful from all those who show mercy, so remove the afflictions that have befallen me.”"],
    "21:87": ["واذكر - أيها الرسول - قصة _صاحب الحوت_ يونس عليه السلام، إذ ذهب دون إذن من ربه مغاضبًا قومه لتماديهم في العصيان، فظن أننا لن _نُضَيِّق_ عليه؛ بعقابه على ذهابه، فابتُلِي بشدة الضيق والحبس حين التقمه الحوت، فدعا في ظلمات بطن الحوت والبحر والليل؛ مُقرًّا بذنبه تائبًا إلى الله منه، فقال: لا معبود بحق غيرك، تنزهتَ وتقدستَ، إني كنت من الظالمين.", "O Messenger! Also mention the story of the Companion of the Whale: Jonah (peace be upon him), when he went away without the permission of his Lord, angry with his people for their insistence on sin. He thought I would not constrain him by punishing him for his hurrying away; and so he was afflicted with a severe form of constraint and imprisonment when the Whale swallowed him. He then called out in the darknesses of the belly of the Whale, the ocean and the night, acknowledging his error and repenting to Allah for it, saying, “There is no true deity except You, You are glorified of all faults and sanctified. Indeed, I was one of the wrongdoers.”"],
    "21:89": ["واذكر - أيها الرسول - قصة زكريا عليه السلام إذ دعا ربه سبحانه قائلًا: رب، لا تتركني _منفردًا لا ولد لي_، وأنت خير الباقين، فارزقني ولدًا يبقى بعدي.", "O Messenger! Also mention the story of Zechariah (peace be upon him), when he prayed to his Lord saying, “O my Lord! Do not leave me alone without any children. You are the best of the living, so grant me a child that lives after me.”"],
    "23:97": ["وقل: رب أعتصم بك من _نَزَغَات الشياطين ووساوسهم_.", "And say: “O Lord, I seek protection in You against the evil suggestions of the satans and their whisperings."],
    "23:98": ["وأعوذ بك رب أن يحضروني في شيء من أموري.", "And I seek refuge in You that they should be present with me in any of my affairs”."],
    "23:109": ["إنه كان فريق من عبادي الذين آمنوا بي يقولون: ربنا آمنا بك فاغفر لنا ذنوبنا، وارحمنا برحمتك، وأنت خير الراحمين.", "There was a group of My servants who believed in Me, saying: ‘Our Lord, we have believed in You, so forgive our sins and grant us Your mercy, and You are the best of those who show mercy’"],
    "23:118": ["وقل - أيها الرسول -: رب اغفر لي ذنوبي، وارحمني برحمتك وأنت خير من رحم ذا ذنبٍ، فقبل توبته.", "Say - O Messenger: “O Lord, forgive my sins, grant me Your mercy, and You are the best of those who show mercy”."],
    "25:74": ["والذين يقولون في دعائهم لربهم: ربنا، _أعطنا_ من أزواجنا، ومن أولادنا من يكون قرة عين لنا لتقواه واستقامته على الحق، وصَيِّرنا للمتقين أئمة في الحق يُقْتَدى بنا.", "Those who say in their prayer to their Lord: Our Lord, give us from our spouses and offspring those who will be the coolness of our eyes due to their piety and steadfastness on the truth. Make us leaders in truth who are emulated by those who are mindful of You."],
    "26:83": ["قال إبراهيم داعيًا ربه: رب أعطني _فقهًا في الدين_، وألحقني بالصالحين من الأنبياء قبلي بأن تدخلني الجنة معهم.", "Abraham, supplicating to his Lord, said, “O my Lord! Grant me a deep understanding of religion and join me up with the pious prophets who came before me, by entering me into paradise with them.”"],
    "27:19": ["فلما سمع سليمان كلامها تبسّم ضاحكًا من قولها هذا، وقال داعيًا ربه سبحانه: ربّ _وفقني وألهمني_ أن أشكر نعمتك التي أنعمت بها عليّ وعلى والديَّ، ووفقني أن أعمل عملًا صالحًا ترتضيه، وأدخلني برحمتك في جملة عبادك الصالحين.", "When Solomon heard it saying this, he smiled due to this statement of his and he said, calling unto his Lord: “O Lord, enable me and inspire me to be grateful for Your favour which You gave to me and My parents, and enable me to do good actions which please you, and enter me amongst Your righteous servants”."],
    "28:24": ["فرحمهما فسقى لهما أغنامهما، ثم _انصرف_ إلى الظل فاستراح فيه، ودعا ربه بالتعريض بحاجته، فقال: رب إني لما أنزلت إليّ من أي خير _محتاجٌ_.", "So he felt pity for them and watered their livestock for them. He then took shelter in the shade and rested there, beseeching Allah and presenting his need to him, saying, “O my Lord! Indeed I am for any and every goodness you send down to me in dire need for and it is my only recourse.”"],
    "43:13": ["صيّر لكم ذلك كله؛ رجاء أن _تستقروا_ على ظهور ما تركبون منه في أسفاركم، ثم تذكروا نعمة ربكم بتسخيرها لكم إذا _استقررتم_ على ظهورها، وتقولوا بألسنتكم: _تنزّه وتقدّس_ الذي هيأ وذلل لنا هذا المركوب فصرنا نتحكم فيه، وما كنا له _مطيقين_ لولا تسخير الله له.", "He had created for you all that, in the hope that you settle yourselves on the backs of your mounts during your travels and then remember the blessing of your Lord over you in your hearts, in that He has made them subservient to you when you mount them, saying with your tongues: “The being who made these mounts subservient for us is pure and glorified. We control them, whilst we would not have been able to do so if it had not been for His making them subservient to us.”"],
    "43:14": ["وإنا إلى ربنا وحده _لراجعون_ بعد موتنا للحساب والجزاء.", "“And indeed, we are definitely going to return to our Lord alone for accountability and requital.”"],
    "59:10": ["والذين جاؤوا من بعد هؤلاء واتبعوهم بإحسان إلى يوم القيامة يقولون: ربنا اغفر لنا ولإخواننا في الدين الذين سبقونا إلى الإيمان بالله وبرسوله، ولا تجعل في قلوبنا _ضغينة وحقدًا_ لأحد من المؤمنين، ربنا إنك رؤوف بعبادك، رحيم بهم.", "And those who came after these people and followed them with righteousness until the Day of Judgement, say: “O our Lord forgive us and our brothers in religion who preceded us in bringing faith in Allah and His Messenger, and do not place any grudge or resentment in our hearts for any of the believers. Our Lord! Indeed, You are kind to Your servants and merciful towards them.”"],
    "60:4": ["قد كان لكم - أيها المؤمنون - _قدوة_ حسنة في إبراهيم عليه السلام والمؤمنين الذين كانوا معه، حين قالوا لقومهم الكفار: إنا _بريئون_ منكم ومما تعبدون من دون الله من الأصنام، كفرنا بما أنتم عليه من الدين، _وظهرت_ بيننا وبينكم العداوة _والكراهية_ حتى تؤمنوا بالله وحده، ولا تشركوا به أحدًا، فكان عليكم أن تتبرؤوا من قومكم الكفار مثلهم، إلا قول إبراهيم عليه السلام لأبيه: لأطلبنّ المغفرة لك من الله، فلا تتأسوا به فيه؛ لأن هذا كان قبل يأس إبراهيم من أبيه، فليس لمؤمن أن يطلب المغفرة لمشرك، ولست _بدافع عنك من عذاب الله شيئًا_، ربنا عليك _اعتمدنا_ في أمورنا كلها، وإليك رجعنا _تائبين_، وإليك _المرجع يوم القيامة_.", "O believers! You have a beautiful example to follow in Abraham (peace be upon him) and the believers who were with him, when they said to their disbelieving people: “We have nothing to do with you and the idols you worship instead of Allah. We have disbelieved in the religion you are upon; enmity and dislike has become apparent between us and you until you bring faith in Allah alone and do not ascribe anyone as partner to Him.” So it is necessary for you to proclaim innocence from your disbelieving nation just like they did, except for the statement Abraham (peace be upon him) made to his father: “I will definitely seek forgiveness on your behalf from Allah”: do not follow him in that because it was before Abraham lost hope in his father bringing faith. It is therefore not allowed for a believer to seek forgiveness on behalf of an idolater. Neither can you prevent any punishment of Allah coming upon yourself. O our Lord! Upon You we rely in all our affairs, to You we return in repentance, and to you is our return on the Day of Judgement."],
    "66:8": ["يا أيها الذين آمنوا بالله وعملوا بما شرعه لهم، توبوا إلى الله من ذنوبكم توبة _صادقة_، عسى ربكم أن _يمحو_ عنكم سيئاتكم، ويدخلكم جنات تجري من تحت قصورها الأنهار يوم القيامة، يوم لا يُذِلُّ الله النبي ولا _يُذِلُّ_ الذين آمنوا معه بإدخالهم النار، نورهم يسعى بين أيديهم وبأيمانهم على الصراط، يقولون: يا ربنا _أكمل_ لنا نورنا، حتى ندخل الجنة، فلا نكون مثل المنافقين الذين ينطفئ نورهم على الصراط، واغفر لنا ذنوبنا، إنك على كل شيء قدير، فلا تعجز عن إكمال نورنا والتجاوز عن ذنوبنا.", "O those who have faith in Allah and act according to what He has legislated for them! Repent to Allah sincerely for your sins; Allah will erase your sins from your records and enter you into gardens on the, under the palaces and trees of which rivers flow, on the Day of Judgement: a day on which Allah will not humiliate the Prophet nor those who had faith with him, by entering them into the hellfire. Rather, their light will shine in front of them and their right sides on the Bridge, and they will be saying: “O our Lord! Perfect for us our light so that we can enter Paradise and not be like the hypocrites whose light dies out at the Bridge; and forgive our sins for us, because You are indeed, capable of everything. You are not incapable of perfecting our light and forgiving our sins.”"],
    "71:28": ["ربّ اغفر لي ذنوبي، واغفر لوالديَّ، واغفر لمن دخل بيتي مؤمنًا، واغفر للمؤمنين والمؤمنات، ولا تزد الظالمين لأنفسهم بالكفر والمعاصي إلا _هلاكًا وخسرانًا_.", "“O my Lord! Forgive my sins, forgive my parents, and forgive the one who enters my house as a believer. Also forgive the believing men and women, and do not increase those who wrong themselves by disbelief and sins except in destruction and loss.”"],
    "112:1": ["قل - أيها الرسول -: _هو الله المنفرد بالألوهية_، لا إله غيره.", "Say, O Messenger: He is Allah who is alone in being a deity. There is no deity except Him."],
    "112:2": ["هو السيّد الذي انتهى إليه السُّؤْدَد في صفات الكمال والجمال، الذي تصمد إليه الخلائق.", "He is the master to whom belongs all sovereignty and perfect, beautiful qualities. The one to whom all creation turn to."],
    "112:3": ["الذي لم يلد أحدًا، ولم يلده أحد، فلا ولد له - سبحانه - ولا والد.", "The one who did not give birth to anyone, nor did anyone give birth to Him. So He has no offspring - may He be glorified - nor any parent."],
    "112:4": ["ولم يكن له مماثل في خلقه.", "Nor does He have any equal from His creation."],
    "113:1": ["قل - أيها الرسول -: أعتصم _بربّ الصبح_، وأستجير به.", "Say, O Messenger: “I seek refuge in the Lord of the morning and I seek His protection.”"],
    "113:2": ["من شرّ ما يؤذي من المخلوقات.", "“From the evils of the harms of all creation.”"],
    "113:3": ["وأعتصم بالله من الشرور التي تظهر في _الليل_ من دواب ولصوص.", "“And I seek refuge in Allah from the evils that appear in the night, i.e. harmful creatures and bandits.”"],
    "113:4": ["وأعتصم به من شرّ _السواحر اللائي يَنْفُثْن_ في العُقَد.", "“And I seek His refuge from the evils of the sorceresses who blow onto knots.”"],
    "113:5": ["وأعتصم به من شرّ حاسد إذا عمل بما يدفعه إليه الحسد.", "“And I seek His refuge from the evil of the jealous one when he acts out his jealousy.”"],
    "114:1": ["قل - أيها الرسول -: أعتصم برب الناس، وأستجير به.", "Say, O Messenger: “I seek refuge in the Lord of mankind and seek His protection.”"],
    "114:2": ["ملك الناس، يتصرّف فيهم بما يشاء، لا ملك لهم غيره.", "“The King of the people, who does whatever He wishes with them. They do not have any real king other than Him.”"],
    "114:3": ["_معبودهم بحقّ_، لا معبود لهم بحق غيره.", "“He is their rightful deity; they do not have any rightful deity except Him.”"],
    "114:4": ["من شرّ الشيطان الذي _يلقي وسوسته إلى الإنسان_ إذا غفل عن ذكر الله، ويتأخر عنه إذا ذكره.", "“From the evils of Satan who whispers to the human when he is neglectful of the remembrance of Allah, or delays in it when he remembers.”"],
    "114:5": ["يلقي بوسوسته إلى قلوب الناس.", "“He whispers to the hearts of people.”"],
    "114:6": ["وهو يكون من الإنس كما يكون _من الجن_.", "“And he could be from the humankind or from the Jinn.”"]
  };

  const excerptIds = new Set((
    "m_hasbi e_hasbi g_hasana g_yunus g_hasbunallah g_sharh g_ilm g_shukr g_nisyan g_sabr g_qurrah g_qabool " +
    "d_hasana_afu d_la_tuakhidhna d_nuh_47 d_tawakkul_yunus q_darajat q_patience q_waswasa q_tawakkul q_tammim " +
    "q_rahimin q_ghafirin p_adam p_nuh1 p_nuh2 p_ibrahim1 p_yusuf p_shuayb p_musa1 p_musa2 p_ayyub p_yunus " +
    "p_zakariya1 p_zakariya2 p_sulayman p_isa p_muhammad1 p_muhammad2 p_muhammad3 p_kahf p_nasr g_safar"
  ).split(" "));

  // Concise editorial glosses. These explain selected words without adding an attribution to the dhikr text.
  const dhikrGlosses = [
    {
      ids: ["g_hawqala", "t_hawqala", "g_home_out"],
      ar: "الحوقلة إقرارٌ بأنّ العبد يستعين بالله ليتحوّل من حال إلى حال، ويطلب منه القوة على فعل الخير ودفع الشر.",
      en: "In saying lā ḥawla wa lā quwwata illā billāh, you acknowledge your need for Allah’s help to change your circumstances, do good, and ward off harm.",
      source: "شرح النووي على صحيح مسلم · شرح حديث الحوقلة",
    },
    {
      ids: ["m_sayyid", "e_sayyid"],
      ar: "«أَبُوءُ لَكَ بِنِعْمَتِكَ» أي أُقِرُّ بأنّ ما عندي من خيرٍ منك، و«أَبُوءُ لَكَ بِذَنْبِي» أي أعترف بتقصيري وأطلب مغفرتك.",
      en: "In this supplication, I acknowledge that the blessings I have are from You. I also admit my wrongdoing and ask for Your forgiveness.",
      source: "فتح الباري لابن حجر · شرح حديث سيد الاستغفار",
    },
    {
      ids: ["g_tasbih", "t_subhanwabihamdihi_azim", "t_subhanwabihamdihi_100", "m_tasbih100", "e_tasbih100"],
      ar: "«سُبْحَانَ اللَّهِ» أي أُنَزِّه الله عن النقص، و«بِحَمْدِهِ» تجمع مع ذلك الثناء عليه.",
      en: "Subḥān Allāh declares Allah free from every imperfection. Wa biḥamdih adds praise of Him.",
      source: "الجامع الصحيح في الأذكار والأدعية · معنى التسبيح",
    },
    {
      ids: ["g_hammwahuzn"],
      ar: "«ضَلَعُ الدَّيْنِ» هو ثقل الدَّين حين يُرهق صاحبه، و«غَلَبَةُ الرِّجَالِ» هي أن يقهره الناس ويتسلّطوا عليه.",
      en: "The burden of debt is the weight of debts that overwhelm a person. Being overpowered by others means suffering their coercion or domination.",
      source: "فتح الباري لابن حجر · شرح حديث الاستعاذة من الهم والحزن",
    },
  ];

  function readingMeaning(item, language) {
    const reference = A.quranReference(item);
    if (!reference) {
      const gloss = dhikrGlosses.find(entry => entry.ids.includes(item.id));
      return gloss ? { passages: [{ text: gloss[language] }], source: gloss.source } : null;
    }
    const entries = [];
    for (let number = reference.first; number <= reference.last; number++) {
      const passage = passages[reference.surahNumber + ":" + number];
      if (!passage) return null;
      const text = passage[language === "en" ? 1 : 0];
      const previous = entries.at(-1);
      if (previous?.text === text) previous.last = number;
      else entries.push({ first: number, last: number, text });
    }
    return {
      passages: entries,
      scope: excerptIds.has(item.id),
      title: reference.first === reference.last ? "verseMeaning" : "versesMeaning",
    };
  }

  A.readingMeaning = readingMeaning;
})(globalThis.AZKAR);
;
(function (A) {
  "use strict";

  // An occasion or count is a sourced property, not a consequence of the
  // catalog category or of the reader's default one-read progress target.
  const morningEvening = ["في الصباح والمساء.", "In the morning and evening."];
  const bedtime = ["عند الذهاب إلى النوم.", "When going to bed."];
  const afterPrayer = ["بعد الصلاة، عقب التسليم.", "After finishing the prayer."];
  const surahRecitation = {
    context: morningEvening,
    repeats: 3,
    source: "سنن أبي داود 5082"
  };
  const kursi = {
    gloss: [
      ["سِنَةٌ", "النُّعاس، وهو أول النوم.", "Drowsiness, the onset of sleep."],
      ["لَا يَئُودُهُ", "لا يُثقِله ولا يشقّ عليه.", "It does not burden or tire Him."]
    ]
  };
  const sayyid = {
    context: ["في النهار أو الليل، كما جاء في الحديث.", "During the day or night, as described in the hadith."],
    gloss: [["أَبُوءُ", "أُقِرُّ وأعترف.", "I acknowledge and admit."]]
  };
  const dailyTasbeeh = { context: morningEvening, repeats: 100 };
  const morningPraise = { context: ["ورد هذا الذكر في حديث جويرية في الصباح.", "This remembrance is reported in the morning in Juwayriya's narration."], repeats: 3 };
  const morningEveningThree = { context: morningEvening, repeats: 3 };
  const afterPrayerThirtyThree = { context: afterPrayer, repeats: 33 };
  const notes = {
    m_kursi: kursi,
    e_kursi: kursi,
    m_ikhlas: surahRecitation,
    m_falaq: surahRecitation,
    m_nas: surahRecitation,
    e_ikhlas: surahRecitation,
    e_falaq: surahRecitation,
    e_nas: surahRecitation,
    m_sayyid: sayyid,
    e_sayyid: sayyid,
    e_fitrah: {
      note: ["هذه صيغة دعاء للمساء. ورد لفظ الصباح في مسند أحمد 15360.",
        "This is an evening supplication adapted from the morning wording in Musnad Ahmad 15360."]
    },
    m_aafini: morningEveningThree,
    e_aafini: morningEveningThree,
    m_bismillah: morningEveningThree,
    e_bismillah: morningEveningThree,
    e_kalimat: { context: ["في المساء.", "In the evening."], repeats: 3 },
    m_tasbih100: dailyTasbeeh,
    e_tasbih100: dailyTasbeeh,
    t_subhanwabihamdihi_100: { context: ["خلال اليوم.", "During the day."], repeats: 100 },
    m_subhanadad: morningPraise,
    m_thalath: morningPraise,
    t_adada_khalqihi: morningPraise,
    m_tahlil: { repeats: 10, meaning: ["إفراد الله بالعبادة والإقرار بأن له الملك والحمد وأنه على كلّ شيء قدير.", "Affirming that Allah alone is to be worshipped, that all sovereignty and praise belong to Him, and that He has power over all things."] },
    g_sleep: { context: bedtime },
    g_wake: { context: ["عند الاستيقاظ من النوم.", "When waking up from sleep."] },
    sleep_rest: { context: bedtime },
    sleep_surrender: { context: bedtime },
    sleep_gratitude: { context: bedtime },
    sleep_protection: {
      context: bedtime,
      note: ["وردت زيادة «ثلاث مرار» في رواية أبي داود. صحّح الألباني الحديث دون هذه الزيادة.", "Abu Dawud's narration includes ‘three times.’ Al-Albani accepted the narration without that addition."]
    },
    sleep_wellbeing: {
      context: bedtime,
      meaning: ["يسأل الداعي ربّه أن يحفظ نفسه إن أبقاها حيّة، وأن يغفر لها إن أماتها، ويطلب منه العافية.", "The supplicant asks Allah to safeguard their soul if He keeps it alive, forgive it if He takes it, and grant them well-being."],
      gloss: [["مَمَاتُهَا وَمَحْيَاهَا", "موتها وحياتها.", "Its death and its life."]]
    },
    sleep_forgiveness: {
      context: bedtime,
      meaning: ["دعاءٌ بالمغفرة وإبعاد الشيطان، وطلبُ النجاة من تبعة الذنوب والرفعة عند الله.", "A prayer for forgiveness, protection from Satan, release from the burden of sins and a high station with Allah."],
      gloss: [
        ["أَخْسِئْ شَيْطَانِي", "أبعِدْه واطرُدْه.", "Drive Satan away from me."],
        ["فُكَّ رِهَانِي", "خلِّصني ممّا أنا مرتهنٌ به.", "Release me from what holds me in pledge."],
        ["النَّدِيُّ الْأَعْلَى", "المجلس الأعلى.", "The highest assembly."]
      ]
    },
    occasion_visit_sick: {
      context: ["يقال للمريض عند زيارته.", "Said to a sick person when visiting them."],
      meaning: ["تطييبٌ لخاطر المريض، ورجاءُ أن يجعل الله ما أصابه سببًا لتطهيره من الذنوب.", "Words of reassurance, with the hope that Allah will make the illness a means of purification from sins."],
      gloss: [["طَهُورٌ", "ما يكون سببًا في التطهير.", "A means of purification."]]
    },
    occasion_healing: {
      context: ["يقال دعاءً للمريض عند زيارته.", "A prayer said for a sick person when visiting them."],
      meaning: ["يسأل الداعي الله أن يزيل المرض ويمنّ على المريض بشفاء كامل.", "The supplicant asks Allah to lift the illness and grant the person a complete recovery."],
      gloss: [["لَا يُغَادِرُ سَقَمًا", "لا يترك مرضًا.", "Leaves no illness behind."]]
    },
    occasion_after_meal: {
      context: ["عند الفراغ من الطعام.", "When finishing a meal."],
      meaning: ["حمدٌ لله على نعمة الطعام وتذكيرٌ بافتقارنا الدائم إليه.", "Praise for Allah's gift of food and a reminder of our constant need for Him."],
      gloss: [["لَا مُسْتَغْنًى عَنْهُ", "لا غنى لنا عنه.", "We cannot do without Him."]]
    },
    occasion_sneeze_reply: {
      context: ["إذا حمدتَ الله بعد العطاس وقال لك من سمعك: يرحمك الله، فهذا هو الردّ.", "After you sneeze and praise Allah, say this in response to someone who says ‘May Allah have mercy on you.’"],
      meaning: ["دعاءٌ لمن دعا لك بالرحمة، تسأل الله له الهداية وصلاح الحال.", "You ask Allah to guide and improve the affairs of the person who prayed for mercy for you."],
      gloss: [["بَالَكُمْ", "حالكم وشأنكم.", "Your condition and affairs."]]
    },
    g_home_out: { context: ["عند الخروج من المنزل.", "When leaving home."] },
    g_wudu: { context: ["بعد إتمام الوضوء.", "After completing wudu."] },
    mosque_entry: { context: ["عند دخول المسجد.", "When entering the mosque."] },
    mosque_exit: { context: ["عند الخروج من المسجد.", "When leaving the mosque."] },
    mosque_after_adhan: { context: ["عند سماع الأذان.", "On hearing the call to prayer."] },
    mosque_adhan_testimony: { context: ["عند سماع المؤذِّن.", "On hearing the caller to prayer."] },
    prayer_forgiveness: { context: afterPrayer, repeats: 3 },
    prayer_peace: { context: afterPrayer },
    prayer_glorify: afterPrayerThirtyThree,
    prayer_praise: afterPrayerThirtyThree,
    prayer_magnify: afterPrayerThirtyThree,
    prayer_tawhid: { context: ["بعد التسبيح والتحميد والتكبير ثلاثًا وثلاثين لكلٍّ منها، تتمّ المئة بهذا الذكر.", "This completes the hundred after saying each of the three preceding remembrances thirty-three times."] },
    g_hammwahuzn: {
      gloss: [
        ["ضَلَعُ الدَّيْنِ", "ثِقَل الدَّين حين يُرهق صاحبه.", "The weight of debt that overwhelms a person."],
        ["غَلَبَةُ الرِّجَالِ", "أن يقهره الناس أو يتسلّطوا عليه.", "Being overpowered or coerced by others."]
      ]
    }
  };

  function readingNotes(item, language) {
    const locale = language === "en" ? 1 : 0;
    const entry = Object.hasOwn(notes, item.id) ? notes[item.id] : {};
    const isGeneral = item.sourceKind === "general";
    const isUnreviewed = item.sourceKind === "unreviewed";
    const mayBePrescribed = !isGeneral && !isUnreviewed;
    const context = mayBePrescribed ? entry.context?.[locale] : "";
    const repeats = mayBePrescribed && entry.repeats === item.count ? entry.repeats : 0;
    const kind = isGeneral ? "readingGeneral" : isUnreviewed ? "readingUnreviewed" : context ? "readingOccasion" : "";
    const meaning = A.readingMeaning(item, language);
    const plainMeaning = entry.meaning ? { text: entry.meaning[locale], language } : item.meaning ? { text: item.meaning, language: "ar" } : null;
    const note = entry.note ? { text: entry.note[locale], language }
      : item.virtue && item.virtue !== item.meaning && entry !== surahRecitation ? { text: item.virtue, language: "ar" } : null;
    const nameNote = item.nameListOnly ? {
      text: locale
        ? "Included in the traditional list published by the Museum of Islam. The exact enumeration is disputed."
        : "الاسم وارد في القائمة المتداولة التي ينشرها متحف الإسلام. تعيين الأسماء التسعة والتسعين محلّ خلاف."
          + (item.nameContext ? " سياق المعنى: " + item.nameContext + "." : ""),
      language
    } : null;
    return {
      kind, context, repeats, contextSource: context ? entry.source : "",
      meaning, plainMeaning, gloss: (entry.gloss || []).map(g => [g[0], g[locale + 1]]),
      note: note || nameNote
    };
  }

  A.readingNotes = readingNotes;
  A.readingDetailLines = function ({kind, repeats, meaning}, t, language) {
    return [kind && t(kind), repeats && `${t("readingRepeat")} · ${A.localizeDigits(repeats, language)}`,
      meaning?.scope && t("readingExcerptTag")].filter(Boolean);
  };
  A.readingDetailList = function (lines) {
    const list = document.createElement("ul");
    list.className = "reader-traits";
    for (const text of lines) {
      const line = document.createElement("li");
      line.textContent = text;
      list.append(line);
    }
    return list;
  };
})(globalThis.AZKAR);
;
(function (A) {
  "use strict";

  const reminders = [
    "أَسْتَغْفِرُ اللَّهَ",
    "اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ",
    "سُبْحَانَ اللَّهِ",
    "الْحَمْدُ لِلَّهِ",
    "اللَّهُ أَكْبَرُ",
    "لَا إِلَهَ إِلَّا اللَّهُ",
    "أَسْتَغْفِرُ اللَّهَ وَأَتُوبُ إِلَيْهِ", // صحيح البخاري 6307
    "سُبْحَانَ اللَّهِ وَبِحَمْدِهِ", // صحيح البخاري 6405
    "حَسْبُنَا اللَّهُ وَنِعْمَ الْوَكِيلُ", // آل عمران 173
    "اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ وَعَلَى آلِ مُحَمَّدٍ", // صحيح البخاري 3370 (من الدعاء)
    "لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ", // صحيح البخاري 6384
    "رَبِّ زِدْنِي عِلْمًا", // طه 114
    "رَبَّنَا تَقَبَّلْ مِنَّا" // البقرة 127
  ];

  function nextQuickReminder(settings, previous, now = Date.now()) {
    const interval = settings.quickInterval * 1000;
    const duration = settings.quickDuration * 1000;
    if (!Number.isFinite(previous?.due) || !Number.isInteger(previous.index ?? -1)) previous = null;
    const changed = previous?.interval !== interval;
    const due = !previous ? now + interval
      : changed ? (previous.lastShown ?? now) + interval : previous.due;
    if (due > now) {
      const state = changed ? { ...previous, interval, due } : previous;
      return { retry: due - now, state };
    }
    const index = ((previous.index ?? -1) + 1) % reminders.length;
    const retry = Math.max(interval, duration + 1000);
    return { text: reminders[index], retry, state: { interval, index, lastShown: now, due: now + retry } };
  }

  A.nextQuickReminder = nextQuickReminder;
  A.loadingDhikrText = () => reminders[Math.floor(Math.random() * reminders.length)];
})(globalThis.AZKAR);
;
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
