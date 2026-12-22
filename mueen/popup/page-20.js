(function (A) {
  "use strict";

  function mountCalendar(getSettings, t, refreshAuthority) {
    const byId = id => document.getElementById(id);
    const trigger = byId("openCalendar");
    const dialog = byId("calendarDialog");
    const grid = byId("calendarGrid");
    const detail = byId("calendarSelected");
    const monthHeading = byId("calendarMonth");
    const upcoming = byId("calendarUpcomingList");
    const info = byId("calendarInfo");
    const infoPanel = byId("calendarInfoPanel");

    const full = { year: "numeric", month: "long", day: "numeric" };
    const short = { month: "short", day: "numeric" };
    let selected = A.civilDay(new Date());
    let displayed = selected;
    let previousRender = "";

    function labels(day, options) {
      const settings = getSettings();
      const { lang } = settings;
      return [
        A.calendarLabel(day, lang, "islamic-umalqura", options, settings),
        A.calendarLabel(day, lang, "gregory", options)
      ];
    }

    function renderSelection(day) {
      const settings = getSettings();
      const { lang } = settings;
      const event = A.occasionOn(day, settings);
      detail.textContent = [...labels(day, full), ...(event ? [event[lang]] : [])].join(" · ");
    }

    function select(day, button) {
      selected = day;
      const previous = grid.querySelector('[aria-pressed="true"]');
      if (previous) { previous.setAttribute("aria-pressed", "false"); previous.tabIndex = -1; }
      button.tabIndex = 0;
      button.setAttribute("aria-pressed", "true");
      renderSelection(day);
    }

    function renderMonth() {
      const settings = getSettings();
      const { lang } = settings;
      const today = A.dateKey();
      const first = new Date(displayed.getFullYear(), displayed.getMonth(), 1, 12);
      const last = new Date(displayed.getFullYear(), displayed.getMonth() + 1, 0, 12);
      const start = lang === "ar" ? 6 : 0;
      monthHeading.textContent = A.calendarLabel(first, lang, "gregory", { month: "long", year: "numeric" });
      grid.replaceChildren();
      for (let i = 0; i < 7; i++) {
        const header = document.createElement("span");
        const weekday = new Date(2024, 0, 7 + ((start + i) % 7), 12);
        header.className = "calendar-weekday";
        header.textContent = A.calendarLabel(weekday, lang, "gregory", { weekday: "short" });
        grid.append(header);
      }
      for (let i = 0; i < (first.getDay() - start + 7) % 7; i++) {
        const space = document.createElement("span");
        space.setAttribute("aria-hidden", "true");
        grid.append(space);
      }
      for (let day = 1; day <= last.getDate(); day++) {
        const date = A.civilDay(first, day - 1);
        const key = A.dateKey(date);
        const event = A.occasionOn(date, settings);
        const hijri = A.hijriParts(date, settings);
        const button = document.createElement("button");
        button.type = "button";
        button.className = "calendar-day";
        const active = key === A.dateKey(selected);
        button.setAttribute("aria-pressed", String(active));
        button.tabIndex = active ? 0 : -1;
        button.setAttribute("aria-label", [...labels(date, full), ...(event ? [event[lang]] : [])].join(" · "));
        if (key === today) button.setAttribute("aria-current", "date");
        if (event) button.classList.add("is-occasion");
        const gregorian = document.createElement("strong");
        gregorian.textContent = A.localizeDigits(day, lang);
        const lunar = document.createElement("small");
        lunar.textContent = A.localizeDigits(hijri.d, lang);
        button.append(gregorian, lunar);
        button.addEventListener("click", () => select(date, button));
        grid.append(button);
      }
      renderSelection(selected);
    }

    function renderUpcoming(today) {
      const settings = getSettings();
      const { lang } = settings;
      upcoming.replaceChildren(...A.upcomingOccasions(today, settings).map(({ day, event }) => {
        const item = document.createElement("li");
        const name = document.createElement("strong");
        name.textContent = event[lang];
        const date = document.createElement("span");
        date.textContent = labels(day, short).join(" · ");
        item.append(name, date);
        return item;
      }));
    }

    function refresh() {
      const today = new Date();
      const settings = getSettings();
      const { lang } = settings;
      const confirmation = A.confirmedHijri(today, settings);
      const key = [A.dateKey(today), lang, settings.hijriOffset, settings.egyptHijri,
        confirmation?.offset, confirmation?.source].join("|");
      if (key === previousRender) return;
      previousRender = key;
      byId("calendarSource").textContent = t(confirmation ? "calendarConfirmed" :
        settings.egyptHijri && !settings.hijriOffset ? "calendarUnconfirmed" : "hijriHint");
      byId("calendarAuthority").href = confirmation?.source || A.CALENDAR_AUTHORITY;
      const [hijri, gregorian] = labels(today, short);
      byId("homeHijriDate").textContent = hijri;
      byId("homeGregorianDate").textContent = gregorian;
      trigger.setAttribute("aria-label", [hijri, gregorian, t("calendarOpen")].join(" "));
      trigger.title = [t("calendarTitle"), ...labels(today,full)].join(" · ");
      dialog.querySelectorAll("[data-calendar-label]").forEach(button => {
        button.setAttribute("aria-label", t(button.dataset.calendarLabel));
      });
      if (dialog.open) { renderMonth(); renderUpcoming(today); }
    }

    function open() {
      if (dialog.open) return;
      displayed = selected = A.civilDay(new Date());
      refresh();
      renderMonth();
      renderUpcoming(displayed);
      dialog.showModal();
      refreshAuthority?.();
    }

    grid.addEventListener("keydown", event => {
      if (!event.target.matches(".calendar-day")) return;
      const rtl = getSettings().lang === "ar";
      const offsets = { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1, ArrowUp: -7, ArrowDown: 7 };
      if (!Object.hasOwn(offsets, event.key)) return;
      event.preventDefault();
      displayed = selected = A.civilDay(selected, offsets[event.key]);
      renderMonth();
      grid.querySelector('[aria-pressed="true"]')?.focus();
    });
    function setInfo(open) {
      infoPanel.hidden = !open;
      info.setAttribute("aria-expanded", String(open));
    }

    trigger.addEventListener("click", open);
    info.addEventListener("click", () => setInfo(infoPanel.hidden));
    dialog.addEventListener("cancel", event => {
      if (infoPanel.hidden) return;
      event.preventDefault();
      setInfo(false);
      info.focus();
    });
    dialog.addEventListener("close", () => setInfo(false));
    byId("calendarClose").addEventListener("click", () => dialog.close());
    byId("calendarSettings").addEventListener("click", () => dialog.close());
    for (const [id, delta] of [["calendarPrevious", -1], ["calendarNext", 1]]) {
      byId(id).addEventListener("click", () => {
        displayed = selected = new Date(displayed.getFullYear(), displayed.getMonth() + delta, 1, 12);
        renderMonth();
      });
    }
    return { refresh, open };
  }

  A.mountCalendar = mountCalendar;
})(globalThis.AZKAR);
