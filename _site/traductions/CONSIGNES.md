# Consignes de traduction (agents) — site « Html_Css_Examples_Master »

Ce dossier contient 58 démos HTML/CSS/JS d'un développeur chinois
(Zhang Xuqian, « 峰华 / Fenghua »). Un site français va les présenter et ouvrir une **copie française** de chaque démo.
TOUT ce qui s'affiche doit être en français. On ne modifie JAMAIS les fichiers des démos (lecture seule) : on écrit
seulement des fichiers JSON de traduction ; le script `_site/traduire.py appliquer` fabriquera les copies.

## Entrée
`_site/traductions/a_traduire/<projet>.json` : `segments` = textes uniques trouvés dans les fichiers de la démo :
- `id` (s1, s2…), `t` = texte source, `k` = sortes d'emplacement, `f` = fichiers, `n` = occurrences,
- `ctx` (pour `js-chaine`) = le code autour de la chaîne (`⟦…⟧` marque l'emplacement).
Sortes : `texte` (texte visible de la page), `attribut:alt|title|placeholder|value|…`, `css-contenu` (CSS `content:`),
`js-chaine` (chaîne JavaScript), `html-commentaire`, `css-commentaire`, `js-commentaire`, `js-commentaire-bloc`.
Lis aussi les fichiers sources de la démo quand le contexte est utile (lecture seule).

## Sortie 1 — `_site/traductions/<projet>.json`
Un objet JSON `{"s1": "traduction française", "s7": "…"}`. **N'y mets que les textes à remplacer.** Omettre un id = le garder tel quel.
- Traduire en français naturel : tout texte visible (chinois, anglais, pseudo-latin « Lorem ipsum » → un texte français
  plausible de longueur voisine et adapté au contexte), tous les commentaires rédigés (chinois ou anglais) — ils sont
  affichés dans l'aperçu du code du site.
- NE PAS traduire (omettre l'id) : du code, des noms de classes / id / sélecteurs, des URL, noms de fichiers, noms de polices,
  noms de marques seuls (Pinterest, GitHub, YouTube…), du code mis en commentaire (ex. `function init() {`), des mots-clés
  techniques seuls (ex. « font-awesome »), un texte déjà en français.
- `js-chaine` : traduire **seulement** si la chaîne est AFFICHÉE (textContent, innerHTML, alert, fillText, titre, élément
  d'un tableau de textes affichés…). Ne jamais traduire une chaîne servant de clé, nom d'événement, sélecteur, classe,
  identifiant, comparaison (`=== "…"`), URL. En cas de doute (affichée ET comparée ailleurs), ne pas traduire et le signaler.
- Garder intacts : entités HTML (`&nbsp;` `&copy;`…), balises dans une chaîne (`<span>…</span>`), `${…}`, la structure JSON
  d'un attribut (ex. `data-text='["…","…"]'` → `["…","…"]` traduit).
- Apostrophe typographique **’** (jamais `'`), guillemets « » (jamais `"` dans un attribut ou une chaîne JSON/JS).
- Boutons, onglets, menus : formulations COURTES (le chinois est compact, la mise en page est étroite).
- Noms de personnes chinois → pinyin (张展鸣 → Zhang Zhanming). 峰华 → Fenghua ; 峰华科技 → Fenghua Technologies.
- Japonais de 09-japanese-pronunciation : garder les kana et le rōmaji (c'est le contenu à apprendre) ; traduire les
  libellés et explications.
- Poèmes et textes littéraires classiques : traduction française fidèle et lisible (prose).
- Mesures et données (mois, jours, unités) : à la française (一月 → janvier ; « Jan » → « janv. »).

## Sortie 2 — `_site/traductions/fiches/<projet>.json`
```json
{"titre": "Titre français court (≤ 42 caractères)",
 "famille": "<clé imposée ci-dessous>",
 "description": "1 à 2 phrases : ce que montre la démo et la technique illustrée (CSS, JS, API…), pour un public curieux non spécialiste.",
 "conseil": "Une phrase à l'impératif : que faire pour en profiter (survoler, cliquer, faire défiler, redimensionner…)."}
```
Familles imposées : effets · boutons · interfaces · navigation · mise-en-page · 3d-canvas · api · sites
(voir l'affectation de chaque projet dans ta mission). Le titre d'origine de l'auteur est dans `titre_auteur`.

## Contrôle avant de rendre
- Chaque JSON se charge : `python -c "import json,sys;json.load(open(sys.argv[1],encoding='utf-8'))" <fichier>`.
- Chaque id utilisé existe dans le fichier a_traduire correspondant.
- Aucun texte chinois/japonais visible laissé sans traduction (sauf les kana de 09, et ce qui est signalé).
- Ne modifie AUCUN autre fichier ; n'en crée aucun ailleurs que dans `_site/traductions/` et `_site/traductions/fiches/`.

## Rapport final (court)
Par projet : nombre de traductions, ce qui est laissé volontairement (et pourquoi), doutes (chaînes à double usage,
images contenant du texte chinois impossible à traduire, contenu chargé depuis Internet…).
