# -*- coding: utf-8 -*-
"""Version française des 58 démos — sans jamais toucher aux fichiers de l'utilisateur.

  python _site\\traduire.py extraire    → _site/traductions/a_traduire/<projet>.json : textes à traduire (uniques, numérotés)
  python _site\\traduire.py appliquer   → _site/fr/<projet>/… : copies traduites des pages, feuilles et scripts + bilan

Les traductions sont dans _site/traductions/<projet>.json = {"s12": "texte français", …} (ids du fichier a_traduire).
Seuls les fichiers texte (html, css, js non tiers) sont copiés ; images, vidéos et bibliothèques restent à leur place :
chaque page traduite reçoit <base href> vers le dossier d'origine, ses liens vers des fichiers traduits sont réécrits,
et un petit script rend aux ancres (#section) leur comportement normal malgré <base>.
Correctifs de lisibilité : _site/traductions/correctifs/<projet>.css (contraste WCAG AA, verrouillé en !important)
est injecté en <style> à la fin du <head> de chaque page traduite du projet.
"""
import json
import os
import re
import sys
from urllib.parse import quote, unquote

try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass

SITE = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.dirname(SITE)
FR = os.path.join(SITE, "fr")
TRAD = os.path.join(SITE, "traductions")
CORRECTIFS = os.path.join(TRAD, "correctifs")  # <projet>.css : contraste des copies françaises
A_TRADUIRE = os.path.join(TRAD, "a_traduire")
IGNORER = {"_site", "pages", "node_modules", ".git", ".vscode"}
TIERS = re.compile(r"(\.min\.js$|(^|/)(libs?|vendor|third-party)/)", re.I)
CJK = re.compile(r"[぀-ヿ㐀-鿿＀-￯　-〿]")
HAN = re.compile(r"[\u3400-\u9fff]")  # idéogrammes : les kana seuls (09, japonais à apprendre) restent voulus
LETTRE = re.compile(r"[A-Za-zÀ-ɏ぀-ヿ㐀-鿿￥]")  # ￥ : montants à mettre au format français

RE_HTML = re.compile(
    r"<!--(?P<com>.*?)-->|<[!?][^>]*>"
    r"|<(?P<rt>script|style)\b(?P<ra>(?:[^>\"']|\"[^\"]*\"|'[^']*')*)>(?P<raw>.*?)</(?P=rt)\s*>"
    r"|<(?P<tag>/?[A-Za-z][^\s/>]*)(?P<attrs>(?:[^>\"']|\"[^\"]*\"|'[^']*')*)>", re.S | re.I)
RE_ATTR = re.compile(r"(?P<nom>[^\s=/>\"']+)\s*=\s*(?:\"(?P<v1>[^\"]*)\"|'(?P<v2>[^']*)'|(?P<v3>[^\s>\"']+))")
RE_JS = re.compile(r"(?P<lcom>//[^\n]*)|(?P<bcom>/\*.*?\*/)|\"(?P<s1>(?:\\.|[^\"\\\n])*)\"|'(?P<s2>(?:\\.|[^'\\\n])*)'|`(?P<s3>(?:\\.|[^`\\])*)`", re.S)
RE_CSS = re.compile(r"/\*(?P<com>.*?)\*/|(?P<pre>content\s*:\s*)(?:\"(?P<s1>[^\"\n]*)\"|'(?P<s2>[^'\n]*)')", re.S | re.I)
ATTRS_TEXTE = {"alt", "title", "placeholder", "aria-label", "value", "label", "data-text", "data-title", "data-label", "data-tooltip"}


def lire(chemin):
    with open(chemin, "rb") as f:
        b = f.read()
    for enc in ("utf-8-sig", "gb18030"):
        try:
            return b.decode(enc)
        except UnicodeDecodeError:
            pass
    return b.decode("utf-8", errors="replace")


def a_du_texte(t):
    return bool(LETTRE.search(t))


def chaine_affichable(s):
    """Chaîne JS qui ressemble à du texte lu par un humain (pas un sélecteur, un nom de classe, un chemin…)."""
    if CJK.search(s):
        return True
    nu = re.sub(r"\$\{[^}]*\}|<[^>]*>", " ", s)
    if not re.search(r"[A-Za-z]{2}", nu) or re.search(r"^(https?:|\.{0,2}/|#|\.)|\.(js|css|png|jpe?g|svg|json|html?|mp4)\b", s.strip()):
        return False
    mots = re.findall(r"[A-Za-z][A-Za-z'’]+", nu)
    return len(mots) >= 2 or bool(re.match(r"^[A-Z][a-z]+[!.?…]?$", nu.strip()))


assert chaine_affichable("Hello world") and chaine_affichable("我是峰华") and chaine_affichable("Copied!")
assert not chaine_affichable("click") and not chaine_affichable(".menu li") and not chaine_affichable("./images/a.jpg")


def coeur(texte, debut):
    """(début, fin, texte) du texte sans les blancs autour."""
    g = len(texte) - len(texte.lstrip())
    d = len(texte.rstrip())
    return debut + g, debut + d, texte.strip()


def segs_js(src, base, contexte=True):
    out = []
    for m in RE_JS.finditer(src):
        if m.group("lcom") is not None:
            t = m.group("lcom")[2:]
            if a_du_texte(t):
                out.append((*coeur(t, base + m.start() + 2), "js-commentaire", None))
        elif m.group("bcom") is not None:
            t = m.group("bcom")[2:-2]
            if a_du_texte(t):
                out.append((*coeur(t, base + m.start() + 2), "js-commentaire-bloc", None))
        else:
            for k, q in (("s1", '"'), ("s2", "'"), ("s3", "`")):
                t = m.group(k)
                if t is not None:
                    if chaine_affichable(t):
                        out.append((*coeur(t, base + m.start(k)), "js-chaine", q))
                    break
    return out


def segs_css(src, base):
    out = []
    for m in RE_CSS.finditer(src):
        if m.group("com") is not None:
            if a_du_texte(m.group("com")):
                out.append((*coeur(m.group("com"), base + m.start("com")), "css-commentaire", None))
        else:
            k, q = ("s1", '"') if m.group("s1") is not None else ("s2", "'")
            if a_du_texte(m.group(k)):
                out.append((*coeur(m.group(k), base + m.start(k)), "css-contenu", q))
    return out


def segs_html(src):
    out, pos = [], 0
    for m in RE_HTML.finditer(src):
        texte = src[pos:m.start()]
        if a_du_texte(texte):
            out.append((*coeur(texte, pos), "texte", None))
        pos = m.end()
        if m.group("com") is not None:
            if a_du_texte(m.group("com")):
                out.append((*coeur(m.group("com"), m.start("com")), "html-commentaire", None))
        elif m.group("rt"):
            if m.group("rt").lower() == "script":
                out += segs_js(m.group("raw"), m.start("raw"))
            else:
                out += segs_css(m.group("raw"), m.start("raw"))
        elif m.group("attrs"):
            for a in RE_ATTR.finditer(m.group("attrs")):
                nom = a.group("nom").lower()
                for k, q in (("v1", '"'), ("v2", "'"), ("v3", "")):
                    v = a.group(k)
                    if v is None:
                        continue
                    d = m.start("attrs") + a.start(k)
                    if nom.startswith("on"):
                        out += [s for s in segs_js(v, d) if CJK.search(s[2])]
                    elif a_du_texte(v) and ((nom in ATTRS_TEXTE and (nom != "value" or " " in v.strip())) or CJK.search(v)
                                               or (nom.startswith("data-") and len(v.split()) >= 2)):
                        out.append((*coeur(v, d), "attribut:" + nom, q))
                    break
    texte = src[pos:]
    if a_du_texte(texte):
        out.append((*coeur(texte, pos), "texte", None))
    return out


def segments(chemin):
    src = lire(chemin)
    ext = os.path.splitext(chemin)[1].lower()
    if ext in (".html", ".htm"):
        return src, segs_html(src)
    if ext == ".css":
        return src, segs_css(src, 0)
    return src, segs_js(src, 0)


_t = segs_html('<!DOCTYPE html><p title="Bonjour toi">你好 <b>world</b></p><!-- 注释 --><script>var a="Hello world";// 注释</script><style>a::after{content:"Voir plus"}</style>')
assert [x[2] for x in _t] == ["Bonjour toi", "你好", "world", "注释", "Hello world", "注释", "Voir plus"], _t


def projets():
    for d in sorted(os.listdir(RACINE)):
        a = os.path.join(RACINE, d)
        if d in IGNORER or d.startswith(".") or not os.path.isdir(a):
            continue
        if not any(f.lower().endswith((".html", ".htm")) for f in os.listdir(a)):
            continue
        fichiers = []
        for base, sous, fs in os.walk(a):
            sous[:] = sorted(s for s in sous if s not in IGNORER and not s.startswith("."))
            for f in sorted(fs):
                rel = os.path.relpath(os.path.join(base, f), a).replace("\\", "/")
                if f.lower().endswith((".html", ".htm", ".css", ".js", ".mjs")) and not TIERS.search(rel):
                    fichiers.append(rel)
        yield d, fichiers


def titres_auteur():
    """Titres chinois d'origine (liste de l'auteur dans index.js à la racine du tiroir)."""
    p = os.path.join(RACINE, "index.js")
    if not os.path.exists(p):
        return {}
    return dict(re.findall(r'href:\s*"([^"]+)",\s*text:\s*"([^"]+)"', lire(p)))


def extraire():
    os.makedirs(A_TRADUIRE, exist_ok=True)
    auteur = titres_auteur()
    total = 0
    for d, fichiers in projets():
        uniques, ordre = {}, []
        for rel in fichiers:
            src, segs = segments(os.path.join(RACINE, d, rel))
            for deb, fin, t, kind, q in segs:
                if t not in uniques:
                    ctx = src[max(0, deb - 70):deb] + "⟦…⟧" + src[fin:fin + 50] if kind == "js-chaine" else None
                    uniques[t] = {"t": t, "k": [], "f": [], "n": 0}
                    if ctx:
                        uniques[t]["ctx"] = ctx
                    ordre.append(t)
                u = uniques[t]
                u["n"] += 1
                if kind not in u["k"]:
                    u["k"].append(kind)
                if rel not in u["f"]:
                    u["f"].append(rel)
        segs = [{"id": f"s{i}", **uniques[t]} for i, t in enumerate(ordre, 1)]
        total += len(segs)
        with open(os.path.join(A_TRADUIRE, d + ".json"), "w", encoding="utf-8", newline="\n") as f:
            json.dump({"projet": d, "titre_auteur": auteur.get(d, ""), "fichiers": fichiers, "segments": segs}, f, ensure_ascii=False, indent=1)
        print(f"  {d:<40} {len(fichiers):>3} fichiers  {len(segs):>4} textes  ({sum(1 for s in segs if CJK.search(s['t']))} en chinois/japonais)")
    print(f"→ {total} textes uniques à traduire dans {A_TRADUIRE}")


# ---------------------------------------------------------------- application
def echapper(t, kind, q):
    if kind == "texte":
        return t.replace("<", "&lt;")
    if kind.startswith("attribut:"):
        t = t.replace("&", "&amp;") if not re.search(r"&\w+;|&#", t) else t
        return t.replace('"', "&quot;") if q in ('"', "") else t.replace("'", "&#39;")
    if kind == "html-commentaire":
        return t.replace("--", "—")
    if kind == "js-commentaire":
        return " ".join(t.splitlines())
    if kind in ("js-commentaire-bloc", "css-commentaire"):
        return t.replace("*/", "* /")
    if kind in ("js-chaine", "css-contenu"):
        t = re.sub(r"(?<!\\)" + re.escape(q), "\\" + q, t)
        return t if q == "`" else t.replace("\n", "\\n")
    return t


assert echapper("l'été", "js-chaine", "'") == "l\\'été" and echapper('a "b"', "attribut:title", '"') == "a &quot;b&quot;"


def charger_traductions(d):
    """→ {texte source: traduction} pour un projet (ids du fichier a_traduire)."""
    ref = os.path.join(A_TRADUIRE, d + ".json")
    tr = os.path.join(TRAD, d + ".json")
    if not (os.path.exists(ref) and os.path.exists(tr)):
        return {}
    ids = {s["id"]: s["t"] for s in json.load(open(ref, encoding="utf-8"))["segments"]}
    out = {}
    sup = os.path.join(TRAD, "supplement.json")  # textes sans id (ajoutés après l'extraction), par projet : {texte source: traduction}
    if os.path.exists(sup):
        out.update(json.load(open(sup, encoding="utf-8")).get(d, {}))
    for k, v in json.load(open(tr, encoding="utf-8")).items():
        if k in ids and isinstance(v, str) and v.strip() and v.strip() != ids[k]:
            out[ids[k]] = v.strip()
    return out


def externe(u):
    return not u or re.match(r"^([a-z][a-z0-9+.-]*:|//|#)", u, re.I) is not None


def reecrire_url(u, dossier_orig, dossier_ecrit, traduits):
    """URL relative d'un fichier → chemin vers sa copie traduite (s'il y en a une) ou vers l'original,
    exprimé depuis `dossier_ecrit` (le dossier contre lequel l'URL sera résolue)."""
    if externe(u):
        return u
    m = re.match(r"^([^?#]*)(.*)$", u)
    chemin, suite = m.group(1), m.group(2)
    if not chemin:
        return u
    cible = os.path.normpath(os.path.join(dossier_orig, unquote(chemin)))
    cible = traduits.get(cible, cible)
    return quote(os.path.relpath(cible, dossier_ecrit).replace("\\", "/"), safe="/._-~()") + suite


ANCRES = ('<script>/* copie française : <base> enverrait les liens « #… » vers la page d’origine ; on les garde ici */'
          'window.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest(\'a[href^="#"]\');'
          'if(!a||e.defaultPrevented)return;e.preventDefault();var h=a.getAttribute("href");'
          'if(h.length>1)location.hash=h;else scrollTo(0,0)});</script>')


def appliquer():
    bilan = {}
    connus = set()
    for d, fichiers in projets():
        dico = charger_traductions(d)
        connus.add(d)
        fc = os.path.join(CORRECTIFS, d + ".css")
        correctif = open(fc, encoding="utf-8").read().strip() if os.path.isfile(fc) else ""
        orig = os.path.join(RACINE, d)
        sources = {}
        for rel in fichiers:
            src, segs = segments(os.path.join(orig, rel))
            sources[rel] = (src, segs)
        # fichiers copiés : toutes les pages + feuilles et scripts qui ont au moins un texte traduit
        copies = [rel for rel in fichiers if rel.lower().endswith((".html", ".htm")) or any(s[2] in dico for s in sources[rel][1])]
        traduits = {os.path.normpath(os.path.join(orig, rel)): os.path.normpath(os.path.join(FR, d, rel)) for rel in copies}
        reste, faits = [], 0
        for rel in copies:
            src, segs = sources[rel]
            morceaux, pos = [], 0
            for deb, fin, t, kind, q in sorted(segs):
                if deb < pos:
                    continue
                if t in dico:
                    morceaux += [src[pos:deb], echapper(dico[t], kind, q)]
                    pos = fin
                    faits += 1
                elif HAN.search(t):
                    reste.append(f"{rel} [{kind}] {t[:60]}")
            txt = "".join(morceaux) + src[pos:]
            dos_orig = os.path.dirname(os.path.join(orig, rel))
            dos_fr = os.path.dirname(os.path.join(FR, d, rel))
            ext = os.path.splitext(rel)[1].lower()
            if ext in (".html", ".htm"):
                base = os.path.relpath(dos_orig, dos_fr).replace("\\", "/") + "/"

                def attr(m):
                    v = m.group(3)
                    return m.group(1) + m.group(2) + reecrire_url(v, dos_orig, dos_orig, traduits) + m.group(2)
                txt = re.sub(r"(\b(?:src|href)\s*=\s*)([\"'])([^\"']*)\2", attr, txt, flags=re.I)
                txt = re.sub(r"(<html\b[^>]*?\blang\s*=\s*)([\"'])[^\"']*\2", r'\1\2fr\2', txt, count=1, flags=re.I)
                tete = f'\n<base href="{quote(base, safe="/._-~()")}">\n{ANCRES}\n'
                txt, n = re.subn(r"(<head\b[^>]*>)", lambda m: m.group(1) + tete, txt, count=1, flags=re.I)
                if not n:
                    txt = tete + txt
                if correctif:  # après les styles de la démo ; !important dans le fichier : rien ne peut le défaire
                    bloc = f'<style id="correctifs-contraste">/* contraste WCAG AA de la copie française */\n{correctif}\n</style>\n'
                    txt, n = re.subn(r"</head\s*>", lambda m: bloc + m.group(0), txt, count=1, flags=re.I)
                    if not n:
                        txt, n = re.subn(r"</body\s*>", lambda m: bloc + m.group(0), txt, count=1, flags=re.I)
                    if not n:
                        txt += bloc
            elif ext == ".css":
                txt = re.sub(r"(url\(\s*)([\"']?)([^\"')]+)\2(\s*\))",
                             lambda m: m.group(1) + m.group(2) + reecrire_url(m.group(3), dos_orig, dos_fr, traduits) + m.group(2) + m.group(4), txt)
                txt = re.sub(r"(@import\s+)([\"'])([^\"']+)\2",
                             lambda m: m.group(1) + m.group(2) + reecrire_url(m.group(3), dos_orig, dos_fr, traduits) + m.group(2), txt)
            else:  # modules ES : les imports relatifs se résolvent depuis le script lui-même
                txt = re.sub(r"(\bfrom\s*|\bimport\s*\(?\s*)([\"'])(\.{1,2}/[^\"']+)\2",
                             lambda m: m.group(1) + m.group(2) + reecrire_url(m.group(3), dos_orig, dos_fr, traduits) + m.group(2), txt)
            sortie = os.path.join(FR, d, rel)
            os.makedirs(os.path.dirname(sortie), exist_ok=True)
            with open(sortie, "w", encoding="utf-8", newline="") as f:
                f.write(txt)
        bilan[d] = {"copies": copies, "traduits": faits, "textes": len(dico), "reste_cjk": reste, "correctif": bool(correctif)}
        print(f"  {d:<40} {len(copies):>2} copies  {faits:>4} remplacements" + ("  + correctif contraste" if correctif else "") + (f"  ⚠ {len(reste)} textes chinois restants" if reste else ""))
    with open(os.path.join(FR, "bilan.json"), "w", encoding="utf-8", newline="\n") as f:
        json.dump(bilan, f, ensure_ascii=False, indent=1)
    n_reste = sum(len(b["reste_cjk"]) for b in bilan.values())
    orphelins = sorted(f for f in (os.listdir(CORRECTIFS) if os.path.isdir(CORRECTIFS) else []) if f.endswith(".css") and f[:-4] not in connus)
    if orphelins:
        print(f"  ⚠ correctifs sans démo : {orphelins}")
    print(f"→ {len(bilan)} démos, {sum(len(b['copies']) for b in bilan.values())} fichiers traduits ; textes chinois non traduits : {n_reste}")
    return bilan


if __name__ == "__main__":
    {"extraire": extraire, "appliquer": appliquer}.get(sys.argv[1] if len(sys.argv) > 1 else "", lambda: print(__doc__))()
