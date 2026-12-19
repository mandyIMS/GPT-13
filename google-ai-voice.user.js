// ==UserScript==
// @name         Google AI 模式語音娃娃
// @namespace    mandy.google-ai-voice
// @version      1.5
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

  var diag = { chars: 0, tts: '還沒念', err: '', submit: '還沒送' };
  var lastDiagText = '';
  function showDiag() {
    var t = 'v1.5｜送出：' + diag.submit + '｜抓到回答 ' + diag.chars + ' 字｜朗讀：' + diag.tts + (diag.err ? '｜錯誤：' + diag.err : '');
    if (t !== lastDiagText) { lastDiagText = t; diagEl.textContent = t; }
  }
  showDiag();
  function setStatus(t) { if (statusEl.textContent !== t) statusEl.textContent = t; }
  function setCaption(t) { if (captionEl.textContent !== t) { captionEl.textContent = t; captionEl.scrollTop = 0; } }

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
      .replace(/\[[^\]]{0,20}(開始|結束)\]/g, '')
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
  var snapshotKey = '';   // 送出當下頁面文字（正規化），舊文字不念
  var snapshotLines = null; // 送出當下可見文字行（後備比對用）
  var turnId = 0;         // 每題獨立，舊輪次的等待作廢
  var waiting = false;
  var waitStartedAt = 0;
  var stableText = '';
  var stableSince = 0;
  var pollTimer = null;
  var lastRawTail = '';
  var lastCheckAt = 0;
  var checkScheduled = false;
  var observer = null;

  // 只取可見文字：TreeWalker 走文字節點，跳過 script/style 等與隱藏祖先。
  // 不用 innerText（全頁重排卡死），不用裸 textContent（會抓進程式碼/CSS/base64）。
  var SKIP_TAGS = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEMPLATE: 1, SVG: 1, IFRAME: 1, OBJECT: 1, EMBED: 1, LINK: 1, META: 1, TITLE: 1, HEAD: 1 };
  function isHiddenEl(el) {
    if (SKIP_TAGS[el.tagName]) return true;
    if (el.hidden) return true;
    if (el.getAttribute && el.getAttribute('aria-hidden') === 'true') return true;
    var st = el.getAttribute && el.getAttribute('style');
    if (st && /display\s*:\s*none|visibility\s*:\s*hidden/i.test(st)) return true;
    return false;
  }
  function visibleText(el) {
    if (!el) return '';
    if (el.nodeType === 3) return el.nodeValue || '';
    var parts = [], total = 0, nodes = 0;
    var walker = document.createTreeWalker(el, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        if (node.nodeType === 1) {
          if (node === overlay || overlay.contains(node)) return NodeFilter.FILTER_REJECT;
          if (isHiddenEl(node)) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_SKIP;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    var n;
    while ((n = walker.nextNode()) && total < 40000 && nodes < 20000) {
      nodes++;
      var v = (n.nodeValue || '').replace(/[ \t\u00a0]+/g, ' ');
      if (!v.trim()) continue;
      var parent = n.parentElement;
      var block = parent && /^(P|DIV|LI|H[1-6]|TR|BLOCKQUOTE|SECTION|ARTICLE)$/.test(parent.tagName);
      parts.push((block ? '\n' : ' ') + v.trim());
      total += v.length;
    }
    return parts.join('').replace(/\n{2,}/g, '\n').trim();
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
  // 把整頁文字剝成「最新一則回答本體」：以最新問題為界，只認問題之後的文字
  function normKey(t) { return (t || '').replace(/[\s？?。．.！!，,：:、；;「」『』（）()]/g, ''); }

  function stripGarbage(t) {
    return t
      .replace(/data:image\/[^\s'")]+/g, ' ')
      .replace(/sn\._setImageSrc\([^)]*\)/g, ' ')
      .replace(/[A-Za-z_$][\w$]*\._[A-Za-z]+\([^)]*\)/g, ' ')
      .replace(/@supports[^{]*\{(?:[^{}]|\{[^{}]*\})*\}/g, ' ')
      .replace(/@[a-z-]+[^{;]*\{[^}]*\}/gi, ' ')
      .replace(/\.[A-Za-z][\w-]*\s*\{[^}]*\}/g, ' ')
      .replace(/[A-Za-z0-9+/=_-]{80,}/g, ' ')
      .replace(/轉錄中\.\.\.|新增檔案|工具並選取模型|麥克風停止|上傳圖片|傳送傳送|詢問相關資訊|我的廣告中心/g, ' ');
  }
  function stripMarkers(t) {
    return stripGarbage(t)
      .replace(/\[[^\]]{0,24}(開始|結束)\]/g, '')          // [醒目顯示開始] 等
      .replace(/\[\d{1,2}\]/g, '')                            // 引用編號 [1]
      .replace(/顯示安全碼\s*[<>＜＞]*/g, '')
      .replace(/嘗試不使用個人化功能/g, '')
      .replace(/AI\s*模式的回覆可能出錯[^\n]*/g, '')
      .replace(/AI\s*可能會出錯[，,]?請查證回覆內容/g, '');
  }

  function stripSourceCards(t) {
    // 參考來源卡片通常在回答之後：網站名/網址/來源標題列，整段切掉
    var cutPatterns = [
      /\n[^\n]*(?:www\.|https?:\/\/)[^\n]*\n[\s\S]*$/,
      /\n(?:參考來源|資料來源|來源|相關連結|延伸閱讀)\s*[:：]?\s*\n[\s\S]*$/,
      /\n[^\n]{0,40}\.(?:com|tw|net|org|io)(?:\.[a-z]{2})?\s*\n[\s\S]*$/
    ];
    for (var i = 0; i < cutPatterns.length; i++) {
      var m = t.match(cutPatterns[i]);
      if (m && m.index > 20) t = t.slice(0, m.index);
    }
    t = t.replace(/\n?(?:顯示安全碼|嘗試不使用個人化功能)[\s\S]*$/, '');
    t = t.replace(/[（(]?資料依據[\s\S]*$/, '');
    t = t.replace(/\n[^\n]*(?:Tel\s*[:：]|Fax\s*[:：]|電話\s*[:：]|傳真\s*[:：])[^\n]*(?:\n[\s\S]*)?$/, '');
    t = t.replace(/\n[^\n]*附件下載[^\n]*(?:\n[\s\S]*)?$/, '');
    // 「如果你想進一步了解，我可以幫你：」之後是建議追問，不念
    t = t.replace(/\n?如果你想進一步了解[，,]?我可以幫你\s*[:：][\s\S]*$/, '');
    return t.trim();
  }

  function stripNavAndPrefixes(t, q) {
    var labels = ['AI 模式', 'AI模式', '全部', '圖片', '影片', '新聞', '地圖', '購物', '書籍', '航班', '財經', '地點', '影片搜尋'];
    var changed = true;
    var guard = 0;
    while (changed && guard++ < 60) {
      changed = false;
      t = t.replace(/^\s+/, '');
      for (var i = 0; i < labels.length; i++) {
        if (t.indexOf(labels[i]) === 0) {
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
      if ((m = t.match(/^.{0,80}?AI\s*模式針對「[^」]*」的回覆\s*[:：]?\s*/))) { t = t.slice(m[0].length); changed = true; }
      if ((m = t.match(/^針對「[^」]*」的回覆\s*[:：]?\s*/))) { t = t.slice(m[0].length); changed = true; }
      if ((m = t.match(/^[」』]?的回覆\s*[:：]?\s*/))) { t = t.slice(m[0].length); changed = true; }
      // 問題回聲：開頭重複出現幾次就剝幾次（容忍空白/標點差異）
      if (q) {
        var qk = normKey(q);
        if (qk) {
          var head = t.slice(0, q.length + 12);
          if (normKey(head).indexOf(qk) === 0) {
            // 找到回聲在原文的結束位置：逐字累積到 normKey 長度達標
            var acc = '', pos = 0;
            while (pos < t.length && acc.length < qk.length) { acc += normKey(t[pos]); pos++; }
            var afterQ = t.slice(pos);
            if (/^[\s:：，,。？?]/.test(afterQ) || /^AI\s*模式/.test(afterQ) || afterQ === '' || normKey(afterQ.slice(0, q.length + 12)).indexOf(qk) === 0) {
              t = afterQ.replace(/^[\s:：，,。？?]+/, '');
              changed = true;
            }
          }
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

  // raw=整頁或區塊文字；q=最新問題；snapshot=送出當下頁面文字（正規化後）
  // 規則：只認最新問題之後的回答；問題還沒出現在頁面上就回 '' 繼續等，
  // 舊回答（即使後半段在送出後才生成完）一律丟棄不念。
  function cleanAnswerText(raw, q, snapshot) {
    if (!raw) return '';
    var t = stripMarkers(raw.replace(/[ \t]+/g, ' ').replace(/\n{2,}/g, '\n').trim());
    if (q) {
      var qi = t.lastIndexOf(q);
      if (qi < 0) {
        // 問題可能被改寫標點：用正規化比對找最後一次出現位置
        var qk = normKey(q), acc = '', lastPos = -1, posMap = [];
        for (var i = 0; i < t.length; i++) { var c = normKey(t[i]); if (c) { acc += c; posMap.push(i); } }
        var kIdx = acc.lastIndexOf(qk);
        if (kIdx >= 0 && qk) qi = posMap[kIdx + qk.length - 1] + 1 - q.length;
        if (qi < 0) return ''; // 最新問題還沒上頁面：不念任何舊文字
        t = t.slice(qi + q.length);
      } else {
        t = t.slice(qi + q.length);
      }
    }
    t = stripNavAndPrefixes(t.replace(/^[\s:：，,。？?]+/, ''), q);
    t = stripSourceCards(t);
    t = stripTailQuestion(t, q);
    t = stripMarkers(t).trim();
    if (q && normKey(t) === normKey(q)) return '';
    // 送出前快照裡已完整存在的文字不念（舊回答殘留）
    if (snapshot && t.length >= 10 && snapshot.indexOf(normKey(t)) >= 0) return '';
    return t.trim();
  }
  // === clean-answer-end ===

  function pageMainText() {
    var main = document.querySelector('#search, #rso, div[role="main"], #main') || document.body;
    if (!main) return '';
    var t = visibleText(main);
    if (t.length > 30000) t = t.slice(-30000);
    return t;
  }

  function extractAnswer() {
    // 主策略：整頁主區塊文字，以最新問題為界切（cleanAnswerText 內處理）
    var raw = pageMainText();
    lastRawTail = raw.slice(-400);
    var t = cleanAnswerText(raw, lastQuestion, snapshotKey);
    if (t.length > 3000) { diag.err = '抓到 ' + t.length + ' 字太長，判定抓錯不念'; t = ''; }
    if (t.length >= 10) return t;
    // 後備：問題回聲與送出文字不一致時，取送出後新增的可見文字行
    if (snapshotLines && Date.now() - waitStartedAt > 8000) {
      var fresh = raw.split('\n').map(function (x) { return x.trim(); })
        .filter(function (x) { return x.length >= 4 && !snapshotLines[normKey(x)]; });
      var ft = stripSourceCards(stripNavAndPrefixes(stripMarkers(fresh.join('\n')), lastQuestion));
      ft = stripTailQuestion(ft, lastQuestion);
      if (ft.length >= 10 && ft.length <= 3000 && !isBadBlock(ft)) return ft;
    }
    // 放寬：區塊片段，但仍須通過問題為界/快照檢查（片段無問題字串會被擋，屬預期）
    var candidates = [];
    var selectors = ['[data-attrid="AIOverview"]', '[data-md]', '.ILfuVd', '#rso [data-attrid]', '#search [data-attrid]'];
    selectors.forEach(function (sel) {
      try {
        document.querySelectorAll(sel).forEach(function (el) {
          if (overlay.contains(el)) return;
          if (el.closest && (el.closest('header') || el.closest('footer') || el.closest('nav') || el.closest('form'))) return;
          var x = visibleText(el);
          if (!isBadBlock(x)) candidates.push(x);
        });
      } catch (e) {}
    });
    var cleaned = candidates.map(function (x) { return cleanAnswerText(x, lastQuestion, snapshotKey); })
      .filter(function (x) { return x.length >= 10 && x.length <= 3000; });
    if (!cleaned.length) return '';
    cleaned.sort(function (a, b) { return b.length - a.length; });
    return cleaned[0];
  }

  function isGenerating() {
    // Google 串流生成中的跡象：停止生成按鈕、思考/生成中字樣
    var btns = document.querySelectorAll('button[aria-label]');
    for (var i = 0; i < btns.length; i++) {
      if (overlay.contains(btns[i])) continue;
      var label = btns[i].getAttribute('aria-label') || '';
      if (/停止(生成|回答|回覆)|Stop generating/i.test(label)) return true;
    }
    var tail = lastRawTail;
    if (/(思考中|生成中|正在生成|正在思考|載入中)\s*[.…]*\s*$/.test(tail.trim())) return true;
    return false;
  }

  function checkAnswer() {
    if (!waiting) return;
    var nowMs = Date.now();
    if (nowMs - lastCheckAt < 400) {
      if (!checkScheduled) {
        checkScheduled = true;
        setTimeout(function () { checkScheduled = false; checkAnswer(); }, 420);
      }
      return;
    }
    lastCheckAt = nowMs;
    var myTurn = turnId;
    var t = extractAnswer();
    if (myTurn !== turnId || !waiting) return;
    var now = Date.now();
    if (t && t !== lastAnswer) {
      diag.err = '';
      diag.chars = t.length;
      showDiag();
      if (t !== stableText) {
        stableText = t;
        stableSince = now;
        setCaption(t);
        setStatus('Google 回答中，等它寫完…（已等 ' + Math.round((now - waitStartedAt) / 1000) + ' 秒）');
      } else if (!isGenerating() && now - stableSince >= 3000) {
        // 文字連續穩定至少 3 秒且無生成中跡象，才判定完成
        finishWaiting(t);
        return;
      }
    } else if (!t) {
      diag.chars = 0;
      showDiag();
      setStatus('等 Google 回答…（已等 ' + Math.round((now - waitStartedAt) / 1000) + ' 秒' + (now - waitStartedAt > 30000 ? '，抓不到就按縮小看原頁' : '') + '）');
    }
    if (now - waitStartedAt > 90000) {
      waiting = false;
      stopWatching();
      overlay.classList.remove('gav-listening');
      if (stableText && stableText !== lastAnswer) {
        diag.err = '等太久，先念已抓到的部分';
        finishWaiting(stableText);
      } else {
        diag.err = '等了 90 秒還沒抓到回答';
        showDiag();
        setStatus('抓不到回答，可以再問一次，或按縮小看原頁');
        setCaption('這一題我抓不到 Google 的回答文字。你可以再問一次，或按「縮小看原頁」直接看。');
      }
    }
  }

  function finishWaiting(text) {
    waiting = false;
    stopWatching();
    lastAnswer = text;
    diag.chars = text.length;
    diag.err = '';
    showDiag();
    setCaption(text);
    speak(text);
  }

  function startWatching() {
    stopWatching();
    stableText = '';
    stableSince = 0;
    waitStartedAt = Date.now();
    pollTimer = setInterval(checkAnswer, 500);
    try {
      observer = new MutationObserver(function (muts) {
        // 自己 overlay 的文字變化不算，否則會自己觸發自己、無限忙碌卡死
        for (var i = 0; i < muts.length; i++) {
          if (!overlay.contains(muts[i].target)) { checkAnswer(); return; }
        }
      });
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
      'textarea[placeholder*="提出問題"]',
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
  function inputValue(el) {
    return el.isContentEditable ? (el.textContent || '') : (el.value || '');
  }
  function fillGoogleInput(gi, q) {
    gi.focus();
    if (gi.isContentEditable) {
      try {
        var sel = window.getSelection();
        sel.selectAllChildren(gi);
        if (!document.execCommand('insertText', false, q)) gi.textContent = q;
      } catch (e) { gi.textContent = q; }
    } else {
      setNativeValue(gi, q);
    }
    // 用 InputEvent 讓 Google 的框架知道值變了、啟用藍色送出鈕
    try { gi.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: q })); }
    catch (e) { gi.dispatchEvent(new Event('input', { bubbles: true })); }
    gi.dispatchEvent(new Event('change', { bubbles: true }));
  }

  var SEND_LABEL = /傳送|送出|提交|傳送訊息|Send|Submit/i;
  var NOT_SEND_LABEL = /麥克風|語音|相機|圖片|新增|上傳|工具|檔案|清除|刪除|模型|停止/i;
  function isUsableBtn(b) {
    if (!b || overlay.contains(b)) return false;
    if (b.disabled || b.getAttribute('aria-disabled') === 'true') return false;
    if (b.offsetParent === null && b.getClientRects().length === 0) return false;
    var label = (b.getAttribute('aria-label') || '') + ' ' + (b.title || '');
    if (NOT_SEND_LABEL.test(label)) return false;
    return true;
  }
  function findSubmitButton(gi) {
    // 1) 輸入框同容器（往上找幾層，含 form）內、標籤像送出的按鈕
    var scope = gi;
    for (var depth = 0; depth < 6 && scope; depth++) {
      scope = scope.parentElement;
      if (!scope || scope === document.body) break;
      var btns = scope.querySelectorAll('button, input[type="submit"], [role="button"]');
      var fallback = null;
      for (var i = 0; i < btns.length; i++) {
        var b = btns[i];
        if (!isUsableBtn(b)) continue;
        var label = (b.getAttribute('aria-label') || '') + ' ' + (b.title || '') + ' ' + (b.value || '');
        if (SEND_LABEL.test(label) || b.type === 'submit') return b;
        fallback = b; // 容器內最後一顆可用按鈕，通常就是藍色上箭頭
      }
      // 容器夠大、裡面有按鈕但沒標籤命中時，用最後一顆（藍色箭頭在最右邊）
      if (fallback && depth >= 1) return fallback;
    }
    // 2) 全頁找標籤像送出的按鈕
    var all = document.querySelectorAll('button[aria-label], input[type="submit"]');
    for (var j = 0; j < all.length; j++) {
      if (!isUsableBtn(all[j])) continue;
      var lab = (all[j].getAttribute('aria-label') || '') + ' ' + (all[j].value || '');
      if (SEND_LABEL.test(lab)) return all[j];
    }
    return null;
  }

  // 送出成功的跡象：輸入框被清空、或頁面開始生成、或網址帶上問題
  function looksSubmitted(gi, q) {
    if (!inputValue(gi).trim()) return true;
    if (isGenerating()) return true;
    try {
      var uq = new URLSearchParams(location.search).get('q');
      if (uq && normKey(uq) === normKey(q)) return true;
    } catch (e) {}
    return false;
  }
  function pressEnter(gi) {
    gi.focus();
    ['keydown', 'keypress', 'keyup'].forEach(function (type) {
      gi.dispatchEvent(new KeyboardEvent(type, {
        key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true
      }));
    });
  }

  function submitQuestion(q) {
    turnId++;
    var myTurn = turnId;
    lastQuestion = q;
    lastAnswer = '';
    stableText = '';
    var snapRaw = pageMainText();
    snapshotKey = normKey(snapRaw.slice(-6000));
    snapshotLines = {};
    snapRaw.split('\n').forEach(function (x) { var k = normKey(x.trim()); if (k) snapshotLines[k] = 1; });
    waiting = true;
    stopSpeaking('等回答');
    overlay.classList.add('gav-listening');
    setStatus('已送出，等 Google 回答…');
    setCaption('你問：' + q);
    diag.chars = 0;
    diag.err = '';
    diag.submit = '送出中';
    showDiag();

    var gi = findGoogleInput();
    if (!gi) {
      // 找不到輸入框：直接用網址帶問題（會重載頁面，腳本會再啟動並自動抓回答）
      diag.submit = '網址送出';
      showDiag();
      try { sessionStorage.setItem('gav-pending', q); } catch (e) {}
      location.href = location.pathname + '?udm=50&q=' + encodeURIComponent(q);
      return;
    }
    fillGoogleInput(gi, q);
    startWatching();

    // 依序試三種送出方式，每種等一下看有沒有成功，成功就停
    var attempts = [
      { name: '按鈕', run: function () {
          var btn = findSubmitButton(gi);
          if (!btn) return false;
          btn.click();
          return true;
        } },
      { name: '表單', run: function () {
          if (!gi.form) return false;
          if (gi.form.requestSubmit) gi.form.requestSubmit(); else gi.form.submit();
          return true;
        } },
      { name: 'Enter', run: function () { pressEnter(gi); return true; } }
    ];
    function tryAttempt(idx) {
      if (myTurn !== turnId || !waiting) return;
      if (idx >= attempts.length) {
        diag.submit = '失敗';
        showDiag();
        setStatus('我按不動送出鍵。按「縮小看原頁」，手動按藍色箭頭送出，我會自己抓回答念給你聽');
        return;
      }
      // 等 Google 啟用送出鈕（第一種等 300ms，之後每種間隔 700ms 檢查）
      setTimeout(function () {
        if (myTurn !== turnId || !waiting) return;
        if (looksSubmitted(gi, q) && idx > 0) return; // 前一種已成功
        var did = false;
        try { did = attempts[idx].run(); } catch (e) { did = false; }
        if (!did) { tryAttempt(idx + 1); return; }
        setTimeout(function () {
          if (myTurn !== turnId || !waiting) return;
          if (looksSubmitted(gi, q)) {
            diag.submit = attempts[idx].name + '成功';
            showDiag();
            inputEl.blur();
          } else {
            tryAttempt(idx + 1);
          }
        }, 1000);
      }, idx === 0 ? 300 : 0);
    }
    tryAttempt(0);
    inputEl.blur();
  }

  var lastSendAt = 0;
  function doSend() {
    var nowMs = Date.now();
    if (nowMs - lastSendAt < 800) return; // touch+click 重複觸發只送一次
    var q = inputEl.value.trim();
    if (!q) { setStatus('先點輸入框，用鍵盤麥克風說話'); inputEl.focus(); return; }
    lastSendAt = nowMs;
    inputEl.value = '';
    inputEl.blur(); // 先收鍵盤，避免 iOS Gecko 把點擊吃掉
    setStatus('已送出，等 Google 回答…');
    setCaption('你問：' + q);
    // 讓畫面先更新、鍵盤先收，再做送出與抓取的較重工作
    setTimeout(function () { submitQuestion(q); }, 60);
  }
  var sendBtn = overlay.querySelector('#gav-send');
  ['touchend', 'pointerup', 'click'].forEach(function (ev) {
    sendBtn.addEventListener(ev, function (e) {
      e.preventDefault();
      e.stopPropagation();
      doSend();
    }, { passive: false });
  });
  inputEl.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.keyCode === 13) { e.preventDefault(); doSend(); }
  });
  inputEl.addEventListener('focus', function () { overlay.classList.add('gav-listening'); });
  inputEl.addEventListener('blur', function () { if (!waiting) overlay.classList.remove('gav-listening'); });

  // ---------- 按鈕 ----------
  function bindTap(el, fn) {
    var last = 0;
    ['touchend', 'pointerup', 'click'].forEach(function (ev) {
      el.addEventListener(ev, function (e) {
        e.preventDefault(); e.stopPropagation();
        var n = Date.now();
        if (n - last < 600) return;
        last = n; fn();
      }, { passive: false });
    });
  }
  bindTap(startStopBtn, function () {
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
  bindTap(capBtn, function () {
    var show = captionEl.style.display === 'none';
    captionEl.style.display = show ? 'block' : 'none';
    capBtn.textContent = show ? '字幕關' : '字幕開';
  });
  bindTap(overlay.querySelector('#gav-shrink'), function () {
    overlay.style.display = 'none';
    restoreBtn.style.display = 'block';
  });
  bindTap(restoreBtn, function () {
    overlay.style.display = 'block';
    restoreBtn.style.display = 'none';
  });

  // ---------- 頁面重載後接續（用網址送出問題的情況） ----------
  var pending = null;
  try { pending = sessionStorage.getItem('gav-pending'); } catch (e) {}
  var urlQ = new URLSearchParams(location.search).get('q');
  if (pending || urlQ) {
    turnId++;
    lastQuestion = pending || urlQ;
    snapshotKey = '';
    snapshotLines = null;
    try { sessionStorage.removeItem('gav-pending'); } catch (e) {}
    waiting = true;
    overlay.classList.add('gav-listening');
    setStatus('等 Google 回答…');
    setCaption('你問：' + lastQuestion);
    startWatching();
  }
})();
