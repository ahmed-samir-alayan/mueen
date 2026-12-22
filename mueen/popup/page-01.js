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
