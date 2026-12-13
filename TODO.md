# TODO — évolutions prévues

## Priorité 1 — Publier l'appli sur le Play Store (TWA)

**Statut :** pas commencé. Emballer la PWA dans une **Trusted Web Activity** (TWA) : une petite appli Android qui ouvre le site dans Chrome en plein écran, sans barre d'adresse. Le code reste celui du site : une mise en ligne sur GitHub Pages met à jour l'appli sans nouvelle version sur le store (une nouvelle version n'est nécessaire que pour changer l'icône, le nom, les couleurs, etc.). Deux chantiers :

### 1. Travail technique

1. **Domaine et Digital Asset Links.** Pour que Chrome cache la barre d'adresse, le site doit déclarer l'appli dans `/.well-known/assetlinks.json` **à la racine du domaine**. Or l'appli est servie sous `https://cestymour.github.io/piano-chord-finder/` : le fichier doit être à `https://cestymour.github.io/.well-known/assetlinks.json`, donc dans un dépôt `cestymour.github.io` (site utilisateur GitHub Pages), ou bien passer à un domaine à soi (CNAME), ce qui changerait `base` dans `vite.config.js`. À décider en premier. Le fichier contient le nom du paquet et l'empreinte SHA-256 du certificat de signature, **celle de Play App Signing** (donnée par la Play Console), en plus de celle de la clé d'envoi.
2. **Générer le projet Android** avec Bubblewrap (`npx @bubblewrap/cli init --manifest https://…/manifest.webmanifest`) ou PWABuilder. Choisir le nom du paquet (par exemple `io.github.cestymour.pianochordfinder`, définitif une fois publié), le nom court, les couleurs (celles du manifeste, thème sombre), l'écran de démarrage, l'icône adaptative (`pwa-512x512.png`, déjà « maskable »). Décider où ranger le projet Android (sous-dossier `twa/` de ce dépôt ou dépôt séparé) et **sauvegarder la clé de signature (keystore) hors du dépôt**, avec ses mots de passe : la perdre empêche toute mise à jour (sauf réinitialisation de la clé d'envoi via Play App Signing).
3. **Vérifier le manifeste** (`vite.config.js`) : `id`, `scope`/`start_url` sous `/piano-chord-finder/`, icônes 192 et 512, `display: standalone`. Option : `start_url` avec un paramètre (par exemple `?source=twa`) pour savoir dans l'appli qu'elle tourne dans la TWA (statistiques, ou masquer quelque chose sur le store, voir le don plus bas).
4. **Tester sur un vrai téléphone Android** (APK de test installé par `adb`) : Web Bluetooth (recherche, connexion, reconnexion automatique, `getDevices()` au lancement), Web MIDI par câble USB OTG, micro (la demande d'autorisation passe par Chrome), son des échantillons, écran toujours allumé (Wake Lock), bouton retour Android (`backNav.js` : le dernier retour doit quitter l'appli), fonctionnement hors ligne (service worker), barre d'adresse bien cachée (sinon les Asset Links sont faux).
5. **Le bouton « ♥ Soutenir le projet » (PayPal)** : vérifier la règle du Play Store sur les paiements. Les dons hors du système de facturation de Google ne sont en principe admis que pour des organismes caritatifs ; un lien de don personnel peut faire refuser l'appli. Si besoin, masquer le bouton dans la TWA (paramètre de `start_url` du point 3).
6. **Versions** : `versionCode` / `versionName` de l'appli Android, à monter à chaque envoi sur le store ; noter la règle dans `CLAUDE.md` (section Versions) et l'ajout dans `CHANGELOG.md`.

### 2. Fiche du Play Store

1. **Compte développeur Google Play** (frais uniques de 25 $). Pour un compte personnel récent, Google exige un **test fermé avec au moins 12 testeurs pendant 14 jours** avant la mise en production : prévoir les testeurs (adresses Gmail) et ce délai.
2. **Nom** : vérifier que « Piano Chord Finder » est libre (autres applis du store, marques, domaine) avant de le publier (reste de l'étape à la main du renommage depuis InstantChordBT : code, PWA, textes, clés `localStorage` avec migration, doc et dépôt GitHub sont déjà renommés).
3. **Textes**, au moins en anglais et en français, idéalement dans les 8 langues de l'appli : titre (30 caractères), description courte (80 caractères), description complète (4 000 caractères) : trouver l'accord joué (Bluetooth MIDI, USB MIDI, micro en bêta, clavier à l'écran), dictionnaire des accords (accord → notes, renversements), tonalité, degrés en chiffres romains et cadences, portée, 8 langues, thèmes et couleur, hors ligne, gratuit, sans publicité, sans compte.
4. **Captures d'écran** : au moins 2 pour téléphone (format portrait 9:16, entre 320 et 3 840 px de côté), jusqu'à 8 ; idéalement aussi pour tablette 7" et 10". Idées : accueil avec les quatre ronds, accord reconnu avec la portée et les autres possibilités, tonalité avec degrés, historique et cadence, dictionnaire, thème clair et autre couleur d'accent, une langue non latine. Elles peuvent être produites avec Edge sans interface (`--screenshot`, `--window-size`) en mode simulation ou avec le clavier à l'écran, comme les icônes.
5. **Visuels** : icône 512 × 512 PNG (`pwa-512x512.png`), image de présentation 1024 × 500 (logo et nom sur le fond de l'appli), à créer.
6. **Formulaires de la Play Console** : **politique de confidentialité** à une URL publique (obligatoire avec l'autorisation micro : l'audio est analysé sur l'appareil et jamais envoyé, aucune donnée collectée, réglages gardés dans le téléphone ; une page dans le site ou dans le dépôt), section « Sécurité des données » (aucune donnée collectée ni partagée), questionnaire de classification du contenu, public cible, catégorie (Musique et audio), coordonnées de contact.

## Mode micro : reconnaître les accords d'un vrai piano acoustique

**Statut :** publié en **1.1.0**, affiché aujourd'hui « BÊTA » sous le rond Micro (`mic.beta.sub`, explication derrière son ⓘ, `mic.beta.help`). En production, seul le moteur A5 est accessible (`MIC_DEFAULT_ENGINE`). Avec `npm run debug` restent disponibles le moteur B (Basic Pitch, pas meilleur que A sur les enregistrements faits), les anciennes versions A1 à A4, la durée de chaque analyse à côté du vumètre, et le mode simulation (piano numérique capté par le micro, enregistrements rejoués par `node scripts/sim-analyze.mjs`), qui a servi à régler A jusqu'à la version 5. Le fonctionnement est décrit dans `CLAUDE.md` (`useMicrophone`). Reste à faire :

1. **Essais sur un vrai piano acoustique**, en production avec A5 (protocole plus bas), sur téléphone et sur ordinateur. Les seuils ont été réglés sur des signaux synthétiques puis sur un piano numérique : ils devront peut-être bouger (`MIN_FUNDAMENTAL_LOW`, `MIN_FUNDAMENTAL_HIGH`, `GHOST_RATIO`, `MATCH_CENTS` et les règles des versions dans `micChroma.js` ; `onSalience`, `offSalience`, `enterDb`, `gateDb`, `attackFrames`, `releaseDb` dans `micTracker.js`). Le mode simulation peut aussi enregistrer un piano acoustique, mais sans vérité MIDI : prévoir de noter à la main les accords joués.
2. **Enregistrements WAV** du piano droit, à ajouter aux tests dès qu'il y en a (aucun pour l'instant : les tests utilisent des signaux synthétiques de `micSynth.js`).
3. **Accords peu fiables** (9, 11, 13, altérés) : décider après les essais s'il faut les filtrer ou signaler « détection approximative » en mode micro (rien de filtré pour l'instant).
4. **Une fois les essais faits** : supprimer le moteur B (`micBasicPitch.js`, `micBasicPitchModel.js`, `public/models/basic-pitch/`, leurs tests, TensorFlow.js dans `package.json`, `globIgnores` et les règles de cache du modèle dans `vite.config.js`, `micError` `"model"`), les anciennes versions de A (`version` de `createChromaEngine` et les options de `detectNotes` devenues toujours actives), le mode simulation (`simRecorder.js`, plugin `simulationLogs` de `vite.config.js`, `scripts/sim-analyze.mjs`, `listenAudio`, `onFrame`, badge `SIM`, `MIC_EXCLUSIVE` toujours vrai), la durée d'analyse de `MicLevel` et la clé `mic.computeTime` ; mettre `CLAUDE.md` à jour. Puis retirer « BÊTA » si les essais sont bons. Si, contre toute attente, B était gardé et trop lent sur téléphone : backend WASM de TensorFlow.js, ou analyses plus espacées (`minIntervalMs`).

### Fiabilité attendue (à confirmer sur le terrain)

| Ce qui est joué | Fiabilité probable |
|---|---|
| Triades (C, Am, G…) en position fondamentale, registre central | Bonne |
| Accords de 7ᵉ | Correcte |
| Renversements, basse | Fragile |
| 9, 11, 13, accords altérés | Peu fiable |

### Protocole d'essai grandeur nature

Sur le vrai piano droit, avec le téléphone et avec l'ordinateur :
1. Jouer une liste fixe d'accords (triades majeures et mineures sur plusieurs fondamentales, 7ᵉ, quelques renversements, quelques 9ᵉ), dans le registre central puis plus grave.
2. Noter : **taux d'accords justes**, **latence** ressentie entre l'attaque et l'affichage, **stabilité** (pas de clignotement entre deux accords), comportement avec la pédale, avec du bruit de fond (voix, pièce qui résonne), et charge sur le téléphone (fluidité, chauffe, batterie).
3. Ajuster les seuils si besoin, puis faire le ménage du point 4.

### Idée à étudier plus tard : étalonnage sur le piano de l'utilisateur

Pas décidé, ne pas développer pour l'instant. Proposer, micro allumé, de jouer quelques notes demandées une à une (par exemple La1, Do3, Mi4… en notation française), et mesurer pour chacune la fréquence réelle de la fondamentale et de ses harmoniques. On en déduirait les réglages propres à cet instrument : écart d'accord (au lieu du recalage automatique), inharmonicité des cordes selon le registre (où chercher chaque harmonique), timbre (force relative des harmoniques, utile pour le retrait des harmoniques et les fantômes), niveau du micro (seuils de silence). Résultat enregistré dans `localStorage`, avec un bouton pour refaire l'étalonnage. À évaluer après les essais : le gain doit justifier une étape de plus pour l'utilisateur.

## Degrés et cadences : à régler au piano

**Statut :** développé (tonalité, degrés en chiffres romains, gamme sur le clavier, historique, cadences ; voir `CHANGELOG.md`). Reste à essayer au piano :
1. **Délais** (`App.jsx`) : `HISTORY_MIN_MS` (300 ms : durée d'un accord pour entrer dans l'historique), `BUILD_UP_MS` (600 ms : un accord posé note par note ne compte qu'une fois), `REST_MS` (400 ms : silence qui marque une demi-cadence) et `CADENCE_SHOW_MS` (4 s : nom de la cadence affiché).
2. **Micro** : vérifier que le suivi (`micTracker.js`) ne crée pas de doublons ni d'accords parasites dans l'historique avec les relâchements et réattaques (deux accords identiques de suite ne comptent déjà qu'une fois).

### Plus tard (pas décidé)

- **Détection automatique de la tonalité** (profils de Krumhansl-Schmuckler sur les notes des dernières secondes), proposée avec un niveau de confiance et confirmée par l'utilisateur.
- **Dominantes secondaires** : afficher « V/V », « V/ii »… plutôt que « II7 » hors gamme.
- **Mode exercice** : l'appli propose une grille en degrés dans une tonalité et vérifie ce qu'on joue.
- Modes (dorien, mixolydien…).
