"use strict";

let english = document.documentElement.lang === "en";
function applyEnglish() {
  document.documentElement.lang = "en"; document.documentElement.dir = "ltr";
  document.title = "Mueen";
  const copy = ["Welcome to Mueen", "Read your daily dhikr, check prayer times, and open the Mushaf while browsing.", "Pin Mueen", "Open Chrome’s Extensions menu and select the pin next to Mueen.", "Choose your reminders", "Pick what to show and set prayer times for your location in Settings.", "Start from Home", "Open the daily reading, the Mushaf, or the floating tasbih.", "Leave a review or suggestion on the Chrome Web Store", "What could we improve?", "Copy your feedback to share it on the Mueen store page.", "Reason for uninstalling", "Choose a reason, if you’d like", "Too many reminders", "I ran into a problem", "A feature I needed was missing", "Another reason", "Your feedback", "Copy feedback", "Open the Mueen store page", "Choose your reminder pace", "Optional. You can change it anytime in Settings.", "Calm", "A card on your first visit each day, plus a dhikr while you wait for an AI reply.", "Balanced", "A card about every 30 minutes, matched to the time of day.", "Frequent", "A card every 15 minutes, with quick dhikr enabled.", "Big update: Azkar is now Mueen", "A dhikr while you wait for an AI reply", "A heads-up minutes before prayer", "Follow the words as they are recited", "A step-by-step guide inside the card"];
  document.querySelectorAll("[data-copy]").forEach(node => { node.textContent = copy[node.dataset.copy]; });
}
const reason = document.getElementById("reason");
const notes = document.getElementById("notes");
const status = document.getElementById("feedbackStatus");
const manualCopy = document.getElementById("manualCopy");

function clearCopyStatus() { manualCopy.hidden = true; status.textContent = ""; }
reason.addEventListener("change", clearCopyStatus);
notes.addEventListener("input", clearCopyStatus);
document.getElementById("copyNote").addEventListener("click", async () => {
  clearCopyStatus();
  const message = [reason.value, notes.value.trim()].filter(Boolean).join("\n");
  if (!message) {
    status.textContent = english ? "Choose a reason or write a note first." : "اختر سببًا أو اكتب ملاحظة أولًا.";
    reason.focus();
    return;
  }
  try {
    await navigator.clipboard.writeText(message);
    status.textContent = english ? "Feedback copied. You can paste it on the store page." : "نُسخت الملاحظة. يمكنك لصقها في تعليقك على المتجر.";
  } catch {
    manualCopy.value = message;
    manualCopy.hidden = false;
    manualCopy.focus();
    manualCopy.select();
    status.textContent = english ? "Feedback selected. Use your keyboard or context menu to copy it." : "حُدّد النص. انسخه باستخدام لوحة المفاتيح أو قائمة السياق.";
  }
});

if (new URLSearchParams(location.search).get("update") === "1") document.getElementById("whatsnew").hidden = false;
const presets = {
  calm: { frequency: "first", quickEnabled: false, aiWaitEnabled: true, aiWaitRepeat: 0 },
  balanced: { frequency: "smart", cardIntervalMinutes: 30, quickEnabled: false, aiWaitEnabled: true, aiWaitRepeat: 10 },
  frequent: { frequency: "timer", cardIntervalMinutes: 15, quickEnabled: true, aiWaitEnabled: true, aiWaitRepeat: 10 }
};
const paceStatus = document.getElementById("paceStatus");
const paceButtons = [...document.querySelectorAll("[data-pace]")];
const selectedPace = settings => Object.keys(presets).find(key => Object.entries(presets[key]).every(([field,value]) => settings[field] === value));
function selectPace(name) { paceButtons.forEach(button => button.setAttribute("aria-pressed",String(button.dataset.pace === name))); }
(async () => {
  paceButtons.forEach(button => {button.disabled = true;});
  try {
    const {azkar_settings:stored} = await chrome.storage.sync.get("azkar_settings");
    const current = {frequency:"smart", cardIntervalMinutes:30, quickEnabled:false, aiWaitEnabled:true, aiWaitRepeat:10, ...stored};
    english = current.lang === "en" || (!current.lang && english);
    if (english) {applyEnglish(); manualCopy.setAttribute("aria-label", "Feedback ready to copy");}
    for (const [key, values] of Object.entries({style:["watercolor","classic","telegram"],theme:["dark","light"],paper:["linen","margin"]}))
      if (values.includes(current[key])) document.documentElement.dataset[key] = current[key];
    selectPace(selectedPace(current));
  } catch { if (english) applyEnglish(); }
  finally {paceButtons.forEach(button => {button.disabled = false;});}
})();
paceButtons.forEach(button => button.addEventListener("click", async () => {
  paceButtons.forEach(item => {item.disabled = true;});
  const result = await chrome.runtime.sendMessage({ type: "AZKAR_PATCH_SETTINGS", patch: presets[button.dataset.pace] }).catch(() => null);
  if (result?.ok) selectPace(button.dataset.pace);
  paceButtons.forEach(item => {item.disabled = false;});
  paceStatus.textContent = result?.ok
    ? (english ? "Saved. You can change this anytime in Settings." : "تم الحفظ. يمكنك تغيير ذلك في أي وقت من الإعدادات.")
    : (english ? "Couldn’t save. Try again from Settings." : "تعذّر الحفظ. جرّب من الإعدادات.");
}));
