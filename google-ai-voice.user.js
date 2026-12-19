// ==UserScript==
// @name         Google AI 模式語音娃娃
// @namespace    mandy.google-ai-voice
// @version      1.1
// @description  在 Google AI 模式（udm=50）蓋上絨毛娃娃畫面：用鍵盤麥克風問問題，回答用語音念出來
// @match        *://www.google.com/search*
// @match        *://www.google.com.tw/search*
// @match        *://google.com/search*
// @match        *://google.com.tw/search*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  // 只在 AI 模式（udm=50）啟動
  if (!/[?&]udm=50(&|$)/.test(location.search)) return;
  if (document.getElementById('gav-overlay')) return;

  // ---------- 畫面 ----------
  var css = [
    '#gav-overlay{position:fixed;inset:0;z-index:2147483000;font-family:-apple-system,"PingFang TC","Microsoft JhengHei",sans-serif;color:#26313a;background:radial-gradient(circle at 50% 36%,#ffffff 0%,#f7f3e8 62%,#efe9da 100%);overflow:hidden}',
    '#gav-overlay *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}',
    '#gav-glow{position:absolute;top:10dvh;left:50%;transform:translateX(-50%);width:min(92vw,540px);aspect-ratio:1;border-radius:50%;background:radial-gradient(circle,rgba(190,228,205,.85) 0%,rgba(190,228,205,.32) 55%,rgba(190,228,205,0) 72%);opacity:.4;transition:opacity .4s}',
    '#gav-overlay.gav-listening #gav-glow{opacity:1;animation:gavGlow 1.6s ease-in-out infinite}',
    '@keyframes gavGlow{0%,100%{transform:translateX(-50%) scale(1)}50%{transform:translateX(-50%) scale(1.07)}}',
    '#gav-stage{position:absolute;inset:0;display:flex;align-items:flex-start;justify-content:center;padding-top:6dvh}',
    '#gav-avatar{height:min(58dvh,104vw);position:relative}',
    '#gav-overlay .gav-breathe{animation:gavBreathe 3.6s ease-in-out infinite;transform-origin:50% 92%}',
    '@keyframes gavBreathe{0%,100%{transform:scale(1,1)}50%{transform:scale(1.01,1.02)}}',
    '#gav-overlay .gav-blink{animation:gavBlink 4.8s infinite;transform-origin:center;transform-box:fill-box}',
    '@keyframes gavBlink{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(.08)}}',
    '#gav-face{transform-origin:200px 250px;transition:transform .5s ease}',
    '#gav-armL{transform-origin:104px 292px}',
    '#gav-armR{transform-origin:296px 292px}',
    '#gav-footL{transform-origin:152px 468px}',
    '#gav-footR{transform-origin:248px 468px}',
    '#gav-mouthOpen{transform-origin:center;transform-box:fill-box}',
    '#gav-overlay.gav-speaking #gav-mouthArc{opacity:0}',
    '#gav-overlay:not(.gav-speaking) #gav-mouthOpen{opacity:0}',
    '#gav-overlay.gav-speaking #gav-armL{animation:gavWaveL .62s ease-in-out infinite alternate}',
    '#gav-overlay.gav-speaking #gav-armR{animation:gavWaveR .62s ease-in-out infinite alternate}',
    '#gav-overlay.gav-speaking #gav-footL{animation:gavTapL .44s ease-in-out infinite alternate}',
    '#gav-overlay.gav-speaking #gav-footR{animation:gavTapR .44s ease-in-out infinite alternate}',
    '#gav-overlay.gav-speaking .gav-bounce{animation:gavBounce .62s ease-in-out infinite alternate}',
    '@keyframes gavWaveL{from{transform:rotate(5deg)}to{transform:rotate(-26deg)}}',
    '@keyframes gavWaveR{from{transform:rotate(-5deg)}to{transform:rotate(26deg)}}',
    '@keyframes gavTapL{from{transform:rotate(0deg)}to{transform:rotate(-7deg)}}',
    '@keyframes gavTapR{from{transform:rotate(0deg)}to{transform:rotate(7deg)}}',
    '@keyframes gavBounce{from{transform:translateY(0)}to{transform:translateY(-6px)}}',
    '#gav-overlay.gav-listening #gav-face{transform:rotate(-5deg)}',
    '#gav-status{position:absolute;top:calc(10px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);background:rgba(255,255,255,.88);border-radius:18px;padding:8px 16px;font-size:15px;line-height:1.45;color:#4a565e;text-align:center;max-width:94vw}',
    '#gav-caption{position:absolute;left:50%;transform:translateX(-50%);width:min(90vw,440px);bottom:calc(168px + env(safe-area-inset-bottom));background:rgba(60,60,60,.85);color:#fff;border-radius:16px;padding:10px 14px;font-size:16px;line-height:1.5;text-align:center;max-height:26dvh;overflow-y:auto}',
    '#gav-inputrow{position:absolute;left:50%;transform:translateX(-50%);width:min(92vw,460px);bottom:calc(104px + env(safe-area-inset-bottom));display:flex;gap:8px}',
    '#gav-input{flex:1;font-family:inherit;font-size:17px;padding:13px 16px;border-radius:999px;border:2px solid #d8cfb8;background:#fff;color:#26313a;outline:none;min-width:0}',
    '#gav-input:focus{border-color:#2f9e6e}',
    '#gav-send{font-family:inherit;font-size:17px;font-weight:600;color:#fff;background:#2f9e6e;border:none;border-radius:999px;padding:13px 22px;cursor:pointer}',
    '#gav-controls{position:absolute;left:0;right:0;bottom:calc(24px + env(safe-area-inset-bottom));display:flex;justify-content:center;gap:10px;padding:0 12px;flex-wrap:wrap}',
    '.gav-pill{border:none;cursor:pointer;font-family:inherit;font-size:17px;font-weight:600;color:#26313a;background:rgba(255,255,255,.94);border-radius:999px;padding:13px 24px;box-shadow:0 4px 18px rgba(90,80,60,.18)}',
    '.gav-pill:active{transform:scale(.97)}',
    '.gav-pill.gav-primary{background:#2f9e6e;color:#fff}',
    '#gav-diag{position:absolute;left:0;right:0;bottom:calc(2px + env(safe-area-inset-bottom));text-align:center;font-size:11px;color:#9a958a;padding:0 8px}',
    '#gav-restore{position:fixed;right:14px;bottom:calc(84px + env(safe-area-inset-bottom));z-index:2147483001;display:none;font-family:-apple-system,"PingFang TC",sans-serif;font-size:16px;font-weight:600;color:#fff;background:#2f9e6e;border:none;border-radius:999px;padding:12px 20px;box-shadow:0 4px 18px rgba(0,0,0,.25);cursor:pointer}'
  ].join('\n');

  var svg = [
    '<svg id="gav-avatar" viewBox="0 0 400 520" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="奶油色絨毛娃娃">',
    '<defs>',
    '<radialGradient id="gav-fur" cx="50%" cy="34%" r="78%"><stop offset="0%" stop-color="#f6ecdb"/><stop offset="55%" stop-color="#eee0c8"/><stop offset="100%" stop-color="#e2cfa9"/></radialGradient>',
    '<radialGradient id="gav-faceG" cx="50%" cy="42%" r="72%"><stop offset="0%" stop-color="#fff6e3"/><stop offset="100%" stop-color="#fbe9c8"/></radialGradient>',
    '<radialGradient id="gav-blushG" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#f7a8a8" stop-opacity=".75"/><stop offset="100%" stop-color="#f7a8a8" stop-opacity="0"/></radialGradient>',
    '<filter id="gav-soft" x="-8%" y="-8%" width="116%" height="116%"><feGaussianBlur stdDeviation="2.2"/></filter>',
    '<filter id="gav-furTex" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 0.72  0 0 0 0 0.62  0 0 0 0 0.45  0 0 0 0.16 0"/><feComposite operator="in" in2="SourceGraphic"/></filter>',
    '</defs>',
    '<g class="gav-bounce"><g class="gav-breathe">',
    '<g id="gav-footL"><path d="M112 448 Q110 492 132 498 L182 498 Q196 498 194 478 L192 448 Z" fill="url(#gav-fur)"/><path d="M112 448 Q110 492 132 498 L182 498 Q196 498 194 478 L192 448 Z" fill="#d9c49c" filter="url(#gav-furTex)"/></g>',
    '<g id="gav-footR"><path d="M208 448 L206 478 Q204 498 218 498 L268 498 Q290 492 288 448 Z" fill="url(#gav-fur)"/><path d="M208 448 L206 478 Q204 498 218 498 L268 498 Q290 492 288 448 Z" fill="#d9c49c" filter="url(#gav-furTex)"/></g>',
    '<g id="gav-armL"><path d="M108 282 Q58 330 48 402 Q44 448 74 452 Q102 455 112 408 Q122 356 122 306 Q122 282 108 282 Z" fill="url(#gav-fur)"/><path d="M108 282 Q58 330 48 402 Q44 448 74 452 Q102 455 112 408 Q122 356 122 306 Q122 282 108 282 Z" fill="#d9c49c" filter="url(#gav-furTex)"/></g>',
    '<g id="gav-armR"><path d="M292 282 Q342 330 352 402 Q356 448 326 452 Q298 455 288 408 Q278 356 278 306 Q278 282 292 282 Z" fill="url(#gav-fur)"/><path d="M292 282 Q342 330 352 402 Q356 448 326 452 Q298 455 288 408 Q278 356 278 306 Q278 282 292 282 Z" fill="#d9c49c" filter="url(#gav-furTex)"/></g>',
    '<path d="M200 28 Q298 28 306 150 Q310 220 318 300 Q330 420 268 462 Q200 486 132 462 Q70 420 82 300 Q90 220 94 150 Q102 28 200 28 Z" fill="#e8d7b8" filter="url(#gav-soft)"/>',
    '<path d="M200 28 Q298 28 306 150 Q310 220 318 300 Q330 420 268 462 Q200 486 132 462 Q70 420 82 300 Q90 220 94 150 Q102 28 200 28 Z" fill="url(#gav-fur)"/>',
    '<path d="M200 28 Q298 28 306 150 Q310 220 318 300 Q330 420 268 462 Q200 486 132 462 Q70 420 82 300 Q90 220 94 150 Q102 28 200 28 Z" fill="#d9c49c" filter="url(#gav-furTex)"/>',
    '<ellipse cx="200" cy="372" rx="88" ry="76" fill="#fff8ea" opacity=".35" filter="url(#gav-soft)"/>',
    '<g id="gav-face">',
    '<rect x="112" y="92" width="176" height="150" rx="58" fill="url(#gav-faceG)"/>',
    '<rect x="112" y="92" width="176" height="150" rx="58" fill="none" stroke="#e0cda6" stroke-width="3" opacity=".7"/>',
    '<ellipse cx="146" cy="188" rx="24" ry="16" fill="url(#gav-blushG)"/>',
    '<ellipse cx="254" cy="188" rx="24" ry="16" fill="url(#gav-blushG)"/>',
    '<g class="gav-blink"><circle cx="158" cy="166" r="11" fill="#1c1a18"/><circle cx="162" cy="161" r="3.5" fill="#fff"/></g>',
    '<g class="gav-blink"><circle cx="242" cy="166" r="11" fill="#1c1a18"/><circle cx="246" cy="161" r="3.5" fill="#fff"/></g>',
    '<path id="gav-mouthArc" d="M186 186 Q200 198 214 186" fill="none" stroke="#2b2622" stroke-width="4" stroke-linecap="round"/>',
    '<g id="gav-mouthOpen"><ellipse cx="200" cy="192" rx="13" ry="11" fill="#8a4a42"/><ellipse cx="200" cy="198" rx="7.5" ry="4.5" fill="#f2a0a8"/></g>',
    '</g>',
    '</g></g></svg>'
  ].join('');

  var style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);

  var overlay = document.createElement('div');
  overlay.id = 'gav-overlay';
  overlay.innerHTML =
    '<div id="gav-glow"></div>' +
    '<div id="gav-stage">' + svg + '</div>' +
    '<div id="gav-status">點下面輸入框，按鍵盤的麥克風說話</div>' +
    '<div id="gav-caption">你好，我是絨毛娃娃。點輸入框，用鍵盤麥克風問我問題，我會念 Google AI 的回答給你聽。</div>' +
    '<div id="gav-inputrow"><input id="gav-input" type="text" placeholder="點這裡，按鍵盤🎤說話" autocomplete="off"><button id="gav-send">送出</button></div>' +
    '<div id="gav-controls">' +
    '<button class="gav-pill gav-primary" id="gav-startstop">停止</button>' +
    '<button class="gav-pill" id="gav-capbtn">字幕關</button>' +
    '<button class="gav-pill" id="gav-shrink">縮小看原頁</button>' +
    '</div>' +
    '<div id="gav-diag"></div>';
  document.body.appendChild(overlay);

  var restoreBtn = document.createElement('button');
  restoreBtn.id = 'gav-restore';
  restoreBtn.textContent = '回到娃娃';
  document.body.appendChild(restoreBtn);

  var statusEl = overlay.querySelector('#gav-status');
  var captionEl = overlay.querySelector('#gav-caption');
  var inputEl = overlay.querySelector('#gav-input');
  var diagEl = overlay.querySelector('#gav-diag');
  var mouthEl = overlay.querySelector('#gav-mouthOpen');
  var startStopBtn = overlay.querySelector('#gav-startstop');
  var capBtn = overlay.querySelector('#gav-capbtn');

  var diag = { chars: 0, tts: '還沒念', err: '' };
  function showDiag() {
    diagEl.textContent = '抓到回答 ' + diag.chars + ' 字｜朗讀：' + diag.tts + (diag.err ? '｜錯誤：' + diag.err : '');
  }
  showDiag();
  function setStatus(t) { statusEl.textContent = t; }
  function setCaption(t) { captionEl.textContent = t; captionEl.scrollTop = 0; }

  // ---------- 嘴巴動畫 ----------
  var mouthTimer = null;
  function setMouth(open) { mouthEl.style.transform = 'scaleY(' + open.toFixed(3) + ')'; }
  setMouth(0.15);
  function startMouth() {
    var level = 0.2;
    stopMouth();
    mouthTimer = setInterval(function () {
      var target = Math.random() < 0.14 ? 0.15 : 0.35 + Math.random() * 0.65;
      level += (target - level) * 0.55;
      setMouth(level);
    }, 90);
  }
  function stopMouth() {
    if (mouthTimer) { clearInterval(mouthTimer); mouthTimer = null; }
    setMouth(0.15);
  }

  // ---------- 朗讀：Google 翻譯 TTS 分段播放 ----------
  var audio = new Audio();
  var playQueue = [];
  var playing = false;
  var speakToken = 0;

  function cleanForSpeech(text) {
    return text
      .replace(/https?:\/\/\S+/g, '')
      .replace(/[*#_`>\[\]]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function splitText(text) {
    var parts = [];
    var rest = text;
    while (rest.length > 170) {
      var cut = -1;
      var windowText = rest.slice(0, 170);
      var marks = ['。', '！', '？', '；', '，', '、', '.', '!', '?', ';', ','];
      for (var i = 0; i < marks.length; i++) {
        var idx = windowText.lastIndexOf(marks[i]);
        if (idx > cut) cut = idx;
      }
      if (cut < 40) cut = 169;
      parts.push(rest.slice(0, cut + 1).trim());
      rest = rest.slice(cut + 1).trim();
    }
    if (rest) parts.push(rest);
    return parts.filter(function (p) { return p.length > 0; });
  }

  function stopSpeaking(reason) {
    speakToken++;
    playQueue = [];
    playing = false;
    try { audio.pause(); } catch (e) {}
    overlay.classList.remove('gav-speaking');
    stopMouth();
    diag.tts = reason || '已停止';
    showDiag();
  }

  function playNext(token) {
    if (token !== speakToken) return;
    if (!playQueue.length) {
      playing = false;
      overlay.classList.remove('gav-speaking');
      stopMouth();
      diag.tts = '念完了';
      showDiag();
      setStatus('念完了，可以再問下一題');
      return;
    }
    var chunk = playQueue.shift();
    diag.tts = '念第 ' + chunk.n + '/' + chunk.total + ' 段';
    showDiag();
    audio.src = 'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=zh-TW&q=' + encodeURIComponent(chunk.text);
    var p = audio.play();
    if (p && p.catch) {
      p.catch(function (err) {
        diag.err = '聲音播不出來（' + (err && err.name ? err.name : '不明') + '）';
        showDiag();
        playNext(token);
      });
    }
  }
  audio.addEventListener('ended', function () { playNext(speakToken); });
  audio.addEventListener('error', function () {
    diag.err = '聲音載入失敗，跳過這一段';
    showDiag();
    playNext(speakToken);
  });

  function speak(text) {
    var clean = cleanForSpeech(text);
    if (!clean) return;
    stopSpeaking('準備念');
    var token = ++speakToken;
    var parts = splitText(clean.slice(0, 3000));
    playQueue = parts.map(function (p, i) { return { text: p, n: i + 1, total: parts.length }; });
    playing = true;
    overlay.classList.add('gav-speaking');
    overlay.classList.remove('gav-listening');
    startMouth();
    setStatus('我念回答給你聽，按停止可以停');
    playNext(token);
  }

  // ---------- 抓 Google AI 回答 ----------
  var lastQuestion = '';
  var lastAnswer = '';
  var spokenText = '';
  try { spokenText = sessionStorage.getItem('gav-spoken') || ''; } catch (e) {}
  var waiting = false;
  var waitStartedAt = 0;
  var stableText = '';
  var stableCount = 0;
  var pollTimer = null;
  var observer = null;

  function visibleText(el) {
    if (!el) return '';
    var t = (el.innerText || el.textContent || '').replace(/\s+\n/g, '\n').trim();
    return t;
  }
  function isBadBlock(t) {
    if (!t || t.length < 30) return true;
    if (lastQuestion && t === lastQuestion) return true;
    var bad = ['AI 模式', '全部', '圖片', '影片', '新聞', '登入', '設定', '隱私', '條款', '關於', '廣告'];
    var hits = 0;
    for (var i = 0; i < bad.length; i++) if (t.indexOf(bad[i]) >= 0) hits++;
    if (t.length < 120 && hits >= 3) return true;
    return false;
  }

  // === clean-answer-start ===
  // 把整頁文字剝成「最新一則回答本體」：去導覽列、去前綴、去問題回聲、只留沒念過的新增部分
  function stripNavAndPrefixes(t, q) {
    var labels = ['AI 模式', 'AI模式', '全部', '圖片', '影片', '新聞', '地圖', '購物', '書籍', '航班', '財經', '地點', '影片搜尋'];
    var changed = true;
    var guard = 0;
    while (changed && guard++ < 40) {
      changed = false;
      t = t.replace(/^\s+/, '');
      for (var i = 0; i < labels.length; i++) {
        if (t.indexOf(labels[i]) === 0) {
          // 標籤後面要接著空白、另一個標籤或「對話」，才當導覽列剝，避免誤剝回答開頭
          var rest = t.slice(labels[i].length);
          if (/^[\s|｜]/.test(rest) || labels.some(function (l) { return rest.indexOf(l) === 0; }) || /^對話/.test(rest)) {
            t = rest.replace(/^[\s|｜]+/, '');
            changed = true;
            break;
          }
        }
      }
      var m;
      if ((m = t.match(/^(?:AI\s*模式)?對話\s*[:：]\s*/))) { t = t.slice(m[0].length); changed = true; }
      // 開頭不遠處有「針對「問題」的回覆」，它之前都是問題回聲，整段切掉
      if ((m = t.match(/^.{0,60}?AI\s*模式針對「[^」]*」的回覆\s*[:：]?\s*/))) { t = t.slice(m[0].length); changed = true; }
      if ((m = t.match(/^AI\s*模式針對「[^」]*」的回覆\s*[:：]?\s*/))) { t = t.slice(m[0].length); changed = true; }
      if ((m = t.match(/^針對「[^」]*」的回覆\s*[:：]?\s*/))) { t = t.slice(m[0].length); changed = true; }
      if (q && t.indexOf(q) === 0) {
        var afterQ = t.slice(q.length);
        // 問題回聲後面接空白、標點或前綴字樣才剝
        if (/^[\s:：，,。]/.test(afterQ) || /^AI\s*模式/.test(afterQ) || afterQ === '') {
          t = afterQ.replace(/^[\s:：，,。]+/, '');
          changed = true;
        }
      }
    }
    return t.trim();
  }

  function stripTailQuestion(t, q) {
    if (!q) return t;
    var core = t.replace(/[\s？?。．.！!]+$/, '');
    var qCore = q.replace(/[\s？?。．.！!]+$/, '');
    if (qCore && core.length > qCore.length && core.slice(-qCore.length) === qCore) {
      return core.slice(0, -qCore.length).replace(/[\s:：，,。]+$/, '').trim();
    }
    return t;
  }

  function cleanAnswerText(raw, q, spoken) {
    if (!raw) return '';
    var t = raw.replace(/[ \t]+/g, ' ').replace(/\n{2,}/g, '\n').trim();
    t = stripNavAndPrefixes(t, q);
    // 多輪：已念過的舊回答若在開頭或中段，只取它之後的新增部分
    if (spoken) {
      var sp = spoken.replace(/[ \t]+/g, ' ').trim();
      if (sp && t.indexOf(sp) === 0) {
        t = t.slice(sp.length);
      } else if (sp && t.indexOf(sp) > 0) {
        t = t.slice(t.indexOf(sp) + sp.length);
      }
      t = stripNavAndPrefixes(t.replace(/^[\s:：，,。]+/, ''), q);
    }
    // 以剛送出的問題為界：問題之後若有夠長的文字，那就是最新回答
    if (q) {
      var qi = t.lastIndexOf(q);
      if (qi > 0) {
        var after = stripNavAndPrefixes(t.slice(qi + q.length).replace(/^[\s:：，,。]+/, ''), q);
        after = stripTailQuestion(after, q);
        // 後段太短多半只是問題回聲或還沒回答，保留原段落讓上層判斷
        if (after.length >= 10) t = after;
      }
    }
    t = stripTailQuestion(t, q);
    // 只剩問題本身或太短，視為還沒抓到回答
    if (q && t.replace(/[\s？?。．.！!]+$/, '') === q.replace(/[\s？?。．.！!]+$/, '')) return '';
    return t.trim();
  }
  // === clean-answer-end ===

  function extractAnswer() {
    var candidates = [];
    function add(el) {
      if (!el || overlay.contains(el)) return;
      if (el.closest && (el.closest('header') || el.closest('footer') || el.closest('nav') || el.closest('form'))) return;
      var t = visibleText(el);
      if (!isBadBlock(t)) candidates.push(t);
    }
    var selectors = [
      '[data-attrid="AIOverview"]', '[data-md]', '.ILfuVd', '[jsname] [data-attrid]',
      '#rso [data-attrid]', '#search [data-attrid]', 'div[role="main"] [data-attrid]'
    ];
    selectors.forEach(function (sel) {
      try { document.querySelectorAll(sel).forEach(add); } catch (e) {}
    });
    var main = document.querySelector('#search, #rso, div[role="main"], #main');
    if (main) {
      main.querySelectorAll('p, li, h2, h3').forEach(function (el) {
        if (overlay.contains(el)) return;
        var t = visibleText(el);
        if (t.length >= 30 && !isBadBlock(t)) candidates.push(t);
      });
      add(main);
    }
    if (!candidates.length) return '';
    candidates = candidates.filter(function (t) { return t.length < 8000; });
    // 每個候選都先剝成最新回答本體，再挑最完整的一段
    var cleaned = candidates.map(function (t) { return cleanAnswerText(t, lastQuestion, spokenText); })
      .filter(function (t) { return t.length >= 10; });
    if (!cleaned.length) return '';
    cleaned.sort(function (a, b) { return b.length - a.length; });
    return cleaned[0];
  }

  function checkAnswer() {
    if (!waiting) return;
    var t = extractAnswer();
    if (t && t !== lastAnswer) {
      diag.chars = t.length;
      showDiag();
      if (t === stableText) {
        stableCount++;
      } else {
        stableText = t;
        stableCount = 0;
        setCaption(t);
      }
      // 文字連續約 1.8 秒沒變，視為回答完成
      if (stableCount >= 3) {
        finishWaiting(t);
        return;
      }
    }
    if (Date.now() - waitStartedAt > 60000) {
      waiting = false;
      stopWatching();
      diag.err = '等了一分鐘還沒抓到完整回答';
      showDiag();
      if (stableText && stableText !== lastAnswer) {
        finishWaiting(stableText);
      } else {
        setStatus('抓不到回答，按縮小看原頁確認');
        setCaption('我抓不到 Google 的回答文字。你可以按「縮小看原頁」直接看，或再問一次。');
      }
    }
  }

  function finishWaiting(text) {
    waiting = false;
    stopWatching();
    lastAnswer = text;
    spokenText = spokenText ? spokenText + ' ' + text : text;
    try { sessionStorage.setItem('gav-spoken', spokenText); } catch (e) {}
    diag.chars = text.length;
    diag.err = '';
    showDiag();
    setCaption(text);
    speak(text);
  }

  function startWatching() {
    stopWatching();
    stableText = '';
    stableCount = 0;
    waitStartedAt = Date.now();
    pollTimer = setInterval(checkAnswer, 600);
    try {
      observer = new MutationObserver(function () { checkAnswer(); });
      observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    } catch (e) { observer = null; }
  }
  function stopWatching() {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
    if (observer) { observer.disconnect(); observer = null; }
  }

  // ---------- 送出問題 ----------
  function findGoogleInput() {
    var sels = [
      'textarea[name="q"]', 'input[name="q"]',
      'textarea[aria-label*="搜尋"]', 'textarea[placeholder*="問"]',
      'div[contenteditable="true"][role="textbox"]'
    ];
    for (var i = 0; i < sels.length; i++) {
      var els = document.querySelectorAll(sels[i]);
      for (var j = 0; j < els.length; j++) {
        if (!overlay.contains(els[j])) return els[j];
      }
    }
    return null;
  }

  function setNativeValue(el, value) {
    var proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
    var desc = Object.getOwnPropertyDescriptor(proto, 'value');
    if (desc && desc.set) desc.set.call(el, value); else el.value = value;
  }

  function submitQuestion(q) {
    lastQuestion = q;
    waiting = true;
    stopSpeaking('等回答');
    overlay.classList.add('gav-listening');
    setStatus('已送出，等 Google 回答…');
    setCaption('你問：' + q);
    diag.chars = 0;
    diag.err = '';
    showDiag();

    var gi = findGoogleInput();
    if (!gi) {
      // 找不到輸入框：直接用網址帶問題（會重載頁面，腳本會再啟動並自動抓回答）
      try { sessionStorage.setItem('gav-pending', q); } catch (e) {}
      location.href = location.pathname + '?udm=50&q=' + encodeURIComponent(q);
      return;
    }
    gi.focus();
    if (gi.isContentEditable) {
      gi.textContent = q;
    } else {
      setNativeValue(gi, q);
    }
    gi.dispatchEvent(new Event('input', { bubbles: true }));
    gi.dispatchEvent(new Event('change', { bubbles: true }));

    startWatching();

    setTimeout(function () {
      var btn = null;
      var btnSels = [
        'button[aria-label*="送出"]', 'button[aria-label*="搜尋"]',
        'button[aria-label*="Send"]', 'button[aria-label*="Search"]',
        'button[type="submit"]', 'input[type="submit"]'
      ];
      for (var i = 0; i < btnSels.length && !btn; i++) {
        var els = document.querySelectorAll(btnSels[i]);
        for (var j = 0; j < els.length; j++) {
          if (!overlay.contains(els[j]) && els[j].offsetParent !== null) { btn = els[j]; break; }
        }
      }
      if (btn) {
        btn.click();
      } else if (gi.form) {
        if (gi.form.requestSubmit) gi.form.requestSubmit(); else gi.form.submit();
      } else {
        gi.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
        gi.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
      }
      inputEl.blur();
    }, 350);
  }

  overlay.querySelector('#gav-send').addEventListener('click', function () {
    var q = inputEl.value.trim();
    if (!q) { setStatus('先點輸入框，用鍵盤麥克風說話'); inputEl.focus(); return; }
    inputEl.value = '';
    submitQuestion(q);
  });
  inputEl.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') overlay.querySelector('#gav-send').click();
  });
  inputEl.addEventListener('focus', function () { overlay.classList.add('gav-listening'); });
  inputEl.addEventListener('blur', function () { if (!waiting) overlay.classList.remove('gav-listening'); });

  // ---------- 按鈕 ----------
  startStopBtn.addEventListener('click', function () {
    if (playing || waiting) {
      waiting = false;
      stopWatching();
      stopSpeaking('已停止');
      overlay.classList.remove('gav-listening');
      setStatus('停下來了，點輸入框可以再問');
    } else {
      inputEl.focus();
      setStatus('點輸入框，按鍵盤的麥克風說話');
    }
  });
  capBtn.addEventListener('click', function () {
    var show = captionEl.style.display === 'none';
    captionEl.style.display = show ? 'block' : 'none';
    capBtn.textContent = show ? '字幕關' : '字幕開';
  });
  overlay.querySelector('#gav-shrink').addEventListener('click', function () {
    overlay.style.display = 'none';
    restoreBtn.style.display = 'block';
  });
  restoreBtn.addEventListener('click', function () {
    overlay.style.display = 'block';
    restoreBtn.style.display = 'none';
  });

  // ---------- 頁面重載後接續（用網址送出問題的情況） ----------
  var pending = null;
  try { pending = sessionStorage.getItem('gav-pending'); } catch (e) {}
  var urlQ = new URLSearchParams(location.search).get('q');
  if (pending || urlQ) {
    lastQuestion = pending || urlQ;
    try { sessionStorage.removeItem('gav-pending'); } catch (e) {}
    waiting = true;
    overlay.classList.add('gav-listening');
    setStatus('等 Google 回答…');
    setCaption('你問：' + lastQuestion);
    startWatching();
  }
})();
