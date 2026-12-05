# TODO — évolutions prévues

## Mode micro : reconnaître les accords d'un vrai piano acoustique

**Statut :** publié en **1.1.0** (marqué « expérimental »), avec le moteur A5 seul en production. Les essais sur piano numérique (mode simulation, `npm run debug`, puis `node scripts/sim-analyze.mjs`) ont mené le moteur A jusqu'à la version 5, moteur par défaut : un seul rond « Micro » sur l'accueil ; en production, seul A5 est accessible. Le moteur B (pas meilleur que A sur ces enregistrements), les anciennes versions de A et la durée d'analyse ne sont visibles qu'avec `npm run debug`, dans la ligne d'état pendant l'écoute. Fait : le moteur A (`src/micChroma.js`), le moteur B (`src/micBasicPitch.js`, modèle chargé par `src/micBasicPitchModel.js`), la capture commune (`src/micCapture.js`), le suivi commun (`src/micTracker.js`), le hook `src/useMicrophone.js` et toute l'intégration (statut avec vumètre et durée de chaque analyse, son coupé pendant l'écoute, textes `mic.*` dans les 8 langues, tests sur signaux synthétiques, et le vrai modèle B exécuté dans les tests). Reste à faire :

1. **Essais sur un vrai piano acoustique**, en production avec A5 (protocole plus bas), et avec B via `npm run debug` si l'occasion se présente. Les seuils ont été réglés sur des signaux synthétiques puis sur un piano numérique capté par le micro d'un ordinateur : ils devront peut-être bouger (`MIN_FUNDAMENTAL`, `GHOST_RATIO`, `MATCH_CENTS` dans `micChroma.js` ; `BASIC_PITCH_TRACKER`, `EDGE_FRAMES`, `READ_FRAMES` dans `micBasicPitch.js` ; `onSalience`, `offSalience`, `enterDb`, `gateDb` dans `micTracker.js`). La durée affichée à côté du vumètre sert à juger la charge de calcul (moteur B : environ 1,7 s par analyse dans un navigateur sans carte graphique ; inconnue sur un vrai téléphone).
2. **Enregistrements WAV** du piano droit, à ajouter aux tests dès qu'il y en a.
3. **Moteur B trop lent sur téléphone ?** Pistes : le backend WASM de TensorFlow.js (`@tensorflow/tfjs-backend-wasm`, souvent plus rapide que WebGL sur mobile pour un petit modèle, mais ses fichiers `.wasm` sont à servir et à mettre en cache), ou espacer les analyses (`minIntervalMs`). Quand les analyses sont espacées de plus de 300 ms, le suivi affiche déjà une lecture sans attendre sa confirmation (`slowFrameMs`).
4. **Accords peu fiables** (9, 11, 13, altérés) : décision reportée après les essais (rien de filtré pour l'instant).
5. **Une fois le moteur choisi** : supprimer l'autre moteur, les anciennes versions de A (`version` de `createChromaEngine`), le sélecteur de moteur de la ligne d'état, le mode simulation, la durée d'analyse de `MicLevel` et la clé `mic.computeTime`  ; si A est gardé, retirer aussi TensorFlow.js, le modèle et ses règles de cache dans `vite.config.js`. Puis retirer la mention « expérimental » si les essais sont bons.

Écart avec le plan ci-dessous : le moteur A ne fait pas un simple chroma. Il estime des notes (somme des harmoniques, puis retrait de ceux de chaque note retenue), et c'est le suivi qui replie en classes de hauteur et garde la note la plus grave comme basse. Le grave est analysé sur environ 340 ms, le reste sur les 170 ms les plus récentes.

### Idée à étudier plus tard : étalonnage sur le piano de l'utilisateur

Pas décidé, ne pas développer pour l'instant. Proposer, micro allumé, de jouer quelques notes demandées une à une (par exemple La1, Do3, Mi4… en notation française), et mesurer pour chacune la fréquence réelle de la fondamentale et de ses harmoniques. On en déduirait les réglages propres à cet instrument : écart d'accord (au lieu du recalage automatique), inharmonicité des cordes selon le registre (où chercher chaque harmonique), timbre (force relative des harmoniques, utile pour le retrait des harmoniques et les fantômes), niveau du micro (seuils de silence). Résultat enregistré dans `localStorage`, avec un bouton pour refaire l'étalonnage. À évaluer après les essais : le gain doit justifier une étape de plus pour l'utilisateur.

### Objectif

Ajouter une **3ᵉ source de notes** : le micro de l'appareil écoute un piano acoustique (piano droit, sans sortie MIDI) et l'appli en déduit l'accord joué. Ce mode **s'ajoute** au Bluetooth et à l'USB/MIDI et ne les remplace pas : l'utilisateur choisit sa source.

L'exactitude dans l'extrême grave et l'extrême aigu n'est pas prioritaire : ces notes servent peu pour les accords. On vise le registre central, en gros de Mi1 à Do5 (MIDI 40 à 84, E2 à C6 en notation anglaise).

### Pourquoi c'est faisable

- **Navigateur :** `navigator.mediaDevices.getUserMedia({ audio })` et la Web Audio API (`AudioContext`, `AnalyserNode` ou mieux un `AudioWorklet`). Il faut un contexte sécurisé, déjà exigé par l'appli. Contrairement à Web MIDI et Web Bluetooth, ça marche **aussi sur Safari et iOS** : le mode micro ouvrirait l'appli aux iPhone.
- **Architecture :** le micro devient une source de plus dans `pianoSources` (clé `"mic"`), qui appelle `handleNoteOn` / `handleNoteOff` (et `onRelease` quand on coupe le micro), comme `useMIDI` et `useBluetoothMIDI`. `identifyChords`, les cartes, la portée, `DISPLAY_HOLD_MS` et `ChordAnnouncer` restent inchangés.
- Tout le traitement reste **local** dans le navigateur. Aucun son ne part sur le réseau, ce qu'il faudra dire dans le texte d'aide (ⓘ).

### Difficultés connues

1. **Harmoniques.** Un Do produit aussi un Sol (3ᵉ harmonique) et un Mi (5ᵉ harmonique) : une note seule peut ressembler à un accord majeur. Il faut atténuer les harmoniques, ou laisser un modèle appris s'en charger.
2. **Résolution dans le grave.** Deux notes voisines ne sont séparées que de 1,6 Hz (La0) à environ 5 Hz (Mi2). Les distinguer demande une longue fenêtre d'analyse, donc de la latence. C'est le principal risque pour la **basse**, et donc pour les renversements (`C/E`).
3. **Piano droit.** Accord souvent approximatif (prévoir une tolérance de ± 30 à 50 cents, voire un recalage automatique du La de référence), cordes inharmoniques (harmoniques aigus décalés vers le haut), son qui décroît vite.
4. **Fin des notes.** Le micro ne voit ni le relâchement des touches ni la pédale. Il faut décider quand une note « s'arrête » : seuil d'énergie avec hystérésis, plus une attaque nouvelle qui remplace l'accord précédent.
5. **Environnement.** Micro de téléphone, écho de la pièce, voix, bruit.
6. **Rétroaction.** Le son de piano de l'appli (`pianoSound.js`) ne doit pas être capté. Couper la lecture tant que le micro écoute, ou au minimum ne pas jouer le clavier virtuel dans ce mode.
7. **Traitements du navigateur.** Demander `echoCancellation: false`, `noiseSuppression: false` et `autoGainControl: false` : sinon le navigateur traite la musique comme du bruit et la déforme.

### Fiabilité attendue (à confirmer sur le terrain)

| Ce qui est joué | Fiabilité probable |
|---|---|
| Triades (C, Am, G…) en position fondamentale, registre central | Bonne |
| Accords de 7ᵉ | Correcte |
| Renversements, basse | Fragile |
| 9, 11, 13, accords altérés | Peu fiable |

### Deux approches : coder les deux, puis choisir sur le terrain

On ne sait pas d'avance laquelle tiendra dans la réalité : latence, exactitude, poids, consommation sur mobile. **On implémente les deux derrière une même interface**, avec un réglage (au moins en phase de test) pour passer de l'une à l'autre, puis on décide après des essais en conditions réelles sur un vrai piano droit. Il est possible que l'une des deux ne marche pas du tout ; on la retirera alors.

Interface commune proposée : un module sans React (comme `chords.js`) qui reçoit des blocs audio et renvoie à intervalles réguliers `{ notes: Set<midi>, confidence }`, ou `{ pcs, bass, confidence }` converti ensuite en notes MIDI. Le hook `useMicrophone` compare avec l'état précédent et émet les note on / note off.

#### Approche A — chromagramme (traitement du signal classique)

Principe :
1. Fenêtre de Hann et FFT sur l'audio du micro (taille 8192 à 16384 échantillons à 44,1 ou 48 kHz, donc 170 à 340 ms ; recouvrement de 50 à 75 % pour rafraîchir toutes les 50 à 100 ms). Variante : une transformée à Q constant (CQT), qui donne directement une case par demi-ton.
2. Recherche des pics du spectre, avec interpolation parabolique pour affiner la fréquence. On se limite au registre utile (MIDI 40 à 84 environ).
3. Atténuation des harmoniques : pour chaque pic candidat, retirer l'énergie attendue à 2f, 3f, 4f, 5f (ou méthode du produit spectral).
4. Repliement en **12 classes de hauteur** (le chroma), normalisation, lissage dans le temps.
5. Seuil : une classe compte comme jouée au-dessus d'une fraction de la classe la plus forte.
6. **Basse :** le pic fondamental fiable le plus grave donne la note de basse.
7. Conversion en notes MIDI pour `identifyChords` : la basse, puis chaque autre classe placée dans l'octave au-dessus. `identifyChords` réduit déjà tout en classes de hauteur et ne garde que la note la plus grave pour la notation `/basse`. Une variante plus directe serait une fonction `identifyChordsFromPcs(pcs, bassPc)` dans `chords.js`.

Avantages : léger (rien à télécharger), rapide, entièrement testable avec des signaux synthétiques, code sous notre contrôle.
Inconvénients : sensible aux harmoniques et au timbre ; l'octave est perdue (seule la basse est estimée) ; réglage empirique des seuils.

#### Approche B — modèle appris (transcription par machine learning)

Principe : un réseau de neurones qui transcrit l'audio en notes MIDI (hauteur, début et fin de chaque note), exécuté dans le navigateur avec TensorFlow.js.

Candidats (licences, poids et compatibilité à vérifier avant de choisir) :
- **Basic Pitch** (Spotify, paquet npm `@spotify/basic-pitch`) : polyphonique et générique, modèle léger (quelques Mo), entrée à 22 050 Hz. **Point à vérifier en premier :** il traite l'audio par blocs de quelques secondes, ce qui ne convient pas au temps réel. Mesurer la latence obtenue avec des blocs courts et glissants.
- **Onsets and Frames** (Magenta.js) : entraîné spécifiquement sur le piano, donc probablement plus précis sur ce timbre, mais plus lourd et plus gourmand en calcul.

Avantages : gère bien mieux les harmoniques et la polyphonie ; donne de vraies notes MIDI, octave comprise, directement utilisables par `identifyChords` (basse et renversements compris).
Inconvénients : plusieurs Mo à télécharger (à précacher dans le service worker pour le hors-ligne : ajouter l'extension des fichiers du modèle à `workbox.globPatterns` et vérifier `maximumFileSizeToCacheInBytes`) ; calcul plus lourd sur téléphone (batterie, chauffe) ; latence potentiellement élevée ; dépendance externe. À charger à la demande dans un bloc séparé, comme VexFlow avec `loadVexFlow`.

### Intégration dans l'appli

- **Choix de la source :** sur l'écran de connexion (`ConnectScreen`), un 3ᵉ bouton rond « Micro » à côté de Bluetooth et USB, dans le même style (contour vert discret `--accent-line`). Une fois le micro actif, `ConnectionStatus` affiche « Micro » avec un bouton pour l'arrêter, comme « Déconnecter » en Bluetooth.
- **Hook `useMicrophone`** (dans `App.jsx` ou un fichier à part) : statuts du type `idle | prompt | listening | denied | unsupported | error`. La demande d'autorisation se fait sur un geste de l'utilisateur, comme « Autoriser le câble USB ». On suit `navigator.permissions.query({ name: "microphone" })` là où c'est disponible.
- **Réglage du moteur** (A / B) dans `SettingsDialog`, au moins pendant la phase de test ; on le retirera une fois le choix fait. Éventuellement un réglage de sensibilité (seuil).
- **Indicateur de niveau** (petit vumètre) pour voir que le micro entend bien, ce qui aidera aussi au diagnostic.
- **Pas d'accords incertains :** n'envoyer de notes que si la confiance dépasse un seuil. Pour ce mode, envisager de limiter l'affichage aux familles fiables (triades, 7ᵉ) ou de signaler « détection approximative ».
- **Textes courts avec détails derrière ⓘ** (règle de l'appli) : clés `mic.*` à ajouter dans les **8 langues** de `i18n.js` (bouton, statuts, refus, aide expliquant les limites et que l'audio reste sur l'appareil).
- Mettre à jour `CLAUDE.md` (architecture) et `CHANGELOG.md` (`[Non publié]`) au moment de l'implémentation.

### Tests

- **Tests unitaires (Vitest)** pour la partie pure : repérage des pics, atténuation des harmoniques, chroma, conversion en notes MIDI, sur des signaux synthétiques (sinusoïdes plus harmoniques, accords générés, léger désaccord).
- **Enregistrements réels** du piano droit (fichiers WAV courts : notes seules, triades, 7ᵉ, renversements, avec et sans pédale) rejoués dans les deux moteurs, pour comparer hors navigateur et éviter les régressions.

### Protocole d'essai grandeur nature (pour choisir A, B ou les deux)

Sur le vrai piano droit, avec le téléphone et avec l'ordinateur :
1. Jouer une liste fixe d'accords (triades majeures et mineures sur plusieurs fondamentales, 7ᵉ, quelques renversements, quelques 9ᵉ), dans le registre central puis plus grave.
2. Pour chaque moteur, noter : **taux d'accords justes**, **latence** ressentie entre l'attaque et l'affichage, **stabilité** (pas de clignotement entre deux accords), comportement avec la pédale, avec du bruit de fond (voix, pièce qui résonne), et charge sur le téléphone (fluidité, chauffe, batterie).
3. Décider : garder A, garder B, ou garder les deux (par exemple A par défaut et B en option « précis mais plus lourd »). Supprimer ce qui ne marche pas.

## Renommage en « Piano Chord Finder » : il reste deux étapes à la main

**Statut :** le code, la PWA, les textes, les clés `localStorage` (avec migration) et la doc sont renommés. Reste :
1. **Renommer le dépôt GitHub** en `piano-chord-finder` (Settings → General → Repository name), **avant de fusionner dans `main`** : le `base` de production vaut déjà `/piano-chord-finder/`, donc un déploiement avant le renommage casserait l'URL de Pages. Pas de redirection à prévoir, l'appli n'a pas encore d'utilisateurs. Mettre ensuite à jour le `remote` local (`git remote set-url origin …`).
2. **Vérifier** la disponibilité du nom (autres applis, stores, domaine) avant de publier.

## Degrés en chiffres romains et cadences (pour improviser)

**Statut :** conception validée, rien de développé. Coder l'étape 1, l'essayer au piano, puis l'étape 2.

### Objectif

En improvisation, on pense en **degrés** (« I – vi – IV – V », « ii – V – I ») plutôt qu'en noms d'accords. L'appli dit aujourd'hui « G7 », pas « c'est le V7 de Do ». On ajoute :
1. une **tonalité** choisie par l'utilisateur ;
2. le **degré** de l'accord joué dans cette tonalité, en chiffres romains ;
3. un **historique** des derniers degrés et la reconnaissance des **cadences**.

La tonalité n'est **jamais gardée en mémoire** : la fonction est désactivée à chaque lancement, et chaque nouvelle activation repart d'un choix vide. Désactivée, l'appli se comporte comme aujourd'hui.

### Rappel de théorie (ce que le code doit appliquer)

- Le chiffre romain donne la **fondamentale** de l'accord, comptée depuis la tonique : en Do, Sol = V. Le type d'accord n'entre pas dans le chiffre ; il s'écrit par la casse et un suffixe.
- **Casse :** majuscule si l'accord a une tierce majeure (I, IV, V), minuscule si sa tierce est mineure (ii, iii, vi). `°` pour un accord diminué, `ø` pour le demi-diminué (`m7♭5`), `+` pour l'augmenté. Un accord sans tierce (`sus2`, `sus4`, `5`) s'écrit en majuscules par convention.
- **Accords naturels de la gamme majeure** (Do) : I (C), ii (Dm), iii (Em), IV (F), V (G), vi (Am), vii° (Bdim). Avec la 7ᵉ : Imaj7, ii7, iii7, IVmaj7, V7, vi7, viiø7.
- **En mineur** (La), notation classique : i (Am), ii° (Bdim), III (C), iv (Dm), V (E, avec la sensible de la mineure harmonique ; v = Em reste possible), VI (F), VII (G), vii° (G♯dim, sur la sensible). Le **i minuscule** n'existe donc qu'en mineur, ou en majeur pour un accord d'emprunt (Cm en Do majeur = i, hors gamme).
- **Couleurs ajoutées :** sus, 6, add9, 9, 11, 13 et altérations ne changent pas le degré. Gsus4, G9 et G7♭9 en Do sont tous des **V** : Vsus4, V9, V7♭9. Le renversement non plus : C/E reste I.
- **Hors gamme :** une fondamentale hors de la gamme prend un ♭ ou un ♯ devant le chiffre (B♭ en Do = ♭VII, A♭ = ♭VI : accords d'emprunt, fréquents en pop). Une fondamentale de la gamme avec un type inattendu (Fm en Do = iv) est signalée hors gamme elle aussi.
- **Fonctions :** tonique (I, vi, iii), sous-dominante (IV, ii), dominante (V, vii°). Elles servent à reconnaître les cadences, pas à colorer l'affichage.
- **Cadences** (enchaînements de fin de phrase) : parfaite V → I, plagale IV → I, demi-cadence (on s'arrête sur V), rompue V → vi. Le ii – V – I est l'enchaînement de base du jazz.

### Décisions prises

- Choix de la tonalité par un **bouton dans la barre au-dessus du clavier** (écran Piano), qui ouvre une fenêtre de choix : toniques, mode, armure, ou jouer au piano.
- La phrase d'aide `keyboard.hint` (« Touchez les notes de l'accord ») est **supprimée** ; sa place va à l'historique et aux cadences.
- Tonalité **jamais gardée en mémoire**, ni entre deux lancements ni d'une activation à l'autre.
- **Notation des degrés** en réglage (Classique par défaut, ou Jazz/pop).
- Quand plusieurs lectures existent, **celles de la gamme passent en premier**.
- **Pas de couleur par fonction.**
- **Armure dessinée sur une portée** dans la fenêtre de choix.
- **« Effacer »** vide aussi l'historique des accords.

### Bouton Tonalité (barre du clavier, écran Piano)

- **Éteint par défaut** (gris, comme les autres boutons inactifs), libellé « Tonalité ».
- Un toucher sur le bouton éteint **ouvre la fenêtre de choix, vide** (aucune tonique sélectionnée, mode Majeur, armure 0). Le bouton reste éteint tant que rien n'est choisi. Dès qu'une tonique est choisie (touchée, jouée ou déduite de l'armure), il passe **actif** (style sélectionné : `--sel-fg` / `--sel-bg` / `--sel-border`) et affiche la tonalité (« Do majeur », « la mineur » ; forme courte si la place manque, par exemple « Do » / « la »). Fermer la fenêtre sans rien choisir laisse la fonction désactivée.
- Un toucher sur le bouton actif le **désactive** : les degrés disparaissent, l'historique est vidé et la tonalité est oubliée.
- Pour changer de tonalité : un toucher pour désactiver, un second pour rouvrir la fenêtre (vide) et choisir la nouvelle. On change rarement de tonalité, les deux touchers ne sont pas gênants.
- `aria-pressed`, et un `aria-label` qui dit la tonalité en toutes lettres.
- La tonalité est partagée par les deux onglets (le dictionnaire affiche aussi le degré, voir plus bas), mais le bouton n'est que sur l'écran Piano.

### Fenêtre de choix de la tonalité

Une fenêtre flottante en haut de l'écran (comme les autres, dans la `popup-zone`), qui ne masque pas le clavier. Toutes les commandes agissent en direct ; on ferme en touchant à côté ou avec Échap.

```
┌─────────────────────────────────────┐
│  Tonalité                           │
│  [Do][Ré♭][Ré][Mi♭][Mi][Fa]         │
│  [Fa♯][Sol][La♭][La][Si♭][Si]       │
│  [ Majeur | Mineur ]                │
│  ‹  (portée avec l'armure)  ›  2♯   │
│  …ou jouez la tonique au piano      │
└─────────────────────────────────────┘
```

Les trois façons de choisir aboutissent au même état : **une tonique allumée parmi les 12, un mode, une armure**, toujours cohérents entre eux.

1. **Toucher une tonique.** 12 boutons en 2 rangées de 6 (style des puces de fondamentale du dictionnaire), plus le choix Majeur / Mineur (deux boutons accolés, comme les réglages). L'armure se met à jour.
2. **Jouer au piano** (piano connecté, clavier à l'écran ou micro). Tant que la fenêtre est ouverte, ce qu'on joue règle la tonique, d'après la première lecture de `identifyChords` :
   - une **note seule** : la tonique, le mode ne change pas ;
   - un **accord avec une tierce majeure ou mineure**, 7ᵉ et couleurs comprises (C, Cmaj7, C6, Am, Am7…) : la tonique et le mode ;
   - un **accord sans tierce** (sus, quinte) : la tonique seulement ;
   - un **accord diminué ou augmenté** : ignoré.
   
   Les accords joués pendant le choix n'entrent pas dans l'historique.
3. **Choisir l'armure.** Un sélecteur ‹ › de 7♭ à 7♯ (0 au milieu), avec l'armure dessinée sur une portée en clé de sol. Une armure désigne **deux tonalités relatives** (1♯ = Sol majeur ou Mi mineur) : la tonique allumée est celle du mode choisi. Toucher ‹ ou › alors qu'aucune tonique n'est choisie choisit donc une tonalité (et active le bouton).

**Qui l'emporte quand on change de mode ?** La dernière commande utilisée :
- si c'était une tonique (touchée ou jouée), elle reste et l'armure change (Ré majeur 2♯ → Ré mineur 1♭) ;
- si c'était l'armure, elle reste et la tonique glisse vers la relative (Sol majeur → Mi mineur, toujours 1♯).

Changer de mode avant d'avoir choisi une tonique ne fait que régler le mode.

**Armure par défaut d'une tonique** (quand on la touche ou la joue) :

| Majeur | Armure | Mineur | Armure |
|---|---|---|---|
| Do | 0 | la | 0 |
| Ré♭ | 5♭ | si♭ | 5♭ |
| Ré | 2♯ | si | 2♯ |
| Mi♭ | 3♭ | do | 3♭ |
| Mi | 4♯ | do♯ | 4♯ |
| Fa | 1♭ | ré | 1♭ |
| Fa♯ | 6♯ | mi♭ | 6♭ |
| Sol | 1♯ | mi | 1♯ |
| La♭ | 4♭ | fa | 4♭ |
| La | 3♯ | fa♯ | 3♯ |
| Si♭ | 2♭ | sol | 2♭ |
| Si | 5♯ | sol♯ | 5♯ |

Les noms des 12 boutons suivent ce tableau selon le mode (en mineur : Do♯, Mi♭, Fa♯, Sol♯, Si♭ pour les touches noires). Trois paires d'armures désignent les mêmes touches : 6♯/6♭ (Fa♯/Sol♭ majeur), 7♯/5♭ (Do♯/Ré♭), 5♯/7♭ (Si/Do♭), et de même en mineur. Le sélecteur d'armure permet de passer de l'une à l'autre, et le nom du bouton de tonique change avec.

**Portée de l'armure.** VexFlow est déjà chargé à la demande pour la carte d'accord (`loadVexFlow`, `scoreRenderer.js`) : ajouter une fonction de dessin d'une portée en clé de sol avec l'armure seule, mêmes variables de couleur (`--score-line`, `--score-note`), même recadrage.

### Étape 1 — Degré de l'accord

**Fonction pure dans `chords.js`.** `romanNumeral(chord, key, notation)` reçoit un résultat de `identifyChords` (`rootPc`, `suffix`, `noteIntervalPairs`), la tonalité `{ tonicPc, mode, signature }` et la notation (`"classical"` | `"jazz"`). Elle renvoie des données, pas du texte, comme le reste de `chords.js`, par exemple `{ accidental: "♭", numeral: "VII", lowercase: false, symbol: "", suffix: "7", inKey: false, func: null }`.

- **Chiffre.** Intervalle `(rootPc − tonicPc + 12) % 12`, puis une table de 12 cases :

  | Intervalle | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 |
  |---|---|---|---|---|---|---|---|---|---|---|---|---|
  | Majeur (les deux notations) | I | ♭II | II | ♭III | III | IV | ♯IV | V | ♭VI | VI | ♭VII | VII |
  | Mineur, jazz/pop | I | ♭II | II | ♭III | III | IV | ♯IV | V | ♭VI | VI | ♭VII | VII |
  | Mineur, classique | I | ♭II | II | III | ♯III | IV | ♯IV | V | VI | ♯VI | VII | ♯VII |

  En mineur classique, un accord diminué ou demi-diminué sur la sensible (intervalle 11) s'écrit **vii°** / **viiø7**, sans ♯ (usage). En jazz/pop, tout est compté depuis la gamme majeure de la tonique : en La mineur, C = ♭III, F = ♭VI, G = ♭VII.
- **Casse et symbole** d'après la tierce et la quinte du template : `♭3` donne la minuscule ; `♭3` + `♭5` donne `°` (`dim`, `dim7`, `dimM7`) ou `ø` (`m7♭5`) ; `3` + `♯5` sans 7ᵉ donne `+` (`aug`).
- **Suffixe affiché** = suffixe de l'accord sans ce que la casse ou le symbole disent déjà. Table à figer et à tester :

  | Accord | Suffixe | Degré affiché (exemple) |
  |---|---|---|
  | C | `""` | I |
  | Dm | `m` | ii |
  | Dm7 | `m7` | ii7 |
  | G7 | `7` | V7 |
  | Cmaj7 | `maj7` | Imaj7 |
  | Gsus4 | `sus4` | Vsus4 |
  | G7sus4 | `7sus4` | V7sus4 |
  | Bdim | `dim` | vii° |
  | Bm7♭5 | `m7♭5` | viiø7 |
  | Bdim7 | `dim7` | vii°7 |
  | Eaug (en Do) | `aug` | III+ |
  | Am(maj7) (en La mineur) | `mM7` | i(maj7) |
  | Am9 | `m9` | vi9 |
  | G7♭9 | `7♭9` | V7♭9 |

- **`inKey`** : toutes les notes **jouées** de l'accord (pas les notes facultatives absentes) sont dans la gamme. En mineur : gamme mineure naturelle plus la sensible (mineure harmonique), sinon V et vii° seraient toujours hors gamme.
- **`func`** : tonique / sous-dominante / dominante pour les degrés de la gamme, `null` sinon. Ne sert qu'aux cadences.

**Lectures de la gamme en premier.** Quand une tonalité est active, les résultats de `identifyChords` sont réordonnés : ceux dont `inKey` est vrai passent devant, l'ordre actuel étant gardé à l'intérieur de chaque groupe (tri stable). Par exemple, en Do majeur, la même main donne Am7 (vi7) plutôt que C6 si les deux sont proposés. Fonction pure (`rankForKey(chords, key)`), sans effet sans tonalité.

**Orthographe selon l'armure.** Quand une tonalité est active et que le réglage d'altérations est sur ♭/♯ (« auto ») :
- la fondamentale s'écrit depuis la tonique et le degré (`spellDegree`) : en Mi majeur, G♯m (iii) et non A♭m ; en Fa majeur, B♭ (IV) ;
- les notes de l'accord s'écrivent ensuite depuis la fondamentale comme aujourd'hui (`spellChordTone`), `simplifyNote` s'appliquant toujours ;
- les touches hors accord (`pcName`, notes non reconnues, étiquettes du clavier) suivent l'armure.

Les réglages ♯ et ♭ restent stricts, comme aujourd'hui. Sans tonalité active, rien ne change.

**Affichage du degré.**
- Carte principale de l'écran Piano : le degré (« V7 ») à côté ou sous le nom de l'accord, en gros, couleur d'accent ; en ambre (`--amber`) s'il est hors gamme. Attention : en paysage court, la carte est dimensionnée en `cqh`, il faut laisser de la marge.
- Cartes « Autres possibilités » : le degré en petit.
- Dictionnaire (« Accord → Notes ») : le degré de l'accord choisi, si une tonalité est active.
- Pas de chiffrage des renversements (I6, I6/4) : la carte affiche déjà la basse.
- `ChordAnnouncer` lit aussi le degré.

**Réglage « Notation des degrés »** dans `SettingsDialog`, section musique, après les altérations : deux boutons accolés **Classique** (défaut) / **Jazz/pop**, avec un ⓘ qui montre la différence sur La mineur (classique : i, ii°, III, iv, V, VI, VII ; jazz/pop : i, ii°, ♭III, iv, V, ♭VI, ♭VII). Enregistré comme les autres réglages (`pianochordfinder.romanNotation`, valeurs `classical` | `jazz`) ; seule la tonalité n'est pas enregistrée.

### Étape 2 — Historique et cadences (barre du clavier)

```
[ Do majeur ]   I → vi → IV → V   ·  Cadence parfaite      [Effacer]
```

**Historique.** À la place de la phrase d'aide, entre le bouton Tonalité et « Effacer » ; vide tant qu'aucune tonalité n'est active.
- Un accord entre dans l'historique quand il reste affiché au moins ~300 ms (à régler au piano), pour ignorer les accords de passage. S'appuyer sur `shown` (affichage déjà retenu par `DISPLAY_HOLD_MS`) plutôt que sur le résultat brut.
- Deux accords identiques de suite ne comptent qu'une fois ; un changement de renversement seul (C puis C/E) non plus. Les notes non reconnues sont ignorées, comme les accords joués pendant que la fenêtre de choix est ouverte.
- On garde `rootPc` + `suffix`, pas le texte.
- 8 accords gardés au plus ; on en affiche autant que la place le permet (3 ou 4 sur téléphone en portrait), les plus récents à droite.
- En mode micro, vérifier que le suivi (`micTracker.js`) ne crée pas de doublons avec les relâchements et réattaques.

**Cadences.** Lecture des 2 ou 3 derniers éléments de l'historique, par fonction et non par nom exact :
- famille du V (V, V7, Vsus4, V9, V7♭9, vii°, viiø7…) → I ou i : **cadence parfaite**. Vsus4 → V → I compte comme une seule cadence parfaite ;
- IV ou iv → I : **plagale** ;
- famille du V → vi (VI en mineur) : **rompue** ;
- ii(7) → V(7) → I : **ii – V – I** ;
- arrêt sur le V : **demi-cadence**, seulement s'il est suivi d'un silence (toutes les touches relâchées) ; sinon, ne pas l'afficher.

L'appli ne connaît ni la mesure ni la fin des phrases : elle reconnaît des **enchaînements**, et le texte ne prétend pas analyser la forme du morceau. Le badge (nom court de la cadence) s'affiche quelques secondes à droite de l'historique, puis s'efface.

**Bouton « Effacer ».** Il efface les touches du clavier à l'écran **et** l'historique. Il est actif dès que l'un des deux n'est pas vide (aujourd'hui : seulement s'il y a des touches).

### Textes (8 langues de `i18n.js`)

- Supprimer `keyboard.hint` dans toutes les langues.
- Ajouter, en clés `key.*` et `settings.*` : « Tonalité », « Majeur », « Mineur », « Armure », « …ou jouez la tonique au piano », « Hors gamme », les noms des cadences, « Notation des degrés », « Classique », « Jazz/pop » et l'ⓘ de ce réglage, plus un ⓘ dans la fenêtre de choix qui explique en quelques lignes les chiffres romains, la casse et la règle « sus, 7, 9 = même degré ».
- Le nom de la tonique passe par `pcName` / `noteName` (Do en français, C en anglais, H en allemand…). Les chiffres romains et les signes ♭ ♯ ° ø + sont les mêmes dans toutes les langues.

### Tests (Vitest)

- `romanNumeral` : les 7 degrés en majeur et en mineur sur les 12 toniques, dans les deux notations ; les 12 intervalles chromatiques ; vii° sans ♯ en mineur classique ; chaque suffixe de `CHORD_TEMPLATES` a un suffixe affiché défini (comme `explorerLayout.test.js` vérifie que chaque template est placé) ; `inKey` sans tenir compte des notes absentes.
- `rankForKey` : tri stable, sans effet sans tonalité.
- Tonalité : tonique ↔ armure ↔ mode, dans les deux sens, les 15 armures, la règle « la dernière commande l'emporte », la tonique jouée (note seule, majeur, mineur, sus, diminué ignoré).
- Orthographe selon l'armure, en mode auto seulement.
- Historique et cadences sur des suites d'accords écrites à la main (Vsus4 → V → I, doublons, renversements).

### Plus tard (pas décidé)

- **Détection automatique de la tonalité** (profils de Krumhansl-Schmuckler sur les notes des dernières secondes), proposée avec un niveau de confiance et confirmée par l'utilisateur.
- **Dominantes secondaires** : afficher « V/V », « V/ii »… plutôt que « II7 » hors gamme.
- **Mode exercice** : l'appli propose une grille en degrés dans une tonalité et vérifie ce qu'on joue.
- Modes (dorien, mixolydien…).

### Au moment de l'implémentation

Mettre à jour `CLAUDE.md` (architecture : tonalité, `romanNumeral`, `rankForKey`, historique, suppression de `keyboard.hint`) et `CHANGELOG.md` (`[Non publié]`), et retirer de ce fichier ce qui est publié.

## Corrections d'affichage (indépendantes des degrés)

### « Aucun piano connecté » en gris, pas en ambre

**Constat :** au lancement, la ligne d'état affiche « Aucun piano connecté » en ambre, la couleur des avertissements, alors que rien ne s'est mal passé : l'utilisateur n'a encore rien branché.

**Cause :** dans `ConnectionStatus` (`App.jsx`), cet état a la classe `midi-status--disconnected` (Web MIDI en `prompt`, ou `disconnected`), que `App.css` colore avec `--warn` (point et libellé).

**À faire :** afficher cet état en neutre, comme `midi-status--virtual` (point `--txt-dim`, libellé `--txt-secondary`), dans les deux thèmes. Garder l'ambre et le rouge pour les vrais problèmes : `denied` / `unsupported` (rouge, `--err`), erreurs Bluetooth et micro, connexion perdue. Mettre à jour la phrase de `CLAUDE.md` qui décrit les couleurs de la ligne d'état si besoin.

### Renversement de la même couleur que l'accord

**Constat :** dans « C/E », la partie « /E » est en ambre, comme un avertissement.

**Cause :** `.chord-card--primary .chord-inversion` et `.chord-card--secondary .chord-inversion` (`App.css`) utilisent `color: var(--amber)`.

**À faire :** donner au renversement la couleur de la fondamentale de la même carte : `--txt-primary` sur la carte principale (blanc en thème foncé, texte foncé en thème clair), `--txt-secondary` sur les cartes « Autres possibilités » (en gardant leur `opacity` si elle sert à l'équilibre visuel). Le dictionnaire n'est pas concerné : son renversement est déjà de la couleur d'accent, comme le suffixe. Mettre à jour `CLAUDE.md`, qui cite les renversements parmi les usages de l'ambre (section Thèmes), et noter les deux corrections dans `CHANGELOG.md` (`[Non publié]`).
