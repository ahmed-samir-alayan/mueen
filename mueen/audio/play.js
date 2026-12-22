chrome.runtime.onMessage.addListener((message,sender,respond) => {
  if (sender.id !== chrome.runtime.id || message?.target !== "mueen-audio") return false;
  const audio = document.querySelector("audio");
  audio.currentTime = 0;
  audio.play().then(() => respond({ok:true}), () => respond({ok:false}));
  return true;
});
