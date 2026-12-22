(function (A) {
  "use strict";

  function mountLibrary({ t, getLanguage, getDailySession, shareCard, hasSaved, toggleSaved, pageSize, renderCategoryCompletion, showLibrary, showHome }) {
    const byId = id => document.getElementById(id);
    const search = byId("catalogSearch");
    const categoryBack = byId("catalogBack");
    const list = byId("catalogList");
    const daily = byId("dailySessions");
    const historyList = byId("historyEntries");
    const overview = byId("libraryOverview");
    const reader = byId("libraryReader");
    const details = byId("readerMeaning");
    const detailsBody = byId("readerMeaningBody");
    const categories = Object.keys(A.CATEGORIES);
    const browseCategories = [
      "morning", "evening", "general", "tasbih", "duas", "sleep", "prayerDhikr", "mosque", "prophets", "names", "fasting", "seasonal", "occasions"
    ];
    const compactCatalog = matchMedia("(max-width: 339px)");
    function catalogIndex() {
      return A.collect(categories).concat(A.personalEntries()).map(item => ({
        item, text: A.normalizeSearch([item.title, item.text, item.reference, A.formatReference(item.reference, "ar")].filter(Boolean).join(" "))
      }));
    }
    const bookmarkButton = byId("readerBookmark");
    let page = 0;
    let categoryPage = 0;
    const requestedCategory = new URLSearchParams(location.search).get("category");
    let selectedCategory = categories.includes(requestedCategory) ? requestedCategory : "";
    let item = null;
    let meaningItem = null;
    let meaningLanguage = null;
    let session = null;
    let selectedSession = null;
    let originFocus = null;
    let readerEntries = [];
    let reviewingHistory = false;
    let selectedDay = null;
    let pending = false;
    let readingDone = false;
    let sessions = {};
    let readingHistory = {};
    const counts = new Map();
    const number = value => new Intl.NumberFormat(getLanguage() === "en" ? "en" : "ar-EG").format(value);
    const position = (current, total) => number(current) + (getLanguage() === "en" ? " of " : " من ") + number(total);

    function categoryLabel(id) {
      return A.CATEGORIES[id][getLanguage() === "en" ? "en" : "ar"];
    }

    function updateBookmark(button, current) {
      if (!current) return;
      const active = hasSaved(current.id);
      button.setAttribute("aria-pressed", String(active));
      button.setAttribute("aria-label", t("saveItem"));
      button.title = t("saveItem");
      button.innerHTML = A.icon("bookmark", active ? "filled" : "");
    }

    function syncSaved() {
      for (const scope of [list, historyList]) {
        scope.querySelectorAll("[data-bookmark]").forEach(button => updateBookmark(button, A.findById(button.dataset.bookmark)));
      }
      if (item) updateBookmark(bookmarkButton, item);
    }

    function showItem(current) {
      showLibrary();
      item = current;
      readingDone = false;
      overview.hidden = true;
      reader.hidden = false;
      byId("readerStatus").hidden = true;
      byId("panelScroll").scrollTop = 0;
      renderReader();
    }

    function closeReader() {
      const sessionName = selectedSession;
      const fromHome = selectedSession || reviewingHistory;
      if (fromHome) showHome();
      overview.hidden = false;
      reader.hidden = true;
      selectedSession = null;
      session = null;
      item = null;
      meaningItem = null;
      details.open = false;
      readerEntries = [];
      reviewingHistory = false;
      byId("panelScroll").scrollTop = 0;
      const selectedDate = byId("readingWeek").querySelector('[aria-pressed="true"]');
      const sessionButton = sessionName ? daily.querySelector(`[data-session="${sessionName}"]`) : null;
      const fallback = fromHome ? sessionButton || selectedDate || daily.querySelector("button") : search;
      (originFocus?.isConnected ? originFocus : fallback)?.focus();
    }

    function createRow(current, queue, history = false) {
      const article = document.createElement("article");
      article.className = "catalog-item";
      const open = document.createElement("button");
      open.type = "button";
      open.className = "catalog-open";
      const emblem = document.createElement("span");
      emblem.className = "catalog-dot";
      emblem.innerHTML = A.icon(current.category);
      const name = document.createElement("span");
      name.className = "catalog-name";
      const title = document.createElement("strong");
      title.lang = "ar";
      title.dir = "rtl";
      title.textContent = current.title || current.text;
      const group = document.createElement("small");
      group.textContent = categoryLabel(current.category);
      name.append(title, group);
      open.append(emblem, name);
      open.addEventListener("click", () => {
        originFocus = open;
        readerEntries = queue;
        reviewingHistory = history;
        showItem(current);
        byId("readerBack").focus();
      });
      const save = document.createElement("button");
      save.type = "button";
      save.className = "catalog-bookmark";
      save.dataset.bookmark = current.id;
      save.addEventListener("click", () => { toggleSaved(current); syncSaved(); });
      article.append(open, save);
      return article;
    }

    function createCategoryRow(id) {
      const entry = document.createElement("article");
      entry.className = "catalog-item catalog-group";
      const button = document.createElement("button");
      button.type = "button";
      button.className = "catalog-open";
      button.dataset.browseCategory = id;
      const icon = document.createElement("span");
      icon.className = "catalog-dot";
      icon.innerHTML = A.icon(id);
      const name = document.createElement("strong");
      name.className = "catalog-group-name";
      name.textContent = categoryLabel(id);
      const count = document.createElement("span");
      count.className = "catalog-group-count";
      count.textContent = number(A.collect([id]).length + A.personalEntries().filter(item => item.category === id).length);
      const arrow = document.createElement("span");
      arrow.className = "catalog-group-arrow";
      arrow.innerHTML = A.icon("next");
      button.append(icon, name, count, arrow);
      button.addEventListener("click", () => {
        categoryPage = page;
        selectedCategory = id;
        page = 0;
        render();
        categoryBack.focus({ preventScroll: true });
      });
      entry.append(button);
      return entry;
    }

    function render() {
      const query = A.normalizeSearch(search.value.trim()).split(/\s+/).filter(Boolean);
      const showingCategories = !selectedCategory && !query.length;
      categoryBack.hidden = !selectedCategory;
      list.classList.toggle("category-grid", showingCategories);
      const matches = showingCategories ? [] : catalogIndex().filter(({ item: current, text }) =>
        (!selectedCategory || query.length || current.category === selectedCategory) && query.every(word => text.includes(word))
      ).map(row => row.item);
      const items = showingCategories ? browseCategories : query.length ? A.uniqueTexts(matches) : matches;
      const entriesPerPage = showingCategories ? (compactCatalog.matches ? 6 : browseCategories.length) : pageSize;
      const pages = Math.max(1, Math.ceil(items.length / entriesPerPage));
      page = Math.min(page, pages - 1);
      const renderItem = showingCategories ? createCategoryRow : current => createRow(current, items);
      list.replaceChildren(...items.slice(page * entriesPerPage, (page + 1) * entriesPerPage).map(renderItem));
      if (!items.length) {
        const empty = document.createElement("p");
        empty.className = "empty";
        empty.textContent = t("noResults");
        list.append(empty);
      }
      byId("catalogPagination").hidden = pages === 1;
      byId("catalogPrevious").disabled = page === 0;
      byId("catalogNext").disabled = page === pages - 1;
      byId("catalogPage").textContent = position(page + 1, pages);
      syncSaved();
    }

    function renderSessions() {
      const name = getDailySession();
      const state = A.readingSession(name, sessions[A.SESSION_KEYS[name]]);
      const previous = daily.firstElementChild;
      if (previous?.dataset.session !== name) {
        const hadFocus = previous === document.activeElement;
        const button = document.createElement("button");
        button.type = "button";
        button.className = "daily-session";
        button.dataset.session = name;
        const emblem = document.createElement("span");
        emblem.className = "daily-icon";
        emblem.innerHTML = A.icon(name);
        const label = document.createElement("span");
        label.className = "daily-name";
        const progress = document.createElement("span");
        progress.className = "daily-progress";
        const arrow = document.createElement("span");
        arrow.className = "daily-arrow";
        arrow.innerHTML = A.icon("next");
        button.append(emblem, label, progress, arrow);
        button.addEventListener("click", () => { void openSession(name, button); });
        daily.replaceChildren(button);
        if (hadFocus) button.focus({ preventScroll: true });
      }
      daily.querySelector(".daily-name").textContent = categoryLabel(name);
      const progress = daily.querySelector(".daily-progress");
      const read = Math.max(state.index, A.sessionReadCount(name, readingHistory, state.date));
      progress.textContent = state.finished ? t("sessionDone") : read ? position(read, state.length) : "";
      progress.hidden = !progress.textContent;
      if (read && !state.finished) progress.setAttribute("aria-label", progress.textContent + " · " + t("entriesRead"));
      else progress.removeAttribute("aria-label");
    }

    function renderHistory() {
      const focusDate = byId("readingWeek").contains(document.activeElement) ? document.activeElement.dataset.date : null;
      const days = A.readingWeek(readingHistory);
      const active = days.find(day => day.date === selectedDay && day.count);
      selectedDay = active?.date || null;
      const readingDays = days.filter(day => day.count > 0).length;
      byId("historySummary").textContent = readingDays < 3 ? t(`readingDays${readingDays}`) : number(readingDays) + " " + t("readingDays");
      const locale = getLanguage() === "ar" ? "ar-EG" : "en";
      const weekday = new Intl.DateTimeFormat(locale, { weekday: "short" });
      byId("readingWeek").replaceChildren(...days.map(day => {
        const cell = document.createElement(day.count ? "button" : "div");
        cell.className = "reading-day";
        const date = document.createElement("time");
        date.dateTime = day.date;
        const calendarDate = new Date(day.date + "T12:00:00");
        const name = document.createElement("span");
        name.textContent = weekday.format(calendarDate);
        const dayNumber = document.createElement("bdi");
        dayNumber.className = "reading-day-number";
        dayNumber.textContent = number(calendarDate.getDate());
        date.append(name, dayNumber);
        const count = document.createElement("strong");
        count.textContent = day.count ? number(day.count) : "—";
        count.setAttribute("aria-label", day.count ? number(day.count) + " " + t("entriesRead") : t("noReading"));
        cell.append(date, count);
        if (day.count) {
          cell.type = "button";
          cell.classList.add("read");
          cell.dataset.date = day.date;
          cell.setAttribute("aria-controls", "historyDay");
          cell.setAttribute("aria-pressed", String(selectedDay === day.date));
          cell.addEventListener("click", () => {
            selectedDay = selectedDay === day.date ? null : day.date;
            renderHistory();
          });
        }
        return cell;
      }));
      byId("historyDay").hidden = !active;
      historyList.replaceChildren();
      if (active) {
        const formatDay = new Intl.DateTimeFormat(locale, { dateStyle: "full" });
        byId("historyDate").textContent = formatDay.format(new Date(active.date + "T12:00:00"));
        historyList.replaceChildren(...active.entries.map(current => createRow(current, active.entries, true)));
        syncSaved();
      }
      if (focusDate) byId("readingWeek").querySelector('[data-date="' + focusDate + '"]')?.focus({ preventScroll: true });
    }

    function readerIndex() {
      return readerEntries.findIndex(entry => entry.id === item?.id);
    }

    function moveReader(offset, control) {
      const next = readerEntries[readerIndex() + offset];
      if (!next) return;
      showItem(next);
      if (control?.hidden || control?.disabled) byId("readerBack").focus({ preventScroll: true });
    }

    function detailParagraph(text, language, className = "") {
      const paragraph = document.createElement("p");
      paragraph.className = className;
      paragraph.lang = language;
      paragraph.dir = language === "ar" ? "rtl" : "ltr";
      paragraph.textContent = text;
      return paragraph;
    }

    function renderReadingDetails(complete) {
      const language = getLanguage();
      if (complete) {
        details.hidden = true;
        details.open = false;
        meaningItem = null;
        return;
      }
      if (meaningItem === item.id && meaningLanguage === language) return;
      if (meaningItem !== item.id) details.open = false;
      meaningItem = item.id;
      meaningLanguage = language;
      const reading = A.readingNotes(item, language);
      const { kind, context, contextSource, meaning, plainMeaning, gloss, note } = reading;
      const descriptions = A.readingDetailLines(reading, t, language);
      detailsBody.replaceChildren();

      function section(label) {
        const group = document.createElement("section");
        const heading = document.createElement("h3");
        heading.textContent = t(label);
        group.append(heading);
        detailsBody.append(group);
        return group;
      }

      const title = A.entryTitle(item);
      if (title || item.reference) {
        const group = section("readingSource");
        if (title) group.append(detailParagraph(title, "ar"));
        if (item.reference) group.append(detailParagraph(A.formatReference(item.reference, language), "ar", "reader-meaning-caption"));
      }
      if (descriptions.length) section("readingDetails").append(A.readingDetailList(descriptions));
      if (context) {
        const group = section("readingContext");
        group.append(detailParagraph(context, language));
        if (contextSource) group.append(detailParagraph(A.formatReference(contextSource, language), language, "reader-meaning-caption"));
      }
      if (meaning) {
        const group = section(meaning.title || "dhikrMeaning");
        if (meaning.scope) group.append(detailParagraph(t("meaningExcerpt"), language, "reader-meaning-caption"));
        for (const passage of meaning.passages) {
          const line = detailParagraph("", language);
          if (meaning.title === "versesMeaning") {
            const verse = document.createElement("bdi");
            verse.className = "reader-meaning-number";
            verse.dir = "ltr";
            verse.textContent = passage.first === passage.last ? number(passage.first)
              : number(passage.first) + "–" + number(passage.last);
            line.append(verse);
          }
          // The source uses paired underscores to mark emphasis.
          for (const [index, text] of passage.text.split(/_([^_]+)_/u).entries()) {
            if (index % 2 === 0) line.append(text);
            else {
              const emphasis = document.createElement("strong");
              emphasis.textContent = text;
              line.append(emphasis);
            }
          }
          group.append(line);
        }
        group.append(detailParagraph(meaning.title ? t("meaningSource") : meaning.source,
          meaning.title ? language : "ar", "reader-meaning-caption"));
      } else if (plainMeaning) section("dhikrMeaning").append(detailParagraph(plainMeaning.text, plainMeaning.language));
      if (gloss.length) {
        const list = document.createElement("dl");
        for (const [word, explanation] of gloss) {
          const term = document.createElement("dt");
          term.lang = "ar";
          const text = document.createElement("bdi");
          text.dir = "rtl";
          text.textContent = word;
          term.append(text);
          const definition = document.createElement("dd");
          definition.textContent = explanation;
          list.append(term, definition);
        }
        section("readingGloss").append(list);
      }
      if (note) section(kind === "readingUnreviewed" ? "readingReport" : "readingNote").append(detailParagraph(note.text, note.language));
      details.hidden = !detailsBody.childElementCount;
    }

    function renderReader() {
      byId("readerBackLabel").textContent = t(selectedSession || reviewingHistory ? "tabHome" : "backToLibrary");
      if (!item) return;
      const complete = session?.finished;
      byId("readerShare").hidden = Boolean(complete);
      const title = byId("readerTitle");
      title.textContent = complete ? t("sessionDone") : "";
      title.lang = complete ? getLanguage() : "ar";
      title.dir = title.lang === "ar" ? "rtl" : "ltr";
      title.hidden = !title.textContent;
      const categoryLine = byId("readerCategory");
      categoryLine.textContent = categoryLabel(item.category);
      categoryLine.hidden = reviewingHistory || Boolean(session) || selectedCategory === item.category;
      A.renderReadingText(byId("readerText"), item, getLanguage());
      byId("readerText").hidden = Boolean(complete);
      renderReadingDetails(complete);

      const target = item.count || 1;
      const counted = target > 1;
      const count = readingDone ? target : session?.count ?? counts.get(item.id) ?? 0;
      const countComplete = counted && (readingDone || (session && count >= target));
      const currentIndex = readerIndex();
      const hasNext = currentIndex < readerEntries.length - 1;
      byId("readerProgress").textContent = session ? position(session.index + 1, session.length)
        : readerEntries.length > 1 ? position(currentIndex + 1, readerEntries.length) : "";
      byId("readerActions").hidden = Boolean(complete) || (reviewingHistory && readerEntries.length < 2);
      const previous = byId("readerPrevious");
      previous.hidden = !session && readerEntries.length < 2;
      previous.disabled = pending || (session ? !session.index : currentIndex <= 0);
      const next = byId("readerNext");
      next.hidden = !reviewingHistory && !(session && !counted);
      next.disabled = pending || (!session && !hasNext);
      next.innerHTML = reviewingHistory ? A.icon("next") : A.icon("check");
      const last = session ? session.index === session.length - 1 : !hasNext;
      const nextLabel = reviewingHistory ? "nextPage" : last ? "markRead" : "markAndNext";
      next.append(t(nextLabel));
      const mark = byId("readerMarkRead");
      mark.hidden = Boolean(session) || reviewingHistory || counted;
      mark.disabled = pending || readingDone;
      mark.innerHTML = A.icon("check");
      mark.append(t(hasNext ? "markAndNext" : "markRead"));
      const counter = byId("readerCount");
      counter.hidden = reviewingHistory || !counted || countComplete;
      counter.disabled = pending;
      counter.style.setProperty("--counter-progress", (100 * count / target) + "%");
      byId("readerCountCurrent").textContent = number(count);
      byId("readerCountTarget").textContent = number(target);
      const countLabel = t("readingCounter").replace("{progress}", position(count, target));
      counter.setAttribute("aria-label", countLabel);
      const announcement = byId("readerCountAnnouncement");
      const announced = counted && !reviewingHistory && !complete ? countLabel : "";
      if (announcement.textContent !== announced) announcement.textContent = announced;
      byId("readerRestart").hidden = !session?.started;
      byId("readerRestart").disabled = pending;
      byId("readerRestart").title = t("restartSession");
      byId("readerRestart").setAttribute("aria-label", t("restartSession"));
      bookmarkButton.hidden = Boolean(complete);
      updateBookmark(bookmarkButton, item);
    }

    async function change(action, control = null) {
      if (!selectedSession || pending) return;
      const activeCategory = selectedSession;
      const wasFocused = control && document.activeElement === control;
      pending = true;
      renderReader();
      const status = byId("readerStatus");
      status.hidden = true;
      try {
        const response = await chrome.runtime.sendMessage({
          type: "AZKAR_READING_SESSION", category: activeCategory, action, entryId: session.entryId, date: session.date
        });
        if (!response?.state) throw new Error("Session update failed");
        if (selectedSession === activeCategory) {
          const moved = session.entryId !== response.state.entryId;
          session = response.state;
          item = A.findById(session.entryId);
          if (moved) byId("panelScroll").scrollTop = 0;
        }
      } catch {
        if (selectedSession === activeCategory) {
          status.textContent = t("sessionError");
          status.hidden = false;
        }
      } finally {
        pending = false;
        renderReader();
        if (wasFocused && selectedSession === activeCategory && !reader.hidden) focusReadingControl(control);
      }
    }

    function focusReadingControl(previous) {
      const target = [previous, byId("readerCount"), byId("readerMarkRead"), byId("readerNext")]
        .find(button => button?.matches(":enabled") && !button.closest("[hidden]"));
      (target || byId("readerBack")).focus({ preventScroll: true });
    }

    async function openSession(name, control) {
      originFocus = control;
      selectedSession = name;
      session = A.readingSession(name, sessions[A.SESSION_KEYS[name]]);
      showItem(A.findById(session.entryId));
      byId("readerBack").focus();
      if (!session.started) await change("start");
      else if (!session.finished && session.target > 1 && session.count >= session.target) await change("next");
    }

    function updateSessionData(changes) {
      for (const key of Object.values(A.SESSION_KEYS)) {
        if (changes[key]) sessions[key] = changes[key].newValue;
      }
      renderSessions();
      if (selectedSession && !pending) {
        const updated = A.readingSession(selectedSession, sessions[A.SESSION_KEYS[selectedSession]]);
        const moved = updated.entryId !== session.entryId || updated.finished !== session.finished;
        const focused = document.activeElement;
        session = updated;
        item = A.findById(session.entryId);
        renderReader();
        if (moved) byId("panelScroll").scrollTop = 0;
        if (reader.contains(focused) && (focused.disabled || focused.closest("[hidden]"))) focusReadingControl(focused);
      }
    }

    function refresh() {
      search.placeholder = t("catalogSearch");
      search.setAttribute("aria-label", t("catalogSearch"));
      categoryBack.setAttribute("aria-label", t("backToCategories"));
      categoryBack.title = t("backToCategories");
      renderSessions();
      renderHistory();
      render();
      renderReader();
    }

    search.addEventListener("input", () => { page = 0; render(); });
    compactCatalog.addEventListener("change", () => {
      if (!selectedCategory && !search.value.trim()) render();
    });
    categoryBack.addEventListener("click", () => {
      const previous = selectedCategory;
      selectedCategory = "";
      search.value = "";
      page = categoryPage;
      render();
      (list.querySelector('[data-browse-category="' + previous + '"]') || search).focus({ preventScroll: true });
    });
    for (const [id, other, delta] of [["catalogPrevious", "catalogNext", -1], ["catalogNext", "catalogPrevious", 1]]) {
      byId(id).addEventListener("click", event => {
        page += delta;
        render();
        if (event.currentTarget.disabled) byId(other).focus({ preventScroll: true });
      });
    }
    byId("readerBack").addEventListener("click", closeReader);
    details.addEventListener("keydown", event => {
      if (event.key !== "Escape" || !details.open) return;
      event.preventDefault();
      details.open = false;
      details.querySelector("summary").focus({ preventScroll: true });
    });
    byId("readerPrevious").addEventListener("click", event => {
      if (selectedSession) void change("previous");
      else moveReader(-1, event.currentTarget);
    });
    byId("readerNext").addEventListener("click", event => {
      if (selectedSession) void change("next", event.currentTarget);
      else {
        moveReader(1, event.currentTarget);
        if (!reviewingHistory) focusReadingControl();
      }
    });
    byId("readerRestart").addEventListener("click", () => { void change("restart"); });
    byId("readerCount").addEventListener("click", event => {
      if (!item || pending || readingDone || reviewingHistory || item.count <= 1) return;
      if (selectedSession) { void change("count", event.currentTarget); return; }
      const count = Math.min(item.count, (counts.get(item.id) || 0) + 1);
      if (count === item.count) void saveCatalogReading(event.currentTarget);
      else {
        counts.set(item.id, count);
        renderReader();
      }
    });
    byId("readerMarkRead").addEventListener("click", event => {
      if (item && (item.count || 1) <= 1) void saveCatalogReading(event.currentTarget);
    });

    async function saveCatalogReading(button) {
      if (!item || pending || reviewingHistory || selectedSession || readingDone) return;
      const entry = item.id;
      const date = A.dateKey();
      const wasFocused = document.activeElement === button;
      const status = byId("readerStatus");
      pending = true;
      status.hidden = true;
      renderReader();
      let ok = false;
      try {
        ok = (await chrome.runtime.sendMessage({ type: "AZKAR_MARK_READ", entryId: entry, date }))?.ok;
      } catch { /* The same control is available again after a failure. */ }
      finally {
        pending = false;
      }
      if (date === A.dateKey() && item?.id === entry && !reviewingHistory && !selectedSession) {
        if (ok) {
          counts.delete(entry);
          readingDone = true;
        }
        if (ok && readerIndex() < readerEntries.length - 1) moveReader(1);
        else {
          status.textContent = t(ok ? "readingSaved" : "sessionError");
          status.hidden = false;
        }
      }
      renderReader();
      if (wasFocused && !reader.hidden && !reviewingHistory && !selectedSession) focusReadingControl(button);
    }
    bookmarkButton.addEventListener("click", () => {
      if (!item) return;
      toggleSaved(item);
      syncSaved();
    });

    byId("readerShare").addEventListener("click", () => {
      if (item && !session?.finished) void shareCard(item);
    });

    byId("showCard").addEventListener("click", async event => {
      const button = event.currentTarget;
      const status = byId("libraryStatus");
      delete status.dataset.reason;
      button.disabled = true;
      let reason;
      try {
        const result = await chrome.runtime.sendMessage({ type: "AZKAR_PREVIEW_TAB" });
        reason = result?.reason;
        if (result?.muted) {
          status.dataset.reason = "mute";
          status.textContent = t("focusMuted");
          status.hidden = false;
          return;
        }
        if (result?.shown) {
          status.hidden = true;
          status.textContent = "";
          if (location.protocol === "chrome-extension:" && !document.documentElement.dataset.surface) window.close();
          return;
        }
      } catch {
        // Reading stays available on sites that refuse injection.
      } finally {
        button.disabled = false;
      }
      status.dataset.reason = reason || "unavailable";
      status.textContent = t({ quickOnly: "cardQuickOnly", disabled: "cardDisabled", excluded: "cardExcluded", noCategories: "cardNoCategories", busy: "cardBusy" }[reason]
        || "browserUnavailable");
      status.hidden = false;
    });

    const sessionKeys = Object.values(A.SESSION_KEYS);
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local") return;
      if (sessionKeys.some(key => changes[key])) updateSessionData(changes);
      if (changes[A.READING_HISTORY_KEY]) {
        readingHistory = changes[A.READING_HISTORY_KEY].newValue || {};
        renderSessions();
        renderHistory();
      }
    });
    chrome.storage.local.get([...sessionKeys, A.READING_HISTORY_KEY]).then(records => {
      sessions = records;
      readingHistory = records[A.READING_HISTORY_KEY] || {};
      renderSessions();
      renderHistory();
    }).catch(() => {});
    A.watchReadingDay(() => {
      counts.clear();
      readingDone = false;
      byId("readerStatus").hidden = true;
      renderCategoryCompletion();
      updateSessionData({});
      if (!selectedSession) renderReader();
      renderHistory();
    });
    refresh();
    let guideReading;
    function openGuideSample() {
      if (guideReading || pending) return;
      const entries = A.collect(["morning"]);
      const example = entries.find(entry => entry.id === "m_ikhlas");
      if (!example) return;
      guideReading = {item, session, selectedSession, readerEntries, reviewingHistory, readingDone, originFocus,
        overviewHidden:overview.hidden, readerHidden:reader.hidden, detailsOpen:details.open,
        status:byId("readerStatus").textContent, statusHidden:byId("readerStatus").hidden};
      session = selectedSession = null;
      reviewingHistory = false;
      readerEntries = entries;
      showItem(example);
    }

    function endGuideSample() {
      if (!guideReading) return;
      const previous = guideReading;
      guideReading = undefined;
      ({item, session, selectedSession, readerEntries, reviewingHistory, readingDone, originFocus} = previous);
      overview.hidden = previous.overviewHidden;
      reader.hidden = previous.readerHidden;
      meaningItem = null;
      renderReader();
      details.open = previous.detailsOpen;
      byId("readerStatus").textContent = previous.status;
      byId("readerStatus").hidden = previous.statusHidden;
    }

    return { refresh, syncSaved, renderSessions, openGuideSample, endGuideSample, adoptGuideSample: () => { guideReading = undefined; } };
  }

  A.mountLibrary = mountLibrary;
})(globalThis.AZKAR);
