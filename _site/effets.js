/* Effets du site « L’Atelier du calligraphe — exemples HTML, CSS & JavaScript » — modules §10 : rideau, cartes holographiques, onde sonore,
   palette Ctrl+K, carrousel 3D, loupe, Exposition, révélations, constellation, carnet, mini-carte,
   garde-fou de fluidité. Sans dépendance, sans réseau, fonctionne en file://.
   Chaque module ne s'active que si window.MODULES[cle] est vrai (garde-fou : actif si MODULES absent). */
(function () {
  "use strict";
  var D = document, H = D.documentElement, W = window;
  var M = W.MODULES || {};
  var REDUIT = !!(W.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  var FIN = !!(W.matchMedia && matchMedia("(pointer: fine)").matches);
  var R = H.getAttribute("data-racine") || "./";
  var B = H.getAttribute("data-bureau") || "../";
  var PAGE = H.getAttribute("data-page") || "";

  function $$(s, c) { return Array.prototype.slice.call((c || D).querySelectorAll(s)); }
  function lire(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function ecrire(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* bloqué */ } }
  function el(tag, cls, html) { var e = D.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function cssUrl(u) { return 'url("' + String(u).replace(/["\\]/g, "\\$&") + '")'; }
  function reduits() { return H.classList.contains("effets-reduits"); }
  function chemin(p) { return String(p || "").split("/").map(encodeURIComponent).join("/"); }
  function saisie(t) { return !!t && (t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName || "")); }
  function lienBureau(p) { return /^[a-z][a-z0-9+.-]*:/i.test(p) ? p : B + chemin(p); } // registre : chemin relatif au Bureau ou URL absolue
  function aller(url) { if (W.RIDEAU && W.RIDEAU.fermer) W.RIDEAU.fermer(url); else location.href = url; }

  /* ---------- Boucle rAF unique partagée : une tâche renvoie true pour rester active ---------- */
  var taches = [], tourne = false;
  function anim(f) { if (taches.indexOf(f) < 0) taches.push(f); if (!tourne) { tourne = true; requestAnimationFrame(cycle); } }
  W.EFFETS_ANIM = anim; // une seule boucle rAF pour tout le site
  function cycle(t) {
    var liste = taches; taches = [];
    for (var i = 0; i < liste.length; i++) {
      var garder = false;
      try { garder = liste[i](t); } catch (e) { console.error("effets.js : tâche d’animation en erreur", e); }
      if (garder && taches.indexOf(liste[i]) < 0) taches.push(liste[i]);
    }
    if (taches.length) requestAnimationFrame(cycle); else tourne = false;
  }

  /* --- 3. Rideau d'encre --- */
  function rideau() {
    if (!M.rideau || REDUIT) return;
    // rideau d'encre : sept taches de lavis qui s'étalent, cachet « P » au centre (forme dessinée en CSS)
    var r = el("div", "rideau", [0, 1, 2, 3, 4, 5, 6].map(function (k) { return '<i style="--k:' + k + '"></i>'; }).join("") + "<b>P</b>");
    r.setAttribute("aria-hidden", "true");
    D.body.appendChild(r);
    var minuterie = 0;
    function ouvrir() {
      clearTimeout(minuterie);
      r.classList.add("actif", "instant", "ferme");
      void r.offsetWidth;
      r.classList.remove("instant");
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          r.classList.remove("ferme");
          minuterie = setTimeout(function () { r.classList.remove("actif"); }, 420);
        });
      });
    }
    function fermer(url) {
      try { sessionStorage.setItem("rideau", "1"); } catch (e) { /* rien */ }
      clearTimeout(minuterie);
      r.classList.remove("instant"); r.classList.add("actif"); void r.offsetWidth; r.classList.add("ferme");
      setTimeout(function () { location.href = url; }, 350);
      // Sécurité : la page ne reste jamais bloquée derrière le rideau
      minuterie = setTimeout(function () {
        r.classList.remove("ferme");
        setTimeout(function () { r.classList.remove("actif"); }, 400);
        try { sessionStorage.removeItem("rideau"); } catch (e) { /* rien */ }
      }, 1500);
    }
    var arrive = false;
    try { arrive = sessionStorage.getItem("rideau") === "1"; sessionStorage.removeItem("rideau"); } catch (e) { arrive = false; }
    if (arrive) ouvrir();
    W.addEventListener("pageshow", function (e) { if (e.persisted && r.classList.contains("ferme")) ouvrir(); });
    D.addEventListener("click", function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.shiftKey || e.altKey || e.metaKey) return;
      var a = e.target.closest && e.target.closest("a[href]");
      if (!a || a.hasAttribute("download") || (a.target && a.target !== "_self")) return;
      var href = a.getAttribute("href");
      if (!href || href.charAt(0) === "#" || /^(javascript|mailto|tel|data):/i.test(href)) return;
      var u; try { u = new URL(a.href); } catch (x) { return; }
      if (u.protocol !== location.protocol || u.host !== location.host) return; // lien externe
      if (u.pathname === location.pathname && u.search === location.search) return; // ancre de la même page
      if (!/(\.html?|\/)$/i.test(u.pathname)) return; // téléchargement (pdf, zip, mid…)
      e.preventDefault();
      fermer(a.href);
    });
    W.RIDEAU = { fermer: fermer };
  }

  /* --- 5. Cartes holographiques --- */
  function holo() {
    if (!M.holo || REDUIT || !FIN) return;
    var cur = null, px = 0, py = 0;
    function aplatir(c) { c.classList.remove("holo"); c.style.removeProperty("--rx"); c.style.removeProperty("--ry"); }
    function maj() {
      if (!cur) return false;
      var r = cur.getBoundingClientRect();
      if (!r.width) return false;
      var x = (px - r.left) / r.width, y = (py - r.top) / r.height;
      cur.classList.add("holo");
      cur.style.setProperty("--ry", ((x - 0.5) * 16).toFixed(2) + "deg");
      cur.style.setProperty("--rx", ((0.5 - y) * 16).toFixed(2) + "deg");
      var v = cur.querySelector(".vignette");
      if (v) {
        var rv = v.getBoundingClientRect();
        v.style.setProperty("--mx", ((px - rv.left) / rv.width * 100).toFixed(1) + "%");
        v.style.setProperty("--my", ((py - rv.top) / rv.height * 100).toFixed(1) + "%");
      }
      return false;
    }
    D.addEventListener("pointermove", function (e) {
      var c = e.pointerType === "touch" || reduits() ? null : e.target.closest && e.target.closest(".galerie .media");
      if (c !== cur) { if (cur) aplatir(cur); cur = c || null; }
      if (!cur) return;
      px = e.clientX; py = e.clientY; anim(maj);
    }, { passive: true });
    D.addEventListener("mouseout", function (e) { if (!e.relatedTarget && cur) { aplatir(cur); cur = null; } });
  }

  /* --- 6. Onde sonore réelle --- */
  function onde() {
    if (!M.onde) return;
    var liens = [], coul = {};
    function lireCouleurs() {
      var cs = getComputedStyle(H);
      coul.joue = cs.getPropertyValue("--accent1").trim() || "#7a1430";
      coul.reste = cs.getPropertyValue("--texte").trim() || "#1f1813";
    }
    function pics(a) {
      return (a.getAttribute("data-pics") || "").split(",").map(parseFloat).filter(function (v) { return isFinite(v); });
    }
    function dessiner(o, force) {
      var c = o.c, ctx = c.getContext && c.getContext("2d");
      if (!ctx) return;
      var w = c.width, h = c.height, p = o.pics, n = p.length;
      ctx.clearRect(0, 0, w, h);
      if (!n) return;
      var f = force != null ? force : (o.a.duration ? o.a.currentTime / o.a.duration : 0), bw = w / n, i, v, bh;
      for (i = 0; i < n; i++) {
        v = Math.max(0.05, Math.min(1, p[i])); bh = v * (h - 4);
        ctx.globalAlpha = i / n < f ? 1 : 0.4;
        ctx.fillStyle = i / n < f ? coul.joue : coul.reste;
        ctx.fillRect(i * bw, (h - bh) / 2, Math.max(1, bw - 0.6), bh);
      }
      ctx.globalAlpha = 1;
    }
    function pulse() {
      var actif = null;
      for (var k = 0; k < liens.length; k++) if (!liens[k].a.paused && !liens[k].a.ended) actif = liens[k];
      if (!actif) { H.style.setProperty("--pulse", "0"); return false; }
      var p = actif.pics, a = actif.a, f = a.duration ? a.currentTime / a.duration : 0;
      H.style.setProperty("--pulse", (p.length ? p[Math.min(p.length - 1, Math.floor(f * p.length))] : 0).toFixed(3));
      return true;
    }
    lireCouleurs();
    $$("canvas.onde").forEach(function (c) {
      var a = D.getElementById(c.getAttribute("data-pour"));
      if (!a) return;
      var o = { c: c, a: a, pics: pics(a) }, glisse = false, enAttente = null;
      liens.push(o);
      c.setAttribute("aria-hidden", "true"); // les commandes du lecteur restent l'accès clavier
      function redessiner() { dessiner(o); }
      a.addEventListener("timeupdate", redessiner);
      a.addEventListener("loadedmetadata", function () {
        if (enAttente != null) { a.currentTime = enAttente * a.duration; enAttente = null; }
        redessiner();
      });
      a.addEventListener("pics", function () { o.pics = pics(a); dessiner(o); });
      a.addEventListener("play", function () { if (!REDUIT) anim(pulse); });
      function saut(e) {
        var r = c.getBoundingClientRect(), f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
        if (a.duration && isFinite(a.duration)) a.currentTime = f * a.duration; else { enAttente = f; if (a.readyState === 0) a.load(); }
        dessiner(o, f);
      }
      c.addEventListener("pointerdown", function (e) { glisse = true; try { c.setPointerCapture(e.pointerId); } catch (x) { /* rien */ } saut(e); });
      c.addEventListener("pointermove", function (e) { if (glisse) saut(e); });
      c.addEventListener("pointerup", function () { glisse = false; });
      c.addEventListener("pointercancel", function () { glisse = false; });
      dessiner(o);
    });
    if (!liens.length) return;
    new MutationObserver(function () { lireCouleurs(); liens.forEach(function (o) { dessiner(o); }); })
      .observe(H, { attributes: true, attributeFilter: ["data-theme"] });
  }

  /* --- 7. Palette Ctrl+K --- */
  function norm(s) { return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }
  /* Distance d'édition ≤ 1 (insertion, suppression ou substitution) */
  function proche(a, b) {
    var la = a.length, lb = b.length, i = 0, j = 0, d = 0;
    if (Math.abs(la - lb) > 1) return false;
    while (i < la && j < lb) {
      if (a.charCodeAt(i) === b.charCodeAt(j)) { i++; j++; continue; }
      if (++d > 1) return false;
      if (la > lb) i++; else if (lb > la) j++; else { i++; j++; }
    }
    return d + (la - i) + (lb - j) <= 1;
  }
  console.assert(proche("mozrt", "mozart") && proche("bach", "bech") && !proche("bach", "bartok") && norm("Fauré") === "faure", "effets.js : auto-test de la recherche en échec");

  function palette() {
    if (!M.palette) return;
    var IC = { "démo": "🖌", famille: "🗂", "vidéo": "▶", image: "🖼", son: "♪", morceau: "♫", page: "❖", "thème": "◐", police: "Aa", site: "✦" };
    var idx = [], voc = new Map(), pret = false, boite = null, champ = null, liste = null, res = [], sel = 0, avant = null;
    function prep(e) { var n = norm(e.t + " " + (e.s || "") + " " + (e.k || "")); return { e: e, t: norm(e.t), n: n, m: n.split(/[^a-z0-9]+/) }; }
    function indexer(entrees) {
      idx = (entrees || []).map(prep); voc = new Map(); // vocabulaire : mot → entrées qui le contiennent (recherche floue)
      idx.forEach(function (x, i) {
        x.m.forEach(function (m) { if (m.length < 2) return; var l = voc.get(m); if (!l) voc.set(m, l = []); if (l[l.length - 1] !== i) l.push(i); });
      });
      pret = true;
    }
    function construireIndex() {
      var S = W.SITE || {}, e = [], sp = W.SITES_PASCAL;
      (W.RECHERCHE || []).forEach(function (x) {
        if (x && x.t) e.push({ t: x.t, s: x.s || "", k: x.k || "page", l: x.l ? R + x.l : "", i: x.i ? R + x.i : "" });
      });
      (S.themes || []).forEach(function (t) {
        e.push({ t: t[1], s: "Thème — appliquer cette ambiance", k: "thème", act: function () { ecrire("theme", t[0]); if (S.appliquerTheme) S.appliquerTheme(t[0]); } });
      });
      (S.polices || []).forEach(function (p, i) {
        e.push({ t: p[0], s: "Police — appliquer au texte", k: "police", act: function () { ecrire("police", p[0]); if (S.appliquerPolice) S.appliquerPolice(i); } });
      });
      ((sp && sp.sites) || []).forEach(function (s) {
        if (!s || !s.chemin) return;
        e.push({ t: s.titre || s.id, s: "Mes sites — " + (s.date || "") + (s.medias ? " · " + s.medias + " médias" : ""), k: "site",
          l: lienBureau(s.chemin) + "/index.html", i: s.apercu ? lienBureau(s.apercu) : "" });
      });
      indexer(e);
    }
    // shortcut: on garde les 300 premières correspondances avant tri ; suffisant jusqu'à ~30 000 entrées.
    function chercher(q) {
      if (!pret) construireIndex();
      var mots = norm(q).split(/[^a-z0-9]+/).filter(Boolean), trouve = [], i, j, x, ok;
      if (!mots.length) return idx.slice(0, 30).map(function (x) { return x.e; });
      for (i = 0; i < idx.length && trouve.length < 300; i++) {
        x = idx[i]; ok = true;
        for (j = 0; j < mots.length; j++) if (x.n.indexOf(mots[j]) < 0) { ok = false; break; }
        if (ok) trouve.push(x);
      }
      if (trouve.length < 8) {
        // 1 faute tolérée par mot (≥ 3 lettres) : comparée une fois par mot du vocabulaire, pas par entrée
        var deja = new Set(trouve), proches = mots.map(function (w) {
          var s = new Set(); if (w.length < 3) return s;
          voc.forEach(function (l, m) { if (proche(w, m)) for (var a = 0; a < l.length; a++) s.add(l[a]); });
          return s;
        });
        for (i = 0; i < idx.length && trouve.length < 300; i++) { // pas de coupe à 30 : le tri par type doit voir les tiroirs
          x = idx[i]; if (deja.has(x)) continue; ok = true;
          for (j = 0; j < mots.length && ok; j++) ok = x.n.indexOf(mots[j]) >= 0 || proches[j].has(i);
          if (ok) trouve.push(x);
        }
      }
      var q0 = mots[0];
      // à rang égal : démos et familles, puis pages, morceaux et sites, puis ressources, puis réglages
      var TYPE = { "démo": 0, "famille": 0, "vidéo": 2, "page": 1, "morceau": 1, "site": 1, "image": 2, "son": 2, "thème": 3, "police": 3 };
      function rang(x) { var p = x.t.indexOf(q0); return (p === 0 ? 0 : p > 0 ? 1 : 2) * 10 + (TYPE[x.e.k] != null ? TYPE[x.e.k] : 2); }
      trouve.sort(function (a, b) { return rang(a) - rang(b); });
      return trouve.slice(0, 30).map(function (x) { return x.e; });
    }
    function choisir(n, defiler) {
      var lis = liste.querySelectorAll("li[data-n]");
      if (!lis.length) return;
      sel = n;
      for (var i = 0; i < lis.length; i++) lis[i].setAttribute("aria-selected", i === n ? "true" : "false");
      champ.setAttribute("aria-activedescendant", "palette-o" + n);
      if (defiler && lis[n].scrollIntoView) lis[n].scrollIntoView({ block: "nearest" });
    }
    function afficher(r) {
      res = r; sel = 0;
      if (!r.length) {
        liste.innerHTML = '<li class="palette-vide" role="option" aria-disabled="true" aria-selected="false">Aucun résultat</li>';
        champ.removeAttribute("aria-activedescendant"); return;
      }
      liste.innerHTML = r.map(function (e, n) {
        var v = e.i ? '<img src="' + esc(e.i) + '" alt="" loading="lazy" decoding="async">'
          : '<span class="palette-icone" aria-hidden="true">' + esc(IC[e.k] || "✦") + "</span>";
        return '<li id="palette-o' + n + '" role="option" data-n="' + n + '" aria-selected="false">' + v +
          '<span class="palette-txt"><strong>' + esc(e.t) + "</strong><small>" + esc(e.s) + '</small></span><em class="palette-type">' + esc(e.k) + "</em></li>";
      }).join("");
      choisir(0, false);
    }
    function fermer() {
      if (!boite || boite.hidden) return;
      boite.hidden = true;
      if (avant && avant.focus && D.contains(avant)) avant.focus();
    }
    function activer(n) {
      var e = res[n]; if (!e) return;
      fermer();
      if (e.act) { e.act(); return; }
      if (!e.l) return;
      var u; try { u = new URL(e.l, location.href); } catch (x) { return; }
      if (u.pathname === location.pathname) location.href = u.href; else aller(u.href);
    }
    function clavier(e) {
      e.stopPropagation(); // la palette garde ses touches (Échap, flèches…)
      if (e.key === "Escape") { e.preventDefault(); fermer(); }
      else if (e.key === "ArrowDown") { e.preventDefault(); if (res.length) choisir((sel + 1) % res.length, true); }
      else if (e.key === "ArrowUp") { e.preventDefault(); if (res.length) choisir((sel - 1 + res.length) % res.length, true); }
      else if (e.key === "Enter") { e.preventDefault(); activer(sel); }
      else if (e.key === "Tab") { e.preventDefault(); champ.focus(); }
    }
    function construireUI() {
      boite = el("div", "", '<div class="palette-boite">' +
        '<label class="visuellement-cache" for="palette-champ">Rechercher dans le site</label>' +
        '<input id="palette-champ" type="search" autocomplete="off" spellcheck="false" placeholder="Rechercher une démo, une famille, une image, un thème…" role="combobox" aria-expanded="true" aria-controls="palette-liste" aria-autocomplete="list">' +
        '<ul id="palette-liste" role="listbox" aria-label="Résultats de la recherche"></ul>' +
        '<p class="palette-aide"><kbd>↑</kbd> <kbd>↓</kbd> choisir · <kbd>Entrée</kbd> ouvrir · <kbd>Échap</kbd> fermer</p></div>');
      boite.id = "palette"; boite.hidden = true;
      boite.setAttribute("role", "dialog"); boite.setAttribute("aria-modal", "true"); boite.setAttribute("aria-label", "Recherche rapide");
      D.body.appendChild(boite);
      champ = boite.querySelector("#palette-champ"); liste = boite.querySelector("#palette-liste");
      champ.addEventListener("input", function () { afficher(chercher(champ.value)); });
      boite.addEventListener("keydown", clavier);
      boite.addEventListener("click", function (e) {
        var li = e.target.closest && e.target.closest("li[data-n]");
        if (li) activer(+li.getAttribute("data-n")); else if (e.target === boite) fermer();
      });
      boite.addEventListener("mousemove", function (e) {
        var li = e.target.closest && e.target.closest("li[data-n]");
        if (li && +li.getAttribute("data-n") !== sel) choisir(+li.getAttribute("data-n"), false);
      });
    }
    function ouvrir() {
      if (!boite) construireUI();
      if (!boite.hidden) return;
      avant = D.activeElement; boite.hidden = false; champ.value = "";
      if (!W.RECHERCHE && !ouvrir.charge) { // index chargé seulement à la première ouverture
        ouvrir.charge = true;
        var sc = D.createElement("script"); sc.src = R + "_site/recherche.js";
        sc.onload = function () { pret = false; if (!boite.hidden) afficher(chercher(champ.value)); };
        D.head.appendChild(sc);
      }
      afficher(chercher("")); champ.focus();
      if (W.CARNET) W.CARNET.accorder("chercheur");
    }
    D.addEventListener("keydown", function (e) {
      if (e.defaultPrevented) return;
      var k = (e.key || "").toLowerCase();
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && k === "k") { e.preventDefault(); ouvrir(); }
      else if (k === "/" && !e.ctrlKey && !e.metaKey && !e.altKey && !saisie(e.target)) { e.preventDefault(); ouvrir(); }
    });
    indexer([{ t: "Accordéon simple", s: "", k: "plugin" }, { t: "Diaporama", s: "", k: "plugin" }]);
    console.assert(chercher("acordeon").length === 1 && chercher("diaporma simple").length === 0 && chercher("diapo").length === 1, "effets.js : auto-test de la recherche floue en échec");
    idx = []; voc = new Map(); pret = false; // l'index réel est construit à la 1re recherche
    W.PALETTE = { ouvrir: ouvrir, fermer: fermer, chercher: chercher, indexer: indexer };
  }

  /* --- 8. Carrousel cylindrique 3D --- */
  function carrousel() {
    if (!M.carrousel || REDUIT) return;
    var main = D.querySelector('main#contenu[data-disposition="carrousel"]'), gal = main && main.querySelector(".galerie");
    if (!gal) return;
    var cibles = $$("[data-lb]", main).slice(0, 24), n = cibles.length;
    if (n < 3) return;
    var pas = 360 / n, rayon = Math.round(80 / Math.tan(Math.PI / n)) + 40;
    var scene = el("div", "carrousel-scene"), anneau = el("div", "carrousel-anneau");
    scene.setAttribute("aria-hidden", "true"); scene.appendChild(anneau);
    var items = cibles.map(function (b, i) {
      var img = b.querySelector("img");
      var f = el("div", "carrousel-item", '<img src="' + esc(img ? img.getAttribute("src") : b.getAttribute("data-lb")) +
        '" alt="" draggable="false" loading="lazy" decoding="async"><span>' + esc(b.getAttribute("data-nom") || "") + "</span>");
      f.style.transform = "rotateY(" + (i * pas).toFixed(3) + "deg) translateZ(" + rayon + "px)";
      anneau.appendChild(f);
      return f;
    });
    gal.parentNode.insertBefore(scene, gal);
    var angle = 0, vitesse = 0, tient = false, x0 = 0, a0 = 0, dx0 = 0, t0 = 0, bouge = false, face = -1, cibleBas = null;
    function rendre() {
      anneau.style.transform = "translateZ(" + (-rayon) + "px) rotateY(" + angle.toFixed(2) + "deg)";
      var f = ((Math.round(-angle / pas) % n) + n) % n;
      if (f !== face) { if (items[face]) items[face].classList.remove("face"); items[f].classList.add("face"); face = f; }
    }
    function inertie() {
      if (tient) return false;
      if (Math.abs(vitesse) > 0.05) { angle += vitesse; vitesse *= 0.94; rendre(); return true; }
      var cible = Math.round(angle / pas) * pas, d = cible - angle; // aimantation vers l'élément de face
      if (Math.abs(d) > 0.05) { angle += d * 0.15; rendre(); return true; }
      angle = cible; rendre(); return false;
    }
    scene.addEventListener("pointerdown", function (e) {
      if (e.button !== 0) return;
      tient = true; bouge = false; x0 = dx0 = e.clientX; a0 = angle; t0 = performance.now(); vitesse = 0;
      cibleBas = e.target.closest && e.target.closest(".carrousel-item");
      try { scene.setPointerCapture(e.pointerId); } catch (x) { /* rien */ }
      scene.classList.add("saisi");
    });
    scene.addEventListener("pointermove", function (e) {
      if (!tient) return;
      if (Math.abs(e.clientX - x0) > 5) bouge = true;
      angle = a0 + (e.clientX - x0) * 0.25;
      var t = performance.now();
      vitesse = (e.clientX - dx0) * 0.25 * 16 / Math.max(1, t - t0); dx0 = e.clientX; t0 = t;
      rendre();
    });
    scene.addEventListener("pointerup", function () {
      if (!tient) return;
      tient = false; scene.classList.remove("saisi");
      if (!bouge && cibleBas) { var k = items.indexOf(cibleBas); if (k >= 0) cibles[k].click(); }
      anim(inertie);
    });
    scene.addEventListener("pointercancel", function () { tient = false; scene.classList.remove("saisi"); anim(inertie); });
    scene.addEventListener("wheel", function (e) {
      var d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      vitesse = Math.max(-12, Math.min(12, vitesse - d * 0.02));
      e.preventDefault(); anim(inertie);
    }, { passive: false });
    rendre();
    W.CARROUSEL = { angle: function () { return angle; }, tourner: function (deg) { angle += +deg || 0; rendre(); } };
  }

  /* --- 9. Loupe d'inspection --- */
  function loupe() {
    if (!M.loupe) return;
    var lb = null, btn = null, lentille = null, actif = false, niveau = 3, srcCourant = "", charge = "", courant = null, T = 180;
    function boutonVisible() { return btn && !btn.hidden; }
    function preparer() {
      lb = D.getElementById("lightbox");
      if (!lb) return;
      if (!btn || !lb.contains(btn)) {
        btn = el("button", "lb-loupe", "🔍 Loupe"); btn.type = "button";
        btn.setAttribute("aria-pressed", "false"); btn.setAttribute("aria-keyshortcuts", "L");
        btn.addEventListener("click", function (e) { e.stopPropagation(); basculer(); });
        lentille = el("div", "lb-lentille"); lentille.setAttribute("aria-hidden", "true");
        lb.appendChild(btn); lb.appendChild(lentille);
        lb.addEventListener("pointermove", suivre);
        lb.addEventListener("wheel", molette, { passive: false });
      }
      var s = courant && courant.getAttribute("data-loupe");
      btn.hidden = !s; srcCourant = s || "";
      if (!s) desactiver(); else if (actif) charger();
    }
    function charger() { if (charge !== srcCourant) { charge = srcCourant; lentille.style.backgroundImage = cssUrl(charge); } }
    function activer() { if (!srcCourant) return; actif = true; charger(); btn.setAttribute("aria-pressed", "true"); lb.classList.add("loupe-active"); }
    function desactiver() {
      actif = false;
      if (btn) btn.setAttribute("aria-pressed", "false");
      if (lentille) lentille.classList.remove("visible");
      if (lb) lb.classList.remove("loupe-active");
    }
    function basculer() { if (actif) desactiver(); else activer(); }
    function suivre(e) {
      if (!actif) return;
      var img = lb.querySelector(".lb-media img");
      if (!img) { lentille.classList.remove("visible"); return; }
      var r = img.getBoundingClientRect(), x = e.clientX, y = e.clientY;
      if (x < r.left || x > r.right || y < r.top || y > r.bottom) { lentille.classList.remove("visible"); return; }
      lentille.style.transform = "translate3d(" + (x - T / 2) + "px," + (y - T / 2) + "px,0)";
      lentille.style.backgroundSize = (r.width * niveau) + "px " + (r.height * niveau) + "px";
      lentille.style.backgroundPosition = (T / 2 - (x - r.left) * niveau) + "px " + (T / 2 - (y - r.top) * niveau) + "px";
      lentille.classList.add("visible");
    }
    function molette(e) {
      if (!actif || !lentille.classList.contains("visible")) return;
      e.preventDefault();
      niveau = Math.max(2, Math.min(6, niveau + (e.deltaY < 0 ? 0.5 : -0.5)));
      suivre(e);
    }
    D.addEventListener("visionneuse", function (e) {
      var d = e.detail || {};
      if (d.etat === "fermee") { desactiver(); return; }
      courant = d.el || null; preparer();
    });
    D.addEventListener("keydown", function (e) {
      if ((e.key === "l" || e.key === "L") && !e.ctrlKey && !e.metaKey && !e.altKey && !saisie(e.target)) {
        var l = D.getElementById("lightbox");
        if (l && !l.hidden && boutonVisible()) { e.preventDefault(); basculer(); }
      }
    });
    W.LOUPE = { active: function () { return actif; }, niveau: function () { return niveau; }, src: function () { return charge; } };
  }

  /* --- 10. Mode Exposition --- */
  function exposition() {
    if (!M.exposition) return;
    var DUREE = 6000, TRANS = ["fondu", "glisse", "iris"];
    var ov = null, scene, legende, barre, compteur, bPause, items = [], i = 0, ecoule = 0, dernier = 0;
    var pause = false, ouverte = false, origine = null, nTrans = 0, pleinEcran = false;
    function construire() {
      ov = el("div", "", '<div class="expo-scene"></div><p class="expo-compteur"></p><div class="expo-legende-zone" aria-live="polite"></div>' +
        '<div class="expo-commandes"><button type="button" class="expo-prec" aria-label="Image précédente">←</button>' +
        '<button type="button" class="expo-pause">⏸ Pause</button>' +
        '<button type="button" class="expo-suiv" aria-label="Image suivante">→</button>' +
        '<button type="button" class="expo-musique">♫ Ouvrir le lecteur musique</button>' +
        '<button type="button" class="expo-fermer">× Quitter</button></div><div class="expo-barre" aria-hidden="true"><i></i></div>');
      ov.id = "exposition"; ov.hidden = true;
      ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", "Exposition : diaporama plein écran");
      D.body.appendChild(ov);
      scene = ov.querySelector(".expo-scene"); legende = ov.querySelector(".expo-legende-zone");
      barre = ov.querySelector(".expo-barre i"); compteur = ov.querySelector(".expo-compteur"); bPause = ov.querySelector(".expo-pause");
      ov.addEventListener("click", function (e) {
        var b = e.target.closest && e.target.closest("button");
        if (!b) return;
        if (b.classList.contains("expo-prec")) montrer(i - 1);
        else if (b.classList.contains("expo-suiv")) montrer(i + 1);
        else if (b === bPause) basculer();
        else if (b.classList.contains("expo-fermer")) fermer();
        else if (b.classList.contains("expo-musique")) { var m = D.getElementById("btn-musique"); if (m) m.click(); }
      });
    }
    function majPause() {
      ov.classList.toggle("en-pause", pause);
      bPause.textContent = pause ? "▶ Reprendre" : "⏸ Pause";
    }
    function basculer() { pause = !pause; majPause(); }
    function montrer(k) {
      var n = items.length; i = ((k % n) + n) % n; ecoule = 0;
      var it = items[i], ancien = scene.lastElementChild;
      var d = el("div", "expo-diapo t-" + TRANS[nTrans++ % TRANS.length]), img = new Image();
      img.alt = it.nom; img.decoding = "async"; img.src = it.src;
      img.style.setProperty("--ks", (1.08 + Math.random() * 0.1).toFixed(3));
      img.style.setProperty("--kx", ((Math.random() - 0.5) * 6).toFixed(1) + "%");
      img.style.setProperty("--ky", ((Math.random() - 0.5) * 6).toFixed(1) + "%");
      d.appendChild(img); scene.appendChild(d);
      if (ancien) { ancien.classList.add("sortie"); setTimeout(function () { if (ancien.parentNode) ancien.parentNode.removeChild(ancien); }, 950); }
      while (scene.children.length > 2) scene.removeChild(scene.firstElementChild);
      legende.innerHTML = '<div class="expo-legende"><strong>' + esc(it.nom) + "</strong>" + (it.info ? "<span>" + esc(it.info) + "</span>" : "") + "</div>";
      compteur.textContent = (i + 1) + " / " + n;
      if (n > 1) { var pre = new Image(); pre.src = items[(i + 1) % n].src; }
    }
    function boucle(t) {
      if (!ouverte) return false;
      var dt = dernier ? Math.min(100, t - dernier) : 0; dernier = t;
      if (!pause) { ecoule += dt; if (ecoule >= DUREE) montrer(i + 1); }
      barre.style.transform = "scaleX(" + Math.min(1, ecoule / DUREE).toFixed(4) + ")";
      return true;
    }
    function ouvrir(b) {
      items = $$('[data-lb][data-type="image"]').map(function (x) {
        return { src: x.getAttribute("data-lb"), nom: x.getAttribute("data-nom") || "", info: x.getAttribute("data-info") || "" };
      });
      if (!items.length) return;
      if (!ov) construire();
      origine = b; ouverte = true; pause = false; dernier = 0; pleinEcran = false; majPause();
      ov.querySelector(".expo-musique").hidden = !D.getElementById("btn-musique");
      scene.innerHTML = ""; ov.hidden = false;
      try {
        var p = ov.requestFullscreen && ov.requestFullscreen();
        if (p && p.then) p.then(function () { pleinEcran = true; }, function () { /* refusé : l'overlay suffit */ });
      } catch (x) { /* rien */ }
      montrer(0);
      ov.querySelector(".expo-fermer").focus();
      anim(boucle);
      if (W.CARNET) W.CARNET.accorder("vernissage");
    }
    function fermer() {
      if (!ouverte) return;
      ouverte = false; ov.hidden = true; scene.innerHTML = ""; legende.innerHTML = "";
      try { if (D.fullscreenElement && D.exitFullscreen) { var p = D.exitFullscreen(); if (p && p.catch) p.catch(function () {}); } } catch (x) { /* rien */ }
      if (origine && origine.focus) { origine.focus(); setTimeout(function () { if (!ouverte) origine.focus(); }, 80); } // la sortie du plein écran peut voler le focus
    }
    D.addEventListener("fullscreenchange", function () { if (!D.fullscreenElement && pleinEcran && ouverte) { pleinEcran = false; fermer(); } });
    D.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("#btn-exposition");
      if (b) { e.preventDefault(); ouvrir(b); }
    });
    D.addEventListener("keydown", function (e) {
      if (!ouverte) return;
      var k = e.key;
      if (k === "Escape") fermer();
      else if (k === " " || k === "Spacebar") basculer();
      else if (k === "ArrowRight") montrer(i + 1);
      else if (k === "ArrowLeft") montrer(i - 1);
      else if (k === "Tab") {
        var bs = $$("button", ov).filter(function (b) { return !b.hidden; }), a = bs.indexOf(D.activeElement);
        bs[((e.shiftKey ? a - 1 : a + 1) + bs.length) % bs.length].focus();
      } else return;
      e.preventDefault(); e.stopPropagation();
    }, true);
    W.EXPOSITION = { ouverte: function () { return ouverte; }, index: function () { return i; }, suivante: function () { if (ouverte) montrer(i + 1); } };
  }

  /* --- 11. Révélations au défilement --- */
  var SEL_REV = ".bloc, .titre-section, .case, .media, .carte-pellicule, .entete";
  function revelations() {
    if (!M.revelations || REDUIT) return;
    var barre = el("div"); barre.id = "progression-lecture"; barre.setAttribute("aria-hidden", "true");
    D.body.appendChild(barre);
    if (W.CSS && CSS.supports && CSS.supports("animation-timeline: view()")) {
      H.classList.add("revelations"); barre.classList.add("css");
      return;
    }
    function maj() {
      var h = D.documentElement.scrollHeight - innerHeight;
      barre.style.transform = "scaleX(" + (h > 0 ? Math.min(1, scrollY / h) : 0).toFixed(4) + ")";
      return false;
    }
    W.addEventListener("scroll", function () { anim(maj); }, { passive: true });
    maj();
    if (!("IntersectionObserver" in W)) return; // sans observateur, on ne cache jamais rien
    H.classList.add("revelations-io");
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add("revele"); io.unobserve(x.target); } });
    }, { rootMargin: "0px 0px -4% 0px" });
    $$(SEL_REV).forEach(function (n) { io.observe(n); });
  }

  /* --- 13. Constellation d'accueil --- */
  function constellation() {
    if (!M.constellation || PAGE !== "accueil") return;
    var sec = D.querySelector("section.dossiers"), cases = sec ? $$(".case", sec) : [];
    if (cases.length < 4 || cases.length > 40) return;
    var box = el("div", "constellation", '<svg class="constellation-liens"></svg><p class="constellation-aide">Attrapez un astre et lancez-le · cliquez pour ouvrir</p>');
    box.setAttribute("aria-hidden", "true");
    sec.parentNode.insertBefore(box, sec);
    var svg = box.firstChild, NS = "http://www.w3.org/2000/svg";
    var Wd = box.clientWidth || 900, Ht = box.clientHeight || 600, ech = Math.max(0.5, Math.min(1, Wd / 1100));
    var nbs = cases.map(function (c) { return Math.max(1, +c.getAttribute("data-nb") || 1); });
    var rmin = Math.sqrt(Math.min.apply(null, nbs)), rmax = Math.sqrt(Math.max.apply(null, nbs));
    var astres = cases.map(function (c, k) {
      var dmin = cases.length > 24 ? 40 : 46, dplus = cases.length > 24 ? 58 : 84; // nombreux astres : plus petits
      var d = (rmax > rmin ? dmin + dplus * (Math.sqrt(nbs[k]) - rmin) / (rmax - rmin) : 70) * ech;
      var nom = ((c.querySelector(".legende strong") || c).textContent || "").trim();
      var a = el("div", "astre", "<i></i><b>" + esc(nom) + "</b>");
      a.style.width = a.style.height = Math.round(d) + "px";
      var im = c.getAttribute("data-image");
      if (im) a.firstChild.style.backgroundImage = cssUrl(R + im);
      box.appendChild(a);
      var ang = k * 2.39996, rr = Math.sqrt((k + 0.5) / cases.length); // spirale dorée
      return { el: a, href: c.href, r: d / 2, x: Wd / 2 + Math.cos(ang) * rr * (Wd / 2 - 60), y: Ht / 2 + Math.sin(ang) * rr * (Ht / 2 - 50), vx: 0, vy: 0, ph: Math.random() * 6.28 };
    });
    var aretes = [], vu = {};
    astres.forEach(function (a, k) {
      astres.map(function (b, j) { return { j: j, d: (a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y) }; })
        .filter(function (o) { return o.j !== k; }).sort(function (p, q) { return p.d - q.d; }).slice(0, 2)
        .forEach(function (o) {
          var cle = Math.min(k, o.j) + "-" + Math.max(k, o.j);
          if (vu[cle]) return;
          vu[cle] = 1;
          var l = D.createElementNS(NS, "line"); svg.appendChild(l);
          aretes.push([a, astres[o.j], l]);
        });
    });
    var tenu = null, visible = true, bouge = false, ox = 0, oy = 0, px = 0, py = 0, tp = 0, vxp = 0, vyp = 0, depart = [0, 0];
    function bornes(a) {
      var m = a.r + 2, bas = Ht - a.r - 26;
      if (a.x < m) { a.x = m; a.vx = Math.abs(a.vx) * 0.8; } else if (a.x > Wd - m) { a.x = Wd - m; a.vx = -Math.abs(a.vx) * 0.8; }
      if (a.y < m) { a.y = m; a.vy = Math.abs(a.vy) * 0.8; } else if (a.y > bas) { a.y = bas; a.vy = -Math.abs(a.vy) * 0.8; }
    }
    function separer() {
      for (var p = 0; p < astres.length; p++) for (var q = p + 1; q < astres.length; q++) {
        var A = astres[p], C = astres[q], dx = C.x - A.x, dy = C.y - A.y, dist = Math.sqrt(dx * dx + dy * dy) || 1, min = A.r + C.r + 8;
        if (dist >= min) continue;
        var pousse = (min - dist) / 2, nx = dx / dist, ny = dy / dist;
        if (A !== tenu) { A.x -= nx * pousse; A.y -= ny * pousse; A.vx -= nx * 0.3; A.vy -= ny * 0.3; }
        if (C !== tenu) { C.x += nx * pousse; C.y += ny * pousse; C.vx += nx * 0.3; C.vy += ny * 0.3; }
      }
      astres.forEach(function (a) { if (a !== tenu) bornes(a); });
    }
    function rendre() {
      astres.forEach(function (a) { a.el.style.transform = "translate3d(" + (a.x - a.r).toFixed(1) + "px," + (a.y - a.r).toFixed(1) + "px,0)"; });
      aretes.forEach(function (e) {
        e[2].setAttribute("x1", e[0].x.toFixed(1)); e[2].setAttribute("y1", e[0].y.toFixed(1));
        e[2].setAttribute("x2", e[1].x.toFixed(1)); e[2].setAttribute("y2", e[1].y.toFixed(1));
      });
    }
    function physique(t) {
      if (REDUIT) { rendre(); return false; }
      var rapide = false;
      astres.forEach(function (a) {
        if (a === tenu) return;
        if (!reduits()) { a.vx += Math.cos(t * 0.0006 + a.ph) * 0.012; a.vy += Math.sin(t * 0.0005 + a.ph * 1.3) * 0.012; }
        a.vx *= 0.97; a.vy *= 0.97; a.x += a.vx; a.y += a.vy;
        if (Math.abs(a.vx) + Math.abs(a.vy) > 1.5) rapide = true;
      });
      separer(); rendre();
      return visible || rapide || !!tenu; // arrêt quand hors écran et (presque) immobile
    }
    for (var it = 0; it < 120; it++) { separer(); astres.forEach(function (a) { a.vx = a.vy = 0; }); }
    rendre();
    box.addEventListener("pointerdown", function (e) {
      var ae = e.target.closest && e.target.closest(".astre");
      if (!ae || e.button !== 0) return;
      tenu = astres.filter(function (a) { return a.el === ae; })[0];
      if (!tenu) return;
      var r = box.getBoundingClientRect();
      bouge = false; depart = [e.clientX, e.clientY]; ox = e.clientX - r.left - tenu.x; oy = e.clientY - r.top - tenu.y;
      px = e.clientX; py = e.clientY; tp = performance.now(); vxp = vyp = 0;
      try { box.setPointerCapture(e.pointerId); } catch (x) { /* rien */ }
      ae.classList.add("tenu"); e.preventDefault();
      anim(physique);
    });
    box.addEventListener("pointermove", function (e) {
      if (!tenu) return;
      if (Math.abs(e.clientX - depart[0]) + Math.abs(e.clientY - depart[1]) > 6) bouge = true;
      if (REDUIT) return; // astres statiques
      var r = box.getBoundingClientRect(), t = performance.now(), dt = Math.max(1, t - tp);
      tenu.x = e.clientX - r.left - ox; tenu.y = e.clientY - r.top - oy; bornes(tenu);
      vxp = (e.clientX - px) / dt * 16; vyp = (e.clientY - py) / dt * 16; px = e.clientX; py = e.clientY; tp = t;
    });
    box.addEventListener("pointerup", function () {
      if (!tenu) return;
      var a = tenu; tenu = null; a.el.classList.remove("tenu");
      if (!bouge) { aller(a.href); return; }
      a.vx = Math.max(-40, Math.min(40, vxp)); a.vy = Math.max(-40, Math.min(40, vyp));
      anim(physique);
    });
    box.addEventListener("pointercancel", function () { if (tenu) { tenu.el.classList.remove("tenu"); tenu = null; } });
    if ("IntersectionObserver" in W) {
      new IntersectionObserver(function (es) { visible = es[0].isIntersecting; if (visible && !REDUIT) anim(physique); }).observe(box);
    }
    W.addEventListener("resize", function () {
      Wd = box.clientWidth || Wd;
      if (REDUIT) { separer(); rendre(); } else anim(physique);
    });
    if (!REDUIT) anim(physique);
    W.CONSTELLATION = { astres: astres.length };
  }

  /* --- 14. Carnet d'explorateur --- */
  function carnet() {
    if (!M.carnet) return;
    var BADGES = [
      ["premier", "Premier pas", "Première visite du site", "✦"],
      ["lanceur", "Apprenti calligraphe", "Une démo lancée", "🖌"],
      ["voyageur", "Grand voyageur", "Tous les dossiers visités", "🧭"],
      ["assidu", "Curieux insatiable", "100 ressources vues", "📜"],
      ["cameleon", "Caméléon", "5 thèmes essayés", "◐"],
      ["vernissage", "Vernissage", "Une Exposition lancée", "🖼"],
      ["nuit", "Oiseau de nuit", "Une visite entre 22 h et 5 h", "🌙"],
      ["chercheur", "Chercheur", "La recherche Ctrl+K utilisée", "🔍"]
    ];
    function charger() {
      var c = null;
      try { c = JSON.parse(lire("carnet") || "null"); } catch (e) { c = null; }
      c = c && typeof c === "object" ? c : {};
      c.b = c.b || {}; c.pages = c.pages || {}; c.vus = c.vus || {}; c.themes = c.themes || {}; c.compos = c.compos || [];
      return c;
    }
    function modifier(f) { var c = charger(); f(c); ecrire("carnet", JSON.stringify(c)); return c; }
    function compte(c) { c = c || charger(); return BADGES.filter(function (b) { return c.b[b[0]]; }).length; }
    var toast = el("div", "carnet-toast"); toast.setAttribute("role", "status"); D.body.appendChild(toast);
    var file = [], occupe = false;
    function suivant() {
      var t = file.shift();
      if (!t) { occupe = false; return; }
      occupe = true; toast.innerHTML = t; toast.classList.add("visible");
      setTimeout(function () { toast.classList.remove("visible"); setTimeout(suivant, 400); }, 4000);
    }
    function majBouton() {
      var tb = D.querySelector("header.toolbar");
      if (!tb) return;
      var b = D.getElementById("btn-carnet");
      if (!b) {
        b = el("button"); b.id = "btn-carnet"; b.type = "button"; b.setAttribute("aria-haspopup", "dialog");
        var pt = D.getElementById("panneau-themes");
        if (pt && pt.parentNode === tb) tb.insertBefore(b, pt); else tb.appendChild(b);
      }
      var n = compte(), N = BADGES.length;
      b.innerHTML = '<svg viewBox="0 0 36 36" aria-hidden="true"><circle class="fond-anneau" cx="18" cy="18" r="15"></circle>' +
        '<circle class="prog-anneau" cx="18" cy="18" r="15" pathLength="100" stroke-dasharray="' + (n / N * 100).toFixed(1) + ' 100"></circle></svg>✪ Carnet';
      b.setAttribute("aria-label", "Carnet d’explorateur : " + n + " badge" + (n > 1 ? "s" : "") + " sur " + N);
    }
    function accorder(id) {
      var def = BADGES.filter(function (b) { return b[0] === id; })[0], neuf = false;
      if (!def) return false;
      modifier(function (c) { if (!c.b[id]) { c.b[id] = new Date().toISOString().slice(0, 10); neuf = true; } });
      if (neuf) {
        file.push("<strong>✪ Badge obtenu : " + esc(def[1]) + "</strong> — " + esc(def[2]));
        if (!occupe) suivant();
        majBouton();
      }
      return neuf;
    }
    var pan = null;
    function progression(id, c) {
      if (id === "voyageur") return "Dossiers visités : " + c.compos.filter(function (p) { return c.pages[p]; }).length + " / " + (c.compos.length || 10);
      if (id === "assidu") return "Ressources vues : " + Object.keys(c.vus).length + " / 100";
      if (id === "cameleon") return "Thèmes essayés : " + Object.keys(c.themes).length + " / 5";
      return "À découvrir";
    }
    function fermerPanneau() {
      if (!pan || pan.hidden) return;
      pan.hidden = true;
      var b = D.getElementById("btn-carnet"); if (b) b.focus();
    }
    function ouvrirPanneau() {
      if (!pan) {
        pan = el("div"); pan.id = "panneau-carnet"; pan.hidden = true;
        pan.setAttribute("role", "dialog"); pan.setAttribute("aria-modal", "true"); pan.setAttribute("aria-labelledby", "carnet-titre");
        D.body.appendChild(pan);
        pan.addEventListener("click", function (e) { if (e.target === pan || (e.target.closest && e.target.closest(".carnet-fermer"))) fermerPanneau(); });
        pan.addEventListener("keydown", function (e) {
          if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); fermerPanneau(); }
          else if (e.key === "Tab") { e.preventDefault(); pan.querySelector(".carnet-fermer").focus(); }
        });
      }
      var c = charger(), n = compte(c);
      pan.innerHTML = '<div class="carnet-boite"><h2 id="carnet-titre">Carnet d’explorateur</h2><p class="carnet-resume">' + n + " badge" + (n > 1 ? "s" : "") +
        " sur " + BADGES.length + '</p><ul class="carnet-badges">' + BADGES.map(function (b) {
          var d = c.b[b[0]];
          return '<li class="' + (d ? "obtenu" : "verrouille") + '"><span class="icone" aria-hidden="true">' + b[3] + "</span><strong>" + esc(b[1]) +
            "</strong><span>" + esc(b[2]) + "</span><em>" + (d ? "Obtenu le " + d.split("-").reverse().join("/") : esc(progression(b[0], c))) + "</em></li>";
        }).join("") + '</ul><button type="button" class="carnet-fermer">Fermer</button></div>';
      pan.hidden = false; pan.querySelector(".carnet-fermer").focus();
    }
    D.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("#btn-carnet");
      if (b) { e.preventDefault(); ouvrirPanneau(); }
    });
    majBouton();
    W.addEventListener("load", majBouton);
    setTimeout(majBouton, 900);
    // Suivi des badges
    function cle(u) {
      try { u = new URL(u, location.href).pathname; } catch (e) { /* tel quel */ }
      try { u = decodeURIComponent(u); } catch (e) { /* tel quel */ }
      return String(u).replace(/-\d+\.html$/, ".html").toLowerCase();
    }
    function voyageur() {
      var c = charger(), ok = c.compos.length ? c.compos.every(function (p) { return c.pages[p]; }) : Object.keys(c.pages).length >= 10;
      if (ok) accorder("voyageur");
    }
    function vus(ids) { var c = modifier(function (c) { ids.forEach(function (id) { c.vus[id] = 1; }); }); if (Object.keys(c.vus).length >= 100) accorder("assidu"); }
    function theme() {
      var t = H.getAttribute("data-theme"); if (!t) return;
      var c = modifier(function (c) { c.themes[t] = 1; });
      if (Object.keys(c.themes).length >= 5) accorder("cameleon");
    }
    accorder("premier");
    var h = new Date().getHours();
    if (h >= 22 || h < 5) accorder("nuit");
    if (PAGE === "accueil") {
      var cs = $$("section.dossiers .case").map(function (a) { return cle(a.href); });
      if (cs.length) modifier(function (c) { c.compos = cs; });
    }
    if (/\/pages\//i.test(cle(location.href))) modifier(function (c) { c.pages[cle(location.href)] = 1; });
    voyageur();
    theme();
    new MutationObserver(theme).observe(H, { attributes: true, attributeFilter: ["data-theme"] });
    D.addEventListener("play", function () { accorder("lanceur"); }, true);
    D.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("a.btn-lancer")) accorder("lanceur"); });
    if ("IntersectionObserver" in W) {
      var io = new IntersectionObserver(function (es) {
        var ids = [];
        es.forEach(function (x) { if (x.isIntersecting) { ids.push(x.target.id); io.unobserve(x.target); } });
        if (ids.length) vus(ids);
      }, { threshold: 0.5 });
      $$(".media[id]").forEach(function (m) { io.observe(m); });
    }
    D.addEventListener("visionneuse", function (e) {
      var m = e.detail && e.detail.el && e.detail.el.closest && e.detail.el.closest(".media[id]");
      if (m) vus([m.id]);
    });
    W.CARNET = {
      badges: function () { var c = charger(); return BADGES.map(function (b) { return { id: b[0], nom: b[1], obtenu: !!c.b[b[0]], date: c.b[b[0]] || null }; }); },
      accorder: accorder
    };
  }

  /* --- 15. Mini-carte de page --- */
  function minicarte() {
    if (!M.minicarte) return;
    var box = null, vue = null, ech = 1, tient = false, attente = 0;
    function majVue() { if (vue) { vue.style.transform = "translateY(" + (scrollY * ech).toFixed(1) + "px)"; vue.style.height = Math.max(4, innerHeight * ech).toFixed(1) + "px"; } return false; }
    function defiler(e) { var r = box.getBoundingClientRect(); W.scrollTo(0, (e.clientY - r.top) / ech - innerHeight / 2); }
    function construire() {
      var winH = innerHeight, ok = innerWidth >= 1200 && D.documentElement.scrollHeight > 3 * winH;
      if (!ok) {
        if (box) { box.parentNode.removeChild(box); box = vue = null; }
        H.classList.remove("avec-minicarte"); return;
      }
      if (!box) {
        box = el("div", "minicarte"); box.setAttribute("aria-hidden", "true"); D.body.appendChild(box);
        box.addEventListener("pointerdown", function (e) { tient = true; try { box.setPointerCapture(e.pointerId); } catch (x) { /* rien */ } defiler(e); e.preventDefault(); });
        box.addEventListener("pointermove", function (e) { if (tient) defiler(e); });
        box.addEventListener("pointerup", function () { tient = false; });
        box.addEventListener("pointercancel", function () { tient = false; });
      }
      H.classList.add("avec-minicarte");
      var docH = D.documentElement.scrollHeight, hb = Math.round(winH * 0.7), sx = 70 / D.documentElement.clientWidth, sy = scrollY, h = "";
      ech = hb / docH; box.style.height = hb + "px";
      function rect(n, carte) {
        var r = n.getBoundingClientRect();
        if (!r.height) return;
        h += "<i" + (carte ? ' class="c"' : "") + ' style="left:' + (r.left * sx).toFixed(1) + "px;top:" + ((r.top + sy) * ech).toFixed(1) +
          "px;width:" + Math.max(1, r.width * sx).toFixed(1) + "px;height:" + Math.max(1, r.height * ech).toFixed(1) + 'px"></i>';
      }
      $$("main > section, main .galerie, main .dossiers, main .pellicule, main .bloc, .pied-pellicule").forEach(function (n) { rect(n, false); });
      $$(".media, .case, .zip-tiroir").slice(0, 600).forEach(function (n) { rect(n, true); });
      box.innerHTML = h + '<b class="minicarte-vue"></b>';
      vue = box.lastChild; majVue();
    }
    W.addEventListener("scroll", function () { if (box) anim(majVue); }, { passive: true });
    W.addEventListener("resize", function () { clearTimeout(attente); attente = setTimeout(construire, 250); });
    W.addEventListener("load", construire);
    setTimeout(construire, 1500);
    construire();
    W.MINICARTE = { active: function () { return !!box; } };
  }

  /* --- 16. Garde-fou de fluidité --- */
  var GF_ACTIF = !W.MODULES || !!M.gardefou;
  function gardeFou() {
    if (!GF_ACTIF) return;
    var nav = W.navigator || {}, reduit = false, fps = 0, images = [], debut = 0, prec = 0, pret = false;
    function reduire() { if (!reduit) { reduit = true; H.classList.add("effets-reduits"); } }
    if ((nav.hardwareConcurrency && nav.hardwareConcurrency <= 4) || (nav.deviceMemory && nav.deviceMemory <= 4)) reduire();
    function mesure(t) {
      if (D.hidden) { images = []; debut = 0; return false; }
      if (!pret) return true; // le chargement de la page ne compte pas
      if (!debut || t - prec > 500) { debut = t; images = []; } // reprise après une pause : nouvelle fenêtre
      prec = t; images.push(t);
      while (images.length > 1 && t - images[0] > 2000) images.shift();
      if (t - debut >= 2000 && images.length > 1) {
        fps = Math.round((images.length - 1) / ((t - images[0]) / 1000));
        if (fps < 40) reduire();
      }
      return true;
    }
    function armer() { setTimeout(function () { pret = true; debut = 0; }, 1000); }
    if (D.readyState === "complete") armer(); else W.addEventListener("load", armer);
    D.addEventListener("visibilitychange", function () { if (!D.hidden) anim(mesure); });
    anim(mesure);
    W.GARDE_FOU = {
      fps: function () { return fps; },
      reduit: function () { return reduit; },
      simuler: function (f) { fps = +f || 0; if (fps < 40) reduire(); return reduit; }
    };
  }
  function horsEcran() {
    if (!GF_ACTIF || !("IntersectionObserver" in W)) return;
    var io = new IntersectionObserver(function (es) { es.forEach(function (x) { x.target.classList.toggle("hors-ecran", !x.isIntersecting); }); });
    function observer() { $$(".pied-pellicule, .constellation, .carrousel-scene").forEach(function (n) { io.observe(n); }); }
    observer();
    W.addEventListener("load", observer);
  }

  /* ---------- Démarrage : un module en erreur n'empêche pas les autres ---------- */
  function init() {
    [gardeFou, rideau, holo, onde, palette, carrousel, loupe, exposition, revelations, constellation, carnet, minicarte, horsEcran].forEach(function (f) {
      try { f(); } catch (e) { console.error("effets.js : module « " + (f.name || "?") + " » en erreur", e); }
    });
  }
  if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", init); else init();
})();
