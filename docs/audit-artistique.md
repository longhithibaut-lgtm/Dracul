# Audit artistique du prologue (2026-12-23)

Méthode : le vrai prologue joué du réveil au titre par le robot (`tools/prologue.shots.mjs`), 29 captures en 1920×1080, plus des
suites d'images (réveil, marche, combat, brume, repos), l'écran titre, et des mesures sur les images. Preuves numérotées :
`docs/audit-artistique.webp`. Aucun changement de code. Pas jugés : le son (gelé), les images par seconde (pas de carte
graphique ici), les autres zones.

## Verdict

La matière et le héros sont au niveau d'un bon jeu indépendant. La mise en scène ne l'est pas encore : les moments clés du
prologue (réveil, repas de la goule, rai de l'Aube) reposent sur des bouche-trous, et des défauts de rendu cassent l'image à
chaque coup reçu.

**À garder** : silhouette et marche du héros (le pied tient au sol), brume de sang, dallages, flaques chaudes des braseros,
cœur du HUD, police, écran titre, palette retenue.

## Classement

Coût : petit = quelques lignes ; moyen = une planche ou une salle à recuire ; gros = plusieurs salles ou un système.

### A. Défauts certains

| N° | Constat | Cause | Correction | Impact | Coût | Risque |
|---|---|---|---|---|---|---|
| 1 | À chaque secousse (coup donné, reçu), le sol se dédouble en lignes bleutées | `src/dark.ts:244` : la lumière suit `worldView`, qui ignore le décalage de la secousse. Mesuré : dessin déplacé de 32 px, lumière cuite restée en place | ajouter ce décalage à `uView` | très fort | petit | faible |
| 2 | Touché, le héros devient une silhouette blanche puis rose fluo (120 ms), hors palette | `src/hero.ts:151`, reste de l'ancienne direction | le teindre de sang comme les goules (`bloodied()`), garder le volume | fort | petit | faible |
| 3 | Le HUD reste affiché sur le noir d'ouverture, les scènes et le titre final | rien ne le cache | fondu du HUD tant qu'une scène joue ; il apparaît au premier danger | fort | petit | faible |
| 4 | Couché, le halo de sa lanterne brille au sol loin de lui (première image du jeu, et la dernière) | `src/dark.ts:381` ignore la rotation du sprite | éteindre la lanterne couché ; elle s'allume quand il se lève | fort | petit | faible |
| 5 | « SANS MAISON » s'imprime sur son torse quand il se relève, et se lit sur le sol, pas sur le sarcophage | `src/prologue.ts:153`, profondeur | la poser sur le flanc, sous le héros | moyen | petit | faible |
| 6 | Le toit de la crypte, premier plan de la nécropole, est un code-barres | `necropolis.mjs:561` : `y * 0.6 + z` varie à peine le long de cette pente, donc aucune rangée d'ardoises | suivre la pente ; recuire ce morceau | fort | moyen | faible |
| 7 | Écran titre : une ombre au sol sans personne | `RoomScene.ts:414` cache le héros, pas son ombre | cacher l'ombre avec lui | faible | petit | nul |

### B. Moments clés

| N° | Constat | Proposition | Impact | Coût | Risque |
|---|---|---|---|---|---|
| 8 | Le rai de l'Aube est une bande plate au bord dur, sans source ni ombre portée, de la teinte des braseros voisins (35° contre 31°) : le danger majeur du jeu ne se distingue pas du feu | une vraie fente de voûte cuite comme au cloître : cœur presque blanc, bord net, ombres des piliers, poussière ; braseros voisins baissés | très fort | moyen | moyen : la zone qui brûle doit coller au dessin |
| 9 | Réveil : le sprite debout couché à 90°. Cadavre : le même, teinté ; il se lit comme une bûche | poses rendues depuis son modèle (couché, main sur le pieu, assis) et un vrai corps de vampire | très fort | moyen | faible |
| 10 | Le rat guide, que le joueur suit tout du long : 12×7 gros pixels cernés de noir, deux images | le rendre dans le style des personnages : courir, attendre, se dresser, se retourner | fort | moyen | faible |
| 11 | Refuge : 69 à 85 % de l'image est presque noire, les blasons des cercueils illisibles, mais le coffre et le lutrin brillent sans source (coffre deux fois plus clair que le héros) | éclairer ces objets par la lumière de la salle ; une lueur sur chaque cercueil quand il approche | fort | moyen | moyen : ne pas toucher à la lisibilité des ennemis |
| 12 | Sceaux brisés et chaînes : des carrés de 2 px sous les cercueils, on dirait des points d'interface | les dessiner sur les cercueils : cire coulée, maillons qui pendent | moyen | moyen | faible |
| 13 | Lanterne de l'Ordre : un pion cerné de noir, d'une autre densité, et un cercle net au sol | la refaire en « grand pixel » ; remplacer le cercle par le vrai bord de sa lumière | moyen | moyen | moyen : la limite qui brûle doit rester lisible |

### C. Ensemble

| N° | Constat | Proposition | Impact | Coût | Risque |
|---|---|---|---|---|---|
| 14 | Paille et éclats semés au hasard partout (environ 1 % de pixels clairs isolés) : du bruit, qui se confond avec la poussière et les gouttes | les regrouper là où ils ont un sens, assombrir le reste | moyen | moyen | faible |
| 15 | Décor presque figé : au repos, moins de 1 % des pixels bouge nettement en 200 ms ; les bougies sont des bâtons sans flamme | flammes et fumées de bougies, gouttes, toiles et tissus qui bougent à peine | fort | moyen | moyen : images par seconde |
| 16 | Tout a le même poids : dans la crypte, le médaillon, inutile à la scène, est la tache la plus claire | un seul point fort par moment, le reste baissé | fort | moyen | moyen |
| 17 | Aucune profondeur : ni avant-plan, ni couche qui glisse | vue de dessus, donc pas de parallaxe classique : quelques avant-plans sombres au bord de l'écran, le gouffre en couches | moyen | gros | moyen : ne rien cacher en combat |
| 18 | De dos, le héros est une masse noire sans plis | deux valeurs de plus dans le manteau et un liseré, sans changer son dessin | moyen | moyen | faible, à faire valider |

## Neige et météo

Il n'y en a pas dans le jeu, et le prologue est entièrement souterrain. Rien à corriger. Équivalent cohérent avec la nécropole :
de la cendre qui tombe sous la brèche de l'Aube. À décider par l'utilisateur.

## Ordre conseillé

1. Les sept défauts A.
2. Le rai de l'Aube (8), le réveil et le cadavre (9), le rat (10).
3. Refuge (11), points forts (16), décor vivant (15).
4. Le reste, puis l'avant-plan (17) en dernier.
