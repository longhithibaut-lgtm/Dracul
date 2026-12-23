# Direction artistique

Tout le jeu est en **« grand pixel »** (le refuge, les zones ouvertes, les cinq intérieurs) ;
la **« Nuit de sang »**, la direction précédente, est archivée en bas de page. Sections inspirées du modèle d'art bible de
[claude-code-game-studios](https://github.com/donchitos/claude-code-game-studios) (MIT) ; chaque règle cite une
décision ou une maquette validée.

## Direction en essai : « grand pixel » (2026-10-19)

**En une phrase** : grand pixel, réaliste, pas de contours, horreur crue et malsaine.

**Technique** (décisions du 2026-10-19 et 2026-10-20)
- Vue native 960×540 (affichée ×2 en 1080p). Dans le jeu, toute salle est vue ×2 (`ZOOM` de `src/dark.ts`), le
  héros et les ennemis de l'Ordre dessinés à l'échelle ½. Le refuge et les cinq salles des fuites sont des scènes 3D
  rendues hors ligne au pixel de la maquette (deux par pixel de salle) ; la salle de torture garde ses gros pixels,
  comme les goules (densités mêlées acceptées).
- Personnages d'environ 80 px, rendus hors ligne depuis des modèles 3D simples éclairés (ombres portées, occlusion
  ambiante, liseré froid de dos), puis réduits en pixels sur une palette malade (67 couleurs pour le héros). Aucun
  contour. Chaque animation est rendue depuis le modèle posé par quelques nombres (`tools/art/grand-hero.gen.mjs`).
- Lumière de la salle cuite à la construction (G-buffer, torches et lueurs fixes avec leurs ombres) ; un shader
  d'écran ajoute ce qui bouge (lanterne vert-jaune du héros, lumières de l'Ordre) puis la post-production :
  vignette, tonalité filmique, étalonnage désaturé, grain, tramage ordonné, palette de 58 couleurs. Ce qui luit
  (yeux, flammes, effets) passe par-dessus, non éclairé. Aucune marque au sol, ligne ni icône n'annonce une attaque :
  seuls le corps de l'ennemi (pose, lumière qu'il porte) et le son la préviennent.

**Personnages** : le héros vampire validé (`docs/maquettes/grand-heros.png`, modèle `tools/art/maquettes/grand/hero.mjs`) :
mince, longs cheveux noirs, yeux de braise rouge, long manteau à doublure violette (sa signature), griffes nues,
lanterne tenue bas ; sa brume est une vapeur de sang caillé. Gestes lourds,
marche lente, les pieds tiennent au sol (course pilotée par la distance) ; 8 directions, recul et pas chassés quand
il regarde ailleurs que là où il va (`src/gait.ts`) ; au combat il marche dans ses coups (griffes, tir), le coup final pèse
(un temps de reprise), la brume part d'une impulsion et se reforme à l'arrivée, la morsure se lit de profil (élan, crocs,
boire, arracher), un coup reçu le jette selon son côté (face, dos, flancs), la cloche le fait tituber, il meurt à genoux
et se dissout en vapeur de sang, sa lanterne restée allumée au sol ; au repos, de loin en loin, un regard de côté, la
lanterne levée, un souffle. Les outils du prédateur ont leurs poses : la garde (griffe en travers du visage, manteau
serré, lanterne ramenée), l'éclat de la parade (griffe balayée vers l'extérieur), la parade ratée (il trébuche, ouvert),
le coup chargé (il ramène la griffe en arrière puis se cabre, griffe haute, ses griffes couvent un rouge sombre) et son
coup lâché, l'attaque dans l'ombre (une détente basse, le manteau ouvert comme des ailes, la doublure violette dehors),
la riposte (enfoncée au ventre, arrachée vers le haut). Mouvement secondaire cuit par image : le manteau, la lanterne et
les cheveux traînent et se balancent (marche, demi-tour pivoté, départ penché, arrivée accroupie hors de la brume) ;
sac plein, il marche voûté, la tête basse. De dos, il se lit par des marches de noir, jamais par plus de clarté : les
cheveux en un seul rideau de mèches froides sur le manteau, les épaules et l'ourlet pris par une lumière froide rasante,
les plis de la jupe, la fente des deux pans qui s'ouvre sur la doublure violette quand le manteau bouge, le vert de la
flaque de sa lanterne du côté où il la tient ; aplats nets, sans tramage. De profil, les mêmes plis à mi-force. Allongé, assis, il a ses propres images, jamais son sprite debout couché
(`tools/art/grand/wake.mjs`) : le corps à plat sur la pierre, le visage vers la caméra, les cheveux défaits, le manteau
ouvert sous lui, doublure violette dehors et tombant sur le flanc ; sa lanterne y est éteinte. Un mort se lit d'abord
comme un corps : membres écartés, étoffe sous lui, une seule tache de sang. Dans le noir : ses yeux brûlent par-dessus l'ombre (plus fort quand il guette
ou charge), griffes de corne qui prennent le liseré froid ; ses pas soulèvent la poussière des tombes ou éclaboussent le
sang au sol. La Nourrice des goules, gardienne des catacombes, « la Matrice »
(`docs/maquettes/boss-nourrice-B-matrice.png`), rendue hors ligne depuis le modèle de la maquette (`tools/art/matrice.gen.mjs`) :
la roue de l'Ordre (bois cerclé de fer, pointes, huit rayons, petits sceaux d'or cloués sur la jante) vue de trois quarts, elle
en croix dessus, le sac translucide éclairé de l'intérieur où les larves se tordent ; pendue, balancée, tirée en arrière (le
sac s'embrase), à terre, frappée ; le sac déchiré (bave, chair à vif) et la roue qui tourne (douze angles, l'éclairage
juste) ; tombée sur le dos ; environ deux fois la hauteur du héros ; ses deux chaînes jusqu'à la voûte et ses cordons
ombilicaux (sombres, liseré rosé, tendus sur la préparation) sont dessinés par le jeu. Ce qui la lit dans le noir : le sac
(une lumière de `dark.ts` qui s'embrase sur la préparation), les chaînes, les cordons. La Nourrice « l'Araignée »
(`docs/maquettes/boss-nourrice-A-araignee.png`, gardée pour un autre boss, appelée par l'entraînement),
rendue hors ligne depuis les pièces mêmes de la maquette (`tools/art/nourrice.gen.mjs`, posée par quelques nombres
comme les ennemis) : trois vues (profil, face, dos ; miroir pour la gauche) et une au mur (dos à la caméra, tête en bas),
à l'échelle des ennemis (environ trois fois la hauteur du héros) ; ses goules accrochées sont des calques à part, qui
tombent une à une ; ce qui la lit dans le noir : le sceau d'or sur son dos (une lumière de `dark.ts` qui s'avive quand
elle se prépare), ses yeux, les maillons de ses laisses, sa peau cendrée. Vesna la Grise : le modèle de la maquette du
refuge (`tools/art/maquettes/hub3/chiefs3.mjs`), ses rats sur elle, rendue comme le Rongé (`tools/art/vesna.gen.mjs`). Le rat (`tools/art/rat.gen.mjs`, un seul dessin
pour le guide du prologue, ceux des Dons, des zones, du refuge et de la Nuée) : rat d'égout maigre et gris, poil mouillé, queue et pattes
nues rosâtres, un œil qui prend la lumière (un seul pixel clair) ; il se repère à sa silhouette, son mouvement et cet œil,
jamais à sa clarté ; il galope (la queue traîne), attend en regardant par-dessus son épaule, se dresse pour flairer, ronge.

**La lumière sacrée** (`src/lantern.ts`, `src/dark.ts`) : ivoire, presque blanche, jamais verte (la lanterne du héros) ni orange (le feu).
La lanterne de l'Ordre (`tools/art/lantern.gen.mjs`) : fer forgé sur pied à griffes, vitres encrassées, cire coulée, soleil d'or terni au
sommet ; entière, fêlée, penchée une vitre crevée, brisée au sol ; la même tête sur les poteaux des zones. **Sa flaque est sa limite** : la
lumière s'arrête net là où elle brûle (à 1 px de salle près), sans trait ni cercle, noie le vert de la lanterne du héros, porte l'ombre des quatre
montants ; annoncée, elle monte et se resserre au sol, puis la lanterne tombe d'en haut et s'y plante. **Le héros est la jauge** : son manteau
se consume de l'ourlet vers la tête (un front de braise, puis des fissures qui s'éteignent), fumée derrière lui et étincelles de plus en
plus denses ; le front atteint la tête quand le répit finit, puis des flammes courent sur ses bords à chaque brûlure, et tout rougeoie jusqu'à la suivante.
Jamais de barre ni de carrés blancs.

**Lieux** : le refuge validé (`docs/maquettes/refuge-*.png`, `refuge2-*.png`, plan dans `docs/lore.md`) ; la crypte (`tools/art/rooms/crypt.mjs`) : dalles crasseuses, médaillons gravés sous deux rais
de lune, cercueils moisis sur leurs socles, piliers à torche, braseros, bougies, ossuaire, os et vieux sang ; dans le prologue seulement, sa voûte fendue
laisse tomber l'Aube d'un mur à l'autre (`tools/art/crypt-dawn.gen.mjs`) : blanche au cœur, bord net, pierres tombées de la
voûte et ombre du pilier dedans, lames de lumière en biais dans la poussière, braseros voisins réduits aux braises (près de
l'Aube, aucun feu ne brille autant qu'elle ; jamais jaune sur cette palette : il tombe dans le vert de la lanterne) ; le cloître
sous l'Aube (`docs/maquettes/cloitre.png`, `tools/art/rooms/cloister.mjs`) : soleil sacré dur venu d'en haut à gauche,
ombres froides nettes, plus clair que les cryptes ; le soleil y est le danger, l'ombre l'abri ; la nef
(`tools/art/rooms/nave.mjs`) : tapis rouge pourri entre deux rangées de piliers brisés, rosaces sous la lune ;
l'ossuaire effondré (`ossuary.mjs`) : sol tombé dans le noir (parois à pic), tas d'os et de crânes ; la chapelle aux
vitraux (`chapel.mjs`) : l'Aube entre basse par les vitraux du mur ouest, rais dorés dans la poussière et vitraux
plombés posés au sol, qui brûlent ; bancs, autel à soleil doré, bénitier. Les matières de ces intérieurs (2026-11-04, `crypts.mjs`) : chaque dalle usée à sa façon (piquée, épaufrée aux arêtes, parfois fendue ou enfoncée de travers), humidité en larges plaques mates (l'eau noire stagne dans les dalles enfoncées), mousse dans les joints humides, salpêtre au pied des murs, l'allée des pas plus claire et polie (de l'escalier aux deux grilles), gravier, paille, chiffons, crottes de rat, cire coulée au pied des bougies ; murs : coulures d'humidité du haut, arêtes écornées, fissures, mousse et salpêtre en bas ; un drap mortuaire jeté de travers sur les cercueils fermés, le linceul tiré hors des ouverts jusqu'au sol, des bougies collées sur les moignons de piliers (leur cire coulée sur la face), des chaînes à menottes aux pans nus du mur du fond, des urnes, crânes et bougies sur le haut des murs bas ; les feux plus chauds (bougies ambre, braises orange), leurs flaques plus larges. Au prologue seulement (`tools/art/crypt-seals.gen.mjs`), sur les trois sarcophages vidés : le sceau de cire rouge sombre de l'Ordre (son soleil frappé dedans) brisé en deux, ses coulures sur le bois, les chaînes coupées qui pendent ou traînent au sol, rendus dans la crypte même. Pas de reflet blanc net au sol : il tombe dans le vert maladif de la palette. Le cloître (2026-12-23, sol peint texel par texel, `tools/art/rooms/garth.mjs` ; accessoires, `garth.props.mjs`) : un jardin de moines rendu sauvage sous un jour qui ne finit pas. **Le soleil n'y bouge jamais, donc la vie suit l'ombre** : là où l'Aube tombe, poussière craquelée en plaques et paille blanchie en nappes, dalles nues ; là où l'ombre reste, herbe sombre, mousse, quelques fleurs pâles ; où c'est vert, rien ne brûle. Lumière ivoire (celle du rai du prologue et des lanternes), bord net, sans liseré. Des aplats francs aux bords déchirés, des touffes groupées et du calme entre elles, jamais de grain par texel ; chaque ton est choisi tel qu'il s'affiche (au soleil ou à l'ombre) et ajouté à la palette. Un sujet par écran : le puits à sec au centre de ses dalles en anneaux ; les tombes et le brûlé dans sa suie ; le cadran solaire au sol devant l'église (style brisé, la seule heure qu'il a jamais dite tracée par l'herbe morte). Buis et ifs morts : feuillage en paquets, blanchi côté soleil, vert dessous, crevé sur ses branches. Galeries : grandes dalles usées gris froid, plus claires vers le jardin, arcades appareillées, lierre, restes de tuiles à l'égout. La nécropole (`tools/art/rooms/necropolis.mjs`,
première zone ouverte, cuite par morceaux d'un écran) : caverne sous une voûte jamais vue, falaise nord, gouffre, terre
sombre semée d'os, allées de gravier, champs de croix et de stèles sur leurs buttes, mausolées, murs d'ossements au
sommet de crânes entassés, moignons de colonnes de roche, flaques de lune par les fissures de la voûte (froides, qui
ne brûlent pas) et la brèche où tombe l'Aube (dorée, qui brûle, liseré jaune) ; le camp de l'Ordre (tentes coniques,
bûcher, braseros, lanternes de l'Ordre dont la flaque brûle) ; chaque lieu son sol (2026-11-03) : mousse et croix au proche, poussière d'os pâle et fosses aux lèvres d'os au milieu nord, vieilles dalles et mausolées au milieu sud, cendre et charbon au loin, boue noire au puits (pourriture vert pâle), fondus sur des lisières déchirées ; pierres plates à liseré, vignettes cuites (gibet, ombres brûlées sous la brèche et vampire pieuté dans l'Aube, sanctuaire sous la lune, charnier, tombe rouverte, bûcher allumé, cage, reliquaire en cage, péage aux crocs, seau de sang) ; mêmes lumière, palette et post-production que les cryptes. Les catacombes (`tools/art/rooms/catacombs.mjs`, sous la nécropole, mêmes morceaux d'un écran) : roche creusée en lits, coups de pic en biais, suintements ; vue d'en haut, la roche est un noir à peine strié (son sommet), basse au bord sud des galeries pour ne jamais les cacher, haute là où sa face regarde la caméra ; faces d'ossuaire aux rangs de crânes, niches en arc aux crânes posés sur leur rebord, crânes tombés au pied ; sol par lieu : dalles usées (joints crasseux, éclats, fissures, dalles enfoncées où l'eau stagne) et lits d'ossements tassés dans les galeries, terre battue et éboulis dans les boyaux, crasse du nid (sang caillé, chiffons pourris, touffes de cheveux, lambeaux de chair), rive de roche mouillée et boue au lac, grandes dalles de l'Ordre à la prison (gravées, salpêtrées, grilles d'égout, anneaux et chaînes, cire, traînées de sang séché vers le reliquaire), sentier plus clair des patrouilles, flaques suintantes ; peu de lumière : bougies des patrouilles dans une niche sur trois, la lune par les puits (le fond du puits, la grande croisée, les eaux noires), braseros et lanterne de l'Ordre aux croisées et à la prison, pourriture phosphorescente vert pâle au nid, aux rats, dans la galerie basse ; le nid (amas de restes couvert de crânes, cadavres rongés, sang traîné), le lac noir, la prison dallée au médaillon gravé et le reliquaire de Vesna (cage de fer, coffre doré, cire rouge, signe du Rat en argent). Dans la nécropole, le puits (margelle ouverte, échelons, treuil) et le caveau (mausolée à pyramide de pierre, grille). Le reliquaire s'ouvre une fois (images cuites par-dessus le morceau : la porte de la cage pivote, les portes du coffre s'ouvrent sur le noir, les chaînes glissent, la cire se brise) ; la tour de la grille de l'arène est basse (elle cachait le sol du combat). Le refuge vécu (2026-11-04) : ses dalles usées comme celles des intérieurs ; le coin du Rongé, là dès la première nuit, à l'est du bassin (paillasse en tas bas : paille tassée, chiffons, peau pelée, la tache où il dort ; ses bouts de suif allumés, son écuelle, un os rongé, des côtes), le tapis rouge usé sous le coffre et ses bougies, des lignes de sang séché dans la vasque. Le refuge une fois Vesna libérée (`tools/art/refuge.gen.mjs --vesna`, l'état « rat » de la maquette) : son cercueil ouvert dans la crypte, son échoppe ouverte (étagères de bocaux, étal, lampe, tapis au signe du Rat), posés sur la première cuisson là où ils diffèrent.

**Flammes et mise en lumière** (2026-12-23, le refuge d'abord). Une bougie allumée a une vraie flamme : cinq texels de large au plus,
cœur clair, pointe rouille, qui change de forme à son rythme, vacille jusqu'à la braise de loin en loin et fume parfois ; une
bougie morte garde sa mèche noire et rien d'autre. Appliques et braseros : des langues de feu en boucle. Leur lumière reste cuite, avec ses ombres, et
respire à peine ; la flamme est dessinée dans le monde (`candles()` de `src/dark.ts`), donc cachée par ce qui passe devant. Aucun objet du
décor n'est peint « déjà éclairé » : le coffre et le lutrin sont cuits avec la salle ; seuls le héros, les PNJ et les ennemis le sont.
Un lieu éteint n'est pas noir : une nappe froide bleu ardoise, qui s'éteint vers les bords, laisse les silhouettes ; ce qui
se rallume est la seule tache chaude de l'image. Une seule à la fois : c'est elle que le joueur doit regarder.

**Maquettes** (`docs/maquettes/`). `tools/art/maquettes/` ne garde que les modules importés par les générateurs du jeu, et ceux des maquettes encore à choisir (`necropole/`, qui reprend `ennemis/run.mjs` et `ennemis/hero.mjs` ; `ronge/`) ;
les générateurs des maquettes archivées ont été retirés (2026-10-27), à reprendre dans l'historique git au besoin.

| Fichier | Statut |
|---|---|
| `grand-heros.png`, `grand-ecran.png` | direction retenue (l'écran : l'ancienne salle de torture d'essai, retirée) |
| `refuge-*.png`, `refuge2-*.png` | refuge validé |
| `a-encre-gothique.png`, `b-crasse-et-faim.png`, `c-clair-obscur.png` | pistes écartées (la B a donné l'éclairage) |
| `fx-a-sang*.png` | effets de combat retenus (sang artériel, gouttes, caillots ; `src/fx-blood.ts`) |
| `fx-b-*.png`, `fx-c-*.png` | pistes d'effets écartées (ombre, cendre) |
| `cloitre.png` | cloître validé (« plus clair dehors, moins d'arbres ») |
| `ennemis-*.png` | ennemis retenus (voir `docs/decisions.md`) |
| `boss-catacombes-*.png` | trois pistes pour le gardien des catacombes ; la Nourrice des goules est retenue, à redessiner |
| `boss-nourrice-*.png` | quatre variantes de la Nourrice (Araignée, Matrice, Sainte, Emmurée) ; **B, la Matrice, gardienne des catacombes** (`tools/art/matrice.gen.mjs`) ; A, l'Araignée, gardée pour un autre boss (`tools/art/nourrice.gen.mjs`) |
| `hud-*.png` | trois pistes de HUD sur deux captures (exploration ; boss et vie basse) : 1 Relique, 2 Chair, 3 Gravure, `hud-planche.png` côte à côte ; **2 « Chair » retenue** (`src/hud.ts`, pièces cuites par `tools/art/hud.gen.mjs` depuis `tools/art/maquettes/hud/chair.mjs`) ; Relique et Gravure gardées pour les menus à choisir |
| `titre-*.png`, `pause-*.png`, `options*.png`, `menus-planche.png` | menus : trois écrans titre (1 cercueil, 2 lune, 3 gravure), deux pauses (Relique, Gravure), les options (piste Relique) ; à choisir (générateur `tools/art/maquettes/menus/`) |
| `necropole-ennemis-*.png` | quinze ennemis proposés pour la nécropole (8 créatures, 7 hommes de l'Ordre), trois planches et deux écrans en situation, **à choisir** ; générateur `tools/art/maquettes/necropole/` (`make.mjs`) |
| `ronge-*.png` | trois propositions pour redessiner le Rongé (un homme qui fut vampire, accroupi ou voûté, à moitié goule) : 1 accroupi au bassin, 2 colporteur, 3 dans sa niche ; une planche chacune (repos, parler, bête, échelle, répliques), une capture du refuge chacune (`-scene.png`, le jeu lui-même, sa texture remplacée à la volée), `ronge-planche.png` côte à côte ; **à choisir** ; générateur `tools/art/maquettes/ronge/` (`make.mjs`) |

**À décider avec l'utilisateur** (aucune règle tant que ce n'est pas tranché) : palette commune des salles ; police des panneaux (le HUD et les mots au sol sont en IM Fell English italique, coupée au pixel de la vue).

## Archive : « Nuit de sang » (remplacée le 2026-10-21)

La direction précédente (Hyper Light Drifter, 480×270 affiché ×4, palette violette, sol cobalt, abîme magenta) n'est
plus celle d'aucune salle ni d'aucun personnage : salles peintes, ancien héros, goules en robe, arbalétrier et effets
qui la suivaient ont été supprimés (`docs/decisions.md`, 2026-10-21). Restent à ses couleurs la police des panneaux
(`src/font.ts`), les icônes des Dons du Rat et le panneau d'entraînement ; sa palette et ses règles restent lisibles
dans l'historique de ce fichier.
