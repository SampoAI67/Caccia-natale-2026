// Easter egg: ogni tanto, a caso, un pisello spunta da un lato dello schermo per 2 secondi.
// ?pisello=1 lo fa comparire ogni 6 secondi (per provarlo).
(function () {
  // L'immagine è il file pisello.png accanto a questo: per cambiarla basta sostituire quel file
  // (PNG con sfondo trasparente, baccello in orizzontale; la larghezza mostrata è 150 px).
  var POD = '<img src="pisello.png?v=1" alt="" draggable="false">';
  var css = '' +
    '#pisello{position:fixed;z-index:960;top:var(--py,55%);width:150px;pointer-events:auto;cursor:pointer;transition:transform .55s cubic-bezier(.34,1.56,.64,1);filter:drop-shadow(0 8px 14px rgba(0,0,0,.45))}' +
    '#pisello img{display:block;width:150px;height:auto;-webkit-user-select:none;user-select:none}' +
    '#pisello.l{left:0;transform:translateX(-110%) rotate(30deg)}#pisello.r{right:0;transform:translateX(110%) rotate(-30deg) scaleX(-1)}' +
    '#pisello.l.on{transform:translateX(-28%) rotate(12deg)}#pisello.r.on{transform:translateX(28%) rotate(-12deg) scaleX(-1)}' +
    '#pisello.on img{animation:pwiggle .5s .45s ease-in-out 2}' +
    '#pisello b{position:absolute;top:-38px;white-space:nowrap;padding:7px 12px;border-radius:14px;background:#fffaf0;color:#2f7a3a;font:800 17px/1 "Fraunces",Georgia,serif;font-style:italic;box-shadow:0 6px 14px rgba(0,0,0,.35);opacity:0;transform:scale(.4);transition:opacity .25s .35s,transform .35s .35s cubic-bezier(.34,1.56,.64,1)}' +
    '#pisello.l b{left:62%;transform-origin:0 100%}#pisello.r b{right:62%;transform-origin:100% 100%}' +
    '#pisello.r b{transform:scale(.4) scaleX(-1)}' +
    '#pisello.on b{opacity:1;transform:scale(1)}#pisello.r.on b{transform:scale(1) scaleX(-1)}' +
    '#pisello b::after{content:"";position:absolute;bottom:-6px;left:18px;border:7px solid transparent;border-top-color:#fffaf0;border-bottom:0}' +
    '@keyframes pwiggle{25%{transform:rotate(-6deg)}75%{transform:rotate(6deg)}}' +
    '@media (prefers-reduced-motion:reduce){#pisello{transition:none}#pisello.on img{animation:none}}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  var el = document.createElement('div'); el.id = 'pisello'; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = POD + '<b>pisello!</b>'; el.hidden = true;
  new Image().src = 'pisello.png?v=1'; // la carica subito, così appare senza ritardo
  document.body.appendChild(el);

  var test = /[?&]pisello=1/.test(location.search);
  var OK = { riddle: 1, travel: 1, arrived: 1 };
  var busy = false, tHide = null;
  function hide() {
    clearTimeout(tHide); el.classList.remove('on');
    setTimeout(function () { el.hidden = true; busy = false; }, 600);
  }
  function show() {
    if (busy || document.hidden || !OK[document.body.dataset.view]) return;
    busy = true;
    el.className = Math.random() < 0.5 ? 'l' : 'r';
    el.style.setProperty('--py', (28 + Math.random() * 38).toFixed(0) + '%');
    el.hidden = false;
    requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.add('on'); }); });
    tHide = setTimeout(hide, 2500);
  }
  el.addEventListener('click', hide);
  function next() {
    var ms = test ? 6000 : (70 + Math.random() * 110) * 1000; // tra ~1 e ~3 minuti
    setTimeout(function () { show(); next(); }, ms);
  }
  next();
  window.pisello = show; // per provarlo dalla console
})();
