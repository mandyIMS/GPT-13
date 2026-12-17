// Whole-page translation to Traditional Chinese.
// Floating button bottom-left: tap to translate, tap again to restore.
(() => {
  if (window.__museTranslate) return;
  window.__museTranslate = true;

  const store = {
    async get() {
      try {
        if (typeof browser !== "undefined" && browser.storage) {
          const r = await browser.storage.local.get("museTranslateOn");
          return r.museTranslateOn === true;
        }
      } catch (_) {}
      try { return localStorage.getItem("museTranslateOn") === "1"; } catch (_) { return false; }
    },
    async set(on) {
      try {
        if (typeof browser !== "undefined" && browser.storage) {
          await browser.storage.local.set({ museTranslateOn: on });
        }
      } catch (_) {}
      try { on ? localStorage.setItem("museTranslateOn", "1") : localStorage.removeItem("museTranslateOn"); } catch (_) {}
    },
  };
  const originals = new Map();
  let translated = false;
  let busy = false;

  const btn = document.createElement("button");
  btn.textContent = "譯";
    btn.id = "muse-translate-btn";
  btn.style.cssText = [
    "position:fixed", "left:12px", "bottom:122px", "z-index:2147483001",
    "width:44px", "height:44px", "border-radius:50%", "border:none",
    "background:#2f6fed", "color:#fff", "font-size:18px",
    "box-shadow:0 2px 8px rgba(0,0,0,.35)", "opacity:.92",
  ].join(";");
  const isVoiceCallActive = () =>
    document.documentElement.dataset.museVoiceActive === "1" ||
    !!document.querySelector(".muse-voice-bar") ||
    Array.from(document.querySelectorAll("video")).some((v) => !!v.srcObject);

  const inTextChat = () => {
    if (!/(^|\.)muse\.ai$/.test(location.hostname)) return false;
    if (location.pathname === "/" || /^\/chat/i.test(location.pathname)) return true;
    const inputs = document.querySelectorAll("textarea, input, [contenteditable='true'], [role='textbox']");
    for (const el of inputs) {
      const box = el.parentElement && el.parentElement.parentElement ? el.parentElement.parentElement : el;
      const hint = [
        el.getAttribute("placeholder") || "",
        el.getAttribute("aria-label") || "",
        el.getAttribute("data-placeholder") || "",
        (box && box.textContent ? box.textContent.slice(0, 80) : ""),
      ].join(" ");
      if (/消息|訊息|傳送|发送|發送|Message|Ask|Chat/i.test(hint)) return true;
    }
    return false;
  };

  const shouldHideTranslateBtn = () => isVoiceCallActive() || inTextChat();

  const mount = () => {
    if (document.body && !document.body.contains(btn)) document.body.appendChild(btn);
    btn.style.display = shouldHideTranslateBtn() ? "none" : "";
  };
  mount();
  document.addEventListener("DOMContentLoaded", mount);
  setInterval(mount, 500);

  function collectNodes() {
    const nodes = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const t = node.nodeValue.trim();
        if (t.length < 2) return NodeFilter.FILTER_REJECT;
        const parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        const tag = parent.tagName;
        if (["SCRIPT", "STYLE", "CODE", "PRE", "TEXTAREA", "NOSCRIPT"].includes(tag)) {
          return NodeFilter.FILTER_REJECT;
        }
        if (parent.closest("[contenteditable='true']")) return NodeFilter.FILTER_REJECT;
        // Skip text that is already mostly Chinese.
        const han = (t.match(/[\u4e00-\u9fff]/g) || []).length;
        if (han / t.length > 0.5) return NodeFilter.FILTER_REJECT;
        if (!/[A-Za-z\u3040-\u30ff\uac00-\ud7af]/.test(t)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    let n;
    while ((n = walker.nextNode()) && nodes.length < 600) nodes.push(n);
    return nodes;
  }

  async function translateBatch(texts) {
    const joined = texts.join("\n@@@\n");
    const url = "https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=zh-TW&dt=t&q=" +
      encodeURIComponent(joined);
    const res = await fetch(url);
    if (!res.ok) throw new Error("http " + res.status);
    const data = await res.json();
    const out = (data[0] || []).map((seg) => seg[0]).join("");
    return out.split(/\n?@@@\n?/);
  }

  async function doTranslate() {
    const nodes = collectNodes();
    if (!nodes.length) { btn.textContent = "無"; setTimeout(() => btn.textContent = "譯", 1200); return; }
    const BATCH = 30;
    for (let i = 0; i < nodes.length; i += BATCH) {
      const slice = nodes.slice(i, i + BATCH);
      const texts = slice.map((n) => n.nodeValue.trim());
      let results;
      try {
        results = await translateBatch(texts);
      } catch (e) {
        // Fall back to one-by-one for this batch.
        results = [];
        for (const t of texts) {
          try { results.push((await translateBatch([t]))[0] || t); }
          catch (_) { results.push(t); }
        }
      }
      slice.forEach((node, j) => {
        const r = (results[j] || "").trim();
        if (r && r !== texts[j]) {
          if (!originals.has(node)) originals.set(node, node.nodeValue);
          node.nodeValue = node.nodeValue.replace(texts[j], r);
        }
      });
    }
    translated = true;
    btn.textContent = "原";
  }

  function restore() {
    originals.forEach((orig, node) => { node.nodeValue = orig; });
    originals.clear();
    translated = false;
    btn.textContent = "譯";
    btn.id = "muse-translate-btn";
  }

  async function enable() {
    if (busy) return;
    busy = true;
    btn.textContent = "…";
    try {
      await doTranslate();
      store.set(true);
    } catch (e) { btn.textContent = "敗"; setTimeout(() => btn.textContent = "譯", 1500); }
    busy = false;
  }
  btn.addEventListener("click", async () => {
    if (busy) return;
    if (translated) {
      restore();
      store.set(false);
      return;
    }
    enable();
  });
  // If translation was on, keep translating new pages/content automatically (except chat/calls).
  store.get().then((autoOn) => {
    if (!autoOn) return;
    const start = () => setTimeout(() => {
      if (!shouldHideTranslateBtn()) enable();
    }, 600);
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
    else start();
  });
  let pending = null;
  new MutationObserver(() => {
    if (!translated || busy || shouldHideTranslateBtn()) return;
    clearTimeout(pending);
    pending = setTimeout(async () => {
      if (busy || shouldHideTranslateBtn()) return;
      busy = true;
      try { await doTranslate(); } catch (_) {}
      busy = false;
    }, 1200);
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
