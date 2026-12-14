// Voice call fullscreen only. No diagnostics recording.
(() => {
  if (window.__museVoiceFs) return;
  window.__museVoiceFs = true;

  const done = new WeakSet();

  function makeFullscreen(video) {
    // Find the control bar: nearest ancestor (up to 8) holding buttons,
    // then take the smallest child subtree that contains the buttons
    // but not the video.
    let controls = null;
    let el = video.parentElement;
    for (let i = 0; i < 8 && el && el !== document.body; i++) {
      const btns = el.querySelectorAll ? el.querySelectorAll("button") : [];
      if (btns.length) {
        let bar = btns[0];
        while (bar.parentElement && bar.parentElement !== el &&
               !bar.parentElement.contains(video)) {
          bar = bar.parentElement;
        }
        controls = bar;
        break;
      }
      el = el.parentElement;
    }

    const overlay = document.createElement("div");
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

    if (controls) {
      controls.style.cssText += [
        ";position:absolute!important", "left:50%!important",
        "bottom:36px!important", "transform:translateX(-50%)!important",
        "z-index:2!important", "margin:0!important",
      ].join(";");
      overlay.appendChild(controls);
    }

    // Clean up when the call ends (video removed or stream ended).
    const cleanup = setInterval(() => {
      const tracks = video.srcObject && video.srcObject.getTracks
        ? video.srcObject.getTracks() : [];
      const ended = !video.srcObject ||
        (tracks.length && tracks.every((t) => t.readyState === "ended"));
      if (ended) {
        clearInterval(cleanup);
        overlay.remove();
      }
    }, 1000);
  }

  function scan() {
    document.querySelectorAll("video").forEach((v) => {
      if (v.srcObject && !done.has(v)) {
        done.add(v);
        // Give the site a moment to attach the control bar.
        setTimeout(() => makeFullscreen(v), 400);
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
