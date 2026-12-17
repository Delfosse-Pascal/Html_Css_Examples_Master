/* L’Atelier du calligraphe — exemples HTML, CSS & JavaScript : menus, « ✦ Mes sites », thèmes, polices, visionneuse (+ ambilight),
   pellicules, curseur « pinceau de calligraphe » et explosions « coup de sceau ». Sans dépendance. Socle : socle_jqueryscript. */
(function () {
  "use strict";
  var D = document, H = D.documentElement;
  var R = H.getAttribute("data-racine") || "./";
  var BUREAU = H.getAttribute("data-bureau") || "../";
  var LECTEUR = H.hasAttribute("data-lecteur");
  var MOD = window.MODULES || {};
  var REDUIT = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);

  function lire(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function ecrire(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* bloqué en file:// */ } }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  var THEMES = [
    ["clair", "Papier de riz (clair)"], ["sombre", "Encre de Chine (sombre)"], ["lavande", "Lavande de Provence"],
    ["nuit", "Nuit d’encre"], ["menthe", "Menthe glacée"], ["foret", "Forêt profonde"],
    ["coucher", "Coucher de soleil"], ["braise", "Braise"], ["lagon", "Lagon"], ["abysses", "Abysses"],
    ["journal", "Papier journal"], ["ardoise", "Ardoise"], ["barbe", "Barbe à papa"], ["neon", "Néon rétro"],
    ["sable", "Sable du désert"], ["chocolat", "Chocolat chaud"], ["citron", "Citron pressé"],
    ["terminal", "Terminal vert"], ["givre", "Givre nordique"], ["aurore", "Aurore boréale"],
    ["cerise", "Cerise"], ["vin", "Vin de Bourgogne"], ["minuit", "Minuit doré"]
  ];
  // Table des 9 polices posée par le script anti-flash du <head>
  var POLICES = window.POLICES || [["Calligraphie", "'Segoe Script','Brush Script MT',cursive"]];

  /* ---------- Thème ---------- */
  function themeActif() { return H.getAttribute("data-theme") || "clair"; }
  function appliquerTheme(id) {
    if (!THEMES.some(function (t) { return t[0] === id; })) return;
    H.setAttribute("data-theme", id);
    var bs = D.querySelectorAll("#panneau-themes .btn-theme");
    for (var i = 0; i < bs.length; i++) bs[i].setAttribute("aria-pressed", bs[i].getAttribute("data-theme-id") === id ? "true" : "false");
  }
  // Transition animée : fondu radial depuis le bouton cliqué (View Transitions), rien en mouvement réduit
  function changerTheme(id, x, y) {
    ecrire("theme", id);
    if (REDUIT || !D.startViewTransition || H.classList.contains("effets-reduits")) { appliquerTheme(id); return; }
    H.style.setProperty("--tx", x + "px"); H.style.setProperty("--ty", y + "px");
    try { D.startViewTransition(function () { appliquerTheme(id); }); } catch (e) { appliquerTheme(id); }
  }

  /* ---------- Police ---------- */
  function indicePolice() {
    var n = lire("police"), i;
    for (i = 0; i < POLICES.length; i++) if (POLICES[i][0] === n) return i;
    return 0;
  }
  function appliquerPolice(i) {
    var p = POLICES[i] || POLICES[0];
    H.style.setProperty("--police", p[1]);
    var b = D.getElementById("btn-police");
    if (b) b.textContent = "Aa " + p[0];
  }

  /* ---------- Réparation des menus (menu.js injecte nav.menu DANS notre header) + « ✦ Mes sites » ---------- */
  function entreeMesSites(menu) {
    var ul = menu.querySelector("ul");
    if (!ul) { ul = D.createElement("ul"); menu.appendChild(ul); }
    var li = ul.querySelector("li.li-mes-sites");
    if (!li) {
      li = D.createElement("li"); li.className = "li-mes-sites";
      li.innerHTML = '<a href="#galaxie" id="btn-mes-sites" role="button" aria-haspopup="dialog">✦ Mes sites</a>';
    }
    if (ul.lastElementChild !== li) ul.appendChild(li); // toujours la dernière entrée
  }
  function reparerMenus() {
    var b = D.body; if (!b) return;
    var soc = D.querySelector("nav.social-menu"), tb = D.querySelector("header.toolbar");
    var menus = D.querySelectorAll("nav.menu"), menu = null, i;
    for (i = 0; i < menus.length; i++) if (!menus[i].classList.contains("menu-local")) { menu = menus[i]; break; }
    for (i = 0; i < menus.length; i++) if (menus[i] !== menu && (menu || i > 0)) menus[i].parentNode.removeChild(menus[i]);
    if (!menu) menu = D.querySelector("nav.menu");
    if (LECTEUR) { if (menu) menu.parentNode.removeChild(menu); return; }
    if (!menu) { // hors-ligne : menu distant absent → notre menu local avec la seule entrée « ✦ Mes sites »
      menu = D.createElement("nav"); menu.className = "menu menu-local"; menu.setAttribute("aria-label", "Menu");
    }
    if (soc && b.firstElementChild !== soc) b.insertBefore(soc, b.firstChild);
    if (soc) { if (soc.nextElementSibling !== menu) soc.insertAdjacentElement("afterend", menu); }
    else if (b.firstElementChild !== menu) b.insertBefore(menu, b.firstChild);
    if (tb && menu.nextElementSibling !== tb) menu.insertAdjacentElement("afterend", tb);
    [soc, menu, tb].forEach(function (e) { if (e) e.removeAttribute("style"); });
    entreeMesSites(menu);
    appliquerPolice(indicePolice());
  }

  /* ---------- Panneau des thèmes ---------- */
  function panneau() { return D.getElementById("panneau-themes"); }
  function construirePanneau(p) {
    if (p.querySelector(".grille-themes")) return;
    var h = '<p class="panneau-titre">Choisissez votre ambiance (' + THEMES.length + ' thèmes)</p><div class="grille-themes">';
    THEMES.forEach(function (t) {
      h += '<button type="button" class="btn-theme apercu-' + t[0] + '" data-theme-id="' + t[0] + '" aria-pressed="false">' +
        '<span class="pastilles" aria-hidden="true"><i></i><i></i><i></i></span><span>' + t[1] + '</span></button>';
    });
    p.innerHTML = h + "</div>";
    appliquerTheme(themeActif());
  }
  function ouvrirPanneau() {
    var p = panneau(), b = D.getElementById("btn-themes");
    if (!p || !b) return;
    construirePanneau(p);
    p.hidden = false; b.setAttribute("aria-expanded", "true");
    var actif = p.querySelector('.btn-theme[aria-pressed="true"]') || p.querySelector(".btn-theme");
    if (actif) actif.focus();
  }
  function fermerPanneau(rendreFocus) {
    var p = panneau(), b = D.getElementById("btn-themes");
    if (!p || p.hidden) return;
    p.hidden = true; if (b) { b.setAttribute("aria-expanded", "false"); if (rendreFocus) b.focus(); }
  }

  /* ---------- Fenêtre lecteur ---------- */
  function message(txt) {
    var m = D.getElementById("message-popup");
    if (!m) { m = D.createElement("div"); m.id = "message-popup"; m.setAttribute("role", "alert"); D.body.appendChild(m); }
    m.textContent = txt; m.hidden = false;
    clearTimeout(message.t); message.t = setTimeout(function () { m.hidden = true; }, 7000);
  }
  function fenetre(idBouton, page, nom, dimensions) {
    var w = null;
    try { w = window.open("", nom, dimensions); } catch (e) { w = null; }
    if (!w) { message("Autorisez les fenêtres pop-up pour ce site afin d’ouvrir le lecteur."); return; }
    var aCharger;
    // Fenêtre neuve = about:blank (même origine). Lecteur déjà ouvert en file:// = autre origine → exception → ne pas recharger.
    try { var h = w.location.href; aCharger = h === "about:blank" || h.indexOf(page) < 0; } catch (e) { aCharger = false; }
    if (aCharger) w.location.href = new URL(R + "_site/" + page, location.href).href;
    try { w.focus(); } catch (e) { /* rien */ }
    var b = D.getElementById(idBouton); if (b) b.setAttribute("data-ouvert", "1");
  }

  /* ---------- Module 1 : Galaxie des sites (« ✦ Mes sites ») ---------- */
  var gx = null, gxOrigine = null;
  function racineAbs() { return new URL(R, location.href).href; }
  // Chemin du registre → URL : relatif au Bureau, ou déjà absolu (site rangé sur un autre lecteur, ex. file:///I:/…)
  function surBureau(p) { return /^[a-z][a-z0-9+.-]*:/i.test(p) ? p : BUREAU + String(p).split("/").map(encodeURIComponent).join("/"); }
  window.surBureau = surBureau;
  console.assert(surBureau("file:///I:/a%20b") === "file:///I:/a%20b" && surBureau("x y/z") === BUREAU + "x%20y/z", "site.js : surBureau en échec");
  function carteSite(s, ici) {
    var nouveau = s.date && (Date.now() - new Date(s.date + "T00:00:00").getTime()) < 7 * 864e5;
    var img = s.apercu ? '<img src="' + esc(surBureau(s.apercu)) + '" alt="" loading="lazy">' : '<span class="gx-vide" aria-hidden="true">✦</span>';
    return '<li><a class="gx-carte' + (ici ? " ici" : "") + '" href="' + esc(surBureau(s.chemin) + "/index.html") + '"' +
      (ici ? ' aria-current="page"' : "") + ">" + '<span class="gx-apercu">' + img + "</span>" +
      '<span class="gx-titre">' + esc(s.titre) + "</span>" +
      '<span class="gx-meta">' + (s.medias != null ? esc(s.medias) + " médias · " : "") + esc(s.date || "") + "</span>" +
      (nouveau ? '<span class="gx-badge">Nouveau</span>' : "") + (ici ? '<span class="gx-ici">Vous êtes ici</span>' : "") + "</a></li>";
  }
  function remplirGalaxie() {
    var reg = window.SITES_PASCAL, zone = gx.querySelector(".gx-liste"), info = gx.querySelector(".gx-info");
    if (!reg || !reg.sites) { zone.innerHTML = ""; info.textContent = "Registre des sites introuvable : lancez actualiser_sites.py"; return; }
    var q = gx.querySelector("#gx-recherche").value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    var tri = gx.querySelector("#gx-tri").value, ici = racineAbs();
    var l = reg.sites.filter(function (s) { return (s.titre + " " + s.chemin).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().indexOf(q) >= 0; });
    l.sort(tri === "nom" ? function (a, b) { return a.titre.localeCompare(b.titre, "fr"); } : function (a, b) { return (b.date || "").localeCompare(a.date || ""); });
    zone.innerHTML = l.map(function (s) { return carteSite(s, new URL(surBureau(s.chemin) + "/", location.href).href === ici); }).join("");
    info.textContent = l.length + " site" + (l.length > 1 ? "s" : "") + " sur " + reg.sites.length + (reg.maj ? " · registre du " + reg.maj.replace("T", " à ") : "");
  }
  function ouvrirGalaxie(depuis) {
    if (!gx) {
      gx = D.createElement("div"); gx.id = "galaxie"; gx.hidden = true;
      gx.setAttribute("role", "dialog"); gx.setAttribute("aria-modal", "true"); gx.setAttribute("aria-labelledby", "gx-titre");
      gx.innerHTML = '<div class="gx-boite"><button type="button" class="gx-fermer" aria-label="Fermer">×</button>' +
        '<h2 id="gx-titre">✦ Mes sites</h2><div class="gx-outils"><label>Rechercher <input id="gx-recherche" type="search" autocomplete="off"></label>' +
        '<label>Trier <select id="gx-tri"><option value="date">par date</option><option value="nom">par nom</option></select></label></div>' +
        '<p class="gx-info" aria-live="polite"></p><ul class="gx-liste"></ul></div>';
      D.body.appendChild(gx);
      gx.querySelector(".gx-fermer").addEventListener("click", fermerGalaxie);
      gx.addEventListener("click", function (e) { if (e.target === gx) fermerGalaxie(); });
      gx.querySelector("#gx-recherche").addEventListener("input", remplirGalaxie);
      gx.querySelector("#gx-tri").addEventListener("change", remplirGalaxie);
      gx.addEventListener("keydown", function (e) {
        var cartes = [].slice.call(gx.querySelectorAll(".gx-carte")), i = cartes.indexOf(D.activeElement);
        if (e.key === "Escape") { e.preventDefault(); fermerGalaxie(); }
        else if (i >= 0 && /^Arrow(Right|Down|Left|Up)$/.test(e.key)) {
          e.preventDefault();
          var pas = /Right|Down/.test(e.key) ? 1 : -1;
          cartes[(i + pas + cartes.length) % cartes.length].focus();
        }
      });
    }
    gxOrigine = depuis || null;
    if (depuis && depuis.getBoundingClientRect) {
      var r = depuis.getBoundingClientRect();
      gx.style.setProperty("--ox", (r.left + r.width / 2) + "px"); gx.style.setProperty("--oy", (r.top + r.height / 2) + "px");
    }
    remplirGalaxie();
    gx.hidden = false; gx.classList.remove("ouvre"); void gx.offsetWidth; gx.classList.add("ouvre");
    gx.querySelector("#gx-recherche").focus();
  }
  function fermerGalaxie() {
    if (!gx || gx.hidden) return;
    gx.hidden = true;
    var o = D.getElementById("btn-mes-sites") || gxOrigine; if (o) o.focus();
  }

  /* ---------- Clics (délégation : survit au innerHTML de menu.js) ---------- */
  function surClic(e) {
    var p = panneau(), cible = e.target.closest ? e.target.closest("button, a") : null;
    if (p && !p.hidden && !(e.target.closest && e.target.closest("#panneau-themes, #btn-themes"))) fermerPanneau(false);
    if (!cible) return;
    switch (cible.id) {
      case "btn-musique": fenetre("btn-musique", "musique.html", "lecteurPascal", "width=420,height=700"); return;
      case "btn-videos": fenetre("btn-videos", "videos.html", "lecteurVideos", "width=480,height=900"); return;
      case "btn-police": {
        var i = (indicePolice() + 1) % POLICES.length;
        ecrire("police", POLICES[i][0]); appliquerPolice(i); return;
      }
      case "btn-themes": if (p && !p.hidden) fermerPanneau(false); else ouvrirPanneau(); return;
      case "btn-mes-sites": e.preventDefault(); ouvrirGalaxie(cible); return;
    }
    if (cible.hasAttribute("data-agrandir")) {
      var v = cible.parentNode.querySelector("video");
      if (v && v.requestFullscreen) v.requestFullscreen().catch(function () { /* refusé : la vidéo reste dans la page */ });
      return;
    }
    if (cible.classList.contains("btn-theme")) {
      var r = cible.getBoundingClientRect();
      changerTheme(cible.getAttribute("data-theme-id"), r.left + r.width / 2, r.top + r.height / 2);
      fermerPanneau(true);
    }
  }

  /* ---------- Infos médias (dimensions, durée lues par le navigateur) ---------- */
  function mmss(s) { if (!isFinite(s)) return "?"; s = Math.round(s); return Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2); }
  function infosMedias() {
    D.querySelectorAll(".media img").forEach(function (img) {
      var art = img.closest(".media"), d = art && art.querySelector(".dims");
      if (!d || d.hasAttribute("data-fixe")) return;
      function f() { if (img.naturalWidth) d.textContent = img.naturalWidth + " × " + img.naturalHeight + " px"; }
      if (img.complete) f(); img.addEventListener("load", f);
    });
    D.querySelectorAll(".media audio").forEach(function (m) {
      var art = m.closest(".media");
      // durée ffprobe du générateur prioritaire : l'estimation du navigateur sur un MP3 à débit variable diffère d'une seconde
      function f() { var du = art.querySelector(".duree"); if (du && isFinite(m.duration) && !/\d/.test(du.textContent)) du.textContent = mmss(m.duration); }
      if (m.readyState >= 1) f(); m.addEventListener("loadedmetadata", f);
    });
  }
  function exclusiviteMedias() {
    D.addEventListener("play", function (e) {
      D.querySelectorAll("video, audio").forEach(function (m) { if (m !== e.target) m.pause(); });
      var a = e.target.closest && e.target.closest(".media"); if (a) a.classList.add("tourne");
    }, true);
    ["pause", "ended"].forEach(function (ev) {
      D.addEventListener(ev, function (e) { var a = e.target.closest && e.target.closest(".media"); if (a) a.classList.remove("tourne"); }, true);
    });
  }

  /* ---------- Visionneuse (+ module 4 : ambilight) ---------- */
  var lb = null, lbItems = [], lbIndex = 0, lbOrigine = null;
  function signaler(etat, img) {
    try { D.dispatchEvent(new CustomEvent("visionneuse", { detail: { etat: etat, el: lbItems[lbIndex] || null, img: img || null } })); } catch (e) { /* rien */ }
  }
  function lightbox() {
    lbItems = Array.prototype.slice.call(D.querySelectorAll("main [data-lb]"));
    if (!lbItems.length) return;
    lb = D.createElement("div");
    lb.id = "lightbox"; lb.hidden = true;
    lb.setAttribute("role", "dialog"); lb.setAttribute("aria-modal", "true"); lb.setAttribute("aria-label", "Visionneuse");
    lb.innerHTML = '<div class="lb-halo" aria-hidden="true"></div>' +
      '<button type="button" class="lb-fermer" aria-label="Fermer">×</button>' +
      '<button type="button" class="lb-prec" aria-label="Précédent">←</button>' +
      '<figure><div class="lb-media"></div><figcaption><span class="lb-compteur"></span> · <span class="lb-nom"></span> · <span class="lb-dims"></span>' +
      '<span class="lb-info"></span><a class="lb-original" target="_blank" rel="noopener" hidden>✦ Ouvrir la fiche</a></figcaption></figure>' +
      '<button type="button" class="lb-suiv" aria-label="Suivant">→</button>';
    D.body.appendChild(lb);
    lb.querySelector(".lb-fermer").addEventListener("click", fermerLb);
    lb.querySelector(".lb-prec").addEventListener("click", function () { montrerLb(lbIndex - 1); });
    lb.querySelector(".lb-suiv").addEventListener("click", function () { montrerLb(lbIndex + 1); });
    lb.addEventListener("click", function (e) { if (e.target === lb || e.target.tagName === "FIGURE") fermerLb(); });
    lbItems.forEach(function (el, i) {
      el.addEventListener("click", function (e) { e.preventDefault(); lbOrigine = el; ouvrirLb(i); });
    });
  }
  function ouvrirLb(i) {
    D.querySelectorAll("video, audio").forEach(function (m) { m.pause(); });
    lb.hidden = false; montrerLb(i, true); lb.querySelector(".lb-fermer").focus();
  }
  function montrerLb(i, premier) {
    var n = lbItems.length; lbIndex = (i + n) % n;
    var el = lbItems[lbIndex], src = el.getAttribute("data-lb"), nom = el.getAttribute("data-nom") || "";
    var zone = lb.querySelector(".lb-media"), dims = lb.querySelector(".lb-dims"), orig = lb.querySelector(".lb-original");
    zone.innerHTML = ""; dims.textContent = "…";
    lb.querySelector(".lb-compteur").textContent = (lbIndex + 1) + " / " + n;
    lb.querySelector(".lb-nom").textContent = nom;
    lb.querySelector(".lb-info").textContent = el.getAttribute("data-info") ? " · " + el.getAttribute("data-info") : "";
    if (el.getAttribute("data-original")) { orig.href = el.getAttribute("data-original"); orig.hidden = false; } else orig.hidden = true;
    var c = (el.getAttribute("data-couleurs") || "").split(","), halo = lb.querySelector(".lb-halo");
    if (MOD.ambilight && c[0]) {
      halo.style.setProperty("--c1", c[0]); halo.style.setProperty("--c2", c[1] || c[0]); halo.style.setProperty("--c3", c[2] || c[0]);
      halo.classList.add("actif");
    } else halo.classList.remove("actif");
    var m = D.createElement("img"); m.alt = nom;
    m.addEventListener("load", function () { dims.textContent = m.naturalWidth + " × " + m.naturalHeight + " px"; });
    m.src = src;
    zone.appendChild(m);
    signaler(premier ? "ouverte" : "change", m);
  }
  function fermerLb() {
    if (!lb || lb.hidden) return;
    lb.hidden = true; lb.querySelector(".lb-media").innerHTML = "";
    signaler("fermee", null);
    if (lbOrigine) lbOrigine.focus();
  }

  /* ---------- Clavier global ---------- */
  function surTouche(e) {
    if (lb && !lb.hidden) {
      if (e.key === "Escape") { e.preventDefault(); fermerLb(); }
      else if (e.key === "ArrowRight") { e.preventDefault(); montrerLb(lbIndex + 1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); montrerLb(lbIndex - 1); }
      return;
    }
    var p = panneau();
    if (e.key === "Escape" && p && !p.hidden) { e.preventDefault(); fermerPanneau(true); }
  }

  /* ---------- Pellicule « Copeaux » : inclinaison, molette, flèches ---------- */
  function inclinaisons() {
    D.querySelectorAll(".carte-pellicule, .case").forEach(function (c) {
      c.style.setProperty("--r", (Math.random() * 4 - 2).toFixed(2) + "deg");
    });
  }
  function pellicules() {
    D.querySelectorAll(".pellicule").forEach(function (p) {
      p.addEventListener("wheel", function (e) {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && p.scrollWidth > p.clientWidth) { p.scrollLeft += e.deltaY; e.preventDefault(); }
      }, { passive: false });
      p.addEventListener("keydown", function (e) {
        if (e.target !== p) return;
        var pas = 290;
        if (e.key === "ArrowRight") { p.scrollBy({ left: pas }); e.preventDefault(); }
        if (e.key === "ArrowLeft") { p.scrollBy({ left: -pas }); e.preventDefault(); }
      });
    });
  }

  /* ---------- Pellicule défilante automatique (bas de chaque page) ---------- */
  function piedPellicule() {
    var data = window.DONNEES_PELLICULE, titre = window.DONNEES_PELLICULE_TITRE || "Défilé des images";
    if (LECTEUR || !data || !data.length || D.querySelector(".pied-pellicule")) return;
    function liste(copie) {
      var h = '<ul' + (copie ? ' aria-hidden="true"' : "") + ">";
      data.forEach(function (d) {
        h += '<li><a href="' + esc(R + d.l) + '"' + (copie ? ' tabindex="-1"' : "") + '><img src="' + esc(R + d.i) +
          '" alt="' + (copie ? "" : esc(d.n)) + '" loading="lazy" decoding="async" width="180" height="101"><span>' + esc(d.n) + "</span></a></li>";
      });
      return h + "</ul>";
    }
    var f = D.createElement("footer");
    f.className = "pied-pellicule";
    f.setAttribute("aria-label", titre);
    f.innerHTML = "<h2>" + esc(titre) + "</h2><p class=\"note\">Survolez pour mettre en pause · cliquez une miniature pour l’ouvrir</p>" +
      '<div class="pied-fenetre"><div class="pied-piste">' + liste(false) + liste(true) + "</div></div>";
    D.body.appendChild(f);
  }

  /* ---------- Module 2 : curseur « pinceau de calligraphe » + module 12 : explosions « coup de sceau » ---------- */
  var CURSEUR = null;
  function curseur() {
    if (!window.matchMedia || !matchMedia("(pointer: fine)").matches) return; // tactile / stylet : curseur système
    var SEL = "a, button, summary, input, select, textarea, label, audio, video, canvas.onde, [data-lb], [role=button]";
    H.classList.add("curseur-actif");
    var c = D.createElement("div"); c.id = "curseur"; c.setAttribute("aria-hidden", "true");
    // la pointe du pinceau est le point chaud (0,0) ; le manche de bambou monte vers la droite
    c.innerHTML = '<div class="c-forme">' +
      '<svg class="c-pinceau" viewBox="-4 -40 44 44" width="44" height="44"><g transform="rotate(-45)">' +
      '<path class="poils" d="M0 0Q4-3.6 12-3.3L12 3.3Q4 3.6 0 0Z"/><rect class="virole" x="11.5" y="-3.6" width="4" height="7.2" rx="1"/>' +
      '<rect class="manche" x="15.5" y="-2.5" width="24" height="5" rx="2.2"/><path class="noeud" d="M24 -2.5v5M32.5 -2.5v5"/>' +
      '<circle class="bout" cx="40.5" cy="0" r="2.2"/></g></svg></div>' +
      '<span class="c-rouleau"><i></i><i></i><b></b></span><span class="c-caret"></span>' +
      '<svg class="c-goutte" viewBox="-5 -5 10 10" width="10" height="10"><path d="M0-4.4L3.1 0 0 4.4-3.1 0Z"/></svg>' +
      '<span class="c-libelle"></span>';
    D.body.appendChild(c);
    var forme = c.querySelector(".c-forme"), libelle = c.querySelector(".c-libelle");
    var cv = null, ctx = null, trait = [], gouttes = [], sceaux = [];
    var fondClair = true, ENCRE = "#1d1a15", CINABRE = "#b3261e", PAL = [];
    function couleurs() {
      var s = getComputedStyle(H);
      var f = (s.getPropertyValue("--fond") || "#fff").trim();
      var m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})/i.exec(f);
      fondClair = !m || (parseInt(m[1], 16) * 0.3 + parseInt(m[2], 16) * 0.59 + parseInt(m[3], 16) * 0.11) > 128;
      // fond clair : encre de Chine, cinabre et jade profonds ; fond sombre : encre d'or, cinabre clair, jade clair
      ENCRE = fondClair ? "#1d1a15" : "#f2dfb0";
      CINABRE = fondClair ? "#b3261e" : "#ff7a5c";
      PAL = fondClair ? ["#1d1a15", "#1d1a15", "#b3261e", "#2e6a4f"] : ["#f2dfb0", "#f2dfb0", "#ff7a5c", "#8fd1b0"];
    }
    function taille() { var r = window.devicePixelRatio || 1; cv.width = innerWidth * r; cv.height = innerHeight * r; ctx.setTransform(r, 0, 0, r, 0, 0); }
    if (!REDUIT) {
      cv = D.createElement("canvas"); cv.id = "curseur-trainee"; cv.setAttribute("aria-hidden", "true");
      D.body.appendChild(cv); ctx = cv.getContext("2d"); taille(); addEventListener("resize", taille);
      couleurs();
      new MutationObserver(couleurs).observe(H, { attributes: true, attributeFilter: ["data-theme"] });
    }
    var mx = -100, my = -100, x = -100, y = -100, vx = 0, bouge = false, boucle = false, ex0 = null, ey0 = null, tp = 0;
    function maxParts() { return H.classList.contains("effets-reduits") ? 60 : 160; }
    function lancer() { if (!boucle) { boucle = true; requestAnimationFrame(pas); } }
    // plein et délié : lent = trait épais, rapide = trait fin
    function epaisseur(vitesse) { return Math.max(1.4, Math.min(9, 9.5 - vitesse * 0.32)); }
    function pas(t) {
      var f = REDUIT ? 1 : 0.32;
      var nx = x + (mx - x) * f; vx = nx - x; x = nx; y += (my - y) * f;
      c.style.transform = "translate3d(" + x.toFixed(1) + "px," + y.toFixed(1) + "px,0)";
      forme.style.transform = "rotate(" + Math.max(-26, Math.min(26, vx * 1.3)).toFixed(1) + "deg)"; // le pinceau s'incline selon la vitesse
      var vivant = Math.abs(mx - x) > 0.3 || Math.abs(my - y) > 0.3;
      if (ctx) {
        ctx.clearRect(0, 0, innerWidth, innerHeight);
        ctx.lineCap = "round"; ctx.lineJoin = "round";
        for (var i = trait.length - 1; i >= 0; i--) { // l'encre sèche : pâlit et s'amincit
          trait[i].a -= 0.024; trait[i].w *= 0.988;
          if (trait[i].a <= 0) { trait.splice(0, i + 1); break; }
        }
        ctx.strokeStyle = ENCRE;
        for (var k = 1; k < trait.length; k++) {
          var p0 = trait[k - 1], p1 = trait[k];
          if (p1.saut) continue;
          ctx.globalAlpha = Math.max(0, p1.a * 0.82); ctx.lineWidth = p1.w;
          ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
        }
        for (var s = sceaux.length - 1; s >= 0; s--) { // coup de sceau : le cachet s'imprime puis pâlit
          var z = sceaux[s]; z.k = Math.min(1, z.k + 0.16); z.a -= 0.012;
          if (z.a <= 0) { sceaux.splice(s, 1); continue; }
          var e = 1 + (1 - z.k) * 0.5;
          ctx.save(); ctx.translate(z.x, z.y); ctx.rotate(z.rot); ctx.scale(e, e); ctx.globalAlpha = Math.min(1, z.a) * 0.9;
          ctx.fillStyle = CINABRE; ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(-16, -16, 32, 32, 4); else ctx.rect(-16, -16, 32, 32);
          ctx.fill();
          ctx.globalCompositeOperation = "destination-out"; // lettre « P » et liseré en réserve (le papier apparaît)
          ctx.lineWidth = 1.6; ctx.strokeStyle = "#000"; ctx.strokeRect(-12.5, -12.5, 25, 25);
          ctx.font = "700 19px Georgia,serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "#000"; ctx.fillText("P", 0, 1.5);
          ctx.restore();
        }
        for (var q = gouttes.length - 1; q >= 0; q--) { // gouttes d'encre éclaboussées : filent, tombent, s'étalent
          var g = gouttes[q];
          g.x += g.vx; g.y += g.vy; g.vy += 0.16; g.vx *= 0.96; g.a -= g.da;
          if (g.a <= 0) { gouttes.splice(q, 1); continue; }
          var v = Math.hypot(g.vx, g.vy);
          ctx.globalAlpha = g.a; ctx.fillStyle = g.c; ctx.beginPath();
          ctx.ellipse(g.x, g.y, g.r * (1 + Math.min(2, v * 0.18)), g.r, Math.atan2(g.vy, g.vx), 0, 6.2832); ctx.fill();
        }
        ctx.globalAlpha = 1;
        if (trait.length || gouttes.length || sceaux.length) vivant = true;
      }
      if (vivant) requestAnimationFrame(pas);
      else { boucle = false; if (ctx) ctx.clearRect(0, 0, innerWidth, innerHeight); }
    }
    function poser(px, py, vitesse, saut) {
      if (trait.length >= maxParts()) trait.shift();
      trait.push({ x: px, y: py, w: epaisseur(vitesse), a: 1, saut: !!saut });
    }
    function eclabousser(px, py, fort) {
      if (gouttes.length >= maxParts()) gouttes.shift();
      var ang = Math.random() * 6.2832, v = fort ? 2.5 + Math.random() * 5 : 0.6 + Math.random();
      gouttes.push({ x: px, y: py, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v - (fort ? 1.4 : 0), r: fort ? 1.6 + Math.random() * 2.6 : 0.8 + Math.random() * 1.2,
        a: 1, da: 0.016 + Math.random() * 0.012, c: PAL[(Math.random() * PAL.length) | 0] || ENCRE });
    }
    console.assert(epaisseur(0) === 9 && epaisseur(100) === 1.4, "site.js : plein et délié en échec");
    D.addEventListener("mousemove", function (e) {
      if (!bouge || REDUIT) { x = e.clientX; y = e.clientY; }
      mx = e.clientX; my = e.clientY;
      var maintenant = performance.now();
      if (ex0 === null) { ex0 = mx; ey0 = my; tp = maintenant; }
      bouge = true; c.classList.add("visible");
      var d = Math.hypot(mx - ex0, my - ey0), dt = Math.max(8, maintenant - tp);
      if (d > 260) { ex0 = mx; ey0 = my; tp = maintenant; if (ctx) poser(mx, my, 0, true); } // saut du pointeur : le trait s'interrompt
      else if (ctx && d > 4) {
        var vit = d / dt * 16;
        poser(mx, my, vit, !trait.length);
        if (vit > 22 && Math.random() < 0.35) eclabousser(mx, my, false); // geste vif : quelques postillons d'encre
        ex0 = mx; ey0 = my; tp = maintenant;
      }
      lancer();
    }, { passive: true });
    D.addEventListener("mouseout", function (e) { if (!e.relatedTarget) { c.classList.remove("visible"); ex0 = null; if (ctx) poser(mx, my, 0, true); } });
    function libelleDe(el) {
      if (el.matches("input:not([type=range]):not([type=checkbox]):not([type=radio]), textarea")) return ["texte", ""];
      if (el.matches("[data-lb]")) return ["image", "Voir"];
      if (el.matches("audio, canvas.onde")) return ["lien", "Écouter"];
      if (el.matches("video")) return ["lien", "Regarder"];
      if (el.matches("summary")) return ["lien", "Déplier"];
      if (el.matches("a")) {
        var h = (el.getAttribute("href") || "").toLowerCase();
        if (/\.(mp3|ogg|wav|m4a)$/.test(h)) return ["lien", "Écouter"];
        if (el.hasAttribute("download")) return ["lien", "Télécharger"];
        if (el.classList.contains("btn-lancer") || (el.target === "_blank" && !/^[a-z]+:/.test(h) && /\.html?$/.test(h))) return ["lien", "Lancer"];
        return ["lien", "Ouvrir"];
      }
      return ["lien", ""];
    }
    D.addEventListener("mouseover", function (e) {
      var el = e.target.closest ? e.target.closest(SEL) : null;
      c.classList.remove("survol", "sur-image", "sur-texte");
      if (!el) { libelle.textContent = ""; return; }
      var l = libelleDe(el);
      c.classList.add(l[0] === "image" ? "sur-image" : l[0] === "texte" ? "sur-texte" : "survol");
      libelle.textContent = l[1];
    });
    D.addEventListener("mousedown", function (e) {
      c.classList.remove("clic"); void c.offsetWidth; c.classList.add("clic");
      if (!ctx || !MOD.explosions) return;
      if (e.target.closest && e.target.closest("input, textarea, select, [contenteditable]")) return; // jamais sur les champs
      sceaux.push({ x: e.clientX, y: e.clientY, k: 0, a: 1.25, rot: (Math.random() - 0.5) * 0.3 });
      if (sceaux.length > 6) sceaux.shift();
      var n = H.classList.contains("effets-reduits") ? 8 : 8 + ((Math.random() * 7) | 0);
      for (var j = 0; j < n; j++) eclabousser(e.clientX, e.clientY, true);
      lancer();
    });
    CURSEUR = { particules: function () { return trait.length + gouttes.length + sceaux.length; }, points: function () { return trait.length; },
      gouttes: function () { return gouttes.length; }, sceaux: function () { return sceaux.length; } };
  }

  /* ---------- Synchronisation entre pages et fenêtres ---------- */
  window.addEventListener("storage", function (e) {
    if (e.key === "theme" && e.newValue) appliquerTheme(e.newValue);
    if (e.key === "police") appliquerPolice(indicePolice());
  });

  window.SITE = {
    themes: THEMES, polices: POLICES, indicePolice: indicePolice,
    appliquerTheme: function (id) { ecrire("theme", id); appliquerTheme(id); },
    appliquerPolice: function (i) { if (POLICES[i]) { ecrire("police", POLICES[i][0]); appliquerPolice(i); } },
    ouvrirGalaxie: function () { ouvrirGalaxie(D.getElementById("btn-mes-sites")); },
    curseur: function () { return CURSEUR; }
  };

  function init() {
    reparerMenus();
    appliquerTheme(themeActif());
    D.addEventListener("click", surClic);
    D.addEventListener("keydown", surTouche);
    infosMedias(); exclusiviteMedias(); lightbox();
    inclinaisons(); pellicules(); piedPellicule(); curseur();
  }
  if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", init); else init();
  D.addEventListener("DOMContentLoaded", reparerMenus); // après le DOMContentLoaded de menu.js (chargé avant nous)
  window.addEventListener("load", reparerMenus);
  setTimeout(reparerMenus, 800);
})();
