// Voice call: small card by default, tap 放大 for fullscreen,
// tap 縮小 to go back. 字幕 button toggles our own caption line,
// which mirrors the newest chat text during the call.
(() => {
  if (window.__museVoiceFs) return;
  window.__museVoiceFs = true;

  const done = new WeakSet();

  function findControls(video) {
    let el = video.parentElement;
    for (let i = 0; i < 8 && el && el !== document.body; i++) {
      const btns = el.querySelectorAll ? el.querySelectorAll("button") : [];
      if (btns.length) {
        let bar = btns[0];
        while (bar.parentElement && bar.parentElement !== el &&
               !bar.parentElement.contains(video)) {
          bar = bar.parentElement;
        }
        return bar;
      }
      el = el.parentElement;
    }
    return null;
  }

  function setup(video) {
    setTranslateVisible(false);
    const controls = findControls(video);
    const saved = [];
    const save = (node) => {
      if (!node) return;
      saved.push({
        node,
        parent: node.parentNode,
        next: node.nextSibling,
        style: node.getAttribute("style") || "",
      });
    };
    save(video); save(controls);

    const bar = document.createElement("div");
    bar.style.cssText = [
      "position:fixed", "right:4px", "bottom:320px",
      "z-index:2147483001", "display:flex", "gap:8px",
    ].join(";");
    const mkBtn = (label) => {
      const b = document.createElement("button");
      b.textContent = label;
      b.style.cssText = [
        "padding:10px 14px", "border-radius:999px", "border:none",
        "background:rgba(255,255,255,.72)", "color:#000000", "font-size:15px",
        "box-shadow:0 1px 6px rgba(0,0,0,.25)",
      ].join(";");
      bar.appendChild(b);
      return b;
    };
    const expandBtn = mkBtn("放大");
    const captionBtn = mkBtn("字幕關");
    captionBtn.style.display = "none";
    document.body.appendChild(bar);
    let overlay = null;
    const placeBar = () => {
      if (overlay) return;
      const r = video.getBoundingClientRect();
      if (r.width > 40) {
        bar.style.left = "auto";
        bar.style.right = Math.max(4, window.innerWidth - r.right + 6) + "px";
        bar.style.top = "auto";
        bar.style.bottom = Math.max(4, window.innerHeight - r.bottom + 6) + "px";
      }
    };
    placeBar();
    const placeTimer = setInterval(placeBar, 500);

    // Our own caption line inside the fullscreen overlay.
    const captionBox = document.createElement("div");
    captionBox.style.cssText = [
      "position:absolute", "left:16px", "right:16px", "bottom:110px",
      "z-index:2", "background:rgba(0,0,0,.55)", "color:#fff",
      "font-size:19px", "line-height:1.5", "padding:10px 14px",
      "border-radius:14px", "text-align:center", "display:none",
    ].join(";");

    let captionOn = true;
    let lastText = "";
    const seen = new Set();

    function newestChatText() {
      // Latest visible text block outside our overlay/buttons:
      // during a call the transcript lands in the chat as bubbles.
      let best = "";
      document.querySelectorAll("div").forEach((d) => {
        if (overlay && overlay.contains(d)) return;
        if (bar.contains(d)) return;
        if (d.children.length > 3) return;
        const t = (d.textContent || "").trim();
        if (t.length < 2 || t.length > 200) return;
        const r = d.getBoundingClientRect();
        if (r.width < 60 || r.height < 18 || r.height > 200) return;
        if (r.bottom < 0 || r.top > window.innerHeight) return;
        if (!seen.has(t)) best = t;
      });
      return best;
    }

    function snapshotSeen() {
      document.querySelectorAll("div").forEach((d) => {
        const t = (d.textContent || "").trim();
        if (t.length >= 2 && t.length <= 200) seen.add(t);
      });
    }
    snapshotSeen();

    const captionTimer = setInterval(() => {
      if (!overlay) return;
      const t = newestChatText();
      if (t && t !== lastText) {
        lastText = t;
        seen.add(t);
        captionBox.textContent = t;
      }
      captionBox.style.display =
        captionOn && captionBox.textContent ? "block" : "none";
    }, 700);

    function setTranslateVisible(v) {
      const b = document.getElementById("muse-translate-btn");
      if (b) b.style.display = v ? "" : "none";
    }

    function expand() {
      overlay = document.createElement("div");
      overlay.style.cssText = [
        "position:fixed", "inset:0", "width:100vw", "height:100dvh",
        "z-index:2147483000", "background:#fff", "overflow:hidden",
      ].join(";");
      document.body.appendChild(overlay);
      video.style.cssText += [
        ";position:absolute!important", "inset:0!important",
        "width:100%!important", "height:100%!important",
        "max-width:none!important", "max-height:none!important",
        "object-fit:cover!important", "transform:none!important",
        "border-radius:0!important",
      ].join(";");
      overlay.appendChild(video);
      overlay.appendChild(captionBox);
      if (controls) {
        controls.style.cssText += [
          ";position:absolute!important", "left:50%!important",
          "bottom:36px!important", "transform:translateX(-50%)!important",
          "z-index:2!important", "margin:0!important",
        ].join(";");
        overlay.appendChild(controls);
      }
      expandBtn.textContent = "縮小";
      captionBtn.style.display = "";
      bar.style.top = "auto";
      bar.style.bottom = "36px";
      setTranslateVisible(false);
    }

    function shrink() {
      saved.forEach(({ node, parent, next, style }) => {
        if (!parent) return;
        if (next && next.parentNode === parent) parent.insertBefore(node, next);
        else parent.appendChild(node);
        node.setAttribute("style", style);
      });
      if (overlay) overlay.remove();
      overlay = null;
      expandBtn.textContent = "放大";
      captionBtn.style.display = "none";
      bar.style.top = "auto";
      bar.style.bottom = "320px";
    }

    expandBtn.addEventListener("click", () => {
      if (overlay) shrink(); else expand();
    });
    captionBtn.addEventListener("click", () => {
      captionOn = !captionOn;
      captionBtn.textContent = captionOn ? "字幕關" : "字幕開";
      captionBox.style.display =
        captionOn && captionBox.textContent ? "block" : "none";
    });

    const cleanup = setInterval(() => {
      const tracks = video.srcObject && video.srcObject.getTracks
        ? video.srcObject.getTracks() : [];
      const ended = !video.srcObject ||
        (tracks.length && tracks.every((t) => t.readyState === "ended"));
      if (ended) {
        clearInterval(cleanup);
        clearInterval(placeTimer);
        clearInterval(captionTimer);
        if (overlay) overlay.remove();
        bar.remove();
        setTranslateVisible(true);
      }
    }, 1000);
  }

  function scan() {
    document.querySelectorAll("video").forEach((v) => {
      if (v.srcObject && !done.has(v)) {
        done.add(v);
        setup(v);
      }
    });
  }

  // Rescue bottom tab bar on muse.ai non-chat pages (missing in this app).
  if (/(^|\.)muse\.ai$/.test(location.hostname)) {
    const tabs = [
      ["聊天", "https://muse.ai/"],
      ["動態", "https://muse.ai/feed"],
      ["構想", "https://muse.ai/ideas"],
      ["目標", "https://muse.ai/goals"],
      ["空間", "https://muse.ai/library/artifacts"],
    ];
    const nav = document.createElement("div");
    nav.id = "muse-rescue-nav";
    nav.style.cssText = [
      "position:fixed", "left:0", "right:0", "bottom:0", "height:54px",
      "z-index:2147482999", "background:rgba(255,255,255,.96)",
      "display:flex", "border-top:1px solid rgba(0,0,0,.12)",
    ].join(";");
    tabs.forEach(([label, url]) => {
      const a = document.createElement("a");
      a.textContent = label;
      a.href = url;
      a.style.cssText = [
        "flex:1", "display:flex", "align-items:center",
        "justify-content:center", "color:#000", "font-size:15px",
        "text-decoration:none",
      ].join(";");
      nav.appendChild(a);
    });
    const mountNav = () => {
      const inChat = !!document.querySelector(
        'textarea[placeholder*="消息"], textarea[placeholder*="Message"], textarea[placeholder*="傳送"]');
      if (inChat) { nav.remove(); return; }
      if (document.body && !document.body.contains(nav)) {
        document.body.appendChild(nav);
      }
    };
    mountNav();
    document.addEventListener("DOMContentLoaded", mountNav);
    setInterval(mountNav, 1000);
  }

  const start = () => {
    new MutationObserver(scan).observe(document.documentElement, {
      childList: true, subtree: true,
    });
    scan();
    setInterval(scan, 300);
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
