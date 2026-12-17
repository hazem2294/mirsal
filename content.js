// مِرسال: انقل حاجات الـ Saved من فيسبوك لـ Claude.
// - زرار في كل كارت: «صدّر وامسح» (يسجّل الحاجة، وبعدها يعمل Unsave) أو «صدّر بس».
// - المسح في طابور: واحدة كل 3 ثواني بالكتير، حتى لو دوست بسرعة. مفيش أي لوب أوتوماتيك.
// - الذاكرة في chrome.storage.local: items ({url: {...}}) و ui ({collapsed, lastSent}).
// - طريقة لقي البوستات منقولة من الإضافة الأصلية bouiboui/facebook-saved.
// - كل الشكل جوه Shadow DOM، فستايل فيسبوك مابيأثرش عليه.

(() => {
  const GAP_MS = 3000; // أقل وقت بين كل Unsave والتاني
  const FONT_BODY = "Mirsal Readex";
  const FONT_SIGN = "Mirsal Lalezar";

  const T = {
    move: "صدّر وامسح",
    exportOnly: "صدّر بس من غير مسح",
    queued: "في الدور",
    working: "بيتنقل…",
    moved: "اتنقلت",
    exported: "اتصدّرت",
    unsave: "امسحها",
    failed: "مقدرتش أمسحها",
    check: "اتأكد منها",
    confirm: "اتشالت فعلًا",
    retry: "جرّب تاني",
    next: "روح للي بعده",
    send: "ابعت الملف لـ Claude",
    sentHint: "Downloads/fb-saved",
  };

  // ---------- الحالة ----------
  let items = {}; // url -> {url, title, details, exported_at, status: exported|moved|failed}
  let ui = { collapsed: false, lastSent: null, autoSend: false }; // autoSend: اختياري، مقفول من الأول
  let loaded = false;
  const live = new Map(); // url -> queued|working (مش بيتخزن)
  const queue = [];
  let lastUnsaveAt = 0;
  let toastMsg = null;

  // ---------- الخط ----------
  const loadFonts = async () => {
    try {
      const ARABIC = "U+0600-06FF, U+0750-077F, U+08A0-08FF, U+FB50-FDFF, U+FE70-FEFF, U+200C-200E";
      const LATIN = "U+0000-00FF, U+2000-206F, U+2190-21FF";
      const faces = [
        [FONT_BODY, "fonts/readex-arabic.woff2", "200 700", ARABIC],
        [FONT_BODY, "fonts/readex-latin.woff2", "200 700", LATIN],
        [FONT_SIGN, "fonts/lalezar-arabic.woff2", "400", ARABIC],
        [FONT_SIGN, "fonts/lalezar-latin.woff2", "400", LATIN],
      ];
      await Promise.all(faces.map(async ([family, file, weight, unicodeRange]) => {
        const buf = await (await fetch(chrome.runtime.getURL(file))).arrayBuffer();
        const ff = new FontFace(family, buf, { weight, unicodeRange });
        document.fonts.add(await ff.load());
      }));
    } catch (e) { /* لو الخط ماتحمّلش، الـ fallback بيكمّل */ }
  };

  // ---------- أيقونات: خط 1.75، مقاس واحد ----------
  const ic = (d, s = 16) =>
    `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const I = {
    send: ic('<path d="M4 12h11"/><path d="m11 6 6 6-6 6"/><path d="M20 5v14"/>'),
    down: ic('<path d="M12 4v12"/><path d="m7 11 5 5 5-5"/><path d="M5 20h14"/>'),
    check: ic('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
    trash: ic('<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/>'),
    alert: ic('<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5"/><path d="M12 16.5h.01"/>'),
    retry: ic('<path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v5h-5"/>'),
    next: ic('<path d="M12 5v14"/><path d="m6 13 6 6 6-6"/>'),
    file: ic('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="m9.5 14.5 2.5 2.5 2.5-2.5"/><path d="M12 11v6"/>'),
    min: ic('<path d="M6 12h12"/>'),
    clock: ic('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
    spin: `<svg class="spin" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-opacity=".25" stroke-width="2.5"/><path d="M20.5 12A8.5 8.5 0 0 0 12 3.5" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>`,
  };

  // ---------- الألوان والستايل المشترك (يفط الشارع بالليل) ----------
  const TOKENS = `
  :host{all:initial;
    --night:#101115;--street:#17181D;--kerb:#24252C;
    --t1:#ECEAE3;--t2:#9C9AA3;--t3:#8A8892;
    --box:#F5F1E6;--box-ink:#141318;--box-muted:#666157;--box-edge:#2b2c33;
    --red:#D52A2F;--try:#12925A;--learn:#2357C4;--ref:#E9B726;--drop:#4A4950;
    --font:"${FONT_BODY}","Readex Pro","Segoe UI",system-ui,sans-serif;
    --sign:"${FONT_SIGN}","Lalezar",serif;
    --ease:cubic-bezier(.16,1,.3,1);
    font-family:var(--font);color:var(--t1);-webkit-font-smoothing:antialiased;direction:rtl}
  *{box-sizing:border-box}
  button{all:unset;box-sizing:border-box;cursor:pointer;font-family:var(--font)}
  button:focus-visible{outline:2px solid var(--ref);outline-offset:2px}
  svg{flex:none;display:block}
  .spin{animation:spin .8s linear infinite}
  @keyframes spin{to{transform:rotate(360deg)}}
  @media (prefers-reduced-motion:reduce){*{animation-duration:.001ms!important;transition-duration:.001ms!important}}
  `;

  // ---------- زرار الكارت ----------
  const CARD_CSS = TOKENS + `
  :host{position:absolute;right:16px;bottom:16px;z-index:3}
  :host(.rtl-page){right:auto;left:16px}
  .pill{display:flex;align-items:stretch;height:36px;border-radius:8px;background:var(--night);
    border:1px solid var(--kerb);box-shadow:0 8px 20px rgba(0,0,0,.48),0 0 0 2px rgba(16,17,21,.75);overflow:hidden;
    transition:border-color .2s var(--ease),background-color .2s var(--ease)}
  .main{display:flex;align-items:center;gap:7px;padding:0 15px 0 14px;font-size:13.5px;font-weight:600;white-space:nowrap;
    color:var(--box-ink);background:var(--box);transition:background-color .15s var(--ease)}
  .main:hover{background:#e9e3d4}
  .main:active{transform:scale(.97)}
  .side{display:grid;place-items:center;width:36px;background:var(--street);color:var(--t2);border-inline-start:1px solid var(--kerb);
    transition:color .15s,background-color .15s}
  .side:hover{color:var(--t1);background:var(--kerb)}
  .tag{display:flex;align-items:center;gap:7px;padding:0 13px;font-size:13.5px;font-weight:500;white-space:nowrap}
  .pill[data-s="queued"] .tag,.pill[data-s="working"] .tag,.pill[data-s="check"] .tag{color:var(--ref)}
  .pill[data-s="queued"],.pill[data-s="working"],.pill[data-s="check"]{
    background:color-mix(in srgb,var(--ref) 10%,var(--night));border-color:rgba(233,183,38,.48)}
  .pill[data-s="moved"] .tag,.pill[data-s="exported"] .tag{color:var(--t1)}
  .pill[data-s="moved"] .tag svg,.pill[data-s="exported"] .tag svg{color:var(--try)}
  .pill[data-s="moved"],.pill[data-s="exported"]{
    background:color-mix(in srgb,var(--try) 14%,var(--night));border-color:rgba(18,146,90,.55)}
  .pill[data-s="failed"] .tag{color:var(--t1)}
  .pill[data-s="failed"] .tag svg{color:var(--red)}
  .pill[data-s="failed"]{
    background:color-mix(in srgb,var(--red) 14%,var(--night));border-color:rgba(213,42,47,.6)}
  .dot{width:7px;height:7px;border-radius:50%;background:currentColor;animation:breathe 1.6s ease-in-out infinite}
  @keyframes breathe{50%{opacity:.35}}
  .tip{position:absolute;bottom:calc(100% + 8px);inset-inline-end:0;padding:7px 10px;border-radius:6px;font-size:12px;line-height:1.5;
    background:var(--night);color:var(--t1);border:1px solid var(--kerb);white-space:nowrap;pointer-events:none;
    opacity:0;transform:translateY(4px);transition:opacity .15s var(--ease),transform .15s var(--ease);box-shadow:0 10px 24px rgba(0,0,0,.55)}
  .has-tip:hover+.tip,.has-tip:focus-visible+.tip,.pill:hover .tip.always{opacity:1;transform:none}
  .wrap{position:relative}
  .in{animation:pop .35s var(--ease)}
  @keyframes pop{from{transform:scale(.92);opacity:.4}to{transform:none;opacity:1}}
  `;

  const cardMarkup = (state, pos) => {
    switch (state) {
      case "queued":
        return `<div class="pill in" data-s="queued"><div class="tag"><span class="dot"></span>${T.queued}${pos ? ` · ${pos}` : ""}</div></div>`;
      case "working":
        return `<div class="pill in" data-s="working"><div class="tag">${I.spin}${T.working}</div></div>`;
      case "moved":
        return `<div class="pill in" data-s="moved"><div class="tag">${I.check}${T.moved}</div></div>`;
      case "exported":
        return `<div class="wrap"><div class="pill in" data-s="exported"><div class="tag">${I.check}${T.exported}</div>
          <button class="side has-tip" data-act="unsave" aria-label="${T.unsave}">${I.trash}</button><span class="tip">امسحها من الـ Saved</span></div></div>`;
      case "check":
        return `<div class="wrap"><div class="pill in" data-s="check"><div class="tag">${I.alert}${T.check}</div>
          <button class="side has-tip" data-act="confirm" aria-label="${T.confirm}">${I.check}</button><span class="tip">دوست Unsave بس مالقيتش تأكيد. لو اتشالت دوس هنا</span></div></div>`;
      case "failed":
        return `<div class="wrap"><div class="pill in" data-s="failed"><div class="tag">${I.alert}${T.failed}</div>
          <button class="side has-tip" data-act="unsave" aria-label="${T.retry}">${I.retry}</button><span class="tip">اتسجلت. جرّب تاني، أو امسحها بإيدك من «...»</span></div></div>`;
      default:
        return `<div class="wrap"><div class="pill"><button class="main" data-act="move">${I.send}${T.move}</button>
          <button class="side has-tip" data-act="export" aria-label="${T.exportOnly}">${I.down}</button><span class="tip">${T.exportOnly}</span></div></div>`;
    }
  };

  // ---------- من الإضافة الأصلية ----------
  // اللينك النضيف: بيفك تحويلة l.facebook.com/l.php?u= ويشيل كود التتبع (h، __tn__، fbclid…)
  // اللي بيتغير كل مرة، عشان نفس الحاجة ماتتسجلش مرتين واللينك الخارجي مايبوظش.
  const FB_HOST = /(^|\.)facebook\.com$/;
  const FB_JUNK = /^(__.*|fbclid|mibextid|rdid|ref|refid|sfnsn|eid|_rdr|paipv|notif_id|notif_t)$/;
  const cleanUrl = (href, depth = 0) => {
    let u;
    try { u = new URL(href, "https://www.facebook.com"); } catch (e) { return href; }
    if (FB_HOST.test(u.hostname) && u.pathname === "/l.php" && u.searchParams.get("u") && depth < 2) {
      return cleanUrl(u.searchParams.get("u"), depth + 1);
    }
    const fb = FB_HOST.test(u.hostname);
    for (const k of [...u.searchParams.keys()]) {
      if (k === "fbclid" || (fb && FB_JUNK.test(k))) u.searchParams.delete(k);
    }
    if (fb) u.hostname = "www.facebook.com";
    u.hash = "";
    return u.href;
  };
  // نوع الحاجة من اللينك: reel / video / link / post
  const kindOf = (url) => {
    try {
      const u = new URL(url);
      const p = u.pathname;
      if (u.hostname === "fb.watch") return "video";
      if (!FB_HOST.test(u.hostname)) {
        return /(^|\.)(youtube\.com|youtu\.be|tiktok\.com|vimeo\.com)$/.test(u.hostname) ||
          (/(^|\.)instagram\.com$/.test(u.hostname) && /^\/(reel|reels|tv)\//.test(p)) ? "video" : "link";
      }
      if (/^\/(reel|reels)\//.test(p) || /^\/share\/r\//.test(p)) return "reel";
      if (/^\/watch/.test(p) || /\/videos\//.test(p) || /^\/share\/v\//.test(p)) return "video";
      return "post";
    } catch (e) { return "post"; }
  };
  const cleanText = (t) => (t || "").replace(/[\n\t]/g, " ").replace(/ +/g, " ").trim();
  const keyOf = (a) => cleanUrl(a.href);
  const onSavedPage = () => location.pathname.startsWith("/saved");
  const ITEM_SELECTOR = "[role=main] div:nth-child(2) > [href]";
  const anchors = () => {
    const main = document.querySelector("[role=main]");
    return main ? [...main.querySelectorAll("div:nth-child(2) > [href]")] : [];
  };
  // الكارت = أكبر حاوية فيها البوست ده بس. لما يفضل بوست واحد في الصفحة، بنطلع نفس عدد
  // المستويات اللي اتعلمناه من الكروت التانية، أو لحد أول حاوية فيها زرار «...»،
  // بدل ما نطلع لحد الصفحة كلها.
  const cards = new WeakMap();
  let cardDepth = 0;
  const cardOf = (a) => {
    const cached = cards.get(a);
    if (cached && cached.isConnected && cached.contains(a)) return cached;
    const many = document.querySelectorAll(ITEM_SELECTOR).length > 1;
    let el = a, d = 0;
    for (; d < 12 && el.parentElement; d++) {
      const p = el.parentElement;
      if (p.getAttribute("role") === "main") break;
      if (many) { if (p.querySelectorAll(ITEM_SELECTOR).length > 1) break; }
      else if (cardDepth ? d >= cardDepth : findMoreButton(el)) break;
      el = p;
    }
    if (many && d) cardDepth = d;
    if (many || cardDepth) cards.set(a, el);
    return el;
  };
  const SKIP = /^(add to collection|أضف إلى مجموعة|\.\.\.|…|↪)$/i;
  const detailsOf = (card, title) =>
    (card.innerText || "").split("\n").map((s) => s.trim())
      .filter((s) => s && s !== title && !SKIP.test(s)).slice(0, 3).join(" | ");

  const stateOf = (key) => live.get(key) || (items[key] && items[key].status) || "todo";

  // ---------- التخزين ----------
  const save = () => chrome.storage.local.set({ items });
  const saveUi = () => chrome.storage.local.set({ ui });
  chrome.storage.local.get(["items", "ui"], (r) => {
    items = r.items || {};
    for (const k in items) {
      if (!items[k].status) items[k].status = "exported";
      if (!items[k].kind) items[k].kind = kindOf(items[k].url);
    }
    ui = { ...ui, ...(r.ui || {}) };
    loaded = true;
    refresh();
  });
  chrome.storage.onChanged.addListener((ch, area) => {
    if (area !== "local") return;
    if (ch.items) items = ch.items.newValue || {};
    if (ch.ui) ui = { ...ui, ...(ch.ui.newValue || {}) };
    refresh();
  });

  // dirty = اتسجلت أو حالتها اتغيرت ولسه ماتبعتتش في ملف.
  const record = (a) => {
    const key = keyOf(a);
    if (!items[key]) {
      const title = cleanText(a.innerText || a.textContent);
      items[key] = { url: key, title, details: detailsOf(cardOf(a), title), kind: kindOf(key),
        exported_at: new Date().toISOString(), status: "exported", dirty: true };
      save();
      autoSendSoon();
    }
    return key;
  };
  const setStatus = (key, status) => {
    if (items[key]) { items[key].status = status; items[key].dirty = true; save(); }
  };
  const unsent = () => Object.values(items).filter((x) => x.dirty);

  // ---------- الـ Unsave (نفس ضغطاتك: «...» وبعدها Unsave) ----------
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const waitFor = async (fn, ms = 2500) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { const v = fn(); if (v) return v; await sleep(100); }
    return null;
  };
  const MORE_RE = /(more|options|actions|المزيد|خيارات|إجراءات|اختيارات)/i;
  const UNSAVE_RE = /^(unsave|إلغاء الحفظ|إلغاء حفظ|remove from saved|unsave (post|video|link|item))/i;
  const findMoreButton = (card) => {
    const btns = [...card.querySelectorAll('[role="button"],button')].filter((b) => !b.closest(".hz-host"));
    return (
      btns.find((b) => MORE_RE.test(b.getAttribute("aria-label") || "")) ||
      btns.find((b) => /^(\.\.\.|…)$/.test((b.innerText || "").trim())) ||
      null
    );
  };
  const findUnsaveItem = () => {
    const menus = [...document.querySelectorAll('[role="menu"],[role="dialog"]')];
    for (const m of menus.reverse()) {
      const opts = [...m.querySelectorAll('[role="menuitem"],[role="button"],[role="option"]')];
      const hit = opts.find((o) => UNSAVE_RE.test((o.innerText || "").trim()));
      if (hit) return hit;
    }
    return null;
  };
  // بعد ما ندوس Unsave بنستنى علامة من فيسبوك إنها اتشالت: الكارت يختفي، أو يظهر «تراجع/Undo»
  // في الكارت أو في رسالة تأكيد. لو مفيش علامة في 4 ثواني: الحالة «check» (اتدست، بس اتأكد بعينك).
  const DONE_RE = /(undo|unsaved|removed from|تراجع|تم إلغاء|اتلغى|تمت إزالة|إزالة من المحفوظ)/i;
  const confirmed = (card, a, hadWord) => () =>
    !document.contains(a) || !card.isConnected ||
    (!hadWord && DONE_RE.test(card.innerText || "")) ||
    [...document.querySelectorAll('[role="alert"],[role="status"]')].some((n) => DONE_RE.test(n.innerText || ""));
  const unsave = async (card, a) => {
    const hadWord = DONE_RE.test(card.innerText || "");
    const r = await clickUnsave(card);
    if (!r) return "failed";
    return (await waitFor(confirmed(card, a, hadWord), 4000)) ? "moved" : "check";
  };
  const clickUnsave = async (card) => {
    const more = findMoreButton(card);
    if (!more) { console.warn("[مِرسال] مالقيتش زرار «...» في الكارت", card); return false; }
    more.click();
    const item = await waitFor(findUnsaveItem);
    if (!item) {
      console.warn("[مِرسال] القايمة اتفتحت بس مالقيتش Unsave. الاختيارات:",
        [...document.querySelectorAll('[role="menu"] [role="menuitem"]')].map((o) => o.innerText.trim()));
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      await sleep(150);
      if (document.querySelector('[role="menu"]')) more.click(); // نقفل القايمة زي ما اتفتحت
      return false;
    }
    item.click();
    return true;
  };

  const enqueue = (a) => {
    const key = record(a);
    if (live.has(key) || (items[key] && items[key].status === "moved")) return;
    live.set(key, "queued");
    queue.push({ key, a });
    refresh();
    pump();
  };
  // الطابور: لو طلعت من صفحة الـ Saved بيستنى لحد ما ترجع، ولو حصل أي خطأ مابيقفش.
  let pumping = false;
  const pump = async () => {
    if (pumping) return;
    pumping = true;
    try {
      while (queue.length && onSavedPage()) {
        const { key, a } = queue.shift();
        try {
          const wait = lastUnsaveAt + GAP_MS - Date.now();
          if (wait > 0) await sleep(wait);
          live.set(key, "working");
          refresh();
          const anchor = document.contains(a) ? a : anchors().find((x) => keyOf(x) === key);
          let res = "failed";
          try { res = anchor ? await unsave(cardOf(anchor), anchor) : "failed"; } catch (e) { res = "failed"; }
          lastUnsaveAt = Date.now();
          setStatus(key, res);
          const title = ((items[key] && items[key].title) || "").slice(0, 42);
          if (res === "moved") toast("ok", `اتنقلت: ${title}`);
          else if (res === "check") toast("info", `دوست Unsave بس مش متأكد إنها اتشالت: ${title}. بص عليها.`, 7000);
          else toast("err", "مقدرتش أمسح واحدة. هي متسجلة، امسحها بإيدك.");
        } catch (e) {
          console.warn("[مِرسال] خطأ في الطابور", e);
        } finally {
          live.delete(key);
          refresh();
        }
      }
    } finally {
      pumping = false;
      if (queue.length) { refresh(); } else autoSendSoon();
    }
  };

  // ---------- الكروت ----------
  // getComputedStyle بيتنادى مرة واحدة لكل كارت (وقت ما الزرار يتحط) مش كل refresh،
  // عشان الصفحة ماتتقلش لما تنزل لتحت وتبقى فيها مية كارت.
  const decorate = (a) => {
    const key = keyOf(a);
    const card = cardOf(a);
    let host = card.querySelector(":scope > .hz-host");
    if (!host) {
      const cs = getComputedStyle(card);
      if (cs.position === "static") card.style.position = "relative";
      host = document.createElement("div");
      host.className = "hz-host";
      const root = host.attachShadow({ mode: "open" });
      root.innerHTML = `<style>${CARD_CSS}</style><div class="slot"></div>`;
      ["click", "mousedown", "mouseup", "pointerdown", "pointerup"].forEach((ev) =>
        host.addEventListener(ev, (e) => e.stopPropagation()));
      root.addEventListener("click", (e) => {
        const b = e.target.closest("[data-act]");
        if (!b) return;
        e.preventDefault();
        const anchor = host._a;
        const act = b.dataset.act;
        if (act === "export") { record(anchor); refresh(); }
        else if (act === "confirm") { setStatus(keyOf(anchor), "moved"); refresh(); }
        else { enqueue(anchor); if (act === "move" && e.detail === 0) setTimeout(goToNext, 250); }
      });
      if (cs.direction === "rtl") host.classList.add("rtl-page");
      card.appendChild(host);
    }
    host._a = a;
    const st = stateOf(key);
    const pos = st === "queued" ? queue.findIndex((q) => q.key === key) + 1 : 0;
    const sig = st + ":" + pos;
    if (host.dataset.sig !== sig) {
      host.dataset.sig = sig;
      host.shadowRoot.querySelector(".slot").innerHTML = cardMarkup(st, pos > 1 ? pos : 0);
    }
    const dim = st === "moved";
    if ((card.dataset.hzDim === "1") !== dim) {
      card.dataset.hzDim = dim ? "1" : "";
      card.style.transition = "opacity .35s cubic-bezier(.16,1,.3,1), filter .35s";
      card.style.opacity = dim ? ".38" : "";
      card.style.filter = dim ? "saturate(.4)" : "";
    }
  };

  // ---------- اللوحة ----------
  const PANEL_CSS = TOKENS + `
  :host{position:fixed;left:20px;bottom:20px;z-index:2147483646}
  .panel{width:304px;border-radius:12px;background:var(--street);border:1px solid var(--kerb);
    box-shadow:0 22px 48px -10px rgba(0,0,0,.65),0 0 0 1px rgba(16,17,21,.95),0 2px 6px rgba(0,0,0,.45);overflow:hidden;
    animation:rise .45s var(--ease)}
  @keyframes rise{from{opacity:0;transform:translateY(10px) scale(.98)}to{opacity:1;transform:none}}
  .head{display:flex;align-items:flex-start;gap:10px;padding:14px 14px 12px;border-bottom:1px solid var(--kerb)}
  .brand{flex:1;min-width:0;background:var(--box);color:var(--red);border-radius:6px;padding:6px 12px 5px;
    border:1px solid #d8d1c1;box-shadow:0 0 0 2px var(--box-edge)}
  .name{font-family:var(--sign);font-size:24px;font-weight:400;letter-spacing:0;line-height:1.08;color:var(--red)}
  .sub{font-size:11.5px;font-weight:500;color:var(--box-muted);margin-top:2px;line-height:1.35}
  .icon{display:grid;place-items:center;width:30px;height:30px;border-radius:7px;background:var(--night);
    border:1px solid var(--kerb);color:var(--t2);transition:background-color .15s,color .15s,border-color .15s}
  .icon:hover{background:var(--kerb);color:var(--t1);border-color:#343540}
  .stats{display:flex;align-items:flex-end;gap:14px;padding:16px 16px 14px}
  .big{font-size:38px;font-weight:600;line-height:.9;letter-spacing:-.03em;color:var(--t1);font-variant-numeric:tabular-nums}
  .bigl{font-size:13px;color:var(--t2);padding-bottom:3px}
  .meta{margin-inline-start:auto;text-align:left;font-size:12px;color:var(--t2);line-height:1.6;font-variant-numeric:tabular-nums}
  .meta b{color:var(--t1);font-weight:600}
  .q{margin:0 14px 12px;padding:10px 12px;border-radius:8px;background:rgba(233,183,38,.11);
    border:1px solid rgba(233,183,38,.28);color:var(--ref);font-size:12.5px;display:flex;align-items:center;gap:8px}
  .q[hidden]{display:none}
  .bar{height:3px;border-radius:2px;background:var(--kerb);margin-top:8px;overflow:hidden}
  .bar i{display:block;height:100%;background:var(--ref);border-radius:2px;transition:width .4s var(--ease)}
  .acts{display:grid;gap:8px;padding:0 14px}
  .btn{display:flex;align-items:center;justify-content:center;gap:8px;height:41px;border-radius:8px;font-size:14px;font-weight:500;
    transition:background-color .15s var(--ease),transform .1s var(--ease),border-color .15s}
  .btn:active{transform:scale(.98)}
  .primary{background:var(--box);color:var(--box-ink);font-weight:600;border:1px solid #d8d1c1}
  .primary:hover{background:#e9e3d4}
  .ghost{background:var(--night);border:1px solid var(--kerb);color:var(--t1);flex-direction:column;gap:2px;height:52px}
  .ghost:hover{background:var(--kerb);border-color:#343540}
  .ghost .l1{display:flex;align-items:center;gap:8px}
  .ghost .l2{font-size:11.5px;color:var(--t2);font-weight:400}
  .foot{display:flex;align-items:center;gap:8px;padding:11px 16px 13px;background:var(--night);font-size:11.5px;color:var(--t2)}
  kbd{font-family:var(--font);font-size:11px;padding:2px 7px;border-radius:5px;background:var(--street);
    border:1px solid var(--kerb);border-bottom-width:2px;color:var(--t1);direction:ltr}
  .toast{margin:0 14px 12px;padding:9px 11px;border-radius:8px;border:1px solid var(--kerb);font-size:12.5px;line-height:1.5;
    display:flex;align-items:flex-start;gap:8px;animation:rise .3s var(--ease)}
  .toast[hidden]{display:none}
  .toast.ok{background:rgba(18,146,90,.14);border-color:rgba(18,146,90,.35);color:var(--try)}
  .toast.err{background:rgba(213,42,47,.14);border-color:rgba(213,42,47,.38);color:var(--red)}
  .toast.info{background:var(--night);border-color:var(--kerb);color:var(--t2)}
  .toast svg{margin-top:2px}
  .toast span{color:var(--t1);overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
  .div{height:1px;background:var(--kerb);margin:13px 0 0}
  .unsent{margin:0 14px 12px;padding:9px 11px;border-radius:8px;background:rgba(233,183,38,.11);
    border:1px solid rgba(233,183,38,.28);color:var(--ref);font-size:12.5px;line-height:1.5}
  .unsent[hidden]{display:none}
  .opt{display:flex;align-items:center;gap:10px;padding:12px 16px 0;font-size:12px;color:var(--t2);cursor:pointer}
  .sw{position:relative;width:32px;height:18px;border-radius:999px;background:var(--night);border:1px solid var(--kerb);flex:none;transition:background-color .15s,border-color .15s}
  .sw::after{content:"";position:absolute;top:2px;inset-inline-start:2px;width:12px;height:12px;border-radius:50%;background:var(--t2);transition:transform .15s var(--ease),background-color .15s}
  .sw[aria-checked="true"]{background:var(--try);border-color:var(--try)}
  .sw[aria-checked="true"]::after{background:var(--box);transform:translateX(-14px)}
  /* مصغّرة */
  .mini{display:none;align-items:center;gap:9px;padding-block:5px;padding-inline:6px 12px;border-radius:10px;background:var(--street);
    border:1px solid var(--kerb);box-shadow:0 14px 32px -6px rgba(0,0,0,.62),0 0 0 1px rgba(16,17,21,.95);
    color:var(--t1);animation:rise .3s var(--ease);transition:border-color .15s,background-color .15s}
  .mini:hover{border-color:#343540;background:#1d1e25}
  .mbrand{font-family:var(--sign);font-size:17px;font-weight:400;line-height:1.1;padding:3px 9px 2px;
    border-radius:5px;background:var(--box);color:var(--red);box-shadow:0 0 0 1.5px var(--box-edge)}
  .mini .n{font-size:15px;font-weight:600;color:var(--t1);font-variant-numeric:tabular-nums}
  .mini .t{font-size:12px;color:var(--t2)}
  .mini .pulse{width:7px;height:7px;border-radius:50%;background:var(--ref);animation:breathe 1.6s ease-in-out infinite}
  @keyframes breathe{50%{opacity:.35}}
  :host(.collapsed) .panel{display:none}
  :host(.collapsed) .mini{display:flex}
  `;

  let host, R = {};
  const buildPanel = () => {
    host = document.createElement("div");
    host.id = "hz-mirsal";
    const root = host.attachShadow({ mode: "open" });
    root.innerHTML = `<style>${PANEL_CSS}</style>
      <section class="panel" role="region" aria-label="مِرسال">
        <div class="head">
          <div class="brand"><div class="name">مِرسال</div><div class="sub">من الـ Saved لـ Claude</div></div>
          <button class="icon" data-act="min" aria-label="صغّر" title="صغّر">${I.min}</button>
        </div>
        <div class="stats">
          <div><div class="big" data-r="total">0</div></div>
          <div class="bigl">اتنقلت</div>
          <div class="meta"><div>النهارده <b data-r="today">0</b></div><div data-r="extra"></div><div data-r="left"></div></div>
        </div>
        <div class="q" data-r="q" hidden>${I.clock}<div style="flex:1"><div data-r="qtext"></div><div class="bar"><i data-r="qbar" style="width:0"></i></div></div></div>
        <div class="toast" data-r="toast" hidden></div>
        <div class="unsent" data-r="unsent" hidden></div>
        <div class="acts">
          <button class="btn primary" data-act="next">${I.next}${T.next}</button>
          <button class="btn ghost" data-act="send" title="بيتحفظ في Downloads/fb-saved/fb-saved.csv"><span class="l1">${I.file}${T.send}</span><span class="l2" data-r="sent">في فولدر fb-saved في الـ Downloads</span></button>
        </div>
        <div class="opt" data-act="auto"><span class="sw" role="switch" aria-checked="false" data-r="auto" tabindex="0"></span><span>احفظ الملف لوحده بعد كل نقل (اختياري)</span></div>
        <div class="div"></div>
        <div class="foot"><kbd>Enter</kbd><span>على الكارت: صدّر وامسح وروح للي بعده</span></div>
      </section>
      <button class="mini" data-act="open" aria-label="افتح مِرسال" title="افتح مِرسال"><span class="mbrand">مِرسال</span><span class="n" data-r="mini">0</span><span class="t">اتنقلت</span><span class="pulse" data-r="mpulse" hidden></span></button>`;
    root.querySelectorAll("[data-r]").forEach((el) => (R[el.dataset.r] = el));
    root.addEventListener("click", (e) => {
      const b = e.target.closest("[data-act]");
      if (!b) return;
      const act = b.dataset.act;
      if (act === "min") { ui.collapsed = true; saveUi(); refresh(); }
      if (act === "open") { ui.collapsed = false; saveUi(); refresh(); }
      if (act === "next") goToNext();
      if (act === "send") sendCSV();
      if (act === "auto") {
        ui.autoSend = !ui.autoSend; saveUi(); refresh();
        if (ui.autoSend) autoSendSoon();
      }
    });
    root.addEventListener("keydown", (e) => {
      if (e.target.dataset && e.target.dataset.r === "auto" && (e.key === " " || e.key === "Enter")) {
        e.preventDefault(); e.target.closest("[data-act]").click();
      }
    });
    document.body.appendChild(host);
  };

  let toastTimer;
  const toast = (kind, text, ms = 5000) => {
    toastMsg = { kind, text };
    clearTimeout(toastTimer);
    if (ms) toastTimer = setTimeout(() => { toastMsg = null; renderToast(); }, ms);
    renderToast();
  };
  const renderToast = () => {
    if (!R.toast) return;
    if (!toastMsg) { R.toast.hidden = true; R.toast.dataset.sig = ""; return; }
    const sig = toastMsg.kind + toastMsg.text;
    if (R.toast.dataset.sig === sig) return;
    R.toast.dataset.sig = sig;
    R.toast.className = "toast " + toastMsg.kind;
    const icon = toastMsg.kind === "ok" ? I.check : toastMsg.kind === "err" ? I.alert : I.clock;
    R.toast.innerHTML = `${icon}<span></span>`;
    R.toast.querySelector("span").textContent = toastMsg.text;
    R.toast.hidden = false;
  };

  const rel = (iso) => {
    if (!iso) return null;
    const s = (Date.now() - new Date(iso)) / 1000;
    if (s < 60) return "دلوقتي";
    if (s < 3600) return `من ${Math.round(s / 60)} دقيقة`;
    if (s < 86400) return `من ${Math.round(s / 3600)} ساعة`;
    return new Date(iso).toLocaleDateString("ar-EG", { day: "numeric", month: "short" });
  };

  // ---------- روح للي بعده ----------
  let going = false;
  const goToNext = async () => {
    if (going) return;
    going = true;
    try {
      let lastH = 0, still = 0;
      for (let tries = 0; tries < 40 && still < 3; tries++) {
        const next = anchors().find((a) => stateOf(keyOf(a)) === "todo");
        if (next) {
          const card = cardOf(next);
          card.scrollIntoView({ behavior: "smooth", block: "center" });
          card.style.transition = "box-shadow .5s cubic-bezier(.16,1,.3,1)";
          card.style.boxShadow = "0 0 0 3px #E9B726";
          card.style.borderRadius = card.style.borderRadius || "10px";
          const btn = card.querySelector(":scope > .hz-host")?.shadowRoot.querySelector(".main");
          if (btn) btn.focus({ preventScroll: true });
          setTimeout(() => { card.style.boxShadow = ""; }, 2200);
          return;
        }
        toast("info", "بحمّل حاجات أقدم…", 0);
        const h = document.body.scrollHeight;
        still = h === lastH ? still + 1 : 0;
        lastH = h;
        window.scrollTo(0, h);
        await sleep(1500);
      }
      toast("info", "مفيش حاجات تانية في الصفحة.");
    } finally {
      if (toastMsg && toastMsg.text === "بحمّل حاجات أقدم…") { toastMsg = null; renderToast(); }
      going = false;
    }
  };

  // ---------- الملف ----------
  const csvField = (s) => `"${String(s ?? "").replace(/"/g, '""')}"`;
  // الملف دايمًا فيه كل اللي اتسجل (مش الجديد بس)، و saved.py بياخد الجديد بس.
  // بعد ما الحفظ يخلص فعلًا، اللي اتبعت حالته زي ما هي بيتشال من «لسه ماتبعتش».
  let sending = false;
  const sendCSV = (silent = false) => {
    if (sending) return;
    const rows = Object.values(items).sort((a, b) => (a.exported_at || "").localeCompare(b.exported_at || ""));
    if (!rows.length) { if (!silent) toast("info", "لسه مفيش حاجة اتنقلت."); return; }
    const snap = Object.fromEntries(rows.map((r) => [r.url, r.status]));
    const head = ["n", "exported_at", "status", "kind", "title", "details", "url"];
    const csv = "﻿" + [head.join(",")].concat(
      rows.map((r, i) => [i + 1, r.exported_at, r.status, r.kind || kindOf(r.url), r.title, r.details, r.url].map(csvField).join(","))
    ).join("\n");
    sending = true;
    chrome.runtime.sendMessage({ type: "save-csv", csv }, (res) => {
      sending = false;
      if (chrome.runtime.lastError || !res || !res.ok) {
        toast("err", `الملف ماتحفظش${res && res.error ? ` (${res.error})` : ""}. جرّب تاني.`, 8000);
        return;
      }
      for (const k in snap) if (items[k] && items[k].status === snap[k]) items[k].dirty = false;
      save();
      ui.lastSent = new Date().toISOString();
      saveUi();
      if (!silent) toast("ok", `اتحفظ فيه ${rows.length}. قول لـ Claude «رتّب الـ Saved».`, 7000);
      refresh();
    });
  };
  // الحفظ الأوتوماتيك (لو اتشغّل من اللوحة بس): بعد ما الطابور يفضى بثانيتين.
  let autoTimer;
  const autoSendSoon = () => {
    if (!ui.autoSend) return;
    clearTimeout(autoTimer);
    autoTimer = setTimeout(() => {
      if (!queue.length && !pumping && unsent().length) sendCSV(true);
    }, 2000);
  };

  // لو حاجات اتمسحت من فيسبوك ولسه مارحتش ملف، المتصفح يسأل قبل ما تقفل الصفحة.
  window.addEventListener("beforeunload", (e) => {
    if (!loaded) return;
    if (queue.length || unsent().some((x) => x.status === "moved" || x.status === "check")) {
      e.preventDefault();
      e.returnValue = "";
    }
  });

  // ---------- اللوب ----------
  const setText = (el, t) => { if (el && el.textContent !== t) el.textContent = t; };
  const refresh = () => {
    if (!loaded) return;
    if (!onSavedPage()) { if (host) host.style.display = "none"; return; }
    if (!host || !document.body.contains(host)) buildPanel();
    if (host.style.display) host.style.display = "";
    if (host.classList.contains("collapsed") !== !!ui.collapsed) host.classList.toggle("collapsed", !!ui.collapsed);

    const list = anchors();
    list.forEach(decorate);
    const all = Object.values(items);
    const moved = all.filter((x) => x.status === "moved").length;
    const today = new Date().toDateString();
    const nToday = all.filter((x) => new Date(x.exported_at).toDateString() === today).length;
    const left = list.filter((a) => stateOf(keyOf(a)) === "todo").length;
    setText(R.total, String(moved));
    setText(R.mini, String(moved));
    setText(R.today, String(nToday));
    setText(R.left, left ? `لسه ${left} ظاهرين` : "");
    const extra = all.length - moved;
    setText(R.sent, ui.lastSent ? `آخر ملف اتبعت ${rel(ui.lastSent)}` : "في فولدر fb-saved في الـ Downloads");
    setText(R.extra, extra ? `من غير مسح ${extra}` : "");
    const nUnsent = unsent().length;
    if (R.unsent.hidden !== !nUnsent) R.unsent.hidden = !nUnsent;
    setText(R.unsent, nUnsent ? `فيه ${nUnsent} لسه مارحوش الملف. دوس «ابعت الملف» قبل ما تقفل.` : "");
    const autoOn = String(!!ui.autoSend);
    if (R.auto.getAttribute("aria-checked") !== autoOn) R.auto.setAttribute("aria-checked", autoOn);
    if (queue.length && !pumping) pump();

    const pending = queue.length + [...live.values()].filter((v) => v === "working").length;
    if (R.q.hidden !== !pending) R.q.hidden = !pending;
    if (R.mpulse.hidden !== !pending) R.mpulse.hidden = !pending;
    if (pending) {
      setText(R.qtext, pending === 1 ? "بيتنقل دلوقتي…" : `في الدور ${pending}، واحدة كل 3 ثواني`);
      batch.max = Math.max(batch.max, pending);
      const w = `${Math.round(((batch.max - pending) / batch.max) * 100)}%`;
      if (R.qbar.style.width !== w) R.qbar.style.width = w;
    } else batch.max = 0;
    renderToast();
  };
  const batch = { max: 0 };

  loadFonts();
  let pendingTick = false;
  new MutationObserver(() => {
    if (pendingTick) return;
    pendingTick = true;
    setTimeout(() => { pendingTick = false; refresh(); }, 400);
  }).observe(document.documentElement, { childList: true, subtree: true });
  setInterval(refresh, 2000); // فيسبوك بيغيّر الصفحة من غير reload
})();
