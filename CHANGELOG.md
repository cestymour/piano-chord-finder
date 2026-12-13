# Historique des versions

Toutes les évolutions notables de Piano Chord Finder sont listées ici, de la plus récente à la plus ancienne.

Le format s’inspire de [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/) et les numéros suivent le [versionnage sémantique](https://semver.org/lang/fr/) : `MAJEUR.MINEUR.CORRECTIF`. Le numéro affiché dans les paramètres de l’application est celui du champ `version` de `package.json`, et chaque version publiée porte un tag git `vX.Y.Z`.

## [Non publié]

## [1.8.0] — 2026-12-13

### Ajouté

- **Soutenir le projet** : en bas des paramètres, un bouton « ♥ Soutenir le projet » ouvre une page de don PayPal. L’application reste gratuite.
- **Écran toujours allumé** : tant que l’application est affichée, le téléphone ne se met plus en veille (on joue sans toucher l’écran). Dès qu’on passe à une autre application ou qu’on verrouille le téléphone, la mise en veille habituelle reprend.

### Modifié

- **Paramètres plus compacts** : les réglages sont un peu plus resserrés, l’anneau de couleur est plus petit et le titre « Langue » disparaît (les drapeaux suffisent). Sur un téléphone couché, la fenêtre s’élargit et se partage en deux colonnes séparées par un trait (langue, son, thème et couleur à gauche ; réglages musicaux et bas de page à droite), si bien qu’elle tient presque toujours sans défiler. Quand la couleur par défaut est choisie, « Par défaut » s’encadre de couleur au lieu d’être tout grisé.
- **Dictionnaire** : le bouton « Altérés », qui déplie les accords altérés, a maintenant un cadre, pour qu’on voie que c’est un bouton. Quand on le touche, la grille se déplie en accordéon (et se replie de même), et la liste la suit en défilant pour la montrer en entier.

## [1.7.1] — 2026-12-13

### Modifié

- **Icône de l’application** (écran d’accueil du téléphone) : le dessin est un peu plus petit dans le carré, avec plus de marge autour, et les traits rejoignent les touches allumées sans laisser d’espace ; le logo animé de l’accueil suit le même dessin.

## [1.7.0] — 2026-12-13

### Modifié

- **Plus d’écran d’accueil à part** : l’accueil est désormais l’écran « Notes → Accord » lui-même, avant le choix d’une source. Il montre le logo et le nom de l’application, puis « Choisissez votre piano » et quatre ronds plus grands (Bluetooth, USB, Micro, et « Écran » pour jouer sur le clavier à l’écran ; sur deux lignes en portrait, sur une ligne en paysage) (« MIDI » en petit sous Bluetooth et USB, pour qu’on ne les confonde pas avec le Bluetooth audio ou un câble audio), sans les trois titres de partie : il tient sans défilement. Au lancement, le logo s’anime d’abord seul au milieu de l’écran, comme un écran de démarrage, puis glisse au milieu de la place au-dessus des ronds. Quand une source est choisie, on ne change pas de page : les gros ronds glissent en rapetissant jusqu’à leur place dans la ligne d’état, le titre s’efface vers le haut, le contour du rond « Écran » glisse vers le bas en s’élargissant jusqu’à devenir le cadre des touches, pendant que le clavier monte du bas et vient s’y loger ; le bouton retour fait l’inverse, les quatre ronds revenant ensemble. Le texte sous un rond (« Accès refusé »…) prend toute la largeur du rond, pour tenir sur une ligne.
- **Problèmes des sources affichés d’une seule façon** : les quatre ronds de l’accueil restent toujours visibles, et un problème ne s’affiche plus qu’à deux endroits, la petite ligne sous le nom du rond et une fenêtre. La petite ligne dit le problème précis, en orange (« Non compatible », « Accès refusé », « Aucun micro », « Échec de connexion », « Liaison perdue »…). Une source qu’on ne peut pas utiliser depuis l’appli (navigateur non compatible, accès refusé, aucun micro, micro avec un câble USB branché) a un rond gris à l’icône éteinte ; un toucher explique pourquoi, avec « Réessayer » quand un nouvel essai peut marcher. Un échec qui vient d’arriver s’explique une fois tout seul dans la fenêtre, et un toucher sur le rond réessaie. Plus de rond orange sur l’accueil, ni de message sous les ronds ; sur l’écran Piano, l’orange reste pour un vrai problème en cours (liaison perdue, échec).
- **« BÊTA » sous Micro** ; l’explication du mode (détection approximative, son de l’appli coupé, audio jamais envoyé) reste derrière le ⓘ du rond. Pendant son démarrage, le rond Micro palpite en couleur, comme le rond Bluetooth pendant la recherche, au lieu de passer au gris.
- **Revenir aux grands ronds** : sur l’écran Piano, un bouton (quatre petits ronds) au bout de la ligne d’état ramène à l’accueil et à ses grands ronds, comme le bouton retour ; les sources restent connectées.
- **Une croix pour fermer les petites fenêtres** : chaque fenêtre d’explication (et l’aide de la fenêtre de tonalité) a une croix en haut à droite ; un toucher en dehors la ferme toujours.

## [1.6.1] — 2026-12-11

### Modifié

- **Paramètres réorganisés** : sous les drapeaux, le son et le thème partagent une ligne, sans libellé (leurs icônes suffisent), puis vient la couleur d’accent, et enfin les réglages musicaux (altérations, notation des degrés, accords incomplets).
- **Carte de l’accord en paysage** : sur un téléphone couché, le nom de l’accord s’affiche en grand à gauche de la carte, sur toute sa hauteur, avec les notes et le type à sa droite (comme les autres possibilités), au lieu d’un petit nom au-dessus du tableau.
- **Historique et choix de la tonalité** : l’historique des degrés reste affiché à l’ouverture de la fenêtre de tonalité, mais s’efface dès qu’on y change quelque chose (tonique, mode, armure) ou qu’on joue une touche, puisqu’il ne correspond plus à la tonalité. Valider sans rien toucher le garde.

## [1.6.0] — 2026-12-09

### Ajouté

- **Gamme de la tonalité sur le clavier** : quand une tonalité est choisie, chaque touche de sa gamme porte une petite pastille numérotée par son degré (1 à 7), sur les touches blanches comme noires ; la tonique, « 1 », a une pastille pleine dans la couleur d’accent. En mineur, c’est la gamme mineure naturelle qui est marquée.

### Modifié

- **Changer de tonalité en un toucher** : une fois la tonalité choisie, le bouton « Tonalité » laisse la place à un bouton plus court en deux parties, « Do M | ✕ » (M pour majeur, m pour mineur : « Ré m »), ce qui laisse plus de place à l’historique des degrés. Un toucher sur « Do M » rouvre la fenêtre sur cette tonalité pour en changer, sans la désactiver ni effacer l’historique (avant, il fallait la désactiver puis la choisir à nouveau) ; un toucher sur ✕ désactive la tonalité. « Annuler » remet la tonalité d’avant l’ouverture.
- **Nom de la cadence en étiquette** : il n’a plus l’air d’un bouton (texte en couleur d’accent, fin contour, sans fond) et prend la hauteur des boutons de la barre du clavier.
- **Accueil plus accueillant** : le nom de l’application, « Piano Chord Finder », s’affiche en haut avec son logo (le même dessin que l’icône de l’application, dans la couleur d’accent choisie), « PIANO » en petit au-dessus de « Chord Finder ». Au lancement, l’écran se dévoile progressivement, dans l’ordre de lecture : les cinq touches du logo apparaissent blanches, puis Do, Mi et Sol s’enfoncent et s’allument l’un après l’autre comme un arpège, un trait partant de chaque touche au moment où elle s’allume, tous à la même vitesse : ceux du Do et du Mi se rejoignent au croisement au-dessus du Mi, puis celui du Sol les rejoint et monte jusqu’au point, qui apparaît à son arrivée ; chaque mot du nom apparaît avec sa touche (« Piano » avec le Do, « Chord » avec le Mi, « Finder » avec le Sol), puis chaque partie arrive d’un bloc, son titre avec ses boutons, à 0,7 seconde d’écart (connecter, écouter, puis le clavier à l’écran en dernier), pour qu’on lise les choix avant de toucher. Un toucher pendant l’animation affiche tout de suite l’écran entier. Elle ne se joue qu’une fois par lancement (pas au retour par le bouton retour), et pas du tout quand le système demande de réduire les animations.

## [1.5.1] — 2026-12-05

### Modifié

- **Dictionnaire plus lisible** : dans les grilles des types d’accords, chaque nom prend la plus grande taille qui tient dans sa case (M, m, 7, dim… nettement plus grands ; maj13 ou 7♯5♭9 gardent leur taille sur un téléphone étroit), sans changer la taille des cases. Les en-têtes des lignes et des colonnes (« 7e », « Triade », « dom »…) et les titres « Classiques » / « Altérés » sont aussi plus grands. Sur un petit téléphone, maj11, add11, madd9 ou 7sus4 ne sont plus coupés en « maj… » (un peu plus petits sur un écran de 320 px de large) ; seuls maj7♯5 et maj7♯11 le restent sur les écrans les plus étroits.
- **Petits textes agrandis**, sans changer la place qu’ils occupent : le type d’accord sous le nom (« Sixte majeure ») et « Autres possibilités », les mots dans les ronds de l’accueil (Bluetooth, USB, Micro, à la taille du rond) et « Autre piano », la barre au-dessus du clavier (Tonalité, Effacer, Renverser, « État fondamental »), le nom de la cadence (le plus grand qui tient dans la barre), les bulles d’explication ⓘ et l’état du piano (« Piano virtuel », « Aucun piano connecté »). Dans le dictionnaire, la ligne « m add » s’appelle maintenant « madd », comme la case madd9.
- **Boutons de la barre du clavier** : « Renverser » garde un libellé neutre, seul son contour est en couleur d’accent ; « Effacer » prend un contour en couleur d’accent dès qu’il y a quelque chose à effacer. Les boutons à contour d’accent (Renverser, Effacer, Tonalité quand sa fenêtre est ouverte) ont tous le même texte clair.
- **Moins de capitales espacées** : les boutons et les états (Tonalité, Effacer, Renverser, mots des ronds de l’accueil, « Autoriser le câble USB », « Piano virtuel » et les autres états du piano, « Jouez un accord… », messages Bluetooth et micro, titres des bulles ⓘ) s’écrivent comme les onglets, dans la police du système, en minuscules et sans espacement entre les lettres, ce qui permet de les écrire plus gros dans la même place. L’état du renversement (« État fondamental », « 1er renversement »…) aussi. Les petits titres de section (« Autres possibilités », « Classiques » / « Altérés ») gardent leurs capitales, moins espacées. Sur un téléphone en paysage, « Conectando… » (espagnol, portugais) tient maintenant dans le rond Bluetooth.

## [1.5.0] — 2026-12-05

### Ajouté

- **Tonalité et degrés en chiffres romains**, pour improviser en pensant « I – vi – IV – V » plutôt qu’en noms d’accords. Un bouton « Tonalité », dans la barre au-dessus du clavier (écran Piano), ouvre une fenêtre de choix : 12 toniques, majeur ou mineur (un interrupteur dont la pilule glisse sur le mot choisi), armure de 7♭ à 7♯ dessinée sur une portée (« 0♯/♭ » sans altération), ou simplement jouer la tonique (une note ; une note et sa tierce, ou un accord, qui donnent aussi le mode : Do-Mi pour Do majeur, Do-Mi♭ pour Do mineur) au piano, au clavier à l’écran ou au micro. Pendant ce choix, les cartes d’accord sont masquées, et l’accord joué pour choisir n’entre pas dans l’historique (les touches du clavier à l’écran se relèvent à l’ouverture et à la fermeture de la fenêtre). Une fois la tonalité choisie, chaque carte d’accord de l’écran Piano affiche son degré (« V7 », « ii7 », « viiø7 », « ♭VII ») à droite de la ligne du type d’accord, loin du nom (« F VI » se lisait « F6 ») : encadré sur la carte de l’accord joué, en petit sur les autres possibilités, en ambre s’il a des notes hors de la gamme. Le dictionnaire, où l’on ne choisit pas de tonalité, n’en tient pas compte. Les lectures de la gamme passent en premier parmi les possibilités, et en mode ♭/♯ les notes s’écrivent selon l’armure (G♯m en Mi majeur, et non A♭m ; C♭ en Do♭ majeur, comme l’armure). Un accord diminué hors de la gamme s’écrit comme la sensible du degré du dessus : C♯°7 en Do (♯i°7), et non D♭°7. En bas de la fenêtre, « Annuler » à gauche ferme sans tonalité ; une fois une tonique choisie, « ✓ Fa♯ majeur » à droite, qui prend toute la largeur restante et attire l’œil (petit rebond à chaque tonalité choisie, puis une onde lumineuse régulière, pour ne pas oublier que la fenêtre est ouverte), valide le choix, comme le bouton Tonalité. Toucher de nouveau la tonique choisie la désélectionne. Échap ou un toucher à côté ferment la fenêtre en gardant le choix. Fenêtre fermée, un toucher sur le bouton désactive la fonction ; la tonalité n’est jamais gardée en mémoire.
- **Historique et cadences** : juste à droite du bouton Tonalité, les derniers degrés joués (« ii7 → V7 → I »), et le nom de la cadence reconnue pendant quelques secondes : parfaite (V puis I, tous deux à l’état fondamental), imparfaite (avec un renversement, ou vii° → I), plagale, rompue, « 2-5-1 » (ii – V – I, en chiffres arabes pour ne pas répéter les degrés de l’historique), ou demi-cadence (arrêt sur V suivi d’un silence). L’accord d’arrivée doit avoir une tierce et une quinte juste (G7 → Cdim n’est pas une cadence parfaite), et la cadence rompue va vers un vi mineur (un VI majeur en mineur). Seuls les accords atteints en enfonçant une touche entrent dans l’historique : en relâchant un accord, les notes qui se lèvent un peu avant les autres ne laissent plus de « V5 » après le « V ». Un accord doit rester joué 0,3 s pour y entrer, et un accord posé lentement note par note (G5 → G → G7 en moins de 0,6 s entre deux étapes) ne compte qu’une fois, sous sa forme finale ; un ajout plus tardif (G tenu, puis la 7e) donne bien V puis V7. « Effacer » (bouton gris, avec une gomme ; l’icône seule sur un téléphone en portrait) vide d’un coup les touches du clavier à l’écran et l’historique.
- **Bouton retour du téléphone** (et « précédent » du navigateur) : il ferme d’abord la fenêtre ouverte (paramètres, Tonalité, explication ⓘ), puis revient à l’onglet précédent (Notes → Accord / Accord → Notes), puis à l’accueil ; sur l’accueil, un dernier retour quitte l’appli, comme avant. Revenir à l’accueil ne coupe pas le piano : son rond (Bluetooth, USB ou Micro) reste allumé et ramène à l’écran Piano, comme une note jouée sur le piano.
- **Réglage « Notation des degrés »** : Classique (en mineur, degrés comptés sur la gamme mineure : III, VI, VII) ou Jazz/pop (comptés depuis la gamme majeure de la tonique : ♭III, ♭VI, ♭VII).

### Modifié

- **Paramètres** : les choix Son, Altérations, Notation des degrés et Thème deviennent des interrupteurs en pilule, comme Majeur / Mineur dans la fenêtre Tonalité : l’option choisie est entourée d’une pilule qui glisse jusqu’à l’autre option quand on la touche. Les drapeaux des langues suivent le même principe, avec un rectangle arrondi qui glisse d’un drapeau à l’autre, d’une ligne à l’autre aussi, et une grille un peu plus compacte. Les 12 notes de la fenêtre Tonalité et du dictionnaire aussi : la note choisie est entourée d’un rectangle arrondi qui glisse jusqu’à la note touchée. Dans le dictionnaire, la sélection du type d’accord glisse de même d’une case à l’autre, par-dessus les cases vides, et d’une grille à l’autre (classiques ↔ altérés) ; les boutons de types gardent leur contour, sur fond transparent.
- **Onglets** « Notes → Accord » / « Accord → Notes » : les deux onglets partagent un rail en pilule, et la sélection glisse de l’un à l’autre, comme les interrupteurs des paramètres ; la roue crantée devient ronde.
- La phrase d’aide « Touchez les notes de l’accord » au-dessus du clavier laisse la place au bouton Tonalité et à l’historique.
- **Paramètres** : le ♭ des boutons d’altérations est un peu agrandi, pour paraître de la même taille que le ♯.
- **Accueil** : pendant la recherche et la connexion Bluetooth, le rond prend la couleur du thème et pulse (halo qui respire, icône qui tourne en battant) au lieu de passer au gris.
- **Autres possibilités** : le suffixe des accords et le liseré gauche des cartes passent de l’ambre à la couleur d’accent, et la basse d’un renversement (« /E ») prend le même gris que la lettre de l’accord. L’ambre reste réservé aux avertissements (degré hors de la gamme).
- **Écran d’attente** : l’emoji 🎹 devient une petite animation, une main droite, vue de la place du pianiste, qui joue Do-Mi-Sol plaqué puis arpégé, les touches enfoncées s’allumant dans la couleur d’accent (immobile si l’appareil demande de réduire les animations).

### Corrigé

- **« Aucun piano connecté »** s’affiche en gris, et non plus en ambre : au lancement, rien ne s’est mal passé. L’ambre et le rouge restent pour les vrais problèmes (accès refusé, connexion perdue, erreurs).
- **Renversements** : dans « C/E », la basse « /E » prend la couleur de l’accord au lieu de l’ambre, qui fait penser à un avertissement.

## [1.4.0] — 2026-12-04

### Ajouté

- **Altérations « ♭/♯ »**, le nouveau réglage par défaut (à côté de ♯ et ♭) : l’appli choisit l’écriture la plus naturelle. Chaque touche noire garde un nom fixe, le plus courant au piano (D♭, E♭, F♯, A♭, B♭), quel que soit le type d’accord : passer de majeur à mineur ne change plus la lettre. Les notes de l’accord s’écrivent simplement, sans double dièse ni double bémol, ni Mi♯, Si♯, Fa♭, Do♭ : Fdim7 se lit F A♭ B D, D♭m se lit D♭ E A♭. Les réglages ♯ et ♭ gardent l’orthographe théorique stricte.

### Modifié

- **Basse des renversements** : elle s’écrit comme dans le tableau des notes et sur la portée, quel que soit le réglage des altérations (Cm/E♭ et non plus Cm/D♯ en dièses, E/G♯ et non plus E/A♭ en bémols).

- **Nouveau nom : Piano Chord Finder** (anciennement InstantChordBT), puisque l’appli ne se limite plus au Bluetooth ni au MIDI. Le nom change dans l’onglet du navigateur, le manifest de la PWA (nom court « Piano Chord » sous l’icône) et les réglages. Les réglages déjà enregistrés (langue, thème, son, dernier piano Bluetooth…) sont conservés : ils sont recopiés au lancement vers les nouvelles clés `pianochordfinder.*`. L’adresse de l’application devient `…/piano-chord-finder/` avec le renommage du dépôt.

## [1.3.0] — 2026-12-02

### Modifié

- **Développement** : `npm run dev` montre l'appli telle qu'en production ; les outils de mise au point (moteurs micro en essai, durée d'analyse, mode simulation) passent sous `npm run debug`. Les boutons de choix du moteur micro sur l'écran Piano sont retirés.

- **Écran d'accueil** : les trois titres sont des invitations à agir (« Connectez votre piano », « Écoutez votre piano », « Jouez sur l'écran », qui remplace « Piano virtuel »). Chaque rond n'a plus qu'un mot (« Bluetooth », « USB », « Micro ») ; un piano Bluetooth déjà connu affiche « Bluetooth » et son nom (au lieu de « Reconnecter »), et le lien en dessous devient « Autre piano ». L'explication du micro (ⓘ) perd sa première phrase, inutile.
- **Écran Piano** : le bouton « Retour » laisse la place à trois ronds Bluetooth, USB et Micro, à droite de la ligne d'état. Chacun allume ou éteint sa source sans repasser par l'accueil ; la source active est en couleur. Le rond USB explique le branchement (ou, câble branché, nomme le piano). Une erreur Bluetooth ou micro s'affiche juste en dessous, et fermer le sélecteur Bluetooth sans choisir propose l'aide « Votre piano n'apparaît pas ? ». L'écran d'accueil s'affiche toujours au lancement, même avec un piano USB déjà branché (son rond se colore, comme l'onglet actif ; le toucher, ou jouer une note, mène à l'écran Piano), et plus jamais ensuite.
- **Micro et piano ne se mélangent plus** : allumer le micro coupe le piano Bluetooth, et un piano qui se connecte coupe le micro (qui l'entendrait et fausserait l'accord). Avec un câble USB branché, le rond Micro est grisé, et le toucher explique qu'il faut d'abord débrancher le câble.
- **Téléphone couché** : les onglets « Notes → Accord » et « Accord → Notes » ne sont plus tronqués ; ils gardent la largeur de leur texte et c'est le nom du piano, dans la ligne d'état, qui se raccourcit si besoin. Sur les écrans les plus étroits, les onglets perdent leur icône. La roue des paramètres passe juste après les onglets, comme en portrait. La ligne d'état n'a plus de cadre, et les ronds Bluetooth, USB et Micro y sont plus grands.

### Corrigé

- **Note manquante dans le tableau** : la note facultative non jouée, entre parenthèses, est placée dans la liste des notes à la même hauteur que sur la portée (juste au-dessus de la fondamentale). Avec un accord renversé, elle pouvait apparaître juste après la basse, comme s'il fallait la jouer une octave plus bas : Dm6/9/F sans La affiche maintenant Fa Ré (La) Si Mi, et non plus Fa (La) Ré Si Mi.

## [1.2.0] — 2026-12-02

### Ajouté

- **Thème clair** : nouveau réglage « Thème » dans les paramètres, avec trois choix : foncé (par défaut), clair, ou système (suit le réglage clair/foncé de l'appareil, même s'il change pendant l'utilisation). Le thème clair met les éléments choisis (onglet, fondamentale, boutons) en couleur pleine, avec un seul fond légèrement teinté de la couleur de l'application, sur lequel cartes, boutons et touches sont blancs ; les touches du clavier y sont bien blanches.
- **Couleur de l'application réglable** : un anneau de couleurs dans les paramètres change la couleur d'accent dans toute l'application (onglets, boutons, touches allumées, intervalles…). La luminosité est ajustée automatiquement pour rester lisible dans les deux thèmes, et un bouton « Par défaut » revient au turquoise.

### Modifié

- **Bouton « Piano virtuel »** de l'accueil : les touches Do, Mi et Sol sont allumées, dans la couleur de l'application, comme sur le logo.
- **Paramètres réorganisés** : d'abord la langue, puis la musique (son, altérations, accords incomplets), puis l'apparence (thème, couleur). Le son se règle avec deux boutons dessinés : haut-parleur barré (coupé) ou haut-parleur qui sonne (activé).
- **Onglets** : les icônes sont inversées, les touches allumées pour « Notes → Accord » et l'accord sur une portée pour « Accord → Notes ».

## [1.1.4] — 2026-11-28

### Modifié

- **Onglets** : plus hauts, libellés plus grands dans une police plus lisible, avec une icône dessinée (un accord sur une portée, des touches allumées) à la place des emoji (masquée sur petit écran pour que le texte tienne sur une ligne). Les deux onglets et la roue crantée sont trois boutons séparés, côte à côte et de même hauteur ; la roue reste entourée de turquoise tant que les paramètres sont ouverts.
- **Bouton « Accueil »** renommé « Retour », avec une flèche de retour.
- **Bouton « Piano virtuel »** de l’accueil plus haut, proportionné aux ronds au-dessus.

## [1.1.3] — 2026-11-27

### Modifié

- **Couleur de l’application** : le vert devient turquoise, la couleur du logo (boutons, touches allumées, lueurs).
- **Logo** : les trois touches de l’accord sont reliées par une barre qui monte vers un point, et le dessin laisse un peu plus de marge.

## [1.1.2] — 2026-11-27

### Modifié

- **Nouveau logo** : un clavier dont trois touches turquoise (un accord) se rejoignent en un anneau, sur un fond bleu nuit qui remplit toute l’icône (plus de double bord). Dans l’onglet du navigateur, une version simplifiée : le clavier seul.

## [1.1.1] — 2026-11-27

### Corrigé

- **Micro** : un accord relâché puis rejoué aussi fort (le même accord, ou un autre qui partage des notes avec lui) ne s’affichait plus, ou seulement en partie.

## [1.1.0] — 2026-11-26

### Ajouté

- **Micro (expérimental)** : nouvelle partie « Écoutez votre piano » sur l'accueil, pour un piano acoustique sans MIDI. Le micro de l'appareil écoute le piano et l'accord s'affiche comme avec un piano connecté (carte, portée, touches allumées sur le clavier). La ligne d'état indique « Micro », avec un petit vumètre. La détection analyse le spectre du son (légère et rapide). Toucher une touche du clavier à l'écran éteint les notes entendues par le micro, jusqu'au prochain accord joué. La détection est approximative : fiable surtout pour les triades et les accords de 7ᵉ dans le médium, plus fragile pour la basse et les renversements. Le son de l'appli est coupé pendant l'écoute (sur l'écran « Notes → Accord »), pour ne pas être capté. L'audio est analysé sur l'appareil et n'est jamais envoyé. Fonctionne aussi dans Safari (iPhone, iPad) et Firefox, qui n'ont ni Web Bluetooth ni, pour Safari, Web MIDI.

### Modifié

- **Accueil en trois parties** : « Connectez votre piano » (Bluetooth, câble USB), « Écoutez votre piano » (micro) et « Piano virtuel ». Le titre « Piano virtuel » remplace « Pas de piano connecté ? 👇 », et ses touches occupent tout le bouton. Sur un téléphone couché, les trois parties sont côte à côte.
- **Bouton « Accueil »** dans la ligne d'état, le même quelle que soit la source : il remplace « Déconnecter » (Bluetooth) et « Connecter un piano » (piano virtuel), arrête le micro, et ramène à l'accueil. Avec un piano branché en USB, on revient à l'écran Piano en touchant le rond « Câble USB » (qui affiche le nom du piano) ou en jouant une note.

## [1.0.0] — 2026-11-05

### Ajouté

- **Quatre nouvelles langues** : portugais, chinois (simplifié), japonais et coréen. Les drapeaux des paramètres sont maintenant sur 2 lignes de 4. En chinois, japonais et coréen, les notes sont nommées C D E… ; en portugais Dó Ré Mi…
- **Portée dans la carte de l'accord** (« Notes → Accord ») : à droite du nom, les touches jouées sont écrites sur une portée, en têtes noires sans hampe, avec leurs altérations. La clé suit l'accord : clé de sol, clé de fa, ou les deux pour un accord large. Les notes facultatives non jouées sont entre parenthèses, comme dans le tableau. Aussi dans la carte de « Accord → Notes », entre le nom de l'accord et le tableau des notes. Dans « Notes → Accord », masquée pour l'instant sur un téléphone couché.

### Modifié

- **Anglais par défaut** : l'application s'ouvre en anglais tant qu'aucune langue n'a été choisie (un choix déjà fait est conservé).
- **« Accord → Notes »** : les accords sont joués une octave plus haut, à partir du Do central (Do3) au lieu du Do2.
- **Drapeau espagnol** (paramètres) : bandes rouges à la bonne largeur (1/4, 1/2, 1/4 au lieu d'un recadrage qui les amincissait) et armoiries simplifiées.
- **« Accord → Notes » sur un téléphone couché** : les 12 fondamentales passent à gauche, sous la carte de l'accord, sur 2 lignes de 6 ; la colonne de droite est réservée aux types d'accords.

## [0.11.1] — 2026-11-05

### Corrigé

- **Notes sans accord** : quand on ajoute ou enlève une touche sans former d'accord, les notes affichées se mettent à jour tout de suite. Le court délai (0,25 s) ne sert plus qu'à garder un accord reconnu affiché le temps que les doigts se posent ou se lèvent.

## [0.11.0] — 2026-11-05

### Ajouté

- **Accord plaqué dans « Accord → Notes »** : retoucher le même accord le fait entendre plaqué (toutes les notes ensemble), puis de nouveau arpégé, et ainsi de suite.
- **Hors ligne** : les polices de l'appli sont gardées en cache, l'affichage reste le même sans connexion.

### Modifié

- **Son de piano** : un vrai piano enregistré (Salamander Grand Piano d'Alexander Holm, licence CC-BY, crédité dans l'ⓘ du réglage « Son ») remplace le son synthétisé. Les échantillons (~900 Ko) sont gardés en cache avec l'appli : le son marche hors ligne.
- **Paramètres** : les ⓘ ouvrent leur explication dans une fenêtre, comme sur l'écran d'accueil, au lieu de l'insérer sous le réglage.
- **Écran d'accueil** : les trois boutons (Bluetooth, câble USB, Piano virtuel) ont le même style, contour vert atténué et icône verte ; le vert franc vient au survol ou quand l'explication USB est ouverte.
- **Paysage** : les onglets et la ligne d'état du piano tiennent sur une seule ligne, pour laisser plus de hauteur au reste. Les onglets gardent la même largeur (moitié gauche) sur les deux écrans. La ligne d'état y est une pastille plus claire, séparée des onglets par un trait, pour bien distinguer les deux.
- **« Accord → Notes »** : boutons plus hauts, plus faciles à toucher, avec le contour vert de l'écran d'accueil, et noms des fondamentales en plus grand. Moins d'espace autour de la carte de l'accord. En paysage, les 12 fondamentales tiennent sur une ligne.
- **Clavier en paysage** : sur un téléphone couché, les touches gardent leur largeur du portrait ; on en voit donc davantage (environ 4 octaves au lieu de 3).
- **Ordinateur** : l'appli utilise la largeur de l'écran au lieu d'une colonne de téléphone. Le clavier entier est visible, les autres possibilités s'affichent à droite de l'accord principal (centré quand il est seul), et dans « Accord → Notes » les fondamentales sont à droite de la carte de l'accord, avec les grilles « Classiques » et « Altérés » côte à côte.
- **« Connecter un piano »** : survol vert discret au lieu du rouge, réservé à « Déconnecter ».

### Corrigé

- **Paysage** : la carte de l'accord principal n'a plus de petite barre de défilement ; le nom de l'accord s'adapte à la hauteur disponible et les espaces sont resserrés.
- **Accords en bémols** : le ♭ (ou ♯, 𝄪, 𝄫), dessiné dans une police plus haute, n'agrandit plus la carte de l'accord ; les boutons en dessous ne bougent plus d'un accord à l'autre.

## [0.10.0] — 2026-11-04

### Modifié

- **Écran d'accueil repensé** : le Bluetooth et le câble USB ont maintenant deux ronds verts de même taille, côte à côte (le câble USB a son symbole). En dessous, un grand bouton « Piano virtuel », avec un petit clavier dessiné, sous la question « Pas de piano connecté ? ».
- **Explications en fenêtre** : toucher le rond USB ou un ⓘ ouvre l'explication dans une fenêtre en haut de l'écran, sans rien décaler. Elle se ferme en touchant ailleurs (ou avec Échap).
- **« Votre piano n'apparaît pas ? »** : après avoir fermé la liste des appareils Bluetooth sans choisir, ce conseil n'est plus un message affiché en permanence, mais un discret ⓘ sur le rond Bluetooth.
- **« Clavier virtuel » devient « Piano virtuel »**, et son message d'attente « Jouez un accord au piano… ».
- **Bandeau d'état** : il garde la même hauteur avec ou sans le bouton « Connecter un piano ».

## [0.9.0] — 2026-11-04

### Corrigé

- **Renversements dans « Accord → Notes »** : chaque renversement met le degré suivant de l'accord à la basse et empile les autres notes au-dessus dans le même ordre (Dm9 : Ré Fa La Do Mi, puis Fa La Do Mi Ré, La Do Mi Ré Fa…). Avec les accords de 9e, 11e et 13e, les notes se mélangeaient, et après un tour complet on ne retrouvait pas la position de départ (le Dm9 revenait avec Ré Mi Fa La Do).

### Modifié

- **Onglets plus explicites** : « Piano » et « Accords » deviennent « Notes → Accord » (je joue des notes, l'appli trouve l'accord) et « Accord → Notes » (je choisis un accord, l'appli montre ses notes).
- **Dictionnaire en tableau** : les types d'accords sont rangés dans une grille, avec la famille en ligne (majeur, mineur, dominante, sus, diminué, augmenté…) et la note la plus haute en colonne (triade, 6e, 7e, 9e, 11e, 13e). On lit l'accord à l'intersection : la ligne « m » croisée avec la colonne 9e donne m9. Les accords altérés (7♭9, 7♯9, m7♭5…) ont leur propre tableau, accord de base en ligne et altération en colonne, replié sous « Altérés ▸ ». Les boutons ne répètent plus la fondamentale (`m7` au lieu de `C♯m7`, `M` pour l'accord majeur) et sont plus compacts.
- **Clavier moins haut** : le piano à l'écran prend un peu moins de place, sur les deux écrans, pour laisser plus de place au reste.

## [0.8.0] — 2026-11-04

### Modifié

- **Noms d'accords tout en dièses ou tout en bémols** : le réglage des altérations décide maintenant du nom de chaque accord sur touche noire. Avec les dièses, on lit toujours C♯, D♯, F♯, G♯, A♯ ; avec les bémols, toujours D♭, E♭, G♭, A♭, B♭. La basse d'un accord renversé suit la même règle (E/A♭ en bémols, D♯/G en dièses). Les notes du tableau gardent leur nom exact à partir de la fondamentale (la tierce de D♯ est Fa𝄪, celle de G♭m est Si𝄫).

## [0.7.1] — 2026-11-04

### Modifié

- **Affichage plus stable entre deux accords** : un accord reconnu s'affiche toujours tout de suite. Quand les touches enfoncées ne forment plus d'accord (doigts qui se posent ou se lèvent un à un), l'affichage précédent reste un quart de seconde avant de changer.

## [0.7.0] — 2026-11-03

### Ajouté

- **Nouveaux accords** reconnus et proposés dans le dictionnaire : m6/9, maj7♯5, dimM7 (diminué septième majeure), 7♯5♭9 et 7♯5♯9 (dominantes altérées), maj7♯11, 13♯11, 13♭9 et 7♭13.
- **Quinte facultative** aussi dans add9, madd9, 7sus4 et 9sus4 (Do Mi Ré donne Cadd9, Do Ré Fa Si♭ donne C9sus4), et **neuvième facultative** dans m11 (Do Mi♭ Fa Si♭ propose Cm11).
- **Câble USB autorisé à la demande** : la demande d'accès aux appareils MIDI ne s'ouvre plus au lancement. Un bouton « Autoriser le câble USB » la déclenche, et une fois l'accès accordé, le piano en USB est détecté tout seul aux lancements suivants.
- **Lecteurs d'écran** : l'accord joué est annoncé (par exemple « Cm, Mineur ») quand il change, une fois les doigts posés.

### Modifié

- **Coupure Bluetooth** : pendant la reconnexion automatique, l'écran Piano reste affiché (seule la ligne d'état indique la reconnexion) au lieu de revenir à l'écran de connexion.
- **Clavier virtuel sans piano** : la ligne d'état affiche simplement « Clavier virtuel », au lieu de « Connexion… » ou d'un message MIDI en rouge.
- **Navigateur sans Bluetooth** (iPhone, Firefox) : le gros bouton Bluetooth, inutilisable, est remplacé par le message « Bluetooth non disponible », et le clavier virtuel et le dictionnaire passent au premier plan.
- **Accords renversés mieux écrits** : quand la fondamentale peut s'écrire avec un dièse ou un bémol (F♯/G♭ majeur, D♯m/E♭m), l'écriture qui donne la basse la plus simple est gardée (E♭m6/C plutôt que D♯m6/B♯).
- **Écran de connexion** : le bouton « Dictionnaire d'accords » est retiré (le dictionnaire reste dans l'onglet Accords), et le bouton « Clavier virtuel » porte l'icône 🎹.
- **Dictionnaire** : la carte de l'accord choisi et les fondamentales restent affichées en haut ; seuls les types d'accord défilent dessous. Le titre « Fondamentale » est retiré.
- **Paramètres** : un bouton ⓘ après « Affichage des altérations » explique pourquoi des bémols restent affichés avec les dièses (et inversement) : dans un accord, chaque note garde son nom exact.
- **Nom de m6 corrigé** : « Mineur sixte » en français et « Menor con sexta » en espagnol (« sixte mineure » désigne un autre intervalle).

### Corrigé

- **Clavier virtuel** : plusieurs touchers très rapides ne désynchronisent plus le son et les touches allumées.
- **Reconnexion Bluetooth au lancement** : si le piano retrouvé par le navigateur refuse la première connexion, l'appli attend qu'il se signale (jusqu'à 10 s) puis réessaie, au lieu d'afficher tout de suite « Connexion impossible ».

## [0.6.1] — 2026-11-03

### Corrigé

- **Accord tenu conservé** : brancher ou débrancher un autre instrument MIDI n’efface plus l’accord en cours ni l’état de la pédale. Seules les notes du piano qui se déconnecte sont relâchées, et chaque piano a sa propre pédale de sustain.
- **Reconnexion Bluetooth plus fiable** : après une déconnexion puis une reconnexion rapides, une nouvelle coupure relance bien la reconnexion automatique (l’appli ne reste plus « connectée » sans recevoir de notes).
- **Piano Bluetooth libéré** : une connexion annulée (« Déconnecter » pendant la connexion) ou ratée ne garde plus le piano connecté en arrière-plan, ce qui empêchait d’autres appareils de s’y connecter.
- **Touches cliquées conservées** quand on touche l’onglet déjà affiché.
- **Son** : le clavier et le dictionnaire ne deviennent plus muets sur les anciens Safari (iOS).

## [0.6.0] — 2026-11-03

### Modifié

- **Écrans Piano et Clavier réunis** : il ne reste que deux onglets, Piano et Accords. Sans piano connecté, l’écran Piano propose toujours d’abord la connexion. Le bouton « Clavier virtuel » affiche le clavier à l’écran, et un bouton « Connecter un piano » dans la ligne d’état ramène à la connexion.
- **Clavier affiché avec un piano connecté** : les touches jouées sur le vrai piano s’allument à l’écran, avec le nom des notes. Le clavier défile tout seul vers les notes jouées. On peut aussi toucher le clavier à l’écran ; jouer sur le vrai piano efface les touches touchées.
- **Clavier de 88 touches** (au lieu de 3 octaves), ouvert sur la zone centrale, le reste par défilement. Le dictionnaire l’utilise aussi.
- **Écrans plus épurés** : les longues explications (câble USB, messages d’erreur Bluetooth, accords incomplets) sont remplacées par un message court suivi d’un bouton ⓘ qui affiche le détail.
- **Paramètres redessinés** : le son et les accords incomplets se règlent avec un interrupteur, dièses/bémols avec deux boutons accolés. En bas, sous un trait, la version, l’auteur (cestymour, lien vers le code sur GitHub) et la licence MIT.

## [0.5.0] — 2026-11-03

### Ajouté

- **Nom du piano connecté** dans la ligne d’état de l’écran Piano, avec l’icône Bluetooth quand il est connecté directement (à la place de « MIDI connecté »).
- **Bouton « Déconnecter »** pour le piano Bluetooth, dans la ligne d’état.
- **Reconnexion automatique** : si la liaison Bluetooth se coupe (piano éteint, trop loin), l’application réessaie seule pendant une vingtaine de secondes. Ensuite, le bouton propose « Reconnecter » avec le nom du piano, sans repasser par la liste des appareils, et un lien « Connecter un autre piano ».
- À la réouverture de l’application, le dernier piano Bluetooth est proposé directement, si le navigateur le permet.
- **Connexion par câble USB expliquée** sur l’écran de connexion : le piano branché en USB est détecté tout seul (sur téléphone, avec un adaptateur USB OTG).

### Modifié

- L’écran sans piano s’intitule « Connectez votre piano » et présente les deux moyens : Bluetooth et câble USB.
- **Messages d’erreur utiles** à la place de « Erreur de connexion Bluetooth. » : piano absent de la liste, Bluetooth désactivé, accès refusé, piano déjà connecté ailleurs. Même chose pour l’accès MIDI refusé ou un navigateur qui ne gère pas le MIDI par câble (iPhone, iPad).
- Les ports MIDI virtuels du système (« Midi Through » sous Linux) ne comptent plus comme un piano connecté.
- Débrancher le câble USB relâche les notes en cours, comme une coupure Bluetooth.
- Le bouton Bluetooth s’affiche même si la demande d’autorisation MIDI du navigateur reste sans réponse.

## [0.4.0] — 2026-11-03

### Ajouté

- **Quinte facultative** : les accords de 7e et au-delà sont reconnus sans leur quinte juste, comme on les joue souvent (Do Mi Si♭ donne `C7`). Les accords de 13e se reconnaissent aussi sans leur 9e (et sans leur 11e pour `m13`), par exemple Do Mi Si♭ La.
- Les notes facultatives non jouées restent affichées sous le nom de l’accord, atténuées et entre parenthèses : un G7 joué sans ré montre quand même « (Ré 5) ».
- **Réglage « Accords incomplets »** dans les paramètres (Oui par défaut). Sur « Non », un accord n’est reconnu que si toutes ses notes sont jouées, comme avant. Le choix est mémorisé pour les ouvertures suivantes.
- **Nouveaux types d’accords** : `7♭9`, `7♯9`, `7♯11`, `9sus4`, `add11` et `mM9`, reconnus au piano et proposés dans le dictionnaire.
- **Pédale de sustain** : les notes tenues par la pédale comptent pour l’accord jusqu’à ce qu’on la relève (câble et Bluetooth).

### Modifié

- **Orthographe exacte des notes** : chaque note d’un accord est écrite par rapport à sa fondamentale. Fa mineur s’écrit Fa La♭ Do même en mode dièses, Mi augmenté Mi Sol♯ Si♯, Do diminué 7 Do Mi♭ Sol♭ Si𝄫.
- **Nom de la fondamentale selon l’usage** : sur une touche noire, l’accord prend le nom de la tonalité qui a le moins d’altérations (`B♭`, `E♭`, `A♭`, `D♭` en majeur ; `C♯m`, `F♯m`, `G♯m`, `B♭m` en mineur). Le réglage dièses/bémols décide des cas d’égalité (`F♯`/`G♭`, `D♯m`/`E♭m`) et du nom des notes hors accord.
- Dans le dictionnaire, les boutons de fondamentale suivent le type d’accord choisi (`D♭` en majeur, `C♯` en mineur).
- Les touches enfoncées du clavier portent leur nom dans l’accord (Si♯ et non Do dans Mi augmenté).
- **Intervalles** : le tableau des notes affiche les extensions comme dans le nom de l’accord (`9`, `11`, `13`, `♯9`…, et non `2`, `4`, `6`) et la septième diminuée `𝄫7`, aussi bien au piano que dans le dictionnaire.
- **Accord non reconnu** : un point par touche enfoncée remplace le « ? » (`.`, `..`, `...`, jusqu’à ce qu’un accord soit reconnu).
- Les accords `13` et `maj13` ne contiennent plus de 11e juste, qui frotte contre la tierce et que l’on ne joue pas.

## [0.3.0] — 2026-11-03

### Ajouté

- **Son de piano sur le clavier virtuel** : enfoncer une touche joue la note, la relâcher l’étouffe, et « Effacer » coupe toutes les notes. Le son est synthétisé par le navigateur (Web Audio), sans aucun fichier audio à télécharger.
- **Son dans le dictionnaire d’accords** : choisir une fondamentale, un type d’accord ou un renversement fait entendre l’accord en arpège, du grave à l’aigu.
- Chaque touche brille brièvement au moment où sa note sonne (clavier virtuel et dictionnaire).
- **Réglage « Son »** dans les paramètres (🔊 / 🔇) pour couper le son de l’application. Le choix est mémorisé pour les ouvertures suivantes.

## [0.2.0] — 2026-11-03

### Ajouté

- **Application en quatre langues** : français (par défaut), anglais, allemand et espagnol, au choix dans les paramètres par un drapeau. Le choix est mémorisé pour les ouvertures suivantes. Les drapeaux sont dessinés en SVG, car les emoji drapeaux ne s’affichent pas sous Windows.
- Tous les textes sont traduits : interface, messages Bluetooth, types et familles d’accords, renversements.
- Noms de notes selon l’usage de chaque langue : Do Ré Mi (français), Do Re Mi (espagnol), C D E (anglais), C D E … A B H (allemand). Numéro d’octave du Do central : Do3 en français et en espagnol, C4 en anglais et en allemand.
- En allemand, les symboles d’accords écrivent le si « H » et le si bémol « B » (`Hmaj7`), comme le tableau des notes.

### Modifié

- L’onglet Piano affiche l’emoji 🎹 au lieu du voyant MIDI coloré. L’état de la connexion reste affiché sur l’écran Piano.
- La page HTML est déclarée en français, et la langue du document suit la langue choisie.
- Textes gris plus clairs, pour être plus lisibles sur le fond noir : titres de rubriques et indications, ainsi que les textes secondaires (onglets non sélectionnés, boutons, choix du dictionnaire).
- Sur l’écran Piano, les deux boutons « Clavier virtuel » et « Dictionnaire d’accords » ont la même largeur (côte à côte, ou l’un sous l’autre sur écran étroit).

### Corrigé

- Libellé français « Neuvième ajouté » corrigé en « Neuvième ajoutée ».
- Les symboles ♯ et ♭ des paramètres étaient affichés trop bas dans leur bouton ; ils sont maintenant centrés.

## [0.1.0] — 2026-11-03

Première version numérotée. Elle regroupe tout ce qui a été développé depuis le début du projet.

### Détection d’accords

- Reconnaissance instantanée des accords joués : triades, power chords, accords suspendus, de 6te, 7e, 9e, 11e et 13e.
- Correspondance stricte : toutes les notes de l’accord doivent être jouées, et une note en trop annule l’identification.
- Renversements en notation slash (`C/E`).
- Accord le plus probable en grand, avec jusqu’à trois autres lectures possibles.
- Tableau des notes et de leurs intervalles par rapport à la fondamentale.
- Carte « Accord non reconnu » quand les notes jouées ne forment aucun accord connu.
- Classement : un accord à l’état fondamental passe avant un renversement qui utilise les mêmes notes (Do Mi Sol La avec Do à la basse donne `C6`, et non `Am7/C`).

### Connexion du piano

- Par câble (Web MIDI) : toutes les entrées MIDI du système sont écoutées automatiquement.
- En Bluetooth LE MIDI (Web Bluetooth), avec décodage direct des paquets pour les systèmes qui n’exposent pas l’instrument en MIDI (notamment Chrome sous Windows).
- L’application s’ouvre toujours sur l’écran Piano. Sans piano connecté, un grand bouton de connexion Bluetooth est proposé, avec des raccourcis vers le clavier virtuel et le dictionnaire.

### Clavier virtuel

- Clavier de 3 octaves à l’écran pour composer un accord sans piano : 2 octaves visibles en portrait avec défilement, les 3 en paysage et sur ordinateur.

### Dictionnaire d’accords

- Sens inverse de la détection : on choisit une fondamentale et un type d’accord, et ses notes s’allument sur le clavier.
- Extensions (9e, 11e, 13e) placées au-dessus de l’octave, comme on les joue.
- Bouton « Renverser » pour passer d’un renversement à l’autre ; le clavier défile tout seul si une note sort de l’écran.

### Interface

- Navigation par trois onglets : Piano, Clavier, Accords.
- Paramètres (roue crantée) : affichage des altérations en dièses (♯) ou en bémols (♭) dans toute l’application, choix mémorisé ; numéro de version.
- Vrais symboles ♯ et ♭ partout, y compris dans les noms d’accords (`C♯m7♭5`).
- Mise en page adaptée au portrait et au paysage.
- Application installable (PWA).
- Déploiement automatique sur GitHub Pages à chaque mise à jour de la branche `main`.

[Non publié]: https://github.com/cestymour/piano-chord-finder/compare/v1.8.0...HEAD
[1.8.0]: https://github.com/cestymour/piano-chord-finder/compare/v1.7.1...v1.8.0
[1.7.1]: https://github.com/cestymour/piano-chord-finder/compare/v1.7.0...v1.7.1
[1.7.0]: https://github.com/cestymour/piano-chord-finder/compare/v1.6.1...v1.7.0
[1.6.1]: https://github.com/cestymour/piano-chord-finder/compare/v1.6.0...v1.6.1
[1.6.0]: https://github.com/cestymour/piano-chord-finder/compare/v1.5.1...v1.6.0
[1.5.1]: https://github.com/cestymour/piano-chord-finder/compare/v1.5.0...v1.5.1
[1.5.0]: https://github.com/cestymour/piano-chord-finder/compare/v1.4.0...v1.5.0
[1.4.0]: https://github.com/cestymour/piano-chord-finder/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/cestymour/piano-chord-finder/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/cestymour/piano-chord-finder/compare/v1.1.4...v1.2.0
[1.1.4]: https://github.com/cestymour/piano-chord-finder/compare/v1.1.3...v1.1.4
[1.1.3]: https://github.com/cestymour/piano-chord-finder/compare/v1.1.2...v1.1.3
[1.1.2]: https://github.com/cestymour/piano-chord-finder/compare/v1.1.1...v1.1.2
[1.1.1]: https://github.com/cestymour/piano-chord-finder/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/cestymour/piano-chord-finder/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/cestymour/piano-chord-finder/compare/v0.11.1...v1.0.0
[0.11.1]: https://github.com/cestymour/piano-chord-finder/compare/v0.11.0...v0.11.1
[0.11.0]: https://github.com/cestymour/piano-chord-finder/compare/v0.10.0...v0.11.0
[0.10.0]: https://github.com/cestymour/piano-chord-finder/compare/v0.9.0...v0.10.0
[0.9.0]: https://github.com/cestymour/piano-chord-finder/compare/v0.8.0...v0.9.0
[0.8.0]: https://github.com/cestymour/piano-chord-finder/compare/v0.7.1...v0.8.0
[0.7.1]: https://github.com/cestymour/piano-chord-finder/compare/v0.7.0...v0.7.1
[0.7.0]: https://github.com/cestymour/piano-chord-finder/compare/v0.6.1...v0.7.0
[0.6.1]: https://github.com/cestymour/piano-chord-finder/compare/v0.6.0...v0.6.1
[0.6.0]: https://github.com/cestymour/piano-chord-finder/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/cestymour/piano-chord-finder/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/cestymour/piano-chord-finder/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/cestymour/piano-chord-finder/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/cestymour/piano-chord-finder/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/cestymour/piano-chord-finder/releases/tag/v0.1.0
