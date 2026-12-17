# -*- coding: utf-8 -*-
"""Préparation des médias de « L’Atelier du calligraphe » : scan des démos (dossiers avec page d'entrée .html),
captures headless de leur version française (capturer.mjs), miniatures 384 px + 3 couleurs dominantes (ambilight),
durées, ondes réelles des sons et vignettes des vidéos.

Parallèle (processus) + cache `_site/cache_medias.json` (clé : taille-date-version de chaque source).
Ne modifie, ne déplace, ne renomme aucun fichier de l'utilisateur : tout ce qui est produit va dans _site/.
Relance seule (préparation sans pages) :  python _site\\medias.py
"""
import json
import os
import re
import shutil
import subprocess
import sys
import unicodedata
from concurrent.futures import ProcessPoolExecutor

try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass

SITE = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.dirname(SITE)
MINI = os.path.join(SITE, "miniatures")
CAPTURES = os.path.join(SITE, "captures")
CACHE = os.path.join(SITE, "cache_medias.json")
VERSION = 3
LARGEUR_MINI = 384
SEUIL_MINI = 512  # au-delà : réduction dans _site/miniatures/
IGNORER = {"_site", "pages", "node_modules", ".git", "$RECYCLE.BIN"}
EXT = {
    "image": "jpg jpeg png gif webp avif svg bmp ico",
    "audio": "mp3 ogg wav flac m4a",
    "video": "mp4 webm mov",  # sondé : un .mp4 sans piste vidéo est rangé dans « audio »
    "3d": "glb gltf obj fbx stl",
    "document": "pdf txt md docx xlsx",
    "code": "html htm css js mjs py json xml wasm",
    "police": "ttf otf woff woff2 eot",
    "curseur": "cur ani",
}
TYPE = {x: t for t, l in EXT.items() for x in l.split()}
# Captures de référence (menu.jpg, theme.jpg…) : jamais un média du site (seulement des IMAGES)
REFERENCE = re.compile(r"^(menu|theme|th[eè]me|curseur|pellicule|reference|ref[_ -])", re.I)


def sans_accents(s):
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn")


def slug(s):
    s = re.sub(r"[^a-z0-9]+", "-", sans_accents(s).lower()).strip("-")
    return s or "x"


def cle_naturelle(s):
    return [int(t) if t.isdigit() else t for t in re.split(r"(\d+)", sans_accents(s).lower())]


def type_de(nom):
    return TYPE.get(os.path.splitext(nom)[1].lstrip(".").lower(), "autre")


assert slug("A_Soft_Mur_Mur") == "a-soft-mur-mur" and cle_naturelle("a10") > cle_naturelle("a9")
assert type_de("x.MP3") == "audio" and type_de("Drawing.html") == "code" and type_de("f.télécharger") == "autre"


def outil(nom):
    """ffmpeg / ffprobe : PATH, sinon emplacements connus sous Windows."""
    p = shutil.which(nom)
    if p:
        return p
    for d in (r"C:\Program Files\Video Thumbnails Maker\FFmpeg\x64", r"C:\ffmpeg\bin", r"C:\Program Files\ffmpeg\bin"):
        c = os.path.join(d, nom + ".exe")
        if os.path.exists(c):
            return c
    return None


def entree(dossier):
    """Page d'entrée d'une expérience : index.html, index.htm, sinon la première page .html du dossier."""
    fs = os.listdir(dossier)
    for f in ("index.html", "index.htm"):
        if f in fs:
            return f
    h = sorted(f for f in fs if f.lower().endswith((".html", ".htm")) and os.path.isfile(os.path.join(dossier, f)))
    return h[0] if h else None


# ---------------------------------------------------------------- tâches (processus)
def hexa(rgb):
    return "#%02x%02x%02x" % tuple(int(v) for v in rgb[:3])


def tache_image(arg):
    """→ dimensions, miniature (si > 512 px), 3 couleurs dominantes."""
    cle, abs_img, abs_mini = arg
    from PIL import Image
    try:
        with Image.open(abs_img) as im:
            w, h = im.size
            im.draft("RGB", (LARGEUR_MINI * 2, LARGEUR_MINI * 2))
            rgba = im.convert("RGBA")
    except Exception:  # svg, ico exotique, fichier abîmé : affiché tel quel par le navigateur
        return {"cle": cle, "dims": None, "mini": None, "couleurs": []}
    fond = Image.new("RGBA", rgba.size, (24, 14, 40, 255))  # transparence → velours (couleurs plausibles pour l'ambilight)
    rgb = Image.alpha_composite(fond, rgba).convert("RGB")
    mini = None
    if w > SEUIL_MINI:
        os.makedirs(os.path.dirname(abs_mini), exist_ok=True)
        rgba.resize((LARGEUR_MINI, max(1, round(LARGEUR_MINI * h / w))), Image.LANCZOS).save(abs_mini, "WEBP", quality=76, method=4)
        mini = os.path.relpath(abs_mini, SITE).replace("\\", "/")
    petit = rgb.resize((48, max(1, round(48 * h / max(1, w)))))
    q = petit.quantize(colors=5, method=Image.Quantize.MEDIANCUT)
    pal = q.getpalette()
    couleurs = [hexa(pal[i * 3:i * 3 + 3]) for _, i in sorted(q.getcolors(), reverse=True)[:3]]
    return {"cle": cle, "dims": [w, h], "mini": mini, "couleurs": couleurs}


def sonder(chemin):
    """ffprobe → (durée en s, présence d'une piste vidéo)."""
    p = outil("ffprobe")
    if not p:
        return 0.0, False
    r = subprocess.run([p, "-v", "error", "-show_entries", "format=duration:stream=codec_type", "-of", "json", chemin],
                       capture_output=True, text=True)
    try:
        d = json.loads(r.stdout or "{}")
        return float(d.get("format", {}).get("duration") or 0), any(s.get("codec_type") == "video" for s in d.get("streams", []))
    except ValueError:
        return 0.0, False


def onde(chemin, n=300):
    """RMS de n fenêtres égales, normalisé 0–1 (8 kHz mono : on ne descend pas plus bas)."""
    import array
    import math
    p = outil("ffmpeg")
    if not p:
        return []
    r = subprocess.run([p, "-v", "error", "-i", chemin, "-vn", "-ac", "1", "-ar", "8000", "-f", "s16le", "-"], capture_output=True)
    a = array.array("h")
    a.frombytes(r.stdout[: len(r.stdout) // 2 * 2])
    if not a:
        return []
    n = min(n, len(a))
    pas = max(1, len(a) // n)
    rms = [math.sqrt(sum(x * x for x in a[i * pas:(i + 1) * pas]) / pas) for i in range(n)]
    mx = max(rms) or 1
    return [round(v / mx, 3) for v in rms]


def tache_son(arg):
    cle, abs_son = arg
    d, video = sonder(abs_son)
    r = {"cle": cle, "duree": round(d, 2), "video": video, "pics": [] if video else onde(abs_son)}
    if video and outil("ffmpeg"):  # vignette 640 px prise à 10 % de la durée (poster de la vidéo)
        rel = "posters/" + slug(os.path.splitext(cle)[0]) + ".jpg"
        sortie = os.path.join(MINI, rel)
        os.makedirs(os.path.dirname(sortie), exist_ok=True)
        subprocess.run([outil("ffmpeg"), "-v", "error", "-y", "-ss", f"{d * 0.1:.2f}", "-i", abs_son, "-frames:v", "1", "-vf", "scale=640:-2", sortie], capture_output=True)
        if os.path.exists(sortie):
            r["poster"] = os.path.relpath(sortie, SITE).replace("\\", "/")
    return r


def signature(chemin):
    try:
        st = os.stat(chemin)
        return f"v{VERSION}:{st.st_size}-{int(st.st_mtime)}"
    except OSError:
        return f"v{VERSION}:0"


# ---------------------------------------------------------------- scan
def scanner():
    """→ (expériences, dossiers de médias simples, références, sites voisins). Chaque fichier : {rel, taille, type}."""
    projets, simples, references, voisins = [], [], [], []
    for d in sorted(os.listdir(RACINE), key=cle_naturelle):
        abs_d = os.path.join(RACINE, d)
        if d in IGNORER or d.startswith(".") or not os.path.isdir(abs_d):
            continue
        fichiers = []
        for base, sous, fs in os.walk(abs_d):
            sous[:] = sorted((s for s in sous if s not in IGNORER and not s.startswith(".")), key=cle_naturelle)
            for f in sorted(fs, key=cle_naturelle):
                rel = os.path.relpath(os.path.join(base, f), RACINE).replace("\\", "/")
                t = type_de(f)
                if t == "image" and REFERENCE.match(f):
                    references.append(rel)
                    continue
                fichiers.append({"rel": rel, "taille": os.path.getsize(os.path.join(base, f)), "type": t})
        if os.path.isdir(os.path.join(abs_d, "_site")) and os.path.isfile(os.path.join(abs_d, "index.html")):
            voisins.append(d)  # site déjà généré : jamais régénéré
            continue
        e = entree(abs_d)
        if e:
            projets.append({"dossier": d, "slug": slug(d), "entree": e, "fichiers": fichiers})
        elif any(f["type"] in ("image", "audio", "video") for f in fichiers):
            simples.append({"dossier": d, "slug": slug(d), "fichiers": fichiers})
    return projets, simples, references, voisins


def est_ressource_image(f):
    if f["type"] != "image":
        return False
    if f["rel"].lower().endswith(".svg"):  # une police SVG (<font>) n'est pas une image
        try:
            with open(os.path.join(RACINE, f["rel"]), encoding="utf-8", errors="ignore") as h:
                return "<font" not in h.read(4096)
        except OSError:
            return False
    return True


def preparer(projets, simples, ouvriers=None):
    """Complète chaque fichier image/son (dims, mini, couleurs, durée, pics) et chaque projet (capture). Cache + parallèle."""
    cache = {}
    if os.path.exists(CACHE):
        try:
            cache = json.load(open(CACHE, encoding="utf-8"))
        except ValueError:
            cache = {}
    res, img_faire, son_faire = {}, [], []

    def voir(cle, abs_src, mini_rel=None):
        sig = signature(abs_src)
        e = cache.get(cle)
        if e and e.get("sig") == sig and all(not e.get(k) or os.path.exists(os.path.join(SITE, e[k])) for k in ("mini", "poster")):
            res[cle] = e
            return
        if mini_rel is None:
            son_faire.append((cle, abs_src, sig))
        else:
            img_faire.append((cle, abs_src, os.path.join(MINI, mini_rel), sig))

    for p in projets:
        cap = os.path.join(CAPTURES, p["slug"] + ".jpg")
        if os.path.exists(cap):
            voir("capture:" + p["slug"], cap, f"captures/{p['slug']}.webp")
    for d in projets + simples:
        for f in d["fichiers"]:
            a = os.path.join(RACINE, f["rel"])
            if est_ressource_image(f):
                voir(f["rel"], a, f"{d['slug']}/{slug(os.path.splitext(f['rel'].split('/', 1)[1])[0])}.webp")
            elif f["type"] in ("audio", "video"):
                voir(f["rel"], a)
    print(f"Préparation : {len(res)} en cache, {len(img_faire)} images et {len(son_faire)} sons à traiter…", flush=True)
    sigs = {c: s for c, _, _, s in img_faire} | {c: s for c, _, s in son_faire}
    if img_faire or son_faire:
        with ProcessPoolExecutor(max_workers=ouvriers or min(16, (os.cpu_count() or 4))) as ex:
            for r in list(ex.map(tache_image, [(c, a, m) for c, a, m, _ in img_faire], chunksize=8)) + \
                     list(ex.map(tache_son, [(c, a) for c, a, _ in son_faire])):
                r["sig"] = sigs[r["cle"]]
                res[r["cle"]] = r
        with open(CACHE, "w", encoding="utf-8") as f:
            json.dump(res, f, ensure_ascii=False, separators=(",", ":"))
    for p in projets:
        c = res.get("capture:" + p["slug"])
        p["capture"] = {"src": f"_site/captures/{p['slug']}.jpg", "dims": c["dims"], "mini": "_site/" + c["mini"] if c.get("mini") else None,
                        "couleurs": c["couleurs"]} if c and c.get("dims") else None
    for d in projets + simples:
        for f in d["fichiers"]:
            r = res.get(f["rel"])
            if r:
                f.update({k: v for k, v in r.items() if k not in ("cle", "sig")})
                if f.get("mini"):
                    f["mini"] = "_site/" + f["mini"]
                if f.get("poster"):
                    f["poster"] = "_site/" + f["poster"]
                if f["type"] == "video" and not f.get("video"):
                    f["type"] = "audio"  # .mp4 sans image : un son
    return projets, simples


def lancer_captures():
    """Capture headless des expériences sans capture (Node + Chrome). Sans Node : pas de capture, la case garde son dégradé."""
    node = shutil.which("node")
    if not node:
        print("  (Node introuvable : captures non faites)")
        return
    subprocess.run([node, os.path.join(SITE, "capturer.mjs")], cwd=RACINE)


if __name__ == "__main__":
    pr, si, refs, vois = scanner()
    lancer_captures()
    pr, si = preparer(pr, si)
    print(f"{len(pr)} expériences, {len(si)} dossiers de médias, références : {refs}, sites voisins : {vois}")
