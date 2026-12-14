(() => {
  if (window.__gptDiagInstalled) return;
  window.__gptDiagInstalled = true;

  const nativePrompt = typeof window.prompt === "function" ? window.prompt.bind(window) : null;
  let inSend = false;

  function safeStr(v) {
    try {
      if (v === null || v === undefined) return String(v);
      if (typeof v === "string") return v;
      if (v instanceof Error) return `${v.name || "Error"}:${v.message || ""}`;
      return JSON.stringify(v);
    } catch (_) {
      try {
        return String(v);
      } catch (__) {
        return "[unserializable]";
      }
    }
  }

  function redactUrl(u) {
    try {
      const s = String(u);
      const q = s.indexOf("?");
      return q >= 0 ? s.slice(0, q) + "?[redacted]" : s;
    } catch (_) {
      return "[url]";
    }
  }

  function send(tag, msg) {
    if (!nativePrompt || inSend) return;
    inSend = true;
    try {
      const payload = `${tag}: ${safeStr(msg)}`.replace(/\s+/g, " ").slice(0, 320);
      nativePrompt("__GPT_DIAG__", payload);
    } catch (_) {
    } finally {
      inSend = false;
    }
  }

  const md = navigator.mediaDevices;
  send(
    "boot",
    `href=${redactUrl(location.href)} secure=${window.isSecureContext} ua=${navigator.userAgent} ` +
      `plat=${navigator.platform} md=${!!md} gum=${!!(md && md.getUserMedia)} ` +
      `enum=${!!(md && md.enumerateDevices)} ac=${!!(window.AudioContext || window.webkitAudioContext)} ` +
      `rtc=${!!window.RTCPeerConnection} dpip=${!!window.documentPictureInPicture}`
  );

  // Codec capability inventory (voice ULLC requirement check)
  try {
    for (const [name, cls] of [["sender", window.RTCRtpSender], ["receiver", window.RTCRtpReceiver]]) {
      for (const kind of ["audio", "video"]) {
        try {
          const caps = cls && cls.getCapabilities ? cls.getCapabilities(kind) : null;
          send(`caps.${name}.${kind}`, caps
            ? caps.codecs.map((c) => `${c.mimeType}/${c.clockRate}/${c.channels ?? "-"}${c.sdpFmtpLine ? " [" + c.sdpFmtpLine + "]" : ""}`).join(", ")
            : "null");
          if (caps && caps.headerExtensions) {
            send(`hdr.${name}.${kind}`, caps.headerExtensions.map((h) => h.uri).join(", "));
          }
        } catch (e) {
          send(`caps.${name}.${kind}.ERR`, safeStr(e));
        }
      }
    }
    send("webcodecs", `AudioEncoder=${typeof window.AudioEncoder} AudioDecoder=${typeof window.AudioDecoder}`);
    if (typeof window.AudioEncoder !== "undefined" && window.AudioEncoder.isConfigSupported) {
      for (const cfg of [
        { codec: "opus", sampleRate: 48000, numberOfChannels: 2, bitrate: 32000 },
        { codec: "opus", sampleRate: 48000, numberOfChannels: 1, bitrate: 32000 },
        { codec: "opus", sampleRate: 16000, numberOfChannels: 1, bitrate: 20000 },
      ]) {
        window.AudioEncoder.isConfigSupported(cfg)
          .then((r) => send("enc.supported", `${JSON.stringify(cfg)} -> ${r && r.supported}`))
          .catch((e) => send("enc.ERR", `${JSON.stringify(cfg)} -> ${safeStr(e)}`));
      }
    }
    send("transform", `RTCRtpScriptTransform=${typeof window.RTCRtpScriptTransform} createEncodedStreams=${typeof (window.RTCRtpSender && window.RTCRtpSender.prototype.createEncodedStreams)}`);
    for (const t of ["audio/ogg;codecs=opus", "audio/webm;codecs=opus", "audio/mp4", "audio/aac"]) {
      send("recorder", `${t} -> ${window.MediaRecorder && window.MediaRecorder.isTypeSupported ? window.MediaRecorder.isTypeSupported(t) : "n/a"}`);
    }
    if (window.RTCPeerConnection) {
      const pc = new RTCPeerConnection();
      pc.addTransceiver("audio", { direction: "sendrecv" });
      pc.createOffer().then((o) => {
        const lines = o.sdp.split("\r\n").filter((l) => /^(m=|a=rtpmap|a=fmtp|a=rtcp-fb)/.test(l));
        for (const l of lines) send("offer", l);
        pc.close();
      }).catch((e) => send("offer.ERR", safeStr(e)));
    }
  } catch (e) {
    send("caps.ERR", safeStr(e));
  }

  // Log what the page SDK asks for: getCapabilities, setCodecPreferences,
  // and local/remote description codec lines.
  try {
    for (const [name, cls] of [["sender", window.RTCRtpSender], ["receiver", window.RTCRtpReceiver]]) {
      if (cls && cls.getCapabilities && !cls.__gptWrapped) {
        const origCaps = cls.getCapabilities.bind(cls);
        cls.getCapabilities = function (kind) {
          const caps = origCaps(kind);
          try {
            send(`sdk.caps.${name}.${kind}`, caps
              ? caps.codecs.map((c) => c.mimeType).join(", ")
              : "null");
          } catch (_) {}
          return caps;
        };
        cls.__gptWrapped = true;
      }
    }
    if (window.RTCRtpTransceiver && window.RTCRtpTransceiver.prototype.setCodecPreferences) {
      const origPrefs = window.RTCRtpTransceiver.prototype.setCodecPreferences;
      window.RTCRtpTransceiver.prototype.setCodecPreferences = function (codecs) {
        try {
          send("sdk.setCodecPreferences", (codecs || []).map((c) =>
            `${c.mimeType}/${c.clockRate}/${c.channels ?? "-"}${c.sdpFmtpLine ? " [" + c.sdpFmtpLine + "]" : ""}`).join(", "));
        } catch (_) {}
        return origPrefs.call(this, codecs);
      };
    }
    if (window.RTCPeerConnection) {
      for (const method of ["setLocalDescription", "setRemoteDescription"]) {
        const origDesc = window.RTCPeerConnection.prototype[method];
        if (typeof origDesc === "function") {
          window.RTCPeerConnection.prototype[method] = function (desc) {
            try {
              const sdp = desc && desc.sdp ? String(desc.sdp) : "";
              const lines = sdp.split("\r\n").filter((l) =>
                /^(m=audio|a=rtpmap|a=fmtp|a=extmap)/.test(l));
              for (const l of lines.slice(0, 24)) send(`sdk.${method}`, l);
              if (!lines.length) send(`sdk.${method}`, `type=${desc && desc.type} no-audio-lines`);
            } catch (_) {}
            return origDesc.call(this, desc);
          };
        }
      }
    }
  } catch (e) {
    send("sdkwrap.ERR", safeStr(e));
  }

  // Hook permissions.query
  if (navigator.permissions && typeof navigator.permissions.query === "function") {
    const origQuery = navigator.permissions.query.bind(navigator.permissions);
    navigator.permissions.query = function (desc) {
      return origQuery(desc).then(
        (res) => {
          if (desc && (desc.name === "microphone" || desc.name === "camera")) {
            send("perm.query", `${desc.name}->${res && res.state}`);
          }
          return res;
        },
        (err) => {
          send("perm.query.ERR", `${desc && desc.name}: ${safeStr(err)}`);
          throw err;
        }
      );
    };
  }

  // Hook mediaDevices.enumerateDevices & getUserMedia
  if (md) {
    if (typeof md.enumerateDevices === "function") {
      const origEnum = md.enumerateDevices.bind(md);
      md.enumerateDevices = function () {
        return origEnum().then(
          (list) => {
            const summary = (list || [])
              .map((d) => `${d.kind}:${d.label || "(nolabel)"}:${(d.deviceId || "").slice(0, 8)}`)
              .join(",");
            send("enum", `n=${list ? list.length : 0} [${summary}]`);
            return list;
          },
          (err) => {
            send("enum.ERR", safeStr(err));
            throw err;
          }
        );
      };
    }

    if (typeof md.getUserMedia === "function") {
      const origGum = md.getUserMedia.bind(md);
      md.getUserMedia = function (constraints) {
        send("gum.call", safeStr(constraints));
        return origGum(constraints).then(
          (stream) => {
            try {
              const tracks = stream.getTracks().map((t) => {
                let s = "";
                try {
                  s = JSON.stringify(t.getSettings ? t.getSettings() : {});
                } catch (_) {}
                return `${t.kind}:${t.label || "(nolabel)"}:en=${t.enabled}:mut=${t.muted}:st=${t.readyState}:${s}`;
              });
              send("gum.OK", tracks.join(" | "));
            } catch (e) {
              send("gum.OK.inspectErr", safeStr(e));
            }
            return stream;
          },
          (err) => {
            send("gum.ERR", `${err && err.name}: ${err && err.message}`);
            throw err;
          }
        );
      };
    }
  }

  // Hook AudioContext / webkitAudioContext
  for (const key of ["AudioContext", "webkitAudioContext"]) {
    const OrigAC = window[key];
    if (typeof OrigAC !== "function") continue;
    const WrappedAC = function (...args) {
      const ctx = new OrigAC(...args);
      send("ac.new", `${key} state=${ctx.state} sr=${ctx.sampleRate}`);
      try {
        ctx.addEventListener("statechange", () => {
          send("ac.state", `${ctx.state} sr=${ctx.sampleRate}`);
        });
      } catch (_) {}
      if (typeof ctx.resume === "function") {
        const origResume = ctx.resume.bind(ctx);
        ctx.resume = function () {
          return origResume().then(
            (v) => {
              send("ac.resume.OK", `state=${ctx.state}`);
              return v;
            },
            (err) => {
              send("ac.resume.ERR", safeStr(err));
              throw err;
            }
          );
        };
      }
      if (ctx.audioWorklet && typeof ctx.audioWorklet.addModule === "function") {
        const origAdd = ctx.audioWorklet.addModule.bind(ctx.audioWorklet);
        ctx.audioWorklet.addModule = function (url, opts) {
          return origAdd(url, opts).then(
            (v) => {
              send("aw.add.OK", url);
              return v;
            },
            (err) => {
              send("aw.add.ERR", `${url} -> ${safeStr(err)}`);
              throw err;
            }
          );
        };
      }
      return ctx;
    };
    WrappedAC.prototype = OrigAC.prototype;
    Object.setPrototypeOf(WrappedAC, OrigAC);
    window[key] = WrappedAC;
  }

  // Hook RTCPeerConnection
  if (typeof window.RTCPeerConnection === "function") {
    const OrigRTC = window.RTCPeerConnection;
    const WrappedRTC = function (...args) {
      const pc = new OrigRTC(...args);
      send("rtc.new", safeStr(args[0] ? { iceServers: (args[0].iceServers || []).length } : {}));
      pc.addEventListener("iceconnectionstatechange", () => {
        send("rtc.ice", pc.iceConnectionState);
      });
      pc.addEventListener("connectionstatechange", () => {
        send("rtc.conn", pc.connectionState);
      });
      pc.addEventListener("icecandidateerror", (ev) => {
        send("rtc.iceCandERR", `code=${ev.errorCode} text=${ev.errorText} url=${ev.url}`);
      });
      for (const m of ["createOffer", "createAnswer", "setLocalDescription", "setRemoteDescription"]) {
        if (typeof pc[m] === "function") {
          const origM = pc[m].bind(pc);
          pc[m] = function (...mArgs) {
            return origM(...mArgs).catch((err) => {
              send(`rtc.${m}.ERR`, safeStr(err));
              throw err;
            });
          };
        }
      }
      return pc;
    };
    WrappedRTC.prototype = OrigRTC.prototype;
    Object.setPrototypeOf(WrappedRTC, OrigRTC);
    window.RTCPeerConnection = WrappedRTC;
  }

  // Hook window.open (does the voice call open a real new window?)
  if (typeof window.open === "function") {
    const origOpen = window.open.bind(window);
    window.open = function (...args) {
      send("win.open", `url=${args[0] || ""} target=${args[1] || ""} features=${args[2] || ""}`);
      const result = origOpen(...args);
      send("win.open.result", result ? "window" : "null");
      return result;
    };
  }

  // Hook Document Picture-in-Picture (floating call window?)
  if (window.documentPictureInPicture && typeof window.documentPictureInPicture.requestWindow === "function") {
    const origReq = window.documentPictureInPicture.requestWindow.bind(window.documentPictureInPicture);
    window.documentPictureInPicture.requestWindow = function (...args) {
      send("dpip.request", safeStr(args[0] || {}));
      return origReq(...args).then(
        (w) => { send("dpip.OK", ""); return w; },
        (err) => { send("dpip.ERR", safeStr(err)); throw err; }
      );
    };
  }

  // Hook fetch (voice/rtc/errors) & WebSocket
  if (typeof window.fetch === "function") {
    const origFetch = window.fetch.bind(window);
    const interestRe = /voice|rtc|realtime|audio|token|turn|ice|call|live|session|offer|sdp|mic|media/i;
    window.fetch = function (input, init) {
      const url = typeof input === "string" ? input : (input && input.url) || "";
      const method = (init && init.method) || (input && input.method) || "GET";
      return origFetch(input, init).then(
        (res) => {
          if (!res.ok || interestRe.test(url)) {
            send("fetch", `${method} ${res.status} ${redactUrl(url)}`);
          }
          return res;
        },
        (err) => {
          send("fetch.ERR", `${method} ${redactUrl(url)} -> ${safeStr(err)}`);
          throw err;
        }
      );
    };
  }

  if (typeof window.WebSocket === "function") {
    const OrigWS = window.WebSocket;
    const WrappedWS = function (url, protocols) {
      const ws = protocols !== undefined ? new OrigWS(url, protocols) : new OrigWS(url);
      send("ws.new", redactUrl(url));
      ws.addEventListener("open", () => send("ws.open", redactUrl(url)));
      ws.addEventListener("error", () => send("ws.ERR", redactUrl(url)));
      ws.addEventListener("close", (ev) => send("ws.close", `${redactUrl(url)} code=${ev.code} reason=${ev.reason}`));
      return ws;
    };
    WrappedWS.prototype = OrigWS.prototype;
    Object.setPrototypeOf(WrappedWS, OrigWS);
    window.WebSocket = WrappedWS;
  }

  // Global errors & console.error
  window.addEventListener("error", (ev) => {
    send("win.ERR", `${ev.message} @ ${ev.filename}:${ev.lineno}`);
  });
  window.addEventListener("unhandledrejection", (ev) => {
    send("unhandled", safeStr(ev.reason));
  });
  if (console && typeof console.error === "function") {
    const origErr = console.error.bind(console);
    console.error = function (...args) {
      send("con.ERR", args.map(safeStr).join(" "));
      return origErr(...args);
    };
  }

  // Voice call card -> fullscreen: avatar video is the one with a
  // MediaStream srcObject. Stretch its card ancestors to the viewport.
  const styled = new WeakSet();
  function makeFullscreen(video) {
    // Find the card container: highest ancestor (up to 8) that also
    // holds the call buttons, so controls stay inside the fullscreen card.
    let container = video.parentElement;
    let el = video.parentElement;
    for (let i = 0; i < 8 && el && el !== document.body; i++) {
      if (el.querySelector && el.querySelector("button")) container = el;
      el = el.parentElement;
    }
    if (!container) container = video.parentElement;
    const full = (node, pos) => {
      node.style.setProperty("position", pos, "important");
      node.style.setProperty("inset", "0", "important");
      node.style.setProperty("width", "100vw", "important");
      node.style.setProperty("height", "100dvh", "important");
      node.style.setProperty("max-width", "none", "important");
      node.style.setProperty("max-height", "none", "important");
      node.style.setProperty("margin", "0", "important");
      node.style.setProperty("transform", "none", "important");
      node.style.setProperty("border-radius", "0", "important");
    };
    full(container, "fixed");
    container.style.setProperty("z-index", "2147483000", "important");
    container.style.setProperty("background", "#fff", "important");
    full(video, "absolute");
    video.style.setProperty("object-fit", "cover", "important");
    video.style.setProperty("z-index", "0", "important");
    // Keep every control in the card visible above the video.
    container.querySelectorAll("button").forEach((b) => {
      let n = b;
      for (let i = 0; i < 4 && n && n !== container; i++) {
        n.style.setProperty("position", "relative", "important");
        n.style.setProperty("z-index", "2147483002", "important");
        n = n.parentElement;
      }
    });
    styled.add(video);
    send("voice.fullscreen", "applied v2");
  }
  function scanVideos() {
    document.querySelectorAll("video").forEach((v) => {
      if (v.srcObject && !styled.has(v)) makeFullscreen(v);
    });
  }
  const mo = new MutationObserver(scanVideos);
  const startObs = () => {
    if (document.documentElement) {
      mo.observe(document.documentElement, { childList: true, subtree: true });
      scanVideos();
    }
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startObs);
  } else {
    startObs();
  }
})();
