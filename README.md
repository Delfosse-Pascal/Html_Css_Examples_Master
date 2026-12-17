# L’Atelier du calligraphe — exemples HTML, CSS et JavaScript en français

Site statique, hors-ligne, qui présente les **58 démos front-end** de ce dossier (écrites en chinois par Zhang Xuqian,
« Fenghua ») et en ouvre une **copie entièrement traduite en français**, avec les **9 morceaux du dossier `musique/`**.
Les dossiers d’origine ne sont jamais modifiés.

## Ouvrir le site

Double-cliquez sur **`index.html`** (à la racine de ce dossier). Tout fonctionne en `file://`, sans serveur ni Internet.

- **♫ Musique** ouvre le lecteur dans une petite fenêtre : la musique continue pendant que vous changez de page. Si rien ne
  s’ouvre, autorisez les fenêtres pop-up pour ce fichier (le site l’indique par un message).
- Sur chaque fiche, **▶ Lancer la démo en français** ouvre la copie traduite dans un nouvel onglet.

## Structure

| Emplacement | Contenu |
|---|---|
| `index.html` | accueil : présentation, cases des 58 démos par famille, copeaux de pellicule |
| `pages/<démo>.html` | une fiche par démo (capture, mode d’emploi, état hors-ligne, ressources, code commenté) |
| `pages/galerie.html` | le grand rouleau des captures (carrousel 3D, Exposition) |
| `pages/musique.html` | les 9 morceaux de `musique/`, du plus long au plus court (disque vinyle, onde sonore réelle) |
| `_site/fr/<démo>/…` | **copies françaises** des pages, feuilles de style et scripts des démos |
| `_site/traductions/` | textes à traduire (`a_traduire/`), traductions (`<démo>.json`), fiches (`fiches/`), consignes |
| `_site/site.css`, `site.js`, `effets.js`, `lecteur.js`, `donnees.js`, `recherche.js` | code commun du portail |
| `_site/musique.html` | lecteur musique en fenêtre indépendante (aléatoire pondéré par la durée, répétition, volume mémorisé) |
| `_site/captures/`, `_site/miniatures/` | captures 1280 × 800 des versions françaises, miniatures et vignettes |
| `_site/univers.md` | fiche d’univers (encre de Chine, papier de riz, cachet cinabre) et curseur |
| `_site/tests/` | banc de test Chrome headless, vérification des liens, comparaison origine / français |

## Comment marche la traduction

`_site/traduire.py` repère dans chaque démo les textes visibles, les attributs (`alt`, `title`, `placeholder`…), les chaînes
JavaScript affichées et les commentaires, puis fabrique dans `_site/fr/` une copie de chaque page avec les textes en français.
Les images, vidéos et bibliothèques restent dans le dossier d’origine : chaque copie reçoit une balise `<base href>` qui y
renvoie, ses liens vers les autres fichiers traduits sont réécrits, et un petit script garde les ancres (`#section`) sur la page.

Pour corriger une traduction : modifiez la valeur voulue dans `_site/traductions/<démo>.json` (l’identifiant `sN` renvoie au
texte source dans `_site/traductions/a_traduire/<démo>.json`), puis relancez la génération.
**Ne relancez pas `traduire.py extraire`** : il renumérote les textes et décalerait les traductions existantes.

Un texte qui n’a pas d’identifiant (montant, libellé ajouté après coup) se traduit dans `_site/traductions/supplement.json`,
rangé par démo : `{"55-beautiful-table": {"￥201.50": "201,50 ¥"}}`.

Limites connues (impossibles à traduire sans toucher aux originaux) : le texte chargé depuis Internet par certaines démos
(articles de démonstration en faux latin), et le texte dessiné dans des images (captures d’écran PNG des démos 44 et 46).

Défauts des démos d’origine, laissés tels quels : la 47 charge `../reset.css` et la 57 `styles.css`, deux fichiers absents
du dossier ; la 22 (reconnaissance de visage) a besoin d’un serveur web pour lire ses modèles ; la 42 (presse-papiers)
exige `https` ou `localhost` ; plusieurs démos chargent polices, icônes ou photos depuis Internet. La fiche de chaque démo
l’indique (« état hors-ligne mesuré »). Le petit projet React d’origine à la racine (`index.js`, `src/`, `react.js`…) n’est
ni utilisé ni modifié.

Correctifs de lisibilité : 23 démos (02, 03, 06, 09, 13, 15, 19, 21, 23, 25, 26, 27, 28, 31-05, 34, 36, 38, 42, 48,
49, 54, 55, 57) avaient des textes sous le contraste WCAG AA (4,5:1, ou 3:1 en gros texte) ou posés nus sur une photo.
Leur copie française reçoit `_site/traductions/correctifs/<démo>.css`, injecté en `<style id="correctifs-contraste">`
avec `!important` : couleurs assombries, ombres portées ou voiles sur les photos. Les originaux ne changent pas. Pour
retoucher un correctif, modifiez ce fichier puis relancez la génération ; pour l’annuler, supprimez-le.

## Fonctionnalités

Barre de menus (réseaux sociaux, menu du site, « ✦ Mes sites »), 23 thèmes et 9 polices mémorisés, curseur « pinceau de
calligraphe » (traînée d’encre, coup de sceau au clic ; curseur normal sur écran tactile), rideau d’encre entre les pages,
visionneuse avec ambilight et loupe, cartes holographiques, recherche **Ctrl+K**, carrousel 3D, mode Exposition,
révélations au défilement, carnet d’explorateur (badges), mini-carte des pages longues, garde-fou de fluidité, onde sonore
réelle des morceaux (cliquez l’onde pour vous déplacer). Ajoutez ou retirez des MP3 dans `musique/`, puis relancez la génération.
Tout est désactivé ou simplifié avec « réduire les animations ».

## Ressources externes

Chaque page charge aussi la feuille de style, le menu et les icônes du site en ligne (`filedn.eu`). Sans Internet, le site
reste identique et complet : le menu local garde l’entrée « ✦ Mes sites ». Le script distant `menu.js` insère son menu dans
la barre d’outils : `site.js` le remet à sa place (réseaux → menu → barre), supprime les doublons et ajoute « ✦ Mes sites ».

## Régénérer

```
python _site\generer.py
```

Requis : Python 3.12 + Pillow, ffmpeg/ffprobe, Node 22+ et Chrome (captures). La génération applique les traductions,
capture les versions françaises, refait les pages, vérifie le contraste des 23 thèmes, inscrit le site dans le registre.

Tests : `node _site\tests\banc.mjs tout`, `python _site\tests\verifier_liens.py`, `node _site\tests\comparer_fr.mjs`.

Le contraste est mesuré dans le navigateur, texte par texte (`_site/tests/contraste.mjs`, partagé par le banc et
`comparer_fr.mjs`). Il tient compte des pseudo-éléments, de l’opacité, des voiles et dégradés, des calques posés par-dessus
et des photos placées dessous. `node _site\tests\comparer_fr.mjs 23 36 --captures` ne vérifie que ces démos et enregistre
leurs captures dans `_site/tests/captures/fr/`.

## Registre des sites

À chaque génération, `_site/site.json` et `_site/apercu.jpg` sont écrits puis
`Desktop\11111111\_Bibliotheque_Sites\actualiser_sites.py` reconstruit `sites.js` : ce site apparaît dans « ✦ Mes sites »
de tous les sites, et son curseur est inscrit dans `curseurs.json`.
