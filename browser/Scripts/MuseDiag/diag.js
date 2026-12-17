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

  let activeSetup = false;
  function setup(video) {
    if (activeSetup) return;
    activeSetup = true;
    document.querySelectorAll(".muse-voice-bar").forEach((b) => b.remove());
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
    bar.className = "muse-voice-bar";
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
    const expandBtn = mkBtn("⤢");
    expandBtn.style.cssText += ";background:rgba(255,255,255,.32);color:rgba(0,0,0,.45);width:38px;height:38px;padding:0;border-radius:50%;font-size:19px;line-height:38px;text-align:center;";
    const captionBtn = mkBtn("字幕關");
    captionBtn.style.display = "none";
    document.body.appendChild(bar);
    let overlay = null;
    const placeBar = () => {
      if (overlay) return;
      if (!document.body.contains(video)) { bar.style.display = "none"; return; }
      bar.style.display = "flex";
      const c = controls ? controls.getBoundingClientRect() : null;
      const r = video.getBoundingClientRect();
      if (c && c.width > 40) {
        bar.style.right = "auto";
        bar.style.left = Math.min(window.innerWidth - 46, c.right + 6) + "px";
        bar.style.bottom = "auto";
        bar.style.top = Math.max(4, c.top + (c.height - 38) / 2) + "px";
      } else if (r.width > 40) {
        bar.style.left = "auto";
        bar.style.right = Math.max(4, window.innerWidth - r.right + 6) + "px";
        bar.style.bottom = "auto";
        bar.style.top = Math.max(4, r.top + 6) + "px";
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
      "max-height:32vh", "overflow-y:auto",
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
        if (t.length < 2 || t.length > 600) return;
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
        if (t.length >= 2 && t.length <= 600) seen.add(t);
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
        captionBox.scrollTop = captionBox.scrollHeight;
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
      expandBtn.style.background = "rgba(255,255,255,.72)";
      expandBtn.style.color = "#000000";
      expandBtn.style.width = "auto";
      expandBtn.style.height = "auto";
      expandBtn.style.padding = "10px 14px";
      expandBtn.style.borderRadius = "999px";
      expandBtn.style.fontSize = "15px";
      expandBtn.style.lineHeight = "normal";
      captionBtn.style.display = "";
      bar.style.left = "auto";
      bar.style.right = "2px";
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
      expandBtn.textContent = "⤢";
      expandBtn.style.background = "rgba(255,255,255,.32)";
      expandBtn.style.color = "rgba(0,0,0,.45)";
      expandBtn.style.width = "38px";
      expandBtn.style.height = "38px";
      expandBtn.style.padding = "0";
      expandBtn.style.borderRadius = "50%";
      expandBtn.style.fontSize = "19px";
      expandBtn.style.lineHeight = "38px";
      captionBtn.style.display = "none";
      placeBar();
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

    let hadStream = !!video.srcObject;
    const setupAt = Date.now();
    const cleanup = setInterval(() => {
      if (video.srcObject) hadStream = true;
      const tracks = video.srcObject && video.srcObject.getTracks
        ? video.srcObject.getTracks() : [];
      const ended = !document.body.contains(video) ||
        (hadStream && !video.srcObject) ||
        (!hadStream && Date.now() - setupAt > 30000) ||
        (tracks.length && tracks.every((t) => t.readyState === "ended"));
      if (ended) {
        clearInterval(cleanup);
        clearInterval(placeTimer);
        clearInterval(captionTimer);
        if (overlay) overlay.remove();
        bar.remove();
        document.querySelectorAll(".muse-voice-bar").forEach((b) => b.remove());
        activeSetup = false;
        setTranslateVisible(true);
      }
    }, 1000);
  }

  function scan() {
    document.querySelectorAll("video").forEach((v) => {
      const r = v.getBoundingClientRect();
      if ((v.srcObject || (r.width > 60 && r.height > 60)) && !done.has(v)) {
        done.add(v);
        setup(v);
      }
    });
  }

  const noteVoiceHash = () => {
    if (location.href.includes("muse-voice")) {
      try { localStorage.setItem("muse-voice-intent", String(Date.now())); } catch (e) {}
      if (!window.__museVoiceWatching) location.reload();
    }
  };
  noteVoiceHash();
  window.addEventListener("hashchange", noteVoiceHash);
  setInterval(noteVoiceHash, 700);
  let voiceIntent = 0;
  try { voiceIntent = Number(localStorage.getItem("muse-voice-intent") || 0); } catch (e) {}
  if (voiceIntent && Date.now() - voiceIntent < 60000) {
    window.__museVoiceWatching = true;
    const dbg = document.createElement("div");
    dbg.style.cssText = "position:fixed;left:8px;right:8px;bottom:120px;z-index:2147483002;background:#000;color:#fff;font-size:13px;padding:8px;border-radius:10px;text-align:center;";
    dbg.textContent = "語音捷徑：已收到，找電話圖示中";
    const mountDbg = () => { if (document.body && !document.body.contains(dbg)) document.body.appendChild(dbg); };
    mountDbg(); document.addEventListener("DOMContentLoaded", mountDbg);
    setTimeout(() => dbg.remove(), 20000);
    window.__museVoiceDbg = dbg;
    let tries = 0;
    const tapPhone = setInterval(() => {
      tries += 1;
      if (tries > 60) { clearInterval(tapPhone); return; }
      const btns = Array.from(document.querySelectorAll("button, [role=button]"));
      const phone = btns.find((b) => {
        const label = (b.getAttribute("aria-label") || "") + " " +
          (b.getAttribute("title") || "");
        return /語音|通話|電話|voice|call/i.test(label);
      });
      let target = phone;
      if (!target) {
        const topBtns = btns.filter((b) => {
          const r = b.getBoundingClientRect();
          return r.top < 140 && r.width > 24 && r.width < 90 &&
            r.left > window.innerWidth * 0.55;
        }).sort((a, b) =>
          a.getBoundingClientRect().left - b.getBoundingClientRect().left);
        if (topBtns.length >= 2) target = topBtns[topBtns.length - 2];
      }
      if (target) {
        clearInterval(tapPhone);
        history.replaceState(null, "", location.pathname + location.search);
        try { localStorage.removeItem("muse-voice-intent"); } catch (e) {}
        if (window.__museVoiceDbg) window.__museVoiceDbg.textContent = "語音捷徑：找到電話圖示，已自動按";
        target.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
        target.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
        target.click();
      }
    }, 500);
  }

  if (/(^|\.)muse\.ai$/.test(location.hostname)) {
    const key = "muse-scroll-" + location.pathname;
    try {
      const savedY = Number(sessionStorage.getItem(key) || 0);
      if (savedY > 0) {
        let n = 0;
        const restore = setInterval(() => {
          n += 1;
          window.scrollTo(0, savedY);
          if (n > 10 || Math.abs(window.scrollY - savedY) < 4) {
            clearInterval(restore);
          }
        }, 300);
      }
    } catch (e) {}
    setInterval(() => {
      try {
        if (window.scrollY > 0) {
          sessionStorage.setItem(key, String(window.scrollY));
        }
      } catch (e) {}
    }, 500);
    document.addEventListener("scroll", (ev) => {
      const el = ev.target;
      if (el && el.scrollTop > 0 && el !== document) {
        try { sessionStorage.setItem(key + "-el", String(el.scrollTop)); sessionStorage.setItem("muse-scroll-global", String(el.scrollTop)); } catch (e) {}
      }
    }, true);
    try {
      const savedEl = Number(sessionStorage.getItem(key + "-el") || sessionStorage.getItem("muse-scroll-global") || 0);
      if (savedEl > 0) {
        let n = 0;
        const restoreEl = setInterval(() => {
          n += 1;
          document.querySelectorAll("div").forEach((d) => {
            if (d.scrollHeight > d.clientHeight + 200 && d.clientHeight > 300) {
              d.scrollTop = savedEl;
            }
          });
          if (n > 33) clearInterval(restoreEl);
        }, 300);
      }
    } catch (e) {}
  }

  const start = () => {
    new MutationObserver(scan).observe(document.documentElement, {
      childList: true, subtree: true,
    });
    scan();
    setInterval(scan, 100);
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
