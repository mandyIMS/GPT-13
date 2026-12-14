// Voice call: small card by default, tap 放大 for fullscreen,
// tap 縮小 to go back. 字幕 button toggles caption text in fullscreen.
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

  function findCaption(video, controls) {
    // Caption bubble: a positioned element near the card with real text,
    // not containing the video or the buttons.
    const card = controls ? controls.parentElement : video.parentElement;
    let root = card;
    for (let i = 0; i < 4 && root && root.parentElement &&
         root.parentElement !== document.body; i++) {
      root = root.parentElement;
    }
    if (!root) return null;
    let best = null;
    root.querySelectorAll("div").forEach((d) => {
      if (d.contains(video) || (controls && d.contains(controls))) return;
      const t = (d.textContent || "").trim();
      if (t.length < 4 || t.length > 300) return;
      const r = d.getBoundingClientRect();
      if (r.width < 80 || r.height < 20 || r.height > 220) return;
      if (!best || t.length > (best.textContent || "").trim().length) best = d;
    });
    return best;
  }

  function setup(video) {
    const controls = findControls(video);
    let caption = findCaption(video, controls);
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
    const saveCaption = () => {
      if (caption && !saved.some((x) => x.node === caption)) save(caption);
    };
    saveCaption();

    const bar = document.createElement("div");
    bar.style.cssText = [
      "position:fixed", "right:12px", "bottom:170px",
      "z-index:2147483001", "display:flex", "gap:8px",
    ].join(";");
    const mkBtn = (label) => {
      const b = document.createElement("button");
      b.textContent = label;
      b.style.cssText = [
        "padding:10px 14px", "border-radius:999px", "border:none",
        "background:rgba(0,0,0,.65)", "color:#fff", "font-size:15px",
      ].join(";");
      bar.appendChild(b);
      return b;
    };
    const expandBtn = mkBtn("放大");
    const captionBtn = mkBtn("字幕關");
    captionBtn.style.display = "none";
    document.body.appendChild(bar);

    let overlay = null;
    let captionOn = true;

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
      if (!caption) { caption = findCaption(video, controls); saveCaption(); }
      if (caption) {
        caption.style.cssText += [
          ";position:absolute!important", "left:16px!important",
          "right:16px!important", "bottom:110px!important",
          "z-index:2!important", "margin:0!important",
          "display:" + (captionOn ? "block" : "none") + "!important",
        ].join(";");
        overlay.appendChild(caption);
      }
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
      bar.style.bottom = "100px";
      // Caption may only appear once speech starts; keep looking.
      const hunt = setInterval(() => {
        if (!overlay) { clearInterval(hunt); return; }
        if (!caption) { caption = findCaption(video, controls); saveCaption(); }
        if (caption && !overlay.contains(caption)) {
          caption.style.cssText += [
            ";position:absolute!important", "left:16px!important",
            "right:16px!important", "bottom:110px!important",
            "z-index:2!important", "margin:0!important",
            "display:" + (captionOn ? "block" : "none") + "!important",
          ].join(";");
          overlay.appendChild(caption);
        }
        if (caption && overlay.contains(caption)) clearInterval(hunt);
      }, 800);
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
      bar.style.bottom = "170px";
    }

    expandBtn.addEventListener("click", () => {
      if (overlay) shrink(); else expand();
    });
    captionBtn.addEventListener("click", () => {
      captionOn = !captionOn;
      captionBtn.textContent = captionOn ? "字幕關" : "字幕開";
      if (!caption) { caption = findCaption(video, controls); saveCaption(); }
      if (caption && overlay && !overlay.contains(caption)) {
        caption.style.cssText += [
          ";position:absolute!important", "left:16px!important",
          "right:16px!important", "bottom:110px!important",
          "z-index:2!important", "margin:0!important",
        ].join(";");
        overlay.appendChild(caption);
      }
      if (caption) {
        caption.style.setProperty("display", captionOn ? "block" : "none", "important");
      }
    });

    const cleanup = setInterval(() => {
      const tracks = video.srcObject && video.srcObject.getTracks
        ? video.srcObject.getTracks() : [];
      const ended = !video.srcObject ||
        (tracks.length && tracks.every((t) => t.readyState === "ended"));
      if (ended) {
        clearInterval(cleanup);
        if (overlay) overlay.remove();
        bar.remove();
      }
    }, 1000);
  }

  function scan() {
    document.querySelectorAll("video").forEach((v) => {
      if (v.srcObject && !done.has(v)) {
        done.add(v);
        setTimeout(() => setup(v), 400);
      }
    });
  }

  const start = () => {
    new MutationObserver(scan).observe(document.documentElement, {
      childList: true, subtree: true,
    });
    scan();
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
