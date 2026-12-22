(function (A) {
  "use strict";

  const WIDTH = 1080;
  const INSET = 88;
  const EXPORT_SCALE = 2;
  const FONT = '"Azkar Naskh", serif';
  const TITLE_FONT = "44px " + FONT;
  const BODY_FONT = "55px " + FONT;
  const SOURCE_FONT = "32px " + FONT;

  function loadImage(path) {
    const image = new Image();
    image.src = chrome.runtime.getURL(path);
    return image.decode().then(() => image);
  }

  function wrapText(ctx, text, font) {
    ctx.font = font;
    return text.split(/\r?\n/).flatMap(paragraph => {
      const lines = [];
      let line = "";
      for (const word of paragraph.split(/[ \t]+/).filter(Boolean)) {
        const candidate = line ? line + " " + word : word;
        if (line && ctx.measureText(candidate).width > WIDTH - 2 * INSET) {
          lines.push(line);
          line = word;
        } else line = candidate;
      }
      return [...lines, line];
    });
  }

  function drawLines(ctx, lines, y, step, font, color) {
    ctx.font = font;
    ctx.fillStyle = color;
    for (const line of lines) {
      ctx.fillText(line, WIDTH - INSET, y + step / 2, WIDTH - 2 * INSET);
      y += step;
    }
    return y;
  }

  async function renderShareCard(item) {
    const [art, mark] = await Promise.all([
      loadImage("assets/art/paper-linen.webp"),
      loadImage(A.logoMarkPath({ style: "watercolor" })),
      document.fonts.load(BODY_FONT, item.text)
    ]);
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    const title = A.entryTitle(item);
    ctx.direction = "rtl";
    const titleLines = title ? wrapText(ctx, title, TITLE_FONT) : [];
    const text = A.readingText(item, "ar").replace(/ +(?=\([٠-٩]+\))/g, "\u00a0");
    const body = wrapText(ctx, text, BODY_FONT);
    const reference = item.reference ? wrapText(ctx, A.formatReference(item.reference, "ar"), SOURCE_FONT) : [];
    const titleHeight = titleLines.length ? titleLines.length * 64 + 18 : 0;
    const bodyHeight = body.length * 88;
    const sourceHeight = reference.length ? reference.length * 49 + 36 : 0;
    const contentHeight = titleHeight + bodyHeight + sourceHeight;
    const height = Math.max(680, contentHeight + 244);
    canvas.width = WIDTH * EXPORT_SCALE;
    canvas.height = height * EXPORT_SCALE;
    ctx.scale(EXPORT_SCALE, EXPORT_SCALE);
    ctx.fillStyle = "#102238";
    ctx.fillRect(0, 0, WIDTH, height);

    const artHeight = WIDTH * art.naturalHeight / art.naturalWidth;
    ctx.drawImage(art, 0, 0, WIDTH, artHeight);
    const wash = ctx.createLinearGradient(0, 0, 0, artHeight);
    wash.addColorStop(0, "#10223892");
    wash.addColorStop(.48, "#102238d9");
    wash.addColorStop(1, "#102238");
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, WIDTH, height);
    ctx.strokeStyle = "#abc9dc51";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(32, 32, WIDTH - 64, height - 64, 24);
    ctx.stroke();

    ctx.direction = "rtl";
    ctx.textBaseline = "middle";
    ctx.drawImage(mark, WIDTH - INSET - 52, 72, 52, 52);
    ctx.textAlign = "right";
    ctx.font = "37px " + FONT;
    ctx.fillStyle = "#f3e4d0";
    ctx.fillText("معين", WIDTH - INSET - 68, 103);
    ctx.fillStyle = "#abc9dc51";
    ctx.fillRect(INSET, 148, WIDTH - 2 * INSET, 1.5);

    let y = 178 + (height - 244 - contentHeight) / 2;
    if (titleLines.length) y = drawLines(ctx, titleLines, y, 64, TITLE_FONT, "#f4bc89") + 18;
    y = drawLines(ctx, body, y, 88, BODY_FONT, "#fff1dc");
    if (reference.length) {
      ctx.fillStyle = "#dfaa7b";
      ctx.fillRect(WIDTH - INSET - 56, y + 14, 56, 1.5);
      drawLines(ctx, reference, y + 36, 49, SOURCE_FONT, "#c4d8e7");
    }
    return new Promise((resolve, reject) => {
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("PNG unavailable")), "image/png");
    });
  }

  function mountShareCard(t) {
    const dialog = document.getElementById("shareDialog");
    const image = document.getElementById("shareImage");
    const status = document.getElementById("shareStatus");
    const download = document.getElementById("shareDownload");
    let url;
    let request = 0;

    function clearImage() {
      if (url) URL.revokeObjectURL(url);
      url = undefined;
      image.removeAttribute("src");
      image.hidden = true;
      download.removeAttribute("href");
      download.hidden = true;
    }

    dialog.addEventListener("close", () => {
      request++;
      clearImage();
    });

    return async item => {
      if (dialog.open) return;
      clearImage();
      const current = ++request;
      status.hidden = false;
      status.textContent = t("shareLoading");
      dialog.showModal();
      try {
        const blob = await renderShareCard(item);
        if (!dialog.open || request !== current) return;
        url = URL.createObjectURL(blob);
        image.src = url;
        image.alt = t("shareAlt");
        image.hidden = false;
        download.href = url;
        download.hidden = false;
        status.hidden = true;
      } catch {
        if (dialog.open && request === current) status.textContent = t("shareError");
      }
    };
  }

  A.mountShareCard = mountShareCard;
})(globalThis.AZKAR);
