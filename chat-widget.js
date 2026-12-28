/* Mamtva Kaapi chat widget — self-contained. Add to index.html:
   <script src="chat-widget.js" defer></script>
   Optional: set window.MK_CHAT_API before this script to point at another backend. */
(function () {
  'use strict';

  // Backend URL. Local pages (file://, localhost, 127.0.0.1, 0.0.0.0) use the local
  // server; the live site uses Render. window.MK_CHAT_API overrides both.
  var PROD_API = 'https://mamtva-kaapi-online-support.onrender.com'; //'https://agent-mamtva-kaapi.onrender.com/';
  var host = location.hostname;
  var isLan = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host);
  var isLoop = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])$/.test(host);
  var isLocal = location.protocol === 'file:' || isLoop || isLan;
  // On a phone testing via your computer's LAN IP, the API is on that same IP.
  var LOCAL_API = 'http://' + (isLan ? host : '127.0.0.1') + ':7860';
  var API = (window.MK_CHAT_API || (isLocal ? LOCAL_API : PROD_API)).replace(/\/$/, '');
  var AUTO_OPEN_DELAY_MS = 1500;
  var SLOW_NOTICE_MS = 8000;
  var REQUEST_TIMEOUT_MS = 120000;
  var EMAIL = 'siddhikshas2024@gmail.com';
  var SUGGESTIONS = [
    'What makes Mamtva Kaapi special?',
    'Which coffee is best for beginners?',
    "What's in the premium gift box?",
    'Difference between 90:10 and 77:23?'
  ];
  var WELCOME = "Namaskara! ☕ I'm the Mamtva Kaapi assistant (an AI). Tell me how you like your coffee and I'll help you pick a blend, or ask about prices, gifting and brewing.";

  var history = [];
  var busy = false;
  var els = {};

  /* ---------- storage (safe) ---------- */
  function getFlag(k) { try { return sessionStorage.getItem(k) === '1'; } catch (e) { return false; } }
  function setFlag(k) { try { sessionStorage.setItem(k, '1'); } catch (e) {} }

  /* ---------- tiny safe markdown ---------- */
  function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function inline(s) {
    s = esc(s);
    s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*])\*(?!\s)(.+?)\*(?!\*)/g, '$1<em>$2</em>');
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    return s;
  }
  function md(text) {
    var out = [], list = null;
    function close() { if (list) { out.push('</' + list + '>'); list = null; } }
    String(text).split('\n').forEach(function (l) {
      var m;
      if ((m = l.match(/^\s*[-*•]\s+(.*)/))) {
        if (list !== 'ul') { close(); out.push('<ul>'); list = 'ul'; }
        out.push('<li>' + inline(m[1]) + '</li>');
      } else if ((m = l.match(/^\s*\d+[.)]\s+(.*)/))) {
        if (list !== 'ol') { close(); out.push('<ol>'); list = 'ol'; }
        out.push('<li>' + inline(m[1]) + '</li>');
      } else if ((m = l.match(/^#{1,6}\s+(.*)/))) {
        close(); out.push('<p><strong>' + inline(m[1]) + '</strong></p>');
      } else if (l.trim() === '') {
        close();
      } else {
        close(); out.push('<p>' + inline(l) + '</p>');
      }
    });
    close();
    return out.join('');
  }

  /* ---------- styles ---------- */
  var CSS = '\
.mk-chat{--g:#d4af37;--gl:#f3e5ab;--br:#c59b27;--bg:#120c08;--s1:#1c140e;--s2:#261b13;--tx:#f5f0eb;--mu:#b8a89a;--bd:rgba(212,175,55,.28);\
font-family:"Plus Jakarta Sans",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:var(--tx);position:fixed;z-index:1100;right:max(18px,env(safe-area-inset-right));bottom:max(18px,env(safe-area-inset-bottom))}\
.mk-chat *{box-sizing:border-box}\
.mk-launch{display:flex;align-items:center;gap:.6rem;height:56px;padding:0 1.15rem 0 1rem;border-radius:999px;border:1px solid var(--g);background:linear-gradient(135deg,var(--g),var(--br));color:#120c08;font:700 .92rem/1 inherit;font-family:inherit;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.45)}\
.mk-launch:hover{box-shadow:0 8px 28px rgba(212,175,55,.4)}\
.mk-launch svg{width:24px;height:24px;flex:none}\
.mk-chat.open .mk-launch{display:none}\
.mk-panel{display:none;padding:0;margin:0;flex-direction:column;width:min(430px,calc(100vw - 24px));height:min(700px,calc(100dvh - 36px));transition:width .2s ease,height .2s ease;background:var(--bg);border:1px solid var(--bd);border-radius:12px;overflow:hidden;box-shadow:0 18px 50px rgba(0,0,0,.65)}\
.mk-chat.open .mk-panel{display:flex;animation:mk-in .25s ease-out}\
@keyframes mk-in{from{opacity:0;transform:translateY(14px) scale(.98)}to{opacity:1;transform:none}}\
.mk-head{display:flex;align-items:center;gap:.75rem;padding:.85rem 1rem;background:var(--s1);border-bottom:1px solid var(--bd)}\
.mk-avatar{width:38px;height:38px;border-radius:50%;display:grid;place-items:center;background:linear-gradient(135deg,var(--g),var(--br));color:#120c08;flex:none}\
.mk-avatar svg{width:20px;height:20px}\
.mk-title{flex:1;min-width:0}\
.mk-title strong{display:block;font-family:Cinzel,Georgia,serif;font-size:1.05rem;color:var(--g);letter-spacing:.5px}\
.mk-title span{font-size:.75rem;color:var(--mu)}\
.mk-close,.mk-expand{width:36px;height:36px;border-radius:6px;border:1px solid var(--bd);background:transparent;color:var(--tx);cursor:pointer;display:grid;place-items:center}\
.mk-close:hover,.mk-expand:hover{border-color:var(--g);color:var(--g)}\
.mk-close svg,.mk-expand svg{width:16px;height:16px}\
.mk-expand .mk-ic-shrink{display:none}.mk-chat.expanded .mk-expand .mk-ic-shrink{display:block}.mk-chat.expanded .mk-expand .mk-ic-expand{display:none}\
.mk-head{gap:.5rem}.mk-title{margin-right:.25rem}\
.mk-chat.expanded .mk-panel{width:min(820px,calc(100vw - 36px));height:calc(100dvh - 36px)}\
.mk-chat.expanded .mk-msg{font-size:.98rem;max-width:92%}\
.mk-msgs{flex:1;overflow-y:auto;padding:1rem;display:flex;flex-direction:column;gap:.7rem;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:var(--bd) transparent}\
.mk-msg{max-width:88%;padding:.65rem .9rem;border-radius:8px;font-size:.9rem;line-height:1.55;overflow-wrap:anywhere}\
.mk-msg p{margin:0 0 .5rem}.mk-msg p:last-child{margin:0}\
.mk-msg ul,.mk-msg ol{margin:.2rem 0 .5rem 1.15rem;padding:0}.mk-msg li{margin:.15rem 0}\
.mk-msg a{color:var(--g);text-underline-offset:2px}\
.mk-bot{align-self:flex-start;background:var(--s2);border-left:3px solid var(--g)}\
.mk-user{align-self:flex-end;background:linear-gradient(135deg,var(--g),var(--br));color:#120c08;font-weight:500}\
.mk-note{font-size:.78rem;color:var(--mu);font-style:italic;margin-top:.45rem}\
.mk-dots{display:inline-flex;gap:4px;vertical-align:middle}\
.mk-dots i{width:6px;height:6px;border-radius:50%;background:var(--g);opacity:.35;animation:mk-b 1.1s infinite}\
.mk-dots i:nth-child(2){animation-delay:.15s}.mk-dots i:nth-child(3){animation-delay:.3s}\
@keyframes mk-b{0%,80%,100%{opacity:.35}40%{opacity:1}}\
.mk-chips{display:flex;flex-wrap:wrap;gap:.45rem;padding:0 1rem .8rem}\
.mk-chip{font:500 .8rem/1.3 inherit;font-family:inherit;text-align:left;padding:.45rem .75rem;border-radius:999px;border:1px solid var(--bd);background:var(--s1);color:var(--tx);cursor:pointer}\
.mk-chip:hover{border-color:var(--g);color:var(--gl)}\
.mk-form{display:flex;align-items:flex-end;gap:.5rem;padding:.75rem;border-top:1px solid var(--bd);background:var(--s1)}\
.mk-input{flex:1;width:auto;margin:0;resize:none;max-height:110px;min-height:44px;padding:.7rem .85rem;border-radius:6px;border:1px solid var(--bd);background:var(--bg);color:var(--tx);font:16px/1.4 inherit;font-family:inherit}\
.mk-input:focus{outline:none;border-color:var(--g);box-shadow:0 0 0 2px rgba(212,175,55,.22)}\
.mk-input::placeholder{color:var(--mu)}\
.mk-send{width:44px;height:44px;flex:none;border-radius:6px;border:1px solid var(--g);background:linear-gradient(135deg,var(--g),var(--br));color:#120c08;cursor:pointer;display:grid;place-items:center}\
.mk-send:disabled{opacity:.5;cursor:not-allowed}\
.mk-send svg{width:18px;height:18px}\
.mk-foot{padding:0 1rem .7rem;background:var(--s1);font-size:.7rem;color:var(--mu);text-align:center}\
.mk-chat button:focus-visible,.mk-chat a:focus-visible{outline:2px solid var(--g);outline-offset:2px}\
@media (max-width:600px){.mk-chat{right:12px;bottom:calc(12px + var(--mk-kb,0px))}.mk-chat.open{left:0;right:0;bottom:var(--mk-kb,0px)}.mk-panel{width:100%;height:min(calc(var(--mk-vh,100dvh) - 12px),680px);border-radius:16px 16px 0 0;border-bottom:0}.mk-close,.mk-expand{width:42px;height:42px}.mk-chat.expanded .mk-panel{width:100%;height:calc(var(--mk-vh,100dvh) - 12px)}.mk-msg{max-width:92%}.mk-form{padding-bottom:max(.75rem,env(safe-area-inset-bottom))}.mk-launch span{display:none}.mk-launch{padding:0;width:58px;height:58px;justify-content:center}}\
@media (prefers-reduced-motion:reduce){.mk-chat *{animation:none!important}}';

  var ICON_CUP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 8h1a3 3 0 0 1 0 6h-1"/><path d="M3 8h14v6a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5z"/><path d="M7 2v2M11 2v2M15 2v2"/></svg>';
  var ICON_X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  var ICON_EXPAND = '<svg class="mk-ic-expand" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>' +
    '<svg class="mk-ic-shrink" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/></svg>';
  var ICON_SEND = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3.4 20.4l17.45-7.48a1 1 0 0 0 0-1.84L3.4 3.6a.993.993 0 0 0-1.39.91L2 9.12c0 .5.37.93.87.99L17 12 2.87 13.88c-.5.07-.87.5-.87 1l.01 4.61c0 .71.73 1.2 1.39.91z"/></svg>';

  /* ---------- build ---------- */
  function build() {
    var style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);

    var root = document.createElement('div');
    root.className = 'mk-chat';
    root.innerHTML =
      '<button class="mk-launch" type="button" aria-label="Open chat">' + ICON_CUP + '<span>Chat with us</span></button>' +
      '<div class="mk-panel" role="dialog" aria-label="Mamtva Kaapi chat" aria-modal="false">' +
        '<header class="mk-head"><div class="mk-avatar">' + ICON_CUP + '</div>' +
          '<div class="mk-title"><strong>Mamtva Kaapi</strong><span>AI assistant · Ask about blends &amp; gifting</span></div>' +
          '<button class="mk-expand" type="button" aria-label="Expand chat" aria-pressed="false" title="Expand">' + ICON_EXPAND + '</button>' +
          '<button class="mk-close" type="button" aria-label="Close chat">' + ICON_X + '</button></header>' +
        '<div class="mk-msgs" role="log" aria-live="polite"></div>' +
        '<div class="mk-chips"></div>' +
        '<form class="mk-form"><textarea class="mk-input" rows="1" maxlength="1000" placeholder="Type your question…" aria-label="Your message"></textarea>' +
          '<button class="mk-send" type="submit" aria-label="Send message">' + ICON_SEND + '</button></form>' +
        '<div class="mk-foot">AI-generated answers can be wrong. To order, email ' + EMAIL + '.</div>' +
      '</div>';
    document.body.appendChild(root);

    els.root = root;
    els.launch = root.querySelector('.mk-launch');
    els.close = root.querySelector('.mk-close');
    els.expand = root.querySelector('.mk-expand');
    els.msgs = root.querySelector('.mk-msgs');
    els.chips = root.querySelector('.mk-chips');
    els.form = root.querySelector('.mk-form');
    els.input = root.querySelector('.mk-input');
    els.send = root.querySelector('.mk-send');

    SUGGESTIONS.forEach(function (q) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'mk-chip'; b.textContent = q;
      b.addEventListener('click', function () { send(q); });
      els.chips.appendChild(b);
    });

    addMsg('bot', WELCOME);

    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', syncViewport);
      window.visualViewport.addEventListener('scroll', syncViewport);
      syncViewport();
    }

    els.launch.addEventListener('click', function () { open(true); });
    els.close.addEventListener('click', close);
    els.expand.addEventListener('click', function () { setExpanded(!els.root.classList.contains('expanded')); });
    setExpanded(getFlag('mkChatExpanded'), true);
    els.form.addEventListener('submit', function (e) { e.preventDefault(); send(els.input.value); });
    els.input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(els.input.value); }
    });
    els.input.addEventListener('input', function () {
      els.input.style.height = 'auto';
      els.input.style.height = Math.min(els.input.scrollHeight, 110) + 'px';
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && els.root.classList.contains('open')) close();
    });
    document.querySelectorAll('[data-open-chat]').forEach(function (a) {
      a.addEventListener('click', function (e) { e.preventDefault(); open(true); });
    });
  }

  /* ---------- mobile keyboard / viewport ---------- */
  function syncViewport() {
    var vv = window.visualViewport;
    if (!vv || !els.root) return;
    var kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    els.root.style.setProperty('--mk-vh', vv.height + 'px');
    els.root.style.setProperty('--mk-kb', kb + 'px');
    if (els.root.classList.contains('open')) scrollDown();
  }

  /* ---------- UI helpers ---------- */
  function scrollDown() { els.msgs.scrollTop = els.msgs.scrollHeight; }

  function addMsg(who, text) {
    var d = document.createElement('div');
    d.className = 'mk-msg ' + (who === 'user' ? 'mk-user' : 'mk-bot');
    if (who === 'user') d.textContent = text; else d.innerHTML = md(text);
    els.msgs.appendChild(d);
    scrollDown();
    return d;
  }

  function setExpanded(on, silent) {
    els.root.classList.toggle('expanded', on);
    els.expand.setAttribute('aria-pressed', String(on));
    els.expand.setAttribute('aria-label', on ? 'Shrink chat' : 'Expand chat');
    els.expand.title = on ? 'Shrink' : 'Expand';
    try { sessionStorage.setItem('mkChatExpanded', on ? '1' : '0'); } catch (e) {}
  }

  // Show a new reply from its first line, so long answers can be read top-down.
  function scrollToMsg(el) {
    var delta = el.getBoundingClientRect().top - els.msgs.getBoundingClientRect().top;
    els.msgs.scrollTop += delta - 8;
  }

  function open(focus) {
    els.root.classList.add('open');
    if (focus) setTimeout(function () { els.input.focus(); }, 50);
    scrollDown();
  }

  function close() {
    els.root.classList.remove('open');
    setFlag('mkChatDismissed');
    els.launch.focus();
  }

  /* ---------- sending ---------- */
  function send(raw) {
    var text = (raw || '').trim();
    if (!text || busy) return;
    busy = true;
    els.send.disabled = true;
    els.input.value = ''; els.input.style.height = 'auto';
    els.chips.style.display = 'none';
    addMsg('user', text);

    var pending = addMsg('bot', '');
    pending.innerHTML = '<span class="mk-dots" aria-label="Typing"><i></i><i></i><i></i></span>';
    var slow = setTimeout(function () {
      var n = document.createElement('div');
      n.className = 'mk-note';
      n.textContent = 'Warming up the first reply can take up to a minute — thanks for waiting.';
      pending.appendChild(n); scrollDown();
    }, SLOW_NOTICE_MS);

    var ctrl = new AbortController();
    var kill = setTimeout(function () { ctrl.abort(); }, REQUEST_TIMEOUT_MS);

    fetch(API + '/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: text, history: history.slice(-20) }),
      signal: ctrl.signal
    })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (data) {
        var reply = (data && data.reply) || "Sorry, I didn't get a reply. Please try again.";
        history.push({ role: 'user', content: text }, { role: 'assistant', content: reply });
        pending.innerHTML = md(reply);
        scrollToMsg(pending);
      })
      .catch(function () {
        pending.innerHTML = md("Sorry, I couldn't reach the assistant just now. Please try again, email us on **" + EMAIL + '**.');
        scrollDown();
      })
      .then(function () {
        clearTimeout(slow); clearTimeout(kill);
        busy = false; els.send.disabled = false;
        if (els.root.classList.contains('open') && window.matchMedia('(min-width:481px)').matches) els.input.focus();
      });
  }

  /* ---------- init ---------- */
  function init() {
    if (document.querySelector('.mk-chat')) return;
    build();
    // Wake the backend (free-tier hosts sleep) so the first reply is faster.
    try { fetch(API + '/api/health', { mode: 'cors' }).catch(function () {}); } catch (e) {}
    // Pop up on landing, once per browser session.
    if (!getFlag('mkChatDismissed')) {
      setTimeout(function () { open(false); }, AUTO_OPEN_DELAY_MS);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();