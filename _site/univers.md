# Fiche d'univers — L’Atelier du calligraphe, exemples HTML, CSS et JavaScript en français

**Contenu du tiroir :** 58 démos front-end (un dossier = une page `index.html` + ses feuilles, scripts et images) écrites par
Zhang Xuqian (« Fenghua »), développeur chinois : effets animés, boutons, interfaces (verre dépoli, néomorphisme, pâte à modeler),
menus, mises en page CSS, 3D, canvas, API du navigateur et deux sites complets. Textes et commentaires d'origine en chinois
(parfois en anglais) — **tout ce qui s'affiche est traduit en français** : le portail, les fiches, et une copie française de
chaque démo (`_site/fr/`, fabriquée par `traduire.py` ; les dossiers d'origine ne sont jamais modifiés).

**Idée directrice :** chaque démo est une **planche d'exercice** sortie de l'atelier d'un calligraphe : l'auteur écrit du code
comme on trace des caractères, trait après trait. Le site est un **atelier d'encre** : papier de riz, encre de Chine, cachet
rouge cinabre, grilles d'exercice, rouleaux suspendus et pinceaux de bambou.

## Ambiance (3 mots)

calme · précis · artisanal

## Palette (5 couleurs nommées)

| Nom | Couleur | Usage |
|---|---|---|
| Papier de riz | `#f7f1e3` / `#fffcf4` | fond du thème clair, cartes |
| Encre de Chine | `#1d1a15` (texte clair) · `#16130f` / `#24201a` (fond sombre) | texte, fond du thème sombre, cases, visionneuse, code |
| Rouge cinabre | `#9b2a1a` (sur clair) · `#ff8a6b` (sur sombre) · `#b3261e` (cachet) | accent 1, cachets, libellé du curseur, rideau |
| Jade | `#2e6a4f` (sur clair) · `#8fd1b0` (sur sombre) | accent 2, gouttes d'encre colorées |
| Or de feuille | `#ffcf5a` / `#c99a3a` | virole du pinceau, titres des légendes, bordures de la visionneuse |

Couleurs d'appoint : bambou `#9a6a35`, bleu de Chine `#7cc6e8` (bordure tournante du bouton « ▶ Lancer »).

## Motifs (SVG inline / CSS, jamais d'image externe)

- **Grille d'exercice du calligraphe** (carré, croix et diagonales en pointillés), semée en fond de page à 7 % d'opacité
  (masque SVG sur `html body::before`) et reprise en diagonales cinabre dans les cases sans visuel.
- **Cachet** carré cinabre portant un « P » en réserve : bout du trait d'en-tête, centre du rideau, explosion au clic.
- **Rouleau suspendu** (deux baguettes de bois, cordon rouge) : cadre du curseur sur les images.

## Textures

Fibres de papier de riz (`feTurbulence` sépia très léger), taches de lavis (dégradés radiaux à bord irrégulier) pour le rideau.

## Composition

En-tête centré : titre serif, sous-titre chiffré, **coup de pinceau** qui se trace puis cachet qui s'imprime.
Accueil : présentation, bouton « Dérouler le grand rouleau des captures », 58 cases rangées par famille (8 familles,
capture de la version française en fond), puis « Copeaux de pellicule » (24 captures inclinées).
Chaque démo a sa **fiche** : capture 1280 × 800 de la version française (visionneuse, loupe), description et mode d'emploi en
français, état hors-ligne mesuré, bouton « ▶ Lancer la démo en français », ressources (images, vidéo), et « Sous le chapeau » :
page d'entrée, feuille de style et script principal, **commentaires traduits**, arbre des fichiers.
Les galeries tournent sur 7 mises en page : grille, masonry, pellicule, mosaïque, décalée, serrée, carrousel 3D.

## Typographie des titres

Georgia (serif) en `--accent1`, petites capitales pour les titres de section ; libellés du curseur en petites capitales serif
dans un cartouche-cachet.

## Signature animée

- **Coup de pinceau** dans l'en-tête : un trait d'encre plein-délié se trace de gauche à droite (1,7 s), le cachet « P »
  s'imprime au bout avec un petit rebond, puis l'ensemble s'efface et recommence (cycle de 6 s).
- **Rideau d'encre** entre les pages : sept taches de lavis s'étalent et couvrent l'écran en 350 ms, un cachet cinabre « P »
  s'imprime au centre, puis l'encre se retire sur la page suivante (y compris au retour arrière).
- **Explosions « coup de sceau »** au clic : cachet cinabre qui s'imprime puis pâlit + gerbe de 8 à 14 gouttes d'encre.
- Mouvement réduit : rien ne bouge (ni traînée, ni rideau, ni défilement automatique, ni carrousel, ni trait animé).

## Curseur (unique, inscrit dans `curseurs.json`)

| Champ | Valeur |
|---|---|
| forme | pinceau de calligraphe 44 px (poils d'encre en goutte, virole dorée, manche de bambou à nœuds) pointé en bas à gauche, qui s'incline selon la vitesse |
| centre | losange 9 px rouge cinabre `#e8452c` cerné d'encre `#14110c` et d'un liseré papier `#fbf3e0`, qui pulse au clic |
| couleur | encre de Chine `#1d1a15` + cinabre `#b3261e` + jade `#2e6a4f` + bambou `#9a6a35` ; sur fond sombre encre d'or `#f2dfb0`, cinabre clair `#ff7a5c`, jade clair `#8fd1b0` |
| trainee | trait de pinceau continu, plein quand on va lentement et délié quand on va vite, qui sèche (pâlit et s'amincit) puis s'efface ; postillons d'encre sur les gestes vifs (canvas, 160 max) |
| survol | le pinceau se redresse et sa pointe se charge de cinabre + cartouche-cachet rouge en petites capitales (Lancer, Ouvrir, Voir, Regarder, Déplier, Télécharger) ; rouleau suspendu sur les images ; caret à l'encre avec goutte rouge sur les champs |
| clic | coup de sceau : cachet carré cinabre portant un « P » en réserve qui s'imprime puis pâlit + gerbe de 8 à 14 gouttes d'encre étirées par la vitesse |

Comparaison avec `curseurs.json` (1244_Ambien_Web, 25678_Pdfs_Pss_Zip, 8350_SheetMusic_Midi_Pdf_Sound, Jqueryscript_2026,
La_Magie_De_Pascal) : vérifiée par `generer.py` (fonction `inscrire_curseur`, ≥ 3 champs différents exigés).
Sur écran tactile (`pointer: coarse`) ou si le script échoue, le curseur système est conservé.
