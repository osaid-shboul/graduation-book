import { defaults } from "./book-config.js";
import { $, api, dialog, esc, ownerURL, run, scopedURL, toast, visitorURL } from "./book-ui.js";
import { CARD_STYLES, createCardRenderer } from "./book-links-cards.js";

const STYLE_STORAGE_KEY = "grad-qr-style";

const ICON_LINK = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>';
const ICON_CARD = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="2"/><rect x="8" y="8" width="8" height="8" rx="1"/><path d="M9 19h6"/></svg>';
const ICON_STORY = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M10 18h4"/></svg>';
const ICON_COPY = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
const ICON_SHARE = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.59 13.51 6.83 3.98M15.41 6.51l-6.82 3.98"/></svg>';
const ICON_DOWNLOAD = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/></svg>';
const ICON_PRINT = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="7" rx="1"/></svg>';

let activeCleanup = null;

function safeSlugName(slug) {
  return String(slug || "book").replace(/[^\w\u0621-\u064a-]+/g, "-").slice(0, 40) || "book";
}

function resolveInitialStyle(cfg) {
  const validIds = new Set(CARD_STYLES.map(s => s.id));
  try {
    const saved = localStorage.getItem(STYLE_STORAGE_KEY);
    if (saved && validIds.has(saved)) return saved;
  } catch {}
  const preferred = cfg.design === "linenFoil" ? "book-showcase" : "photo-blend";
  if (validIds.has(preferred)) return preferred;
  return CARD_STYLES[0]?.id || "photo-blend";
}

function persistStyle(styleId) {
  try {
    localStorage.setItem(STYLE_STORAGE_KEY, styleId);
  } catch {}
}

async function copyText(text) {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {}
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.cssText = "position:fixed;opacity:0;pointer-events:none;inset-inline-start:-9999px";
  document.body.append(ta);
  ta.select();
  ta.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {}
  ta.remove();
  return ok;
}

function selectNodeText(node) {
  if (!node || typeof window === "undefined" || !window.getSelection) return;
  try {
    const range = document.createRange();
    range.selectNodeContents(node);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  } catch {}
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function shareOrDownload(blob, filename, title, text) {
  let file = null;
  try {
    file = new File([blob], filename, { type: "image/png" });
  } catch {}
  if (
    file &&
    typeof navigator !== "undefined" &&
    typeof navigator.share === "function" &&
    typeof navigator.canShare === "function"
  ) {
    try {
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title, text });
        return "shared";
      }
    } catch (err) {
      if (err && err.name === "AbortError") return "cancelled";
    }
  }
  downloadBlob(blob, filename);
  return "downloaded";
}

async function printTableCardBlob(blob, title) {
  const url = URL.createObjectURL(blob);
  const safeTitle = esc(title || "لوح وبطاقة A5");
  const html = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${safeTitle}</title><style>@page{size:A5;margin:0}*{box-sizing:border-box}html,body{margin:0;padding:0;width:100%;height:100%;background:#ffffff;display:grid;place-items:center}img{display:block;width:148mm;height:210mm;max-width:100%;max-height:100%;object-fit:contain}</style></head><body><img id="card" src="${url}" alt="لوح وبطاقة A5"></body></html>`;

  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  iframe.style.cssText = "position:fixed;width:0;height:0;border:0;opacity:0;pointer-events:none";
  document.body.append(iframe);

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    iframe.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  try {
    const doc = iframe.contentDocument;
    const win = iframe.contentWindow;
    if (!doc || !win) throw new Error("iframe unavailable");
    doc.open();
    doc.write(html);
    doc.close();

    const img = doc.getElementById("card");
    await new Promise(resolve => {
      if (img?.complete) return resolve();
      img?.addEventListener("load", resolve, { once: true });
      img?.addEventListener("error", resolve, { once: true });
      setTimeout(resolve, 2500);
    });
    if (img?.decode) await img.decode().catch(() => {});

    win.addEventListener("afterprint", cleanup, { once: true });
    setTimeout(cleanup, 60000);
    win.focus();
    win.print();
    return "printed";
  } catch {
    cleanup();
    const popupUrl = URL.createObjectURL(blob);
    const popup = window.open("", "_blank", "width=740,height=980");
    if (!popup) {
      URL.revokeObjectURL(popupUrl);
      downloadBlob(blob, "graduation-card-a5.png");
      toast("المتصفح منع نافذة الطباعة — حفظنا البطاقة كصورة جاهزة للطباعة.");
      return "downloaded";
    }
    popup.document.open();
    popup.document.write(html.replace(url, popupUrl));
    popup.document.close();
    const firePrint = () => {
      try {
        popup.focus();
        popup.print();
      } catch {}
      setTimeout(() => URL.revokeObjectURL(popupUrl), 60000);
    };
    const pImg = popup.document.getElementById("card");
    if (pImg?.complete) setTimeout(firePrint, 80);
    else if (pImg) {
      pImg.addEventListener("load", () => setTimeout(firePrint, 80), { once: true });
      pImg.addEventListener("error", firePrint, { once: true });
    } else {
      setTimeout(firePrint, 250);
    }
    return "printed";
  }
}

function buildStyleChipsMarkup(selectedStyle) {
  return (
    '<div class="links-style-pills" role="group" aria-label="نمط التصميم">' +
    CARD_STYLES.map(s =>
      '<button type="button" data-card-style="' + esc(s.id) + '" aria-pressed="' + String(s.id === selectedStyle) + '">' +
        esc(s.label) +
      '</button>'
    ).join("") +
    '</div>'
  );
}

function buildUrlToggleMarkup(checked) {
  return (
    '<label class="links-url-toggle">' +
      '<input type="checkbox" data-show-url' + (checked ? " checked" : "") + '>' +
      '<span>إظهار الرابط أسفل البطاقة</span>' +
    '</label>'
  );
}

export function showLinks(slug, ownerKeyOrInfo, settings = null) {
  activeCleanup?.();

  const cfg = { ...defaults, ...(settings && typeof settings === "object" ? settings : {}) };
  const visitor = visitorURL(slug);
  const qr = scopedURL("qr", slug);
  const slugTag = safeSlugName(slug);
  const bookTitle = (cfg.coverTitle || defaults.coverTitle || "دفتر تخرّجي").trim();
  const gradName = (cfg.graduateName || "").trim();
  const shareInviteText = gradName && !bookTitle.includes(gradName)
    ? `اترك ذكراك في ${bookTitle} — ${gradName}`
    : `اترك ذكراك في ${bookTitle}`;

  const ownerState = !ownerKeyOrInfo
    ? null
    : typeof ownerKeyOrInfo === "string"
      ? { ownerKey: ownerKeyOrInfo, hasOwnerLink: true, claimed: false, manageOwnerLink: false }
      : {
          ownerKey: ownerKeyOrInfo.ownerKey || null,
          hasOwnerLink: !!ownerKeyOrInfo.hasOwnerLink,
          claimed: !!ownerKeyOrInfo.claimed,
          manageOwnerLink: !!ownerKeyOrInfo.manageOwnerLink
        };

  const ownerSection = ownerState
    ? '<details class="links-owner-box"' + (!ownerState.claimed && ownerState.ownerKey ? " open" : "") + '>' +
        '<summary>' +
          '<span class="links-owner-summary"><span aria-hidden="true">🔒</span><span>رابط صاحب الدفتر الخاص</span></span>' +
          '<span class="links-owner-caret" aria-hidden="true">▾</span>' +
        '</summary>' +
        '<div class="links-owner-body" id="links-owner-body"></div>' +
      '</details>'
    : "";

  let selectedStyle = resolveInitialStyle(cfg);
  let showUrl = true;
  let activeTab = "link";

  const styleChipsHtml = buildStyleChipsMarkup(selectedStyle);
  const urlToggleHtml = buildUrlToggleMarkup(showUrl);

  const html =
    '<div class="links-modal" id="links-modal">' +
      '<div class="links-tabs" role="tablist" aria-label="خيارات الروابط والبطاقات">' +
        '<button type="button" role="tab" id="links-tab-link" data-tab="link" aria-controls="links-pane-link" aria-selected="true" class="active">' +
          ICON_LINK + '<span>الرابط</span>' +
        '</button>' +
        '<button type="button" role="tab" id="links-tab-a5" data-tab="a5" aria-controls="links-pane-a5" aria-selected="false">' +
          ICON_CARD + '<span>لوح / بطاقة A5</span>' +
        '</button>' +
        '<button type="button" role="tab" id="links-tab-story" data-tab="story" aria-controls="links-pane-story" aria-selected="false">' +
          ICON_STORY + '<span>ستوري (9:16)</span>' +
        '</button>' +
      '</div>' +

      '<section class="links-pane" id="links-pane-link" role="tabpanel" aria-labelledby="links-tab-link">' +
        '<div class="links-link-pill">' +
          '<span class="links-url-text" dir="ltr" data-url="visitor" title="' + esc(visitor) + '">' + esc(visitor) + '</span>' +
          '<button type="button" class="links-copy-inline" data-copy="visitor" aria-label="نسخ رابط الزوّار">' + ICON_COPY + '<span>نسخ</span></button>' +
        '</div>' +
        '<button type="button" class="primary links-share-btn" id="links-share-url">' +
          ICON_SHARE + '<span>مشاركة الرابط</span>' +
        '</button>' +
        '<figure class="links-qr-card">' +
          '<img width="168" height="168" src="' + esc(qr.href) + '" alt="رمز QR لرابط الزوّار" decoding="async">' +
          '<figcaption>' +
            '<a class="links-svg-dl" download="graduation-qr-' + esc(slugTag) + '.svg" href="' + esc(qr.href) + '">' +
              ICON_DOWNLOAD + '<span>حفظ QR كملف SVG</span>' +
            '</a>' +
          '</figcaption>' +
        '</figure>' +
        ownerSection +
      '</section>' +

      '<section class="links-pane" id="links-pane-a5" role="tabpanel" aria-labelledby="links-tab-a5" hidden>' +
        '<div class="links-preview-stage is-a5" data-preview-stage="a5" data-loading="false" data-empty="true">' +
          '<img id="card-preview" class="links-preview-img" alt="معاينة لوح وبطاقة A5">' +
          '<div class="links-preview-loader" aria-hidden="true">' +
            '<span class="links-loader-pill"><span class="links-spinner"></span><span>جارٍ تجهيز المعاينة…</span></span>' +
          '</div>' +
          '<div class="links-preview-error" data-preview-error="a5" hidden>' +
            '<span data-error-text>تعذّر تجهيز المعاينة.</span>' +
            '<button type="button" class="soft" data-retry-preview="a5">جرّب مرة ثانية</button>' +
          '</div>' +
        '</div>' +
        styleChipsHtml +
        urlToggleHtml +
        '<div class="links-card-actions">' +
          '<button type="button" class="primary" id="links-export-a5">' + ICON_DOWNLOAD + '<span>حفظ / مشاركة (دقة عالية)</span></button>' +
          '<button type="button" class="soft" id="links-print-a5">' + ICON_PRINT + '<span>طباعة A5</span></button>' +
        '</div>' +
        '<p class="links-print-tip">ممتازة للطباعة على لوح خشب بحجم الدفتر للجامعة أو ورق مقوّى مطفي (Matte)</p>' +
      '</section>' +

      '<section class="links-pane" id="links-pane-story" role="tabpanel" aria-labelledby="links-tab-story" hidden>' +
        '<div class="links-preview-stage is-story" data-preview-stage="story" data-loading="false" data-empty="true">' +
          '<img id="story-preview" class="links-preview-img" alt="معاينة دعوة ستوري 9:16">' +
          '<div class="links-preview-loader" aria-hidden="true">' +
            '<span class="links-loader-pill"><span class="links-spinner"></span><span>جارٍ تجهيز المعاينة…</span></span>' +
          '</div>' +
          '<div class="links-preview-error" data-preview-error="story" hidden>' +
            '<span data-error-text>تعذّر تجهيز المعاينة.</span>' +
            '<button type="button" class="soft" data-retry-preview="story">جرّب مرة ثانية</button>' +
          '</div>' +
        '</div>' +
        styleChipsHtml +
        urlToggleHtml +
        '<div class="links-card-actions is-single">' +
          '<button type="button" class="primary" id="links-export-story">' + ICON_SHARE + '<span>مشاركة / حفظ كستوري (دقة عالية)</span></button>' +
        '</div>' +
      '</section>' +
    '</div>';

  const body = dialog("روابط الدفتر و QR", html);
  const root = body.querySelector("#links-modal");
  const panel = $("#panel");
  const renderer = createCardRenderer(slug, cfg);

  let disposed = false;
  let renderSeq = 0;
  const previewUrls = { a5: null, story: null };
  const renderedKeys = { a5: "", story: "" };
  const copyTimers = new Map();

  const cleanup = () => {
    if (disposed) return;
    disposed = true;
    renderSeq += 1;
    for (const id of copyTimers.values()) clearTimeout(id);
    copyTimers.clear();
    for (const fmt of ["a5", "story"]) {
      if (previewUrls[fmt]) {
        URL.revokeObjectURL(previewUrls[fmt]);
        previewUrls[fmt] = null;
      }
    }
    try {
      renderer.dispose();
    } catch {}
    panel?.removeEventListener("close", cleanup);
    if (activeCleanup === cleanup) activeCleanup = null;
  };

  activeCleanup = cleanup;
  panel?.addEventListener("close", cleanup, { once: true });

  const copyDefaultHtml = ICON_COPY + "<span>نسخ</span>";
  const copyDoneHtml = '<span aria-hidden="true">✓</span><span>تم النسخ</span>';

  function flashCopied(btn) {
    if (!btn) return;
    const prev = copyTimers.get(btn);
    if (prev) clearTimeout(prev);
    btn.classList.add("copied");
    btn.innerHTML = copyDoneHtml;
    const tid = setTimeout(() => {
      copyTimers.delete(btn);
      if (!btn.isConnected || disposed) return;
      btn.classList.remove("copied");
      btn.innerHTML = copyDefaultHtml;
    }, 2000);
    copyTimers.set(btn, tid);
  }

  function bindCopyButton(btn, getText, getUrlNode) {
    if (!btn) return;
    btn.onclick = run(async () => {
      const text = getText();
      if (!text) return;
      const ok = await copyText(text);
      if (ok) {
        flashCopied(btn);
      } else {
        selectNodeText(getUrlNode());
        toast("الرابط محدّد وجاهز للنسخ.");
      }
    });
  }

  let ownerBusy = false;
  function renderOwnerBox() {
    const ownerBody = root.querySelector("#links-owner-body");
    if (!ownerBody || !ownerState || disposed) return;
    const ownerHref = ownerState.ownerKey ? ownerURL(slug, ownerState.ownerKey) : "";

    if (ownerState.claimed) {
      ownerBody.innerHTML =
        '<p class="links-owner-safe">✓ هذا الدفتر مربوط بحساب صاحبه على Google — الرابط المؤقت متوقّف تلقائياً للأمان.</p>';
      return;
    }

    if (ownerState.ownerKey) {
      ownerBody.innerHTML =
        '<p class="links-owner-note">انسخ الرابط الآن وأرسله لصاحب الدفتر — لن يُعرض مرة أخرى بعد إغلاق النافذة لحماية الدفتر.</p>' +
        '<div class="links-link-pill is-owner">' +
          '<span class="links-url-text" dir="ltr" data-url="owner" title="' + esc(ownerHref) + '">' + esc(ownerHref) + '</span>' +
          '<button type="button" class="links-copy-inline" data-copy="owner" aria-label="نسخ رابط صاحب الدفتر الخاص">' + ICON_COPY + '<span>نسخ</span></button>' +
        '</div>' +
        (ownerState.manageOwnerLink
          ? '<div class="links-owner-actions">' +
              '<button type="button" class="soft" data-owner-rotate>توليد رابط جديد</button>' +
              '<button type="button" class="plain danger" data-owner-revoke>إلغاء الرابط</button>' +
            '</div>'
          : "");
    } else if (ownerState.hasOwnerLink) {
      ownerBody.innerHTML =
        '<p class="links-owner-note">يوجد رابط مؤقت نشط لصاحب الدفتر (مخفي للأمان ولا يمكن استرجاعه). إذا تسرّب أو ضاع، يمكنك توليد رابط جديد يُلغي القديم فوراً.</p>' +
        (ownerState.manageOwnerLink
          ? '<div class="links-owner-actions">' +
              '<button type="button" class="soft" data-owner-rotate>توليد رابط جديد (يلغي القديم)</button>' +
              '<button type="button" class="plain danger" data-owner-revoke>إلغاء الرابط</button>' +
            '</div>'
          : "");
    } else {
      ownerBody.innerHTML =
        '<p class="links-owner-note">لا يوجد رابط مؤقت نشط حالياً لهذا الدفتر.</p>' +
        (ownerState.manageOwnerLink
          ? '<div class="links-owner-actions">' +
              '<button type="button" class="soft" data-owner-rotate>توليد رابط مؤقت لصاحب الدفتر</button>' +
            '</div>'
          : "");
    }

    bindCopyButton(
      ownerBody.querySelector('[data-copy="owner"]'),
      () => ownerHref,
      () => ownerBody.querySelector('[data-url="owner"]')
    );

    const setOwnerButtonsDisabled = disabled => {
      ownerBody.querySelectorAll("[data-owner-rotate], [data-owner-revoke]").forEach(b => {
        b.disabled = disabled;
      });
    };

    const rotateBtn = ownerBody.querySelector("[data-owner-rotate]");
    if (rotateBtn) {
      rotateBtn.onclick = run(async () => {
        if (ownerBusy) return;
        ownerBusy = true;
        setOwnerButtonsDisabled(true);
        const msg = body.querySelector(".msg");
        if (msg) msg.textContent = "";
        try {
          const res = await api("links", { action: "rotate" }, false, slug);
          if (disposed || !ownerBody.isConnected) return;
          ownerState.ownerKey = res.ownerKey || null;
          ownerState.hasOwnerLink = !!res.hasOwnerLink;
          ownerState.claimed = !!res.claimed;
          renderOwnerBox();
          const box = ownerBody.closest("details");
          if (box && ownerState.ownerKey) box.open = true;
          toast(
            ownerState.claimed
              ? "هذا الدفتر مربوط بحساب صاحبه على Google — الرابط المؤقت متوقّف تلقائياً للأمان."
              : "تم توليد رابط جديد وإلغاء أي رابط سابق."
          );
        } finally {
          ownerBusy = false;
          if (!disposed && ownerBody.isConnected) setOwnerButtonsDisabled(false);
        }
      });
    }

    const revokeBtn = ownerBody.querySelector("[data-owner-revoke]");
    if (revokeBtn) {
      revokeBtn.onclick = run(async () => {
        if (ownerBusy) return;
        ownerBusy = true;
        setOwnerButtonsDisabled(true);
        const msg = body.querySelector(".msg");
        if (msg) msg.textContent = "";
        try {
          const res = await api("links", { action: "revoke" }, false, slug);
          if (disposed || !ownerBody.isConnected) return;
          ownerState.ownerKey = null;
          ownerState.hasOwnerLink = false;
          ownerState.claimed = !!res.claimed;
          renderOwnerBox();
          toast("تم إلغاء رابط صاحب الدفتر فوراً.");
        } finally {
          ownerBusy = false;
          if (!disposed && ownerBody.isConnected) setOwnerButtonsDisabled(false);
        }
      });
    }
  }

  const visitorCopyBtn = root.querySelector('[data-copy="visitor"]');
  const visitorUrlEl = root.querySelector('[data-url="visitor"]');
  bindCopyButton(visitorCopyBtn, () => visitor, () => visitorUrlEl);
  if (ownerState) renderOwnerBox();

  root.querySelector("#links-share-url").onclick = run(async () => {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: bookTitle,
          text: shareInviteText,
          url: visitor
        });
        return;
      } catch (err) {
        if (err && err.name === "AbortError") return;
      }
    }
    const ok = await copyText(visitor);
    if (ok) {
      flashCopied(visitorCopyBtn);
      toast("تم نسخ الرابط — جاهز للمشاركة.");
    } else {
      selectNodeText(visitorUrlEl);
      toast("الرابط محدّد وجاهز للمشاركة.");
    }
  });

  function syncControls() {
    root.querySelectorAll("[data-card-style]").forEach(btn => {
      btn.setAttribute("aria-pressed", String(btn.dataset.cardStyle === selectedStyle));
    });
    root.querySelectorAll("[data-show-url]").forEach(input => {
      input.checked = showUrl;
    });
  }

  async function renderPreview(format, force = false) {
    if (disposed || !root.isConnected) return;
    const stage = root.querySelector('[data-preview-stage="' + format + '"]');
    const img = stage?.querySelector("img");
    const errBox = stage?.querySelector('[data-preview-error="' + format + '"]');
    if (!stage || !img) return;

    const key = selectedStyle + "|" + (showUrl ? "1" : "0");
    const seq = ++renderSeq;
    if (!force && renderedKeys[format] === key && previewUrls[format]) {
      stage.dataset.loading = "false";
      if (errBox) errBox.hidden = true;
      return;
    }

    stage.dataset.loading = "true";
    if (errBox) errBox.hidden = true;

    try {
      const blob = await renderer.render({
        format,
        style: selectedStyle,
        showUrl,
        preview: true
      });
      if (seq !== renderSeq || disposed || !root.isConnected) return;

      const prevUrl = previewUrls[format];
      const nextUrl = URL.createObjectURL(blob);
      previewUrls[format] = nextUrl;
      renderedKeys[format] = key;
      img.src = nextUrl;
      if (prevUrl) URL.revokeObjectURL(prevUrl);

      if (img.decode) await img.decode().catch(() => {});
      if (seq !== renderSeq || disposed || !root.isConnected) return;

      stage.dataset.empty = "false";
      stage.dataset.loading = "false";
    } catch (err) {
      if (seq !== renderSeq || disposed || !root.isConnected) return;
      stage.dataset.loading = "false";
      if (errBox) {
        const textEl = errBox.querySelector("[data-error-text]");
        if (textEl) textEl.textContent = err?.message || "تعذّر تجهيز المعاينة.";
        errBox.hidden = false;
      }
    }
  }

  const tabButtons = [...root.querySelectorAll('.links-tabs [role="tab"]')];
  const tabPanes = {
    link: root.querySelector("#links-pane-link"),
    a5: root.querySelector("#links-pane-a5"),
    story: root.querySelector("#links-pane-story")
  };

  function activateTab(tabId, focusTab = false) {
    if (!tabPanes[tabId]) return;
    activeTab = tabId;
    tabButtons.forEach(btn => {
      const isActive = btn.dataset.tab === tabId;
      btn.classList.toggle("active", isActive);
      btn.setAttribute("aria-selected", String(isActive));
      btn.tabIndex = isActive ? 0 : -1;
      if (isActive && focusTab) btn.focus();
    });
    for (const [id, pane] of Object.entries(tabPanes)) {
      if (pane) pane.hidden = id !== tabId;
    }
    const msg = body.querySelector(".msg");
    if (msg) msg.textContent = "";
    if (tabId === "a5" || tabId === "story") {
      syncControls();
      renderPreview(tabId);
    }
  }

  tabButtons.forEach((btn, idx) => {
    btn.tabIndex = idx === 0 ? 0 : -1;
    btn.onclick = () => activateTab(btn.dataset.tab);
    btn.onkeydown = e => {
      let nextIdx = -1;
      if (e.key === "ArrowLeft") nextIdx = (idx + 1) % tabButtons.length;
      else if (e.key === "ArrowRight") nextIdx = (idx - 1 + tabButtons.length) % tabButtons.length;
      else if (e.key === "Home") nextIdx = 0;
      else if (e.key === "End") nextIdx = tabButtons.length - 1;
      if (nextIdx === -1) return;
      e.preventDefault();
      activateTab(tabButtons[nextIdx].dataset.tab, true);
    };
  });

  root.querySelectorAll("[data-card-style]").forEach(btn => {
    btn.onclick = () => {
      const nextStyle = btn.dataset.cardStyle;
      if (!nextStyle || nextStyle === selectedStyle) return;
      selectedStyle = nextStyle;
      persistStyle(selectedStyle);
      syncControls();
      if (activeTab === "a5" || activeTab === "story") {
        renderPreview(activeTab);
      }
    };
  });

  root.querySelectorAll("[data-show-url]").forEach(input => {
    input.onchange = () => {
      showUrl = input.checked;
      syncControls();
      if (activeTab === "a5" || activeTab === "story") {
        renderPreview(activeTab);
      }
    };
  });

  root.querySelectorAll("[data-retry-preview]").forEach(btn => {
    btn.onclick = () => renderPreview(btn.dataset.retryPreview, true);
  });

  async function renderHighRes(format) {
    try {
      const blob = await renderer.render({
        format,
        style: selectedStyle,
        showUrl,
        preview: false
      });
      return disposed ? null : blob;
    } catch (err) {
      if (disposed) return null;
      throw err;
    }
  }

  root.querySelector("#links-export-a5").onclick = run(async () => {
    toast("عم نجهّز البطاقة بدقة عالية…");
    const blob = await renderHighRes("a5");
    if (!blob) return;
    const outcome = await shareOrDownload(
      blob,
      `graduation-card-a5-${slugTag}.png`,
      bookTitle,
      `بطاقة ولوح ${bookTitle}`
    );
    if (outcome === "downloaded") toast("تم حفظ البطاقة (A5) بدقة عالية.");
    else if (outcome === "shared") toast("تمت مشاركة البطاقة (A5).");
    else if (outcome === "cancelled") toast("");
  });

  root.querySelector("#links-print-a5").onclick = run(async () => {
    toast("عم نجهّز البطاقة للطباعة…");
    const blob = await renderHighRes("a5");
    if (!blob) return;
    const outcome = await printTableCardBlob(blob, `${bookTitle} — بطاقة A5`);
    if (outcome === "printed") toast("");
  });

  root.querySelector("#links-export-story").onclick = run(async () => {
    toast("عم نجهّز الستوري بدقة عالية…");
    const blob = await renderHighRes("story");
    if (!blob) return;
    const outcome = await shareOrDownload(
      blob,
      `graduation-story-${slugTag}.png`,
      bookTitle,
      shareInviteText
    );
    if (outcome === "downloaded") toast("تم حفظ الستوري (9:16) بدقة عالية.");
    else if (outcome === "shared") toast("تمت مشاركة الستوري.");
    else if (outcome === "cancelled") toast("");
  });
}
