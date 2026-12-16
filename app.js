/* Caccia al tesoro – logica dell'app. I contenuti sono in data.js (cifrati). */
(() => {
  "use strict";
  const H = window.HUNT;
  const $ = (id) => document.getElementById(id);
  const qs = new URLSearchParams(location.search);
  const TEST = qs.has("test") || qs.has("prova");
  const CAL = qs.has("calibra");
  const KEY = (TEST ? "caccia-test-" : "caccia-") + "state";

  // ---------- crypto ----------
  const dec = new TextDecoder(), enc = new TextEncoder();
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const normalize = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  async function aesOpen(key, blob) {
    const u = unb64(blob);
    return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: u.slice(0, 12) }, key, u.slice(12)));
  }
  const rawKey = (raw) => crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]);
  async function openWithKey(idx, ckB64) {
    const lock = H.locks[idx];
    return JSON.parse(dec.decode(await aesOpen(await rawKey(unb64(ckB64)), lock.d)));
  }
  async function openWithAnswer(idx, answer) {
    const lock = H.locks[idx], a = normalize(answer);
    if (!a) return null;
    const base = await crypto.subtle.importKey("raw", enc.encode(a), "PBKDF2", false, ["deriveKey"]);
    const k = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: unb64(lock.s), iterations: H.iter, hash: "SHA-256" },
      base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    for (const w of lock.w) {
      try {
        const ck = await aesOpen(k, w);
        return JSON.parse(dec.decode(await aesOpen(await rawKey(ck), lock.d)));
      } catch (_) { /* risposta non valida per questo involucro */ }
    }
    return null;
  }

  // ---------- stato ----------
  let S = load();
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && s.built === H.built) return s;
      if (s) toastLater("L'app è stata aggiornata: si riparte dall'inizio.");
    } catch (_) {}
    return { built: H.built, phase: "start", riddle: null, place: null, letters: [], hints: 0, checkHint: false };
  }
  const save = () => localStorage.setItem(KEY, JSON.stringify(S));
  let pendingToast = null;
  function toastLater(t) { pendingToast = t; }

  // ---------- UI helper ----------
  function show(view) {
    document.querySelectorAll(".view").forEach((v) => (v.hidden = v.id !== "v-" + view));
    document.body.dataset.view = view;
    if (view === "travel") startTravel(); else stopGPS();
  }
  function toast(t, ms = 2600) {
    const el = $("toast"); el.textContent = t; el.hidden = false;
    clearTimeout(toast._t); toast._t = setTimeout(() => (el.hidden = true), ms);
  }
  const buzz = (p) => navigator.vibrate && navigator.vibrate(p);
  function shake(el) { el.classList.remove("shake"); void el.offsetWidth; el.classList.add("shake"); }
  function lettersHTML() {
    // una tappa può dare più lettere: le caselle sono tante quante le lettere in tutto
    const got = [];
    S.letters.forEach((l, i) => { if (l) for (const ch of l) got.push({ ch, isNew: i === S.justGot }); });
    let h = "";
    for (let k = 0; k < (H.slots || H.total - 1); k++) {
      const g = got[k];
      h += `<span class="${g ? "on" : ""}${g && g.isNew ? " new" : ""}">${g ? g.ch : ""}</span>`;
    }
    return h;
  }
  const progressText = (i, final) => (final ? "Ultima tappa" : `Tappa ${i + 1} di ${H.total - 1}`);
  // percorso: un pallino per tappa + cuore finale; cur = tappa in corso, doneUpTo = tappe completate
  function routeHTML(cur, doneUpTo) {
    const n = H.total - 1;
    let h = "";
    for (let i = 0; i < n; i++) {
      const cls = i < doneUpTo ? "done" : i === cur ? "cur" : "";
      h += `<span class="n ${cls}"></span><span class="seg ${i < doneUpTo ? "done" : ""}"></span>`;
    }
    const ec = doneUpTo > n ? "done" : cur === n ? "cur" : "";
    return h + `<span class="end ${ec}"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 20.5s-7.4-4.5-9.4-9.1C1.2 8.1 3.4 5 6.6 5c2 0 3.3 1 4.1 2.2.6.8 1.1.8 1.6 0C13.1 6 14.4 5 16.4 5c3.2 0 5.4 3.1 4 6.4-2 4.6-8.4 9.1-8.4 9.1z"/></svg></span>`;
  }
  async function busy(btn, fn) {
    btn.disabled = true; const t = btn.textContent; btn.textContent = "…";
    try { return await fn(); } finally { btn.disabled = false; btn.textContent = t; }
  }

  // ---------- render ----------
  function render() {
    $("t-title").textContent = H.title; $("t-sub").textContent = H.subtitle; $("t-intro").textContent = H.intro;
    if (CAL) return show("cal");
    switch (S.phase) {
      case "start": return show("start");
      case "riddle": renderRiddle(); return show("riddle");
      case "travel": return show("travel");
      case "arrived": renderArrived(); return show("arrived");
      case "end": renderEnd(); return show("end");
    }
  }
  function renderRiddle() {
    const r = S.riddle;
    $("r-progress").textContent = progressText(r.i, r.final);
    $("r-title").textContent = r.final ? "La parola segreta" : "Indovinello";
    $("r-text").textContent = r.riddle;
    $("r-seal").textContent = r.final ? "❤" : String(r.i + 1);
    $("r-route").innerHTML = routeHTML(r.i, r.i);
    $("i-riddle").value = ""; $("m-riddle").textContent = "";
    $("r-hints").innerHTML = r.hints.slice(0, S.hints).map((h) => `<p class="hint">${esc(h)}</p>`).join("");
    $("b-hint").hidden = S.hints >= r.hints.length;
    $("b-hint").textContent = S.hints ? "Un altro aiutino" : "Un aiutino";
    $("r-letters").innerHTML = lettersHTML();
  }
  function renderArrived() {
    const p = S.place;
    $("a-progress").textContent = progressText(p.i, p.final);
    $("a-name").textContent = p.name;
    $("a-text").textContent = p.arrival;
    $("a-treasure").textContent = (p.treasure || "").replace(/^🎁\s*/u, "");
    $("a-treasure-box").hidden = !p.treasure;
    $("a-route").innerHTML = routeHTML(p.i + 1, p.i + 1);
    $("a-letter").hidden = !p.letter; $("a-letter-v").textContent = p.letter || "";
    $("a-letter-l").textContent = p.letter && p.letter.length > 1 ? "Le lettere di questa tappa" : "La lettera di questa tappa";
    const needCheck = p.check && !S.checkDone;
    $("a-check").hidden = !needCheck;
    if (needCheck) {
      $("c-text").textContent = p.check.question;
      $("c-hint").textContent = p.check.hint; $("c-hint").hidden = !S.checkHint;
      $("b-chint").hidden = !p.check.hint || S.checkHint;
      $("m-check").textContent = "";
    }
    $("b-next").hidden = needCheck;
    $("a-letters").innerHTML = lettersHTML();
  }
  function renderEnd() {
    const p = S.place;
    $("e-text").textContent = p.arrival; $("e-treasure").textContent = p.treasure;
    $("e-letters").innerHTML = lettersHTML();
    confetti();
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // ---------- azioni ----------
  $("f-start").addEventListener("submit", (e) => {
    e.preventDefault();
    busy(e.submitter || $("f-start").querySelector("button"), async () => {
      const r = await openWithAnswer(H.first, $("i-start").value);
      if (!r) { $("m-start").textContent = "Non è questa la parola… guarda bene il biglietto."; shake($("i-start")); buzz(80); return; }
      Object.assign(S, { phase: "riddle", riddle: r, hints: 0 }); save(); buzz([40, 40, 40]); render();
    });
  });
  $("f-riddle").addEventListener("submit", (e) => {
    e.preventDefault();
    busy($("f-riddle").querySelector("button"), async () => {
      const p = await openWithAnswer(S.riddle.lock, $("i-riddle").value);
      if (!p) {
        $("m-riddle").textContent = pick(["Acqua! Riprova.", "Mmm, no.", "Non ancora…", "Fuochino? No, acqua."]);
        shake($("i-riddle")); buzz(80); return;
      }
      Object.assign(S, { phase: "travel", place: p, checkDone: false, checkHint: false }); save();
      buzz([60, 40, 60]); toast(p.final ? "Giusto! Ora trova la porta…" : "Giusto! Ora raggiungi il posto 🔥");
      render();
    });
  });
  $("b-hint").onclick = () => { S.hints++; save(); renderRiddle(); };
  $("b-riddle-again").onclick = () => toast(S.riddle ? S.riddle.riddle : "", 7000);
  $("f-check").addEventListener("submit", (e) => {
    e.preventDefault();
    busy($("f-check").querySelector("button"), async () => {
      const r = await openWithAnswer(S.place.next, $("i-check").value);
      if (!r) { $("m-check").textContent = "Guarda meglio… 👀"; shake($("i-check")); buzz(80); return; }
      S.checkDone = true; S.nextRiddle = r; save(); buzz([40, 40, 40]); renderArrived();
    });
  });
  $("b-chint").onclick = () => { S.checkHint = true; save(); renderArrived(); };
  $("b-next").onclick = async () => {
    const p = S.place;
    let r = S.nextRiddle;
    if (!r && p.nextKey) r = await openWithKey(p.next, p.nextKey);
    if (!r) return toast("Qualcosa non va: chiedi aiuto al tuo accompagnatore 😉");
    Object.assign(S, { phase: "riddle", riddle: r, hints: 0, nextRiddle: null, justGot: null }); save(); render();
  };
  const pick = (a) => a[Math.floor(Math.random() * a.length)];

  function arrive() {
    const p = S.place;
    stopGPS(); buzz([100, 60, 100, 60, 300]);
    if (p.letter) { S.letters[p.i] = p.letter; S.justGot = p.i; }
    S.phase = p.final ? "end" : "arrived"; save(); render();
  }

  // ---------- mappa & GPS ----------
  let map, meMarker, meCircle, zone, targetMarker, watchId = null, pos = null, hist = [], lastLevel = null;
  function initMap() {
    if (map) return;
    map = L.map("map", { zoomControl: false, attributionControl: true }).setView(H.center, 16);
    // tessere OpenStreetMap; lo stile scuro si ottiene con un filtro CSS (classe dark-tiles)
    if (H.mapStyle === "dark") $("map").classList.add("dark-tiles");
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19, crossOrigin: true,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);
    meCircle = L.circle(H.center, { radius: 10, color: "#6cb4ff", weight: 1, fillOpacity: 0.12, interactive: false });
    meMarker = L.circleMarker(H.center, { radius: 8, color: "#fff", weight: 3, fillColor: "#2e8bff", fillOpacity: 1, interactive: false });
    if (TEST) map.on("click", (e) => onPos({ lat: e.latlng.lat, lon: e.latlng.lng, acc: 5 }));
  }
  function startTravel() {
    initMap();
    const p = S.place;
    $("tr-dest").innerHTML = p.final ? `<small>Ultima tappa</small>Trova la porta di casa nostra`
      : `<small>Tappa ${p.i + 1} di ${H.total - 1}</small>${esc(p.name)}`;
    $("hint-zone").textContent = p.mode === "zone" ? "Il punto è dentro il cerchio" : p.mode === "exact" ? "Segui il segnaposto" : "Niente mappa: fidati del termometro";
    if (zone) { zone.remove(); zone = null; }
    if (targetMarker) { targetMarker.remove(); targetMarker = null; }
    if (p.mode === "zone") {
      zone = L.circle([p.zLat, p.zLon], { radius: p.zoneRadius, color: "#ffb347", weight: 2, dashArray: "6 6", fillOpacity: 0.12 }).addTo(map);
    } else if (p.mode === "exact") {
      targetMarker = L.marker([p.lat, p.lon]).addTo(map);
    }
    hist = []; lastLevel = null;
    setTimeout(() => {
      map.invalidateSize();
      if (zone) map.fitBounds(zone.getBounds().pad(1.2));
      else if (pos) map.setView([pos.lat, pos.lon], 17);
    }, 60);
    if (TEST) {
      if (!pos) onPos({ lat: H.center[0], lon: H.center[1], acc: 5 });
      else onPos(pos);
    } else startGPS();
  }
  function startGPS() {
    if (watchId !== null || !navigator.geolocation) {
      if (!navigator.geolocation) $("temp-label").textContent = "Questo telefono non dà la posizione";
      return;
    }
    watchId = navigator.geolocation.watchPosition(
      (g) => onPos({ lat: g.coords.latitude, lon: g.coords.longitude, acc: g.coords.accuracy }),
      (err) => {
        $("temp-label").textContent = err.code === 1
          ? "Serve il permesso per la posizione (Impostazioni → Safari/Chrome → Posizione)"
          : "Segnale GPS debole… spostati all'aperto";
      },
      { enableHighAccuracy: true, maximumAge: 4000, timeout: 20000 }
    );
  }
  function stopGPS() { if (watchId !== null) { navigator.geolocation.clearWatch(watchId); watchId = null; } }
  document.addEventListener("visibilitychange", () => {
    // risparmio batteria: niente GPS quando lo schermo è spento o l'app è in background
    if (document.hidden) stopGPS();
    else if (S.phase === "travel" && !TEST && !CAL) startGPS();
    if (!document.hidden && wakeOn) requestWake();
  });

  function dist(a, b, c, d) {
    const R = 6371000, t = Math.PI / 180;
    const x = Math.sin(((c - a) * t) / 2) ** 2 + Math.cos(a * t) * Math.cos(c * t) * Math.sin(((d - b) * t) / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(x));
  }
  const LEVELS = [
    { max: 25, label: "FUOCO!", sub: "Ci sei quasi, guardati intorno", g: "fire", c: "#ff3355" },
    { max: 50, label: "Fuoco", sub: "Pochi passi", g: "fire", c: "#ff6a3d" },
    { max: 100, label: "Caldo", sub: "Sei nella zona giusta", g: "warm", c: "#ffaa3c" },
    { max: 200, label: "Tiepido", sub: "Stai andando bene", g: "mild", c: "#ffd36b" },
    { max: 400, label: "Acqua", sub: "Ancora un po' di strada", g: "drop", c: "#7cc7ff" },
    { max: 800, label: "Acqua gelida", sub: "Sei piuttosto lontana", g: "wave", c: "#4f9bff" },
    { max: Infinity, label: "Ghiaccio", sub: "Sei lontanissima", g: "ice", c: "#3d6cff" },
  ];
  function onPos(p) {
    pos = p;
    if (S.phase !== "travel") return;
    const ll = [p.lat, p.lon];
    meMarker.setLatLng(ll).addTo(map); meCircle.setLatLng(ll).setRadius(p.acc || 5).addTo(map);
    const t = S.place, d = dist(p.lat, p.lon, t.lat, t.lon);
    const lvl = LEVELS.findIndex((l) => d <= l.max), L0 = LEVELS[lvl];
    $("temp-label").textContent = L0.label;
    $("glyph").innerHTML = icon(L0.g);
    document.documentElement.style.setProperty("--heat", L0.c);
    $("meter").className = "meter glass" + (lvl <= 1 ? " hot" : "") + (lvl === 0 ? " fire" : "");
    const on = 7 - lvl;
    [...$("thermo").children].forEach((el, k) => { el.className = (k < on ? "on" : "") + (k === on - 1 ? " top" : ""); });
    $("acc").textContent = p.acc ? `GPS ±${Math.round(p.acc)} m` : "";
    if (lastLevel !== null && lvl !== lastLevel) buzz(lvl < lastLevel ? [30, 30, 30] : 120);
    lastLevel = lvl;
    // andamento: confronto con 15-30 secondi fa
    const now = Date.now();
    hist.push({ t: now, d }); hist = hist.filter((h) => now - h.t < 40000);
    const old = hist.find((h) => now - h.t > 12000);
    if (old) {
      const delta = d - old.d;
      $("trend").textContent = delta < -8 ? "Ti stai avvicinando ↗" : delta > 8 ? "Ti stai allontanando ↘" : L0.sub;
    } else $("trend").textContent = L0.sub;
    const tol = Math.min(p.acc || 0, 15);
    if (d <= t.arriveRadius + tol && (p.acc || 0) <= 60) arrive();
  }
  $("b-center").onclick = () => pos && map.setView([pos.lat, pos.lon], 18);
  // modalità prova: strumenti
  if (TEST) {
    $("testbar").hidden = false;
    document.querySelectorAll(".test-only").forEach((e) => (e.hidden = false));
    $("b-near").onclick = () => { const t = S.place; onPos({ lat: t.lat + 0.0012, lon: t.lon + 0.0008, acc: 5 }); };
    $("b-arrive").onclick = () => arrive();
  }

  // schermo sempre acceso (consuma batteria, spento di default)
  let wakeOn = false, wakeLock = null;
  async function requestWake() { try { wakeLock = await navigator.wakeLock.request("screen"); } catch (_) {} }
  $("b-wake").onclick = async () => {
    if (!("wakeLock" in navigator)) return toast("Non supportato su questo telefono");
    wakeOn = !wakeOn;
    if (wakeOn) await requestWake(); else if (wakeLock) { wakeLock.release(); wakeLock = null; }
    $("b-wake").textContent = "Schermo: " + (wakeOn ? "sì" : "no");
  };

  // ---------- menu ----------
  $("b-menu").onclick = async () => {
    const pop = $("menu-pop"); pop.hidden = !pop.hidden;
    if (!pop.hidden && navigator.getBattery) {
      const b = await navigator.getBattery();
      $("battery").textContent = `🔋 ${Math.round(b.level * 100)}%`;
    }
  };
  $("b-reset").onclick = () => {
    if (!confirm("Ricominciare da capo? Si perdono i progressi.")) return;
    localStorage.removeItem(KEY); location.reload();
  };

  // ---------- calibrazione ----------
  if (CAL) {
    let readings = [];
    const put = () => {
      const good = readings.filter((r) => r.acc <= 20);
      const use = good.length ? good : readings;
      if (!use.length) return null;
      const lat = use.reduce((s, r) => s + r.lat, 0) / use.length, lon = use.reduce((s, r) => s + r.lon, 0) / use.length;
      $("cal-avg").textContent = `Media (${use.length} letture): ${lat.toFixed(6)}, ${lon.toFixed(6)}`;
      return { lat, lon };
    };
    navigator.geolocation && navigator.geolocation.watchPosition((g) => {
      const r = { lat: g.coords.latitude, lon: g.coords.longitude, acc: g.coords.accuracy };
      readings.push(r); if (readings.length > 30) readings.shift();
      $("cal-now").textContent = `Ora: ${r.lat.toFixed(6)}, ${r.lon.toFixed(6)} (±${Math.round(r.acc)} m)`;
      put();
    }, (e) => ($("cal-now").textContent = "Errore GPS: " + e.message), { enableHighAccuracy: true, maximumAge: 0 });
    $("b-cal-reset").onclick = () => { readings = []; $("cal-avg").textContent = ""; };
    $("b-cal-copy").onclick = async () => {
      const m = put(); if (!m) return;
      const txt = `lat: ${m.lat.toFixed(6)}, lon: ${m.lon.toFixed(6)},`;
      const li = document.createElement("li"); li.textContent = txt; $("cal-list").appendChild(li);
      try { await navigator.clipboard.writeText(txt); $("m-cal").textContent = "Copiato: " + txt; }
      catch (_) { $("m-cal").textContent = txt; }
    };
  }

  // ---------- effetti ----------
  const ICONS = {"fire": "<path d=\"M12 3c1 3.4 5.2 5.6 5.2 10.2A5.2 5.2 0 0 1 6.8 13.2c0-2.3 1-3.8 2.3-5 .3 1.7 1.2 2.7 2.4 3.1C11 8.6 11 5.6 12 3z\"/>", "warm": "<path d=\"M12 3c1 3.4 5.2 5.6 5.2 10.2A5.2 5.2 0 0 1 6.8 13.2c0-2.3 1-3.8 2.3-5 .3 1.7 1.2 2.7 2.4 3.1C11 8.6 11 5.6 12 3z\"/><path d=\"M12 20.4c-1.5 0-2.6-1.1-2.6-2.6 0-1.5 1.4-2.4 2.6-3.8 1.2 1.4 2.6 2.3 2.6 3.8 0 1.5-1.1 2.6-2.6 2.6z\"/>", "mild": "<circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6\"/>", "drop": "<path d=\"M12 3.5s6 6.3 6 10.6a6 6 0 0 1-12 0C6 9.8 12 3.5 12 3.5z\"/>", "wave": "<path d=\"M3 9c2 0 2-1.5 4.5-1.5S9.5 9 12 9s2-1.5 4.5-1.5S18.5 9 21 9M3 14c2 0 2-1.5 4.5-1.5S9.5 14 12 14s2-1.5 4.5-1.5S18.5 14 21 14M3 19c2 0 2-1.5 4.5-1.5S9.5 19 12 19s2-1.5 4.5-1.5S18.5 19 21 19\"/>", "ice": "<path d=\"M12 2.5v19M3.8 7.2l16.4 9.6M3.8 16.8l16.4-9.6M9.3 4.3 12 6.5l2.7-2.2M9.3 19.7 12 17.5l2.7 2.2M3.6 10.2l3.4-.6-1.2-3.2M20.4 13.8l-3.4.6 1.2 3.2M3.6 13.8l3.4.6-1.2 3.2M20.4 10.2l-3.4-.6 1.2-3.2\"/>", "gps": "<circle cx=\"12\" cy=\"12\" r=\"8.5\"/><path d=\"M15.5 8.5 13 13l-4.5 2.5L11 11z\"/>"};
  function icon(k) { return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[k] || ""}</svg>`; }
  // filo di lucine natalizie (copertina e finale)
  function lights() {
    const cols = ["#ff4d5e", "#ffcf5a", "#4fd18b", "#fff1cc"];
    const q = (t) => (1 - t) * (1 - t) * 6 + 2 * (1 - t) * t * 62 + t * t * 6;
    let b = "", k = 0;
    for (let s = 0; s < 2; s++) for (let j = 1; j <= 6; j++) {
      const t = j / 7, x = s * 200 + 200 * t, y = q(t), c = cols[k % 4];
      b += `<g class="bulb" style="--c:${c};animation-delay:${(-(k * 0.83) % 3.2).toFixed(2)}s"><rect x="${(x - 2.2).toFixed(1)}" y="${(y - 1).toFixed(1)}" width="4.4" height="4" rx="1" fill="#3a3326"/><ellipse cx="${x.toFixed(1)}" cy="${(y + 8).toFixed(1)}" rx="4.2" ry="6" fill="${c}"/></g>`;
      k++;
    }
    const svg = `<svg viewBox="0 0 400 80" preserveAspectRatio="xMidYMin meet"><path d="M-10 2 Q100 64 200 6 T410 2" fill="none" stroke="#6b6250" stroke-width="1.4"/>${b}</svg>`;
    document.querySelectorAll(".lights").forEach((el) => (el.innerHTML = svg));
  }
  function snow() {
    const s = $("snow");
    for (let i = 0; i < 28; i++) {
      const f = document.createElement("i");
      f.style.left = Math.random() * 100 + "vw";
      f.style.animationDuration = 8 + Math.random() * 10 + "s";
      f.style.animationDelay = -Math.random() * 15 + "s";
      f.style.opacity = 0.25 + Math.random() * 0.5;
      f.style.transform = `scale(${0.4 + Math.random()})`;
      s.appendChild(f);
    }
  }
  function confetti() {
    const s = $("snow");
    for (let i = 0; i < 60; i++) {
      const f = document.createElement("b");
      f.textContent = pick(["❤", "❄", "★", "✦"]);
      f.style.left = Math.random() * 100 + "vw";
      f.style.animationDuration = 4 + Math.random() * 5 + "s";
      f.style.animationDelay = Math.random() * 3 + "s";
      f.style.color = pick(["#ff4d5e", "#ffcf5a", "#fff", "#4fd18b"]);
      s.appendChild(f);
    }
  }

  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
  if (!window.isSecureContext) toastLater("Attenzione: serve HTTPS per il GPS");
  $("glyph").innerHTML = icon("gps");
  lights(); snow(); render();
  if (pendingToast) toast(pendingToast, 4000);
})();
