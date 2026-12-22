(function (A) {
  "use strict";
  A.mountPersonal = function ({ t, language, onPreview }) {
    const byId = id => document.getElementById(id);
    const dialog = byId("personalDialog");
    const form = byId("personalForm");
    const create = byId("personalCreate");
    const commit = byId("personalSubmit");
    const remove = byId("personalDelete");
    const deleteActions = byId("personalDeleteActions");
    const cancelDelete = byId("personalCancelDelete");
    const confirmDelete = byId("personalConfirmDelete");
    const list = byId("personalList");
    const formStatus = byId("personalFormStatus");
    const field = key => byId("personal" + key);
    let editing = null;
    let busy = false;
    let openButton;
    let confirmingDelete = false;
    const countInput = field("Count");
    const countUp = field("CountUp");
    const countDown = field("CountDown");

    function repetitionValue() {
      const text = A.localizeDigits(countInput.value, "en").trim();
      return /^\d{1,3}$/u.test(text) ? Number(text) : NaN;
    }
    function updateSteppers() {
      const count = repetitionValue();
      countUp.disabled = count === 999;
      countDown.disabled = count === 1;
      countUp.setAttribute("aria-label", t("personalCountUp"));
      countDown.setAttribute("aria-label", t("personalCountDown"));
    }
    function stepRepetition(direction, button) {
      const count = repetitionValue();
      const next = Number.isFinite(count) ? Math.max(1, Math.min(999, count + direction)) : 1;
      countInput.value = A.localizeDigits(next, language());
      updateSteppers();
      if (button?.disabled) countInput.focus();
    }
    countUp.addEventListener("click", () => stepRepetition(1, countUp));
    countDown.addEventListener("click", () => stepRepetition(-1, countDown));
    countInput.addEventListener("input", updateSteppers);
    countInput.addEventListener("keydown", event => {
      if (!["ArrowUp", "ArrowDown"].includes(event.key) || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      stepRepetition(event.key === "ArrowUp" ? 1 : -1);
    });

    function feedback(key, destination = formStatus) {
      destination.textContent = key ? t(key) : "";
      destination.hidden = !key;
    }
    function render() {
      const entries = A.personalEntries();
      byId("personalEmpty").hidden = entries.length > 0;
      list.replaceChildren(...entries.map(item => {
        const row = document.createElement("article");
        row.className = "catalog-item personal-item";
        const show = document.createElement("button");
        show.type = "button";
        show.className = "catalog-open";
        const content = document.createElement("span");
        content.className = "catalog-name";
        const name = document.createElement("strong");
        name.dir = "auto";
        name.textContent = item.title || item.text;
        const meta = document.createElement("small");
        const category = A.CATEGORIES[item.category];
        meta.textContent = category[language()] + " · " + t(item.floating ? "personalVisible" : "personalLibraryOnly");
        content.append(name, meta);
        show.append(content);
        show.addEventListener("click", () => onPreview(item, true));
        const edit = document.createElement("button");
        edit.type = "button";
        edit.className = "catalog-bookmark";
        edit.innerHTML = A.icon("settings");
        edit.title = t("personalEdit");
        edit.setAttribute("aria-label", edit.title);
        edit.addEventListener("click", () => open(item, edit));
        row.append(show, edit);
        return row;
      }));
    }
    function showDeleteActions(show) {
      confirmingDelete = show;
      deleteActions.hidden = !show;
      commit.hidden = show;
      remove.hidden = show || !editing;
    }
    function cancelDeletion() {
      showDeleteActions(false);
      remove.focus();
    }
    function open(item, button) {
      editing = item;
      openButton = button;
      form.reset();
      showDeleteActions(false);
      byId("personalHeading").textContent = t(item ? "personalEdit" : "personalCreate");
      feedback("");
      if (item) {
        field("Text").value = item.text;
        field("Title").value = item.title;
        field("Note").value = item.meaning;
        field("Source").value = item.source;
        field("Category").value = item.category;
        field("Floating").checked = item.floating;
      }
      countInput.value = A.localizeDigits(item?.count ?? 1, language());
      updateSteppers();
      dialog.showModal();
      field("Text").focus();
    }
    async function submit(action, entry) {
      if (busy) return;
      busy = true;
      commit.disabled = remove.disabled = cancelDelete.disabled = confirmDelete.disabled = true;
      try {
        const response = await chrome.runtime.sendMessage({ type:"AZKAR_PERSONAL_UPDATE", action, entry });
        if (!response?.ok) throw new Error("Personal entry was not saved");
        dialog.close();
        feedback(action === "delete" ? "personalRemoved" : "personalSaved", byId("personalStatus"));
      } catch { feedback("personalError"); }
      finally { busy = false; commit.disabled = remove.disabled = cancelDelete.disabled = confirmDelete.disabled = false; }
    }
    create.addEventListener("click", () => open(null, create));
    byId("personalClose").addEventListener("click", () => { if (!busy) dialog.close(); });
    dialog.addEventListener("cancel", event => {
      if (!busy && !confirmingDelete) return;
      event.preventDefault();
      if (!busy) cancelDeletion();
    });
    dialog.addEventListener("close", () => (openButton?.isConnected ? openButton : create).focus());
    remove.addEventListener("click", () => {
      showDeleteActions(true);
      cancelDelete.focus();
    });
    cancelDelete.addEventListener("click", event => {
      if (event.detail <= 1) cancelDeletion();
    });
    confirmDelete.addEventListener("click", event => {
      if (event.detail <= 1 && confirmingDelete && editing) void submit("delete", { id:editing.id });
    });
    form.addEventListener("submit", event => {
      event.preventDefault();
      if (confirmingDelete) return;
      const count = repetitionValue();
      if (!Number.isFinite(count) || count < 1 || count > 999) {
        feedback("personalInvalidCount"); countInput.focus(); return;
      }
      const text = field("Text").value.trim();
      if (!text) { feedback("personalInvalidText"); field("Text").focus(); return; }
      const id = editing?.id || "p_" + [...crypto.getRandomValues(new Uint8Array(16))].map(value => value.toString(16).padStart(2,"0")).join("");
      void submit(editing ? "update" : "create", { id, text, count, title:field("Title").value,
        meaning:field("Note").value, source:field("Source").value, category:field("Category").value,
        floating:field("Floating").checked });
    });
    render();
    return { refresh:render };
  };
})(globalThis.AZKAR);
