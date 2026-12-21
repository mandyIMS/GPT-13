// Voice call: opens in fullscreen by default once the call video mounts;
// tap 縮小 to shrink back to the small card, tap ⤢ to expand again.
// 字幕 button toggles our own caption line mirroring newest chat text.
(() => {
  if (window.__museVoiceFs) return;
  window.__museVoiceFs = true;

  const done = new WeakSet();

  const consumeSwiftVoiceFullscreen = () => {
    try {
      return window.prompt("__GPT_VOICE_FS_CONSUME__", "") === "1";
    } catch (e) {
      return false;
    }
  };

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

  const bindAction = (btnEl, fn, slop = 18) => {
    let lastTap = 0;
    const fire = (ev) => {
      if (ev) {
        ev.stopPropagation();
        if (ev.cancelable) ev.preventDefault();
      }
      const now = Date.now();
      if (now - lastTap < 350) return;
      lastTap = now;
      fn();
    };
    btnEl.addEventListener("touchend", (ev) => {
      const t = ev.changedTouches && ev.changedTouches[0];
      if (t) {
        const r = btnEl.getBoundingClientRect();
        if (t.clientX < r.left - slop || t.clientX > r.right + slop ||
            t.clientY < r.top - slop || t.clientY > r.bottom + slop) {
          return;
        }
      }
      fire(ev);
    }, { passive: false });
    btnEl.addEventListener("click", fire);
  };

  const POSTER_KEY = "muse-voice-poster";
  let posterTimer = null;
  let posterCancelledAt = 0;
  let shortcutFsCancelledAt = 0;
  const hidePosterCurtain = () => {
    if (posterTimer) { clearTimeout(posterTimer); posterTimer = null; }
    document.querySelectorAll(".muse-poster-curtain").forEach((el) => el.remove());
  };
  const showPosterCurtain = (timeoutMs) => {
    if (location.pathname.startsWith("/feed")) return;
    if (posterCancelledAt && Date.now() - posterCancelledAt < 20000) return;
    let poster = "";
    try { poster = localStorage.getItem(POSTER_KEY) || ""; } catch (e) {}
    if (!poster) return;
    if (posterTimer) clearTimeout(posterTimer);
    posterTimer = setTimeout(hidePosterCurtain, timeoutMs || 15000);
    if (document.querySelector(".muse-voice-overlay") || document.querySelector(".muse-poster-curtain")) return;
    const mount = () => {
      if (!document.body || document.querySelector(".muse-voice-overlay") || document.querySelector(".muse-poster-curtain")) return;
      if (posterCancelledAt && Date.now() - posterCancelledAt < 20000) return;
      const c = document.createElement("div");
      c.className = "muse-poster-curtain";
      c.style.cssText = [
        "position:fixed", "inset:0", "width:100vw", "height:100dvh",
        "z-index:2147482999", "background:#fff", "overflow:hidden",
        "pointer-events:auto", "touch-action:manipulation",
      ].join(";");
      const img = document.createElement("img");
      img.src = poster;
      img.style.cssText = "position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none;z-index:1;";
      c.appendChild(img);
      const pill = document.createElement("div");
      pill.style.cssText = [
        "position:absolute", "left:50%", "bottom:42px", "transform:translateX(-50%)",
        "z-index:2", "padding:8px 14px", "border-radius:999px",
        "background:rgba(232,232,237,.65)", "backdrop-filter:blur(10px)",
        "-webkit-backdrop-filter:blur(10px)", "color:rgba(0,0,0,.72)",
        "font-size:13px", "display:flex", "align-items:center", "gap:10px",
        "pointer-events:auto", "touch-action:manipulation",
      ].join(";");
      ["pointerdown", "touchstart", "mousedown"].forEach((t) => {
        pill.addEventListener(t, (ev) => { ev.stopPropagation(); }, { passive: true });
      });
      const lbl = document.createElement("span");
      lbl.textContent = "語音連線中…";
      const cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.textContent = "取消";
      cancelBtn.style.cssText = [
        "border:none", "background:rgba(0,0,0,.08)", "border-radius:999px",
        "padding:6px 14px", "font-size:12px", "color:#333",
        "pointer-events:auto", "touch-action:manipulation",
        "-webkit-tap-highlight-color:transparent", "cursor:pointer",
      ].join(";");
      bindAction(cancelBtn, () => {
        posterCancelledAt = Date.now();
        shortcutFsCancelledAt = Date.now();
        try { localStorage.removeItem("muse-voice-intent"); } catch (e) {}
        try { sessionStorage.removeItem("muse-shortcut-fs"); } catch (e) {}
        hidePosterCurtain();
        window.dispatchEvent(new CustomEvent("muse-voice-cancel"));
        try { window.prompt("__GPT_VOICE_CONSUME__", ""); } catch (e) {}
        try { window.prompt("__GPT_VOICE_FS_CONSUME__", ""); } catch (e) {}
        try { window.prompt("__GPT_VOICE_CANCEL__", ""); } catch (e) {}
      }, 24);
      pill.appendChild(lbl);
      pill.appendChild(cancelBtn);
      c.appendChild(pill);
      document.body.appendChild(c);
    };
    if (document.body) mount();
    else document.addEventListener("DOMContentLoaded", mount, { once: true });
  };

  let activeSetup = false;
  let activeVideo = null;
  let activeForceCleanup = null;
  function setup(video) {
    if (activeSetup) {
      if (activeVideo && document.body.contains(activeVideo) && activeVideo.srcObject) return;
      if (activeForceCleanup) activeForceCleanup();
    }
    activeSetup = true;
    activeVideo = video;
    document.querySelectorAll(".muse-voice-bar, .muse-voice-overlay").forEach((el) => el.remove());
    setTranslateVisible(false);
    let controls = findControls(video);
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
      "z-index:2147483005", "display:flex", "gap:8px",
      "pointer-events:auto", "touch-action:manipulation",
    ].join(";");
    const swallowTouch = (ev) => { ev.stopPropagation(); };
    ["pointerdown", "touchstart", "mousedown"].forEach((t) => {
      bar.addEventListener(t, swallowTouch, { passive: true });
    });
    const applyFrostedPillStyle = (b) => {
      b.style.background = "rgba(232,232,237,.52)";
      b.style.backdropFilter = "blur(10px)";
      b.style.webkitBackdropFilter = "blur(10px)";
      b.style.color = "rgba(0,0,0,.72)";
      b.style.boxShadow = "0 1px 4px rgba(0,0,0,.06)";
      b.style.border = "0.5px solid rgba(0,0,0,.06)";
    };
    const mkBtn = (label) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = label;
      b.style.cssText = [
        "padding:9px 14px", "border-radius:999px",
        "font-size:15px",
        "pointer-events:auto", "touch-action:manipulation",
        "-webkit-tap-highlight-color:transparent",
      ].join(";");
      applyFrostedPillStyle(b);
      bar.appendChild(b);
      return b;
    };
    const applySmallExpandStyle = () => {
      expandBtn.textContent = "⤢";
      applyFrostedPillStyle(expandBtn);
      expandBtn.style.width = "34px";
      expandBtn.style.height = "34px";
      expandBtn.style.padding = "0";
      expandBtn.style.borderRadius = "50%";
      expandBtn.style.fontSize = "17px";
      expandBtn.style.lineHeight = "34px";
      expandBtn.style.textAlign = "center";
    };
    const expandBtn = mkBtn("⤢");
    applySmallExpandStyle();
    const captionBtn = mkBtn("字幕關");
    captionBtn.style.display = "none";
    document.body.appendChild(bar);
    let overlay = null;
    const placeBar = () => {
      if (overlay) return;
      if (!document.body.contains(video)) { bar.style.display = "none"; return; }
      const r = video.getBoundingClientRect();
      const c = controls ? controls.getBoundingClientRect() : null;
      if (r.width > 60 && r.height > 60) {
        bar.style.display = "flex";
        bar.style.right = "auto";
        bar.style.bottom = "auto";
        const left = Math.max(4, Math.min(window.innerWidth - 38, r.right - 20));
        const top = (c && c.height > 20)
          ? Math.max(4, c.top + (c.height - 34) / 2)
          : Math.max(4, r.bottom - 42);
        bar.style.left = Math.round(left) + "px";
        bar.style.top = Math.round(top) + "px";
      } else if (c && c.width > 40) {
        bar.style.display = "flex";
        bar.style.right = "auto";
        bar.style.left = Math.min(window.innerWidth - 46, c.right + 6) + "px";
        bar.style.bottom = "auto";
        bar.style.top = Math.max(4, c.top + (c.height - 34) / 2) + "px";
      }
    };
    placeBar();
    const placeTimer = setInterval(placeBar, 200);

    // Our own caption line inside the fullscreen overlay.
    const captionBox = document.createElement("div");
    captionBox.style.cssText = [
      "position:absolute", "left:16px", "right:16px", "bottom:106px",
      "z-index:2", "background:rgba(0,0,0,.55)", "color:#fff",
      "font-size:17px", "line-height:1.45", "padding:12px 14px",
      "border-radius:14px", "text-align:center", "display:none",
      "max-height:36vh", "overflow-y:auto", "pointer-events:none",
      "box-sizing:border-box",
    ].join(";");

    let captionOn = true;
    let lastText = "";
    const initialTexts = new WeakMap();

    function newestChatText() {
      // Latest visible text block outside our overlay/buttons:
      // during a call the transcript lands in the chat as bubbles.
      let best = "";
      document.querySelectorAll("div").forEach((d) => {
        if (overlay && overlay.contains(d)) return;
        if (bar.contains(d)) return;
        if (d.classList && (d.classList.contains("muse-shortcut-veil") || d.classList.contains("muse-poster-curtain"))) return;
        if (d.children.length > 12) return;
        if (d.scrollHeight > d.clientHeight + 60 && d.children.length > 4) return;
        const t = (d.textContent || "").trim();
        if (t.length < 2 || t.length > 6000) return;
        const r = d.getBoundingClientRect();
        if (r.width < 60 || r.height < 16 || r.height > 5000) return;
        if (r.bottom < 85 || r.top > window.innerHeight - 135) return;
        if (initialTexts.get(d) === t) return;
        best = t;
      });
      return best;
    }

    function snapshotInitial() {
      document.querySelectorAll("div").forEach((d) => {
        if (d.children.length > 12) return;
        const t = (d.textContent || "").trim();
        if (t.length >= 2 && t.length <= 6000) initialTexts.set(d, t);
      });
    }
    snapshotInitial();

    // Opening echo guard (Option A): auto-mute during Muse's initial greeting, then unmute.
    let openingMuteAttempted = false;
    let weMutedOpening = false;
    let userTouchedMic = false;
    let syntheticMicTap = false;
    let mutedAt = 0;
    let trackedMicBtn = null;
    let firstGreetingSeenAt = 0;
    let lastGreetingChangeAt = 0;
    let lastObservedGreeting = "";

    const findMicButtonIn = (ctrlRoot) => {
      if (!ctrlRoot) return null;
      const btns = Array.from(ctrlRoot.querySelectorAll("button, [role=button]"));
      if (!btns.length) return null;
      const byLabel = btns.find((b) => {
        const lbl = [
          b.getAttribute("aria-label") || "",
          b.getAttribute("title") || "",
          b.getAttribute("data-testid") || "",
        ].join(" ");
        if (/掛斷|挂断|結束|结束|hang|end|leave|揚聲器|扬声器|擴音|扩音|speaker|volume/i.test(lbl)) {
          return false;
        }
        return /麥克風|麦克风|靜音|静音|mic|mute/i.test(lbl);
      });
      if (byLabel) return byLabel;
      if (btns.length === 3) {
        btns.sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left);
        return btns[1];
      }
      return null;
    };

    const isMicButtonMuted = (b) => {
      if (!b) return false;
      if (b.getAttribute("aria-pressed") === "true") return true;
      const lbl = [b.getAttribute("aria-label") || "", b.getAttribute("title") || ""].join(" ");
      return /解除靜音|解除静音|取消靜音|取消静音|unmute|muted/i.test(lbl);
    };

    const tapMicButton = (b) => {
      if (!b || !document.body.contains(b)) return false;
      try {
        syntheticMicTap = true;
        ["pointerdown", "mousedown", "pointerup", "mouseup"].forEach((evt) => {
          b.dispatchEvent(new MouseEvent(evt, { bubbles: true, cancelable: true, view: window }));
        });
        b.click();
        return true;
      } catch (e) {
        return false;
      } finally {
        syntheticMicTap = false;
      }
    };

    const onMicUserTouch = () => {
      if (!syntheticMicTap) {
        userTouchedMic = true;
        weMutedOpening = false;
      }
    };

    const tryEnableOpeningMute = () => {
      if (openingMuteAttempted || userTouchedMic) return;
      if (!controls) {
        controls = findControls(video);
        if (controls) save(controls);
      }
      const btn = findMicButtonIn(controls);
      if (!btn) return;
      openingMuteAttempted = true;
      trackedMicBtn = btn;
      btn.addEventListener("pointerdown", onMicUserTouch, true);
      btn.addEventListener("click", onMicUserTouch, true);
      if (isMicButtonMuted(btn)) return;
      if (tapMicButton(btn)) {
        weMutedOpening = true;
        mutedAt = Date.now();
        diagLog("openingMicMute on");
      }
    };

    const releaseOpeningMute = (reason) => {
      if (!weMutedOpening || userTouchedMic) {
        weMutedOpening = false;
        return;
      }
      const btn = (trackedMicBtn && document.body.contains(trackedMicBtn))
        ? trackedMicBtn
        : findMicButtonIn(controls);
      if (btn && btn.getAttribute("aria-pressed") !== "false") {
        tapMicButton(btn);
        diagLog("openingMicMute off reason=" + reason);
      }
      weMutedOpening = false;
    };

    tryEnableOpeningMute();

    const captionTimer = setInterval(() => {
      tryEnableOpeningMute();
      const t = newestChatText();
      if (t && t !== lastObservedGreeting) {
        if (!firstGreetingSeenAt) firstGreetingSeenAt = Date.now();
        lastObservedGreeting = t;
        lastGreetingChangeAt = Date.now();
      }
      if (weMutedOpening) {
        const now = Date.now();
        if (firstGreetingSeenAt && now - lastGreetingChangeAt >= 1100 && now - mutedAt >= 1500) {
          releaseOpeningMute("greetingDone");
        } else if (now - mutedAt >= 6000) {
          releaseOpeningMute("timeout6s");
        }
      }
      if (!overlay) return;
      if (t && t !== lastText) {
        lastText = t;
        captionBox.textContent = t;
        requestAnimationFrame(() => {
          captionBox.scrollTop = captionBox.scrollHeight;
        });
      }
      captionBox.style.display =
        captionOn && captionBox.textContent ? "block" : "none";
    }, 250);

    function setTranslateVisible(v) {
      if (v) {
        delete document.documentElement.dataset.museVoiceActive;
      } else {
        document.documentElement.dataset.museVoiceActive = "1";
      }
      const b = document.getElementById("muse-translate-btn");
      if (b) b.style.display = v ? "" : "none";
    }

    let posterCaptured = false;
    const capturePosterIfReady = () => {
      if (posterCaptured || !video.videoWidth || !video.videoHeight || video.readyState < 2) return;
      posterCaptured = true;
      try {
        const w = 240;
        const h = Math.max(240, Math.round((video.videoHeight / video.videoWidth) * w));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(video, 0, 0, w, h);
          const dataUrl = canvas.toDataURL("image/jpeg", 0.72);
          if (dataUrl && dataUrl.length > 500) {
            localStorage.setItem(POSTER_KEY, dataUrl);
          }
        }
      } catch (e) {}
    };

    function expand() {
      if (overlay) return;
      hidePosterCurtain();
      document.querySelectorAll(".muse-voice-overlay").forEach((o) => o.remove());
      if (!controls) {
        controls = findControls(video);
        if (controls) save(controls);
      }
      overlay = document.createElement("div");
      overlay.className = "muse-voice-overlay";
      overlay.style.cssText = [
        "position:fixed", "inset:0", "width:100vw", "height:100dvh",
        "z-index:2147483000", "background:#fff", "overflow:hidden",
      ].join(";");
      try {
        const poster = localStorage.getItem(POSTER_KEY) || "";
        if (poster) {
          const pImg = document.createElement("img");
          pImg.src = poster;
          pImg.style.cssText = "position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:0;pointer-events:none;";
          overlay.appendChild(pImg);
        }
      } catch (e) {}
      document.body.appendChild(overlay);
      video.style.cssText += [
        ";position:absolute!important", "inset:0!important",
        "width:100%!important", "height:100%!important",
        "max-width:none!important", "max-height:none!important",
        "object-fit:cover!important", "transform:none!important",
        "border-radius:0!important", "background:transparent!important",
        "z-index:1!important",
      ].join(";");
      overlay.appendChild(video);
      try { if (video.paused) video.play().catch(() => {}); } catch (e) {}
      capturePosterIfReady();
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
      applyFrostedPillStyle(expandBtn);
      expandBtn.style.width = "auto";
      expandBtn.style.height = "auto";
      expandBtn.style.padding = "9px 14px";
      expandBtn.style.borderRadius = "999px";
      expandBtn.style.fontSize = "15px";
      expandBtn.style.lineHeight = "normal";
      captionBtn.style.display = "";
      bar.style.position = "absolute";
      bar.style.zIndex = "20";
      bar.style.left = "auto";
      bar.style.right = "8px";
      bar.style.top = "auto";
      bar.style.bottom = "36px";
      overlay.appendChild(bar);
      setTranslateVisible(false);
    }

    function shrink() {
      try {
        saved.forEach(({ node, parent, next, style }) => {
          if (!parent || !document.body.contains(parent)) return;
          if (next && next.parentNode === parent) parent.insertBefore(node, next);
          else parent.appendChild(node);
          node.setAttribute("style", style);
        });
      } catch (e) {}
      try { if (video.paused) video.play().catch(() => {}); } catch (e) {}
      document.body.appendChild(bar);
      bar.style.position = "fixed";
      bar.style.zIndex = "2147483005";
      if (overlay) overlay.remove();
      overlay = null;
      applySmallExpandStyle();
      captionBtn.style.display = "none";
      placeBar();
    }

    let userInteracted = false;

    bindAction(expandBtn, () => {
      userInteracted = true;
      if (overlay) shrink(); else expand();
    });
    bindAction(captionBtn, () => {
      captionOn = !captionOn;
      captionBtn.textContent = captionOn ? "字幕關" : "字幕開";
      captionBox.style.display =
        captionOn && captionBox.textContent ? "block" : "none";
    });

    const keepPlaying = () => {
      try { if (video.paused) video.play().catch(() => {}); } catch (e) {}
      capturePosterIfReady();
    };
    ["loadedmetadata", "loadeddata", "canplay"].forEach((evt) => {
      video.addEventListener(evt, keepPlaying);
    });

    let autoExpandTimer = null;
    let autoExpandDelayTimer = null;
    const fsRecentlyCancelled = () => shortcutFsCancelledAt && Date.now() - shortcutFsCancelledAt < 20000;
    let shortcutFsPending = !fsRecentlyCancelled() && consumeSwiftVoiceFullscreen();
    if (!shortcutFsPending && !fsRecentlyCancelled()) {
      try {
        const shortcutTs = Number(sessionStorage.getItem("muse-shortcut-fs") || 0);
        if (shortcutTs && Date.now() - shortcutTs < 15000) shortcutFsPending = true;
      } catch (e) {}
    }

    const startAutoExpandWatch = () => {
      if (autoExpandTimer || autoExpandDelayTimer || fsRecentlyCancelled()) return;
      let waitTries = 0;
      let streamSeenAt = 0;
      const tryAutoExpand = () => {
        waitTries += 1;
        if (userInteracted || overlay || !document.body.contains(video) || fsRecentlyCancelled()) {
          if (autoExpandTimer) { clearInterval(autoExpandTimer); autoExpandTimer = null; }
          return;
        }
        if (!controls) {
          controls = findControls(video);
          if (controls) save(controls);
        }
        if (!shortcutFsPending && consumeSwiftVoiceFullscreen()) {
          shortcutFsPending = true;
        }
        if (shortcutFsPending && video.srcObject) {
          if (!streamSeenAt) streamSeenAt = Date.now();
          if (controls || Date.now() - streamSeenAt >= 300) {
            if (autoExpandTimer) { clearInterval(autoExpandTimer); autoExpandTimer = null; }
            try { sessionStorage.removeItem("muse-shortcut-fs"); } catch (e) {}
            expand();
            return;
          }
        }
        if (waitTries >= 240) {
          if (autoExpandTimer) { clearInterval(autoExpandTimer); autoExpandTimer = null; }
          try { sessionStorage.removeItem("muse-shortcut-fs"); } catch (e) {}
        }
      };
      autoExpandTimer = setInterval(tryAutoExpand, 50);
      tryAutoExpand();
    };

    if (shortcutFsPending) {
      startAutoExpandWatch();
    }

    const onShortcutExpandNow = () => {
      if (overlay || !document.body.contains(video) || fsRecentlyCancelled()) return;
      userInteracted = false;
      shortcutFsPending = true;
      if (!controls) {
        controls = findControls(video);
        if (controls) save(controls);
      }
      if (video.srcObject && controls) {
        try { sessionStorage.removeItem("muse-shortcut-fs"); } catch (e) {}
        expand();
      } else {
        startAutoExpandWatch();
      }
    };
    const onVoiceCancelInSetup = () => {
      userInteracted = true;
      shortcutFsPending = false;
      if (autoExpandTimer) { clearInterval(autoExpandTimer); autoExpandTimer = null; }
      if (autoExpandDelayTimer) { clearTimeout(autoExpandDelayTimer); autoExpandDelayTimer = null; }
    };
    window.addEventListener("muse-shortcut-expand-now", onShortcutExpandNow);
    window.addEventListener("muse-voice-cancel", onVoiceCancelInSetup);

    let hadStream = !!video.srcObject;
    const setupAt = Date.now();
    const teardown = () => {
      clearInterval(cleanup);
      if (autoExpandTimer) clearInterval(autoExpandTimer);
      if (autoExpandDelayTimer) clearTimeout(autoExpandDelayTimer);
      clearInterval(placeTimer);
      clearInterval(captionTimer);
      if (trackedMicBtn) {
        trackedMicBtn.removeEventListener("pointerdown", onMicUserTouch, true);
        trackedMicBtn.removeEventListener("click", onMicUserTouch, true);
      }
      window.removeEventListener("muse-shortcut-expand-now", onShortcutExpandNow);
      window.removeEventListener("muse-voice-cancel", onVoiceCancelInSetup);
      ["loadedmetadata", "loadeddata", "canplay"].forEach((evt) => {
        video.removeEventListener(evt, keepPlaying);
      });
      hidePosterCurtain();
      if (overlay) overlay.remove();
      bar.remove();
      document.querySelectorAll(".muse-voice-bar, .muse-voice-overlay").forEach((el) => el.remove());
      done.delete(video);
      activeSetup = false;
      activeVideo = null;
      activeForceCleanup = null;
      setTranslateVisible(true);
    };
    activeForceCleanup = teardown;
    const cleanup = setInterval(() => {
      if (video.srcObject) hadStream = true;
      const tracks = video.srcObject && video.srcObject.getTracks
        ? video.srcObject.getTracks() : [];
      const ended = !document.body.contains(video) ||
        (hadStream && !video.srcObject) ||
        (!hadStream && Date.now() - setupAt > 6000) ||
        (tracks.length && tracks.every((t) => t.readyState === "ended"));
      if (ended) teardown();
    }, 1000);
  }

  function scan() {
    const onFeed = /(^|\.)muse\.ai$/.test(location.hostname) && location.pathname.startsWith("/feed");
    if (onFeed) return;
    document.querySelectorAll("video").forEach((v) => {
      if (v.srcObject && !done.has(v)) {
        done.add(v);
        setup(v);
      }
    });
  }

  const isTopFrame = (() => {
    try { return window === window.top; } catch (e) { return true; }
  })();

  const diagLog = () => {};

  if (isTopFrame) {
    const VOICE_INTENT_KEY = "muse-voice-intent";
    const consumeSwiftVoiceIntent = () => {
      try {
        return window.prompt("__GPT_VOICE_CONSUME__", "") === "1";
      } catch (e) {
        return false;
      }
    };

    const stripVoiceQueryIfNeeded = () => {
      try {
        const u = new URL(location.href);
        let changed = false;
        if (u.searchParams.has("muse-voice")) {
          u.searchParams.delete("muse-voice");
          changed = true;
        }
        if (u.hash && u.hash.includes("muse-voice")) {
          u.hash = "";
          changed = true;
        }
        if (changed) {
          history.replaceState(null, "", u.pathname + u.search + u.hash);
        }
      } catch (e) {}
    };

    const describeEl = (el) => {
      const r = el.getBoundingClientRect();
      const aria = (el.getAttribute("aria-label") || "").trim();
      const title = (el.getAttribute("title") || "").trim();
      const tid = (el.getAttribute("data-testid") || "").trim();
      const txt = (el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 24);
      const tag = el.tagName.toLowerCase();
      return `${tag}[${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)}x${Math.round(r.height)}](${aria || title || tid || txt || "no-label"})`;
    };

    const buttonLabelOf = (b) => [
      b.getAttribute("aria-label") || "",
      b.getAttribute("title") || "",
      b.getAttribute("data-testid") || "",
      (b.textContent || "").replace(/\s+/g, " ").trim().slice(0, 40),
    ].join(" ").trim();

    const EXCLUDED_BTN_RE = /更多|选项|選項|邀请|邀請|invite|menu|more|设置|設定|setting|关闭|關閉|close|搜索|搜尋|search|返回|back|分享|share|头像|頭像|profile|login|登录|登入|新建|new chat|语音输入|語音輸入|输入|輸入|录音|錄音|dictate|消息|message/i;
    const CALL_BTN_RE = /通話|通话|電話|电话|連麥|连麦|語聊|语聊|語音通話|语音通话|視頻通話|視訊通話|\bcall\b|\bphone\b|voice[\s_-]?call|audio[\s_-]?call/i;

    const findVoiceButton = (allowPositionalFallback) => {
      const nodes = Array.from(document.querySelectorAll("button, [role=button], a[href]"));
      const visible = nodes.filter((b) => {
        if (b.disabled) return false;
        if (b.closest && b.closest(".muse-voice-bar")) return false;
        const r = b.getBoundingClientRect();
        if (r.width < 12 || r.height < 12 || r.bottom <= 0 || r.top >= window.innerHeight) return false;
        const st = getComputedStyle(b);
        return st.visibility !== "hidden" && st.display !== "none";
      });

      const candidates = visible.filter((b) => {
        const r = b.getBoundingClientRect();
        if (r.width > 240 && r.height > 110) return false;
        const label = buttonLabelOf(b);
        if (EXCLUDED_BTN_RE.test(label)) return false;
        return CALL_BTN_RE.test(label);
      });
      if (candidates.length) {
        candidates.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
        return { el: candidates[0], how: "label", visible };
      }

      if (allowPositionalFallback) {
        const topBtns = visible.filter((b) => {
          const r = b.getBoundingClientRect();
          if (!(r.top < 140 && r.width > 22 && r.width < 90 &&
                r.height > 20 && r.height < 90 && r.left > window.innerWidth * 0.55)) {
            return false;
          }
          const label = buttonLabelOf(b);
          return !EXCLUDED_BTN_RE.test(label);
        }).sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left);
        if (topBtns.length >= 2) {
          return { el: topBtns[topBtns.length - 2], how: "topRightFallback", visible };
        }
        if (topBtns.length === 1) {
          return { el: topBtns[0], how: "topRightSingle", visible };
        }
      }
      return { el: null, how: "none", visible };
    };

    const dispatchClick = (el) => {
      try {
        ["pointerdown", "mousedown", "pointerup", "mouseup"].forEach((evt) => {
          el.dispatchEvent(new MouseEvent(evt, { bubbles: true, cancelable: true, view: window }));
        });
        el.click();
      } catch (e) {}
    };

    const startVoiceWatch = () => {
      if (window.__museVoiceWatching) return;
      if (posterCancelledAt && Date.now() - posterCancelledAt < 20000) return;
      window.__museVoiceWatching = true;
      showPosterCurtain();
      diagLog("voiceWatch start route=" + location.pathname + location.search);

      let tries = 0;
      let tapPhone = null;
      const finish = (clearIntent) => {
        if (tapPhone) { clearInterval(tapPhone); tapPhone = null; }
        window.removeEventListener("muse-voice-cancel", onCancelWatch);
        window.__museVoiceWatching = false;
        if (clearIntent) {
          try { localStorage.removeItem(VOICE_INTENT_KEY); } catch (e) {}
          stripVoiceQueryIfNeeded();
        }
      };
      const onCancelWatch = () => finish(true);
      window.addEventListener("muse-voice-cancel", onCancelWatch);

      const scanPhone = () => {
        if (posterCancelledAt && Date.now() - posterCancelledAt < 20000) {
          finish(true);
          return;
        }
        tries += 1;
        const alreadyInCall = !!document.querySelector(".muse-voice-bar") ||
          Array.from(document.querySelectorAll("video")).some((v) => !!v.srcObject);
        if (alreadyInCall) {
          diagLog("voiceAlreadyActive");
          let fsFlag = consumeSwiftVoiceFullscreen();
          if (!fsFlag) {
            try { fsFlag = !!Number(sessionStorage.getItem("muse-shortcut-fs") || 0); } catch (e) {}
          }
          if (fsFlag && !(shortcutFsCancelledAt && Date.now() - shortcutFsCancelledAt < 20000)) {
            window.dispatchEvent(new CustomEvent("muse-shortcut-expand-now"));
          } else {
            hidePosterCurtain();
          }
          finish(true);
          return;
        }

        const res = findVoiceButton(tries >= 28);
        if (!res.el && tries === 8) {
          const sample = res.visible.slice(0, 15).map(describeEl).join(" | ");
          diagLog("voiceScan route=" + location.pathname + " btns=" + (sample || "none"));
          if (location.pathname !== "/" && !location.pathname.startsWith("/chat")) {
            try { localStorage.setItem(VOICE_INTENT_KEY, String(Date.now())); } catch (e) {}
            location.assign("/");
            return;
          }
        }
        if (res.el) {
          diagLog("voiceTap via=" + res.how + " el=" + describeEl(res.el));
          showPosterCurtain(12000);
          dispatchClick(res.el);
          finish(true);
          return;
        }

        if (tries >= 72) {
          const sample = res.visible.slice(0, 12).map(describeEl).join(" | ");
          diagLog("voiceTimeout route=" + location.pathname + " btns=" + (sample || "none"));
          hidePosterCurtain();
          finish(true);
        }
      };
      tapPhone = setInterval(scanPhone, 250);
      scanPhone();
    };

    const checkVoiceIntent = () => {
      let active = false;
      let freshLaunch = false;
      try {
        if (location.href.includes("muse-voice")) {
          localStorage.setItem(VOICE_INTENT_KEY, String(Date.now()));
          stripVoiceQueryIfNeeded();
          active = true;
          freshLaunch = true;
        }
      } catch (e) {}
      if (!active && consumeSwiftVoiceIntent()) {
        try { localStorage.setItem(VOICE_INTENT_KEY, String(Date.now())); } catch (e) {}
        active = true;
        freshLaunch = true;
      }
      if (freshLaunch) {
        posterCancelledAt = 0;
        shortcutFsCancelledAt = 0;
      }
      if (!active) {
        if (posterCancelledAt && Date.now() - posterCancelledAt < 20000) return;
        try {
          const ts = Number(localStorage.getItem(VOICE_INTENT_KEY) || 0);
          if (ts && Date.now() - ts < 60000) active = true;
        } catch (e) {}
      }
      if (active) startVoiceWatch();
    };

    const ACTION_KEY = "muse-pending-action";
    const consumeSwiftAction = () => {
      try {
        return window.prompt("__GPT_ACTION_CONSUME__", "") || "";
      } catch (e) {
        return "";
      }
    };

    const isVisibleClickable = (el) => {
      if (!el || el.disabled) return false;
      if (el.closest && (el.closest(".muse-voice-bar") || el.closest(".muse-poster-curtain") || el.closest(".muse-voice-overlay"))) {
        return false;
      }
      const r = el.getBoundingClientRect();
      if (r.width < 12 || r.height < 12 || r.bottom <= 0 || r.top >= window.innerHeight) return false;
      const st = getComputedStyle(el);
      return st.visibility !== "hidden" && st.display !== "none";
    };

    const startSettingsWatch = () => {
      if (window.__museSettingsWatching) return;
      window.__museSettingsWatching = true;
      let tries = 0;
      let moreTapped = false;
      let drawerTapped = false;
      const finish = (clearStored) => {
        clearInterval(timer);
        window.__museSettingsWatching = false;
        if (clearStored) {
          try { sessionStorage.removeItem(ACTION_KEY); } catch (e) {}
        }
      };

      const scanSettings = () => {
        tries += 1;
        const clickables = Array.from(document.querySelectorAll("button, a, [role=menuitem], [role=button], [role=tab]"))
          .filter(isVisibleClickable);

        const settingsEl = clickables.find((el) => {
          const txt = (el.textContent || "").replace(/\s+/g, " ").trim();
          const aria = (el.getAttribute("aria-label") || "").trim();
          const title = (el.getAttribute("title") || "").trim();
          if (txt.length > 24 && !aria && !title) return false;
          return /^(設定|设置|settings|帳號設定|账号设置|系統設定|系统设置)$/i.test(txt) ||
            /^(設定|设置|settings)$/i.test(aria) ||
            /^(設定|设置|settings)$/i.test(title);
        });
        if (settingsEl) {
          dispatchClick(settingsEl);
          finish(true);
          return;
        }

        if (!moreTapped) {
          const moreBtn = clickables.find((el) => {
            const r = el.getBoundingClientRect();
            if (r.top < window.innerHeight * 0.65) return false;
            const txt = (el.textContent || "").replace(/\s+/g, " ").trim();
            const aria = (el.getAttribute("aria-label") || "").trim();
            return /^(更多|more)$/i.test(txt) || /^(更多|more)$/i.test(aria);
          });
          if (moreBtn) {
            moreTapped = true;
            dispatchClick(moreBtn);
            return;
          }
        }

        if (!drawerTapped && tries >= 6) {
          const drawerBtn = clickables.find((el) => {
            const aria = (el.getAttribute("aria-label") || "").trim();
            return aria === "hatch-chat-switcher-trigger";
          });
          if (drawerBtn) {
            drawerTapped = true;
            dispatchClick(drawerBtn);
            return;
          }
        }

        if (tries >= 10 && location.pathname !== "/" && !location.pathname.startsWith("/chat")) {
          try {
            sessionStorage.setItem(ACTION_KEY, JSON.stringify({ name: "settings", ts: Date.now() }));
          } catch (e) {}
          finish(false);
          location.assign("/");
          return;
        }

        if (tries >= 36) {
          finish(true);
        }
      };

      const timer = setInterval(scanSettings, 200);
      scanSettings();
    };

    const checkMuseAction = () => {
      if (!/(^|\.)muse\.ai$/.test(location.hostname)) return;
      let action = consumeSwiftAction();
      if (!action) {
        try {
          const raw = sessionStorage.getItem(ACTION_KEY);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && parsed.ts && Date.now() - parsed.ts < 30000) {
              action = parsed.name || "";
            } else {
              sessionStorage.removeItem(ACTION_KEY);
            }
          }
        } catch (e) {}
      } else {
        try { sessionStorage.setItem(ACTION_KEY, JSON.stringify({ name: action, ts: Date.now() })); } catch (e) {}
      }
      if (action === "settings") {
        startSettingsWatch();
      }
    };

    const runShortcutChecks = () => {
      checkVoiceIntent();
      checkMuseAction();
    };

    const scheduleWarmChecks = () => {
      runShortcutChecks();
      setTimeout(runShortcutChecks, 150);
      setTimeout(runShortcutChecks, 450);
      setTimeout(runShortcutChecks, 1000);
    };

    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", runShortcutChecks);
    } else {
      runShortcutChecks();
    }
    window.addEventListener("pageshow", scheduleWarmChecks);
    window.addEventListener("focus", scheduleWarmChecks);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") scheduleWarmChecks();
    });
    window.addEventListener("hashchange", runShortcutChecks);
    // Keep checking cleanly while visible so warm shortcuts work even without focus events.
    setInterval(() => {
      if (!document.hidden && !window.__museVoiceWatching && !window.__museSettingsWatching) {
        runShortcutChecks();
      }
    }, 800);
  }

  if (isTopFrame && /(^|\.)muse\.ai$/.test(location.hostname)) {
    try { history.scrollRestoration = "manual"; } catch (e) {}

    const ROUTE_KEY_PREFIX = "muse-feed-v2:";
    const routeKeyOf = () => location.pathname + location.search;
    const isRootScroller = (el) =>
      !el || el === document || el === document.documentElement || el === document.body;

    const getScrollTop = (el) => {
      if (isRootScroller(el)) {
        return Math.max(window.scrollY || 0, (document.scrollingElement && document.scrollingElement.scrollTop) || 0);
      }
      return el.scrollTop || 0;
    };

    const setScrollTop = (el, val) => {
      const target = Math.max(0, val);
      if (isRootScroller(el)) {
        window.scrollTo(0, target);
        if (document.scrollingElement) document.scrollingElement.scrollTop = target;
        return;
      }
      el.scrollTop = target;
    };

    const getMetrics = (el) => {
      if (isRootScroller(el)) {
        const se = document.scrollingElement || document.documentElement;
        return {
          top: getScrollTop(el),
          max: Math.max(0, (se ? se.scrollHeight : 0) - window.innerHeight),
          clientH: window.innerHeight,
        };
      }
      return {
        top: el.scrollTop || 0,
        max: Math.max(0, el.scrollHeight - el.clientHeight),
        clientH: el.clientHeight || 0,
      };
    };

    const isEligibleScroller = (el) => {
      if (!el || el === document) return false;
      if (isRootScroller(el)) {
        const m = getMetrics(el);
        return m.max > 80;
      }
      if (!document.body || !document.body.contains(el)) return false;
      if (el.closest && el.closest(".muse-voice-bar")) return false;
      const st = getComputedStyle(el);
      if (!/(auto|scroll|overlay)/.test(st.overflowY)) return false;
      const r = el.getBoundingClientRect();
      if (r.width < Math.min(260, window.innerWidth * 0.5) || r.height < 220) return false;
      return el.scrollHeight > el.clientHeight + 80;
    };

    let activeScroller = null;
    const findBestScroller = () => {
      if (activeScroller && isEligibleScroller(activeScroller)) return activeScroller;
      let best = null;
      let bestScore = -1;
      const rootEl = document.scrollingElement || document.documentElement;
      if (isEligibleScroller(rootEl)) {
        best = rootEl;
        bestScore = window.innerWidth * window.innerHeight + Math.min(rootEl.scrollHeight, 12000);
      }
      document.querySelectorAll("div, main, section").forEach((el) => {
        if (!isEligibleScroller(el)) return;
        const r = el.getBoundingClientRect();
        const score = r.width * r.height + Math.min(el.scrollHeight, 20000) + (el.scrollTop > 0 ? 500000 : 0);
        if (score > bestScore) {
          bestScore = score;
          best = el;
        }
      });
      return best;
    };

    const extractAnchor = (el, containerTop) => {
      if (!el || !el.getBoundingClientRect) return null;
      const r = el.getBoundingClientRect();
      if (r.width < 80 || r.height < 36 || r.height > 900) return null;
      let href = "";
      if (el.tagName === "A" && el.getAttribute("href")) {
        href = el.getAttribute("href");
      } else {
        const a = el.querySelector && el.querySelector("a[href]");
        if (a) href = a.getAttribute("href") || "";
      }
      if (href === "#" || href.startsWith("javascript:")) href = "";
      const dataId = el.getAttribute("data-id") || el.getAttribute("data-item-id") || el.getAttribute("data-post-id") || "";
      let media = "";
      const img = el.tagName === "IMG" ? el : (el.querySelector && el.querySelector("img[src]"));
      if (img && img.getAttribute("src")) {
        media = img.getAttribute("src").split("?")[0].slice(-64);
      }
      const text = (el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 56);
      if (!href && !dataId && !media && text.length < 4) return null;
      return {
        href,
        dataId,
        media,
        text: text.length >= 4 ? text : "",
        offset: Math.round(r.top - containerTop),
      };
    };

    const collectVisibleAnchors = (scroller, preferredEl) => {
      const scope = isRootScroller(scroller) ? document.body : scroller;
      if (!scope) return [];
      const cTop = isRootScroller(scroller) ? 0 : scroller.getBoundingClientRect().top;
      const cBottom = isRootScroller(scroller) ? window.innerHeight : scroller.getBoundingClientRect().bottom;
      const out = [];
      const seenKey = new Set();
      const pushCandidate = (node) => {
        if (!node || out.length >= 3) return;
        const a = extractAnchor(node, cTop);
        if (!a) return;
        const sig = a.href || a.dataId || a.media || a.text;
        if (!sig || seenKey.has(sig)) return;
        seenKey.add(sig);
        out.push(a);
      };

      if (preferredEl && scope.contains(preferredEl)) {
        let cur = preferredEl;
        for (let i = 0; i < 6 && cur && cur !== scope; i++) {
          const r = cur.getBoundingClientRect();
          if (r.height >= 48 && r.height <= 750 && r.width >= 100) {
            pushCandidate(cur);
            if (out.length) break;
          }
          cur = cur.parentElement;
        }
      }

      const items = scope.querySelectorAll("a[href], article, [data-id], [data-item-id], [data-post-id], li");
      for (const el of items) {
        if (out.length >= 3) break;
        const r = el.getBoundingClientRect();
        if (r.bottom > cTop + 20 && r.top < cBottom - 20) pushCandidate(el);
      }
      if (!out.length) {
        const cards = scope.querySelectorAll("div");
        for (const el of cards) {
          if (out.length >= 3) break;
          const r = el.getBoundingClientRect();
          if (r.bottom > cTop + 20 && r.top < cBottom - 20 && r.height >= 70 && r.height <= 650 && r.width >= 120) {
            pushCandidate(el);
          }
        }
      }
      return out;
    };

    const findMatchingAnchorEl = (scroller, anchors) => {
      const scope = isRootScroller(scroller) ? document.body : scroller;
      if (!scope || !anchors || !anchors.length) return null;
      for (const a of anchors) {
        if (a.href) {
          const els = scope.querySelectorAll("a[href]");
          for (const el of els) {
            if (el.getAttribute("href") === a.href) {
              return { el, anchor: a, by: "href" };
            }
          }
        }
        if (a.dataId) {
          const found = scope.querySelector(`[data-id="${CSS.escape(a.dataId)}"], [data-item-id="${CSS.escape(a.dataId)}"], [data-post-id="${CSS.escape(a.dataId)}"]`);
          if (found) return { el: found, anchor: a, by: "dataId" };
        }
        if (a.media) {
          const imgs = scope.querySelectorAll("img[src]");
          for (const img of imgs) {
            if ((img.getAttribute("src") || "").split("?")[0].endsWith(a.media)) {
              return { el: img, anchor: a, by: "media" };
            }
          }
        }
        if (a.text) {
          const nodes = scope.querySelectorAll("a, article, li, div");
          for (const n of nodes) {
            const r = n.getBoundingClientRect();
            if (r.height >= 40 && r.height <= 750 && r.width >= 100) {
              const t = (n.textContent || "").replace(/\s+/g, " ").trim().slice(0, 56);
              if (t === a.text) return { el: n, anchor: a, by: "text" };
            }
          }
        }
      }
      return null;
    };

    const liveSnapshots = Object.create(null);
    let lastTapEl = null;
    let lastTapTime = 0;
    let currentRoute = routeKeyOf();
    let activeRestoreCancel = null;

    const captureSnapshotForRoute = (route, scroller, tapEl) => {
      const targetScroller = scroller || findBestScroller();
      if (!targetScroller) return;
      const m = getMetrics(targetScroller);
      if (m.top <= 20) return;
      const anchors = collectVisibleAnchors(targetScroller, tapEl);
      liveSnapshots[route] = {
        top: Math.round(m.top),
        max: Math.round(m.max),
        anchors,
        ts: Date.now(),
      };
    };

    const persistRouteSnapshot = (route) => {
      const snap = liveSnapshots[route];
      if (!snap || snap.top <= 20) return;
      try {
        sessionStorage.setItem(ROUTE_KEY_PREFIX + route, JSON.stringify(snap));
        const a0 = snap.anchors && snap.anchors[0];
        const aSig = a0 ? (a0.href || a0.dataId || a0.media || a0.text || "").slice(0, 32) : "none";
        diagLog("feedSave route=" + route + " top=" + snap.top + " max=" + snap.max + " anchor=" + aSig);
      } catch (e) {}
    };

    const readRouteSnapshot = (route) => {
      try {
        const raw = sessionStorage.getItem(ROUTE_KEY_PREFIX + route);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || !(parsed.top > 20)) return null;
        return parsed;
      } catch (e) {
        return null;
      }
    };

    const startFeedRestore = (route, saved) => {
      if (activeRestoreCancel) { activeRestoreCancel("superseded"); activeRestoreCancel = null; }
      let cancelled = false;
      let stableTicks = 0;
      let lastMethod = "none";

      const cancel = (reason) => {
        if (cancelled) return;
        cancelled = true;
        clearInterval(timer);
        obs.disconnect();
        window.removeEventListener("touchstart", onUserScroll);
        window.removeEventListener("wheel", onUserScroll);
        if (reason) diagLog("feedRestore stop route=" + route + " reason=" + reason);
      };
      activeRestoreCancel = cancel;

      const onUserScroll = () => cancel("userInput");
      window.addEventListener("touchstart", onUserScroll, { passive: true, once: true });
      window.addEventListener("wheel", onUserScroll, { passive: true, once: true });

      const step = () => {
        if (cancelled) return;
        if (routeKeyOf() !== route) { cancel("routeChanged"); return; }
        const scroller = findBestScroller();
        if (!scroller) return;
        const m = getMetrics(scroller);
        const cTop = isRootScroller(scroller) ? 0 : scroller.getBoundingClientRect().top;

        const hit = findMatchingAnchorEl(scroller, saved.anchors);
        if (hit) {
          const elTop = hit.el.getBoundingClientRect().top;
          const desiredTop = Math.max(0, getScrollTop(scroller) + (elTop - cTop - hit.anchor.offset));
          if (Math.abs(getScrollTop(scroller) - desiredTop) > 8) {
            setScrollTop(scroller, desiredTop);
            stableTicks = 0;
          } else {
            stableTicks += 1;
          }
          lastMethod = "anchor:" + hit.by;
          if (stableTicks >= 2) {
            activeScroller = scroller;
            diagLog("feedRestore ok route=" + route + " method=" + lastMethod + " top=" + Math.round(getScrollTop(scroller)));
            cancel(null);
          }
          return;
        }

        if (m.max >= saved.top - 24) {
          if (Math.abs(getScrollTop(scroller) - saved.top) > 12) {
            setScrollTop(scroller, saved.top);
            stableTicks = 0;
          } else {
            stableTicks += 1;
          }
          lastMethod = "top";
          if (stableTicks >= 3) {
            activeScroller = scroller;
            diagLog("feedRestore ok route=" + route + " method=top top=" + Math.round(getScrollTop(scroller)) + " max=" + m.max);
            cancel(null);
          }
        } else if (m.max > 40 && getScrollTop(scroller) < m.max - 10) {
          // Scroll down to encourage virtualized/infinite list growth.
          setScrollTop(scroller, m.max);
          lastMethod = "grow";
        }
      };

      const obs = new MutationObserver(() => {
        if (!cancelled) step();
      });
      if (document.body) {
        obs.observe(document.body, { childList: true, subtree: true });
      }
      let ticks = 0;
      const timer = setInterval(() => {
        ticks += 1;
        step();
        if (ticks >= 32 && !cancelled) {
          const scroller = findBestScroller();
          const m = scroller ? getMetrics(scroller) : { top: 0, max: 0 };
          diagLog("feedRestore timeout route=" + route + " targetTop=" + saved.top + " actualTop=" + Math.round(m.top) + " max=" + Math.round(m.max) + " last=" + lastMethod);
          cancel(null);
        }
      }, 250);
      step();
    };

    let lastScrollCaptureAt = 0;
    document.addEventListener("scroll", (ev) => {
      const target = ev.target === document ? (document.scrollingElement || document.documentElement) : ev.target;
      if (!isEligibleScroller(target)) return;
      activeScroller = target;
      const now = Date.now();
      if (now - lastScrollCaptureAt >= 150) {
        lastScrollCaptureAt = now;
        const route = routeKeyOf();
        captureSnapshotForRoute(route, target, Date.now() - lastTapTime < 1500 ? lastTapEl : null);
      }
    }, true);

    const recordPreClick = (ev) => {
      lastTapEl = ev.target;
      lastTapTime = Date.now();
      const route = routeKeyOf();
      captureSnapshotForRoute(route, activeScroller || findBestScroller(), lastTapEl);
    };
    document.addEventListener("pointerdown", recordPreClick, true);
    document.addEventListener("click", recordPreClick, true);

    const checkRouteTransition = () => {
      const next = routeKeyOf();
      if (next === currentRoute) return;
      const prev = currentRoute;
      currentRoute = next;
      if (activeRestoreCancel) { activeRestoreCancel(null); activeRestoreCancel = null; }
      persistRouteSnapshot(prev);
      activeScroller = null;
      const saved = readRouteSnapshot(next);
      if (saved) {
        startFeedRestore(next, saved);
      }
    };

    setInterval(checkRouteTransition, 200);
    window.addEventListener("popstate", () => setTimeout(checkRouteTransition, 50));
    window.addEventListener("beforeunload", () => persistRouteSnapshot(currentRoute));
    window.addEventListener("pagehide", () => persistRouteSnapshot(currentRoute));

    // Also handle cold reload of a route with saved scroll snapshot.
    const initialSaved = readRouteSnapshot(currentRoute);
    if (initialSaved) {
      const bootRestore = () => startFeedRestore(currentRoute, initialSaved);
      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", bootRestore);
      } else {
        bootRestore();
      }
    }
  }

  const start = () => {
    new MutationObserver(scan).observe(document.documentElement, {
      childList: true, subtree: true,
    });
    scan();
    setInterval(scan, 50);
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
