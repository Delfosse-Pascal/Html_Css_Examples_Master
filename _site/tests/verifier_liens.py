"""Contrôle statique des liens du site (navigation file://). Stdlib uniquement.
Usage (depuis la racine) : PYTHONIOENCODING=utf-8 python _site/tests/verifier_liens.py"""
import json, os, re, sys
from collections import Counter, deque
from html.parser import HTMLParser
from urllib.parse import unquote, urlsplit, urlparse
from urllib.request import url2pathname

RACINE = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
ATTRS = ("href", "src", "poster", "data-lb", "data-poster", "data-loupe", "data-original", "data-image", "data-fichier")
EXCLUS = (os.path.join("_site", "tests"), os.path.join("_site", "originaux"), "node_modules")  # originaux : sauvegardes, liens relatifs hors contexte
GENERES = ("pages", "_site")  # à la racine, seuls index.html, pages/ et _site/ sont générés : les 37 dossiers du tiroir (expériences, musique) restent vérifiés comme cibles


class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.refs, self.ids, self.charset, self.lang, self.base = [], set(), False, False, ""

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if "id" in a:
            self.ids.add(a["id"])
        if tag == "html" and (a.get("lang") or "") == "fr":
            self.lang = True
        if tag == "meta" and (a.get("charset") or "").upper() == "UTF-8":
            self.charset = True
        if tag == "base" and a.get("href"):  # copies françaises (_site/fr/) : les liens relatifs partent du dossier d'origine
            self.base = a["href"]
            return
        for k in ATTRS:
            if a.get(k):
                self.refs.append((k, a[k]))


def est_local(url):
    s = urlsplit(url)
    return not s.scheme and not s.netloc and not url.startswith(("javascript:", "data:"))
    # http(s), mailto, //cdn, et donc les <link rel=canonical/icon> distants sont ignorés


def cible(base_dir, url):
    """-> (chemin absolu décodé, fragment) ; chemin vide = même page."""
    s = urlsplit(url)
    chemin = os.path.normpath(os.path.join(base_dir, unquote(s.path))) if s.path else ""
    return chemin, unquote(s.fragment)


assert cible("/r/a", "b%20%281%29.mp3#m-x") == (os.path.normpath("/r/a/b (1).mp3"), "m-x")
assert not est_local("https://x/y") and not est_local("mailto:a@b") and est_local("p.html")

pages = {}
for d, sous, fichiers in os.walk(RACINE):
    rel = os.path.relpath(d, RACINE)
    if rel == ".":
        sous[:] = [s for s in sous if s in GENERES]
    sous[:] = [s for s in sous if not any(os.path.join(rel, s).replace("./", "").startswith(e) or s == e for e in EXCLUS)]
    for f in fichiers:
        if f.lower().endswith(".html"):
            p = Page()
            chemin = os.path.join(d, f)
            with open(chemin, encoding="utf-8") as fh:
                p.feed(fh.read())
            pages[os.path.normcase(chemin)] = p

erreurs, compte = [], Counter()
rel = lambda p: os.path.relpath(p, RACINE).replace("\\", "/")


def verifier(origine, type_, chemin, frag, url):
    compte[type_] += 1
    if not os.path.isfile(chemin):
        erreurs.append(f"[{type_}] {origine} -> {url} : fichier absent ({rel(chemin)})")
    elif frag.startswith("m-"):
        p = pages.get(os.path.normcase(chemin))
        if p is None or frag not in p.ids:
            erreurs.append(f"[ancre] {origine} -> {url} : id « {frag} » introuvable")


# 1 + 4 : références HTML, charset, lang
liens_html, origine = {}, []
for chemin, p in pages.items():
    nom, base = rel(chemin), os.path.dirname(chemin)
    if p.base:
        base = os.path.normpath(os.path.join(base, url2pathname(unquote(p.base))))
    nb_err = len(erreurs)
    if not p.charset:
        erreurs.append(f"[meta] {nom} : <meta charset=\"UTF-8\"> manquant")
    if not p.lang:
        erreurs.append(f"[lang] {nom} : <html lang=\"fr\"> manquant")
    liens_html[chemin] = set()
    for attr, url in p.refs:
        if not est_local(url):
            continue
        c, frag = cible(base, url)
        if not c:  # ancre interne
            if frag.startswith("m-"):
                compte[attr] += 1
                if frag not in p.ids:
                    erreurs.append(f"[ancre] {nom} -> {url} : id introuvable")
            continue
        verifier(nom, attr, c, frag, url)
        if attr == "href" and c.lower().endswith(".html"):
            liens_html[chemin].add(os.path.normcase(c))
    if p.base:  # lien cassé qui ne vise pas une copie traduite = même défaut que la démo d'origine (non modifiée) : signalé à part
        origine += [e for e in erreurs[nb_err:] if "_site/fr/" not in e.split(" -> ", 1)[1].split(" : ")[0]]
        erreurs[nb_err:] = [e for e in erreurs[nb_err:] if e not in origine]

# 2 : donnees.js et PLAYLIST
def tableau_json(texte, marqueur):
    i = texte.index("[", texte.index(marqueur))
    return json.JSONDecoder().raw_decode(texte, i)[0]

dj = os.path.join(RACINE, "_site", "donnees.js")
if os.path.isfile(dj):
    with open(dj, encoding="utf-8") as fh:
        texte_dj = fh.read()
        for e in tableau_json(texte_dj, "DONNEES_PELLICULE ="):
            for k in ("i", "l"):
                c, frag = cible(RACINE, e[k])
                verifier(f"donnees.js[{e.get('n')}]", f"donnees.{k}", c, frag, e[k])
else:
    erreurs.append("[donnees] _site/donnees.js absent")
rj = os.path.join(RACINE, "_site", "recherche.js")  # index de la palette Ctrl+K, chargé à la demande
if os.path.isfile(rj):
    with open(rj, encoding="utf-8") as fh:
        for e in tableau_json(fh.read(), "RECHERCHE ="):
            for k in ("i", "l"):
                if e[k]:
                    c, frag = cible(RACINE, e[k])
                    verifier(f"recherche[{e.get('t')}]", f"recherche.{k}", c, frag, e[k])
else:
    erreurs.append("[recherche] _site/recherche.js absent")

site_dir = os.path.join(RACINE, "_site")
for nom in ("musique.html", "videos.html"):
    ch = os.path.join(site_dir, nom)
    if not os.path.isfile(ch):
        continue
    with open(ch, encoding="utf-8") as fh:
        texte = fh.read()
    if "window.PLAYLIST" not in texte:
        erreurs.append(f"[playlist] _site/{nom} : window.PLAYLIST introuvable")
        continue
    for e in tableau_json(texte, "window.PLAYLIST"):
        c, frag = cible(site_dir, e["s"])
        verifier(f"_site/{nom}[{e.get('t')}]", "playlist.s", c, frag, e["s"])

# 2 bis : registre des sites (sites.js) — chemins relatifs au Bureau, ou URL file:/// pour un site hors du Bureau
BUREAU = os.path.join(os.path.expanduser("~"), "Desktop")
vers_disque = lambda c: url2pathname(urlparse(c).path) if c.startswith("file:") else os.path.join(BUREAU, c)
assert vers_disque("file:///I:/a%20b/x").replace("\\", "/").endswith("I:/a b/x")
sjs = os.path.join(BUREAU, "11111111", "_Bibliotheque_Sites", "sites.js")
if os.path.isfile(sjs):
    with open(sjs, encoding="utf-8") as fh:
        texte = fh.read()
    reg = json.JSONDecoder().raw_decode(texte, texte.index("{", texte.index("SITES_PASCAL")))[0]
    for s_ in reg["sites"]:
        verifier(f"sites.js[{s_['id']}]", "sites.chemin", os.path.join(vers_disque(s_["chemin"]), "index.html"), "", s_["chemin"])
        if s_.get("apercu"):
            verifier(f"sites.js[{s_['id']}]", "sites.apercu", vers_disque(s_["apercu"]), "", s_["apercu"])
    if not any(os.path.normcase(os.path.normpath(vers_disque(s_["chemin"]))) == os.path.normcase(RACINE) for s_ in reg["sites"]):
        erreurs.append("[registre] ce site n'est pas inscrit dans sites.js")
else:
    erreurs.append("[registre] sites.js introuvable")

# 3 : pages orphelines (parcours depuis /index.html)
depart = os.path.normcase(os.path.join(RACINE, "index.html"))
atteintes, file_ = {depart}, deque([depart])
while file_:
    for c in liens_html.get(file_.popleft(), ()):
        if c in pages and c not in atteintes:
            atteintes.add(c)
            file_.append(c)
sj = os.path.join(site_dir, "site.js")
if os.path.isfile(sj):
    with open(sj, encoding="utf-8") as fh:
        js = fh.read()
    for nom in ("musique.html", "videos.html"):
        if nom in js:  # lecteurs ouverts par boutons JS
            atteintes.add(os.path.normcase(os.path.join(site_dir, nom)))
orphelines = sorted(rel(p) for p in pages if p not in atteintes)

# 5 : résumé
print(f"Pages HTML analysées : {len(pages)}")
print("Références vérifiées par type :")
for k, v in sorted(compte.items()):
    print(f"  {k:<14} {v}")
print(f"  {'TOTAL':<14} {sum(compte.values())}")
if erreurs:
    print(f"\n{len(erreurs)} erreur(s) :")
    for e in erreurs:
        print("  " + e)
else:
    print("\n0 erreur")
if origine:
    print(f"\n{len(origine)} défaut(s) hérité(s) des démos d'origine (fichiers non modifiés, même lien cassé dans l'original) :")
    for e in origine:
        print("  " + e)
print(f"\nPages orphelines : {len(orphelines)}")
for o in orphelines:
    print("  " + o)
sys.exit(1 if erreurs else 0)
