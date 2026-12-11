// Moteur d'accords (fonctions pures, sans React) :
// - détection : notes MIDI → accords (identifyChords)
// - sens inverse : accord → touches à jouer (buildChordVoicing, describeVoicing)
// - orthographe : nom de l'accord (spellPc) et nom de chacune de ses notes (spellChordTone)
//
// Une note orthographiée est un objet { letter, alter } :
//   letter : 0–6 pour C D E F G A B (Do Ré Mi Fa Sol La Si)
//   alter  : -2 (𝄫), -1 (♭), 0, +1 (♯), +2 (𝄪)
// Les noms affichés (selon la langue) sont construits dans src/i18n.js.

// ─────────────────────────────────────────────
// ALTÉRATIONS ET ORTHOGRAPHE
// ─────────────────────────────────────────────

// Réglage des altérations. Il décide du nom des touches noires hors accord
// (clavier, accord non reconnu) et de la fondamentale des accords. Les autres
// notes d'un accord (basse d'un renversement comprise) s'écrivent à partir de
// sa fondamentale.
// - "auto" (♭/♯) : chaque touche noire a un nom fixe, le plus courant au piano
//   (AUTO_BLACK_KEYS : D♭ E♭ F♯ A♭ B♭), quel que soit le type d'accord ; les
//   notes qui tomberaient sur 𝄪, 𝄫, E♯, B♯, F♭ ou C♭ prennent le nom de leur
//   touche (simplifyNote) : Fdim7 = F A♭ B D.
// - "sharp" / "flat" : fondamentale toujours en dièses / en bémols, notes en
//   orthographe théorique stricte (Fdim7 = F A♭ C♭ E𝄫).
export const ACCIDENTALS = ["auto", "sharp", "flat"];
// Valeur par défaut (avant tout choix de l'utilisateur dans les paramètres)
export const DEFAULT_ACCIDENTALS = "auto";

/** Symboles des altérations, indexés par `alter` + 2 (vrais symboles, jamais "#" ni "b"). */
export const ACCIDENTAL_SYMBOLS = ["𝄫", "♭", "", "♯", "𝄪"];

// Classe de hauteur de chaque lettre naturelle (C D E F G A B)
const LETTER_PCS = [0, 2, 4, 5, 7, 9, 11];
const ENGLISH_LETTERS = ["C", "D", "E", "F", "G", "A", "B"];

// Black-key pitch classes: C♯/D♭, D♯/E♭, F♯/G♭, G♯/A♭, A♯/B♭ (virtual keyboard layout).
export const BLACK_KEY_PCS = new Set([1, 3, 6, 8, 10]);

// Mode ♭/♯ : nom fixe de chaque touche noire (les tonalités les plus courantes
// au piano). Avec ces noms, peu d'accords ont une note bizarre, et changer le
// type d'accord ne change jamais le nom de sa fondamentale.
const AUTO_BLACK_KEYS = { 1: "flat", 3: "flat", 6: "sharp", 8: "flat", 10: "flat" };

/** Nom d'une touche noire en dièse (C♯) ou en bémol (D♭). */
const blackKey = (p, dir) =>
  dir === "flat" ? { letter: LETTER_PCS.indexOf(p + 1), alter: -1 } : { letter: LETTER_PCS.indexOf(p - 1), alter: 1 };

/**
 * Nom d'une classe de hauteur hors accord (ou fondamentale) selon le réglage.
 * `key` (tonalité active, voir makeKey) : en mode ♭/♯ seulement, la note
 * s'écrit d'après son degré dans la tonalité (spellInKey) : en Mi majeur, la
 * touche La♭/Sol♯ s'appelle Sol♯. Les réglages ♯ et ♭ restent stricts.
 * `suffix` (fondamentale d'un accord, avec `key`) : un accord diminué hors de
 * la gamme s'écrit comme la sensible du degré du dessus (C♯dim7 en Do, pas D♭).
 */
export function spellPc(pc, accidentals = DEFAULT_ACCIDENTALS, key = null, suffix = null) {
  const p = ((pc % 12) + 12) % 12;
  if (key && accidentals === "auto") return spellInKey(p, key, suffix);
  if (!BLACK_KEY_PCS.has(p)) return { letter: LETTER_PCS.indexOf(p), alter: 0 };
  return blackKey(p, accidentals === "auto" ? AUTO_BLACK_KEYS[p] : accidentals);
}

// Nom d'un accord : la fondamentale suit le réglage (spellPc). Les autres notes,
// basse d'un renversement comprise, s'écrivent à partir d'elle (spellChordTone) :
// la basse se lit comme dans le tableau des notes (Cm/E♭, E/G♯).

/**
 * Mode ♭/♯ : une note qui tomberait sur 𝄪, 𝄫, E♯, B♯, F♭ ou C♭ prend le nom de
 * sa touche. Une touche blanche s'écrit sans altération (E♯ → F, C♭ → B,
 * B𝄫 → A) ; une touche noire garde le sens de l'altération d'origine
 * (E𝄪 → F♯, C𝄫 → B♭), si bien que le mode ♭/♯ n'écrit jamais un dièse là où le
 * mode ♯ écrit un bémol, ni l'inverse.
 */
export function simplifyNote(note) {
  const { letter, alter } = note;
  const awkward =
    Math.abs(alter) === 2 ||
    (alter === 1 && (letter === 2 || letter === 6)) || // E♯, B♯
    (alter === -1 && (letter === 0 || letter === 3)); // C♭, F♭
  if (!awkward) return note;
  const p = (((LETTER_PCS[letter] + alter) % 12) + 12) % 12;
  if (!BLACK_KEY_PCS.has(p)) return { letter: LETTER_PCS.indexOf(p), alter: 0 };
  return blackKey(p, alter > 0 ? "sharp" : "flat");
}

/** Note située à un degré donné au-dessus d'une fondamentale orthographiée. */
export function spellDegree(root, degree) {
  const letter = (root.letter + degree.step) % 7;
  const rootPc = LETTER_PCS[root.letter] + root.alter;
  const pc = (((rootPc + degree.semitones) % 12) + 12) % 12;
  const alter = ((pc - LETTER_PCS[letter] + 18) % 12) - 6;
  return { letter, alter };
}

/**
 * Note d'un accord : son degré au-dessus de la fondamentale, simplifiée en mode ♭/♯.
 * `key` (tonalité active, mode ♭/♯) : une note de la gamme qui s'écrit comme
 * dans la tonalité garde son nom, même E♯, B♯, C♭ ou F♭ (C♭ E♭ G♭ en Do♭
 * majeur, comme l'armure) ; les autres sont simplifiées comme d'habitude.
 */
export function spellChordTone(root, degree, accidentals = DEFAULT_ACCIDENTALS, key = null) {
  const note = spellDegree(root, degree);
  if (accidentals !== "auto") return note;
  if (key) {
    const inKey = keySpelling(pcOfNote(note), key);
    if (inKey && inKey.letter === note.letter && inKey.alter === note.alter) return note;
  }
  return simplifyNote(note);
}

/** Nom anglais d'une note orthographiée (clé de dédoublonnage, vérifications). */
export const englishNoteName = (note) =>
  ENGLISH_LETTERS[note.letter] + ACCIDENTAL_SYMBOLS[note.alter + 2];

// ─────────────────────────────────────────────
// DEGRÉS
// Un degré s'écrit comme dans un symbole d'accord : "1", "♭3", "♯5", "𝄫7",
// "9", "♯11", "13"… Il donne à la fois le nombre de demi-tons au-dessus de la
// fondamentale (au-delà de l'octave pour 9, 11, 13), la lettre de la note
// (`step` : nombre de lettres au-dessus de la fondamentale) et l'intervalle
// affiché dans le tableau.
// ─────────────────────────────────────────────

const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11];
const DEGREE_ALTER = { "𝄫": -2, "♭": -1, "": 0, "♯": 1 };

function parseDegree(label) {
  const [, acc, num] = /^(𝄫|♭|♯)?(\d+)$/u.exec(label);
  const n = Number(num);
  const step = (n - 1) % 7;
  return {
    label,
    step,
    semitones: MAJOR_SCALE[step] + DEGREE_ALTER[acc ?? ""] + (n > 7 ? 12 : 0),
  };
}

// ─────────────────────────────────────────────
// CHORD DEFINITIONS
// Les libellés (nom du type d'accord, nom du groupe) sont traduits dans
// src/i18n.js, indexés par `suffix` et par `id` de groupe.
// `degrees` : notes de l'accord, dans l'ordre où le dictionnaire les empile
//   du grave à l'aigu (9, 11 et 13 au-dessus de l'octave).
// `optional` : degrés qu'on peut ne pas jouer : la quinte juste des accords à note
//   ajoutée (6/9, add9) et de 7e et plus (sus compris), la 9e des 11e, la 9e et la
//   11e des 13e. Tous les autres sont obligatoires, et aucune note en dehors de
//   `degrees` n'est acceptée. Une quinte altérée (♭5, ♯5) n'est jamais facultative :
//   c'est elle qui définit l'accord. Exception : la quinte de 7♭13, sans laquelle
//   l'accord se confond avec 7♯5 (même touches).
// ─────────────────────────────────────────────

const RAW_TEMPLATE_GROUPS = [
  {
    id: "triads",
    templates: [
      { suffix: "",      degrees: ["1", "3", "5"] },
      { suffix: "m",     degrees: ["1", "♭3", "5"] },
      { suffix: "dim",   degrees: ["1", "♭3", "♭5"] },
      { suffix: "aug",   degrees: ["1", "3", "♯5"] },
      { suffix: "sus2",  degrees: ["1", "2", "5"] },
      { suffix: "sus4",  degrees: ["1", "4", "5"] },
      { suffix: "5",     degrees: ["1", "5"] },
    ],
  },
  {
    id: "sixths",
    templates: [
      { suffix: "6",     degrees: ["1", "3", "5", "6"] },
      { suffix: "m6",    degrees: ["1", "♭3", "5", "6"] },
      { suffix: "6/9",   degrees: ["1", "3", "5", "6", "9"], optional: ["5"] },
      { suffix: "m6/9",  degrees: ["1", "♭3", "5", "6", "9"], optional: ["5"] },
    ],
  },
  {
    id: "sevenths",
    templates: [
      { suffix: "maj7",  degrees: ["1", "3", "5", "7"], optional: ["5"] },
      { suffix: "7",     degrees: ["1", "3", "5", "♭7"], optional: ["5"] },
      { suffix: "m7",    degrees: ["1", "♭3", "5", "♭7"], optional: ["5"] },
      { suffix: "mM7",   degrees: ["1", "♭3", "5", "7"], optional: ["5"] },
      { suffix: "dim7",  degrees: ["1", "♭3", "♭5", "𝄫7"] },
      { suffix: "m7♭5",  degrees: ["1", "♭3", "♭5", "♭7"] },
      { suffix: "aug7",  degrees: ["1", "3", "♯5", "♭7"] },
      { suffix: "7sus4", degrees: ["1", "4", "5", "♭7"], optional: ["5"] },
      { suffix: "7♭5",   degrees: ["1", "3", "♭5", "♭7"] },
      { suffix: "7♯5",   degrees: ["1", "3", "♯5", "♭7"] },
      { suffix: "maj7♯5", degrees: ["1", "3", "♯5", "7"] },
      { suffix: "dimM7", degrees: ["1", "♭3", "♭5", "7"] },
    ],
  },
  {
    id: "ninths",
    templates: [
      { suffix: "maj9",  degrees: ["1", "3", "5", "7", "9"], optional: ["5"] },
      { suffix: "9",     degrees: ["1", "3", "5", "♭7", "9"], optional: ["5"] },
      { suffix: "m9",    degrees: ["1", "♭3", "5", "♭7", "9"], optional: ["5"] },
      { suffix: "mM9",   degrees: ["1", "♭3", "5", "7", "9"], optional: ["5"] },
      { suffix: "add9",  degrees: ["1", "3", "5", "9"], optional: ["5"] },
      { suffix: "madd9", degrees: ["1", "♭3", "5", "9"], optional: ["5"] },
      { suffix: "9sus4", degrees: ["1", "4", "5", "♭7", "9"], optional: ["5"] },
      { suffix: "7♭9",   degrees: ["1", "3", "5", "♭7", "♭9"], optional: ["5"] },
      { suffix: "7♯9",   degrees: ["1", "3", "5", "♭7", "♯9"], optional: ["5"] },
      // Dominantes altérées (« 7alt ») : quinte augmentée et neuvième altérée
      { suffix: "7♯5♭9", degrees: ["1", "3", "♯5", "♭7", "♭9"] },
      { suffix: "7♯5♯9", degrees: ["1", "3", "♯5", "♭7", "♯9"] },
    ],
  },
  {
    id: "elevenths",
    templates: [
      { suffix: "11",    degrees: ["1", "3", "5", "♭7", "9", "11"], optional: ["5"] },
      { suffix: "m11",   degrees: ["1", "♭3", "5", "♭7", "9", "11"], optional: ["5", "9"] },
      { suffix: "maj11", degrees: ["1", "3", "5", "7", "9", "11"], optional: ["5"] },
      { suffix: "add11", degrees: ["1", "3", "5", "11"] },
      { suffix: "7♯11",  degrees: ["1", "3", "5", "♭7", "♯11"], optional: ["5"] },
      { suffix: "maj7♯11", degrees: ["1", "3", "5", "7", "♯11"], optional: ["5"] },
    ],
  },
  {
    id: "thirteenths",
    templates: [
      // Pas de 11e juste dans 13 et maj13 : elle frotte contre la tierce majeure.
      { suffix: "13",    degrees: ["1", "3", "5", "♭7", "9", "13"], optional: ["5", "9"] },
      { suffix: "m13",   degrees: ["1", "♭3", "5", "♭7", "9", "11", "13"], optional: ["5", "9", "11"] },
      { suffix: "maj13", degrees: ["1", "3", "5", "7", "9", "13"], optional: ["5", "9"] },
      { suffix: "13♯11", degrees: ["1", "3", "5", "♭7", "9", "♯11", "13"], optional: ["5", "9"] },
      { suffix: "13♭9",  degrees: ["1", "3", "5", "♭7", "♭9", "13"], optional: ["5"] },
      // Quinte obligatoire : sans elle, mêmes touches que 7♯5
      { suffix: "7♭13",  degrees: ["1", "3", "5", "♭7", "♭13"] },
    ],
  },
];

/**
 * Champs calculés de chaque template :
 * - `intervals` : classes de hauteur (0–11) au-dessus de la fondamentale, triées
 * - `required`  : celles qui doivent être jouées
 * - `degreeByInterval` : degré correspondant à chaque classe de hauteur
 * - `voicing`   : degrés empilés pour le dictionnaire (demi-tons croissants)
 */
function buildTemplate(raw) {
  const degrees = raw.degrees.map(parseDegree);
  const optional = new Set(raw.optional ?? []);
  const degreeByInterval = new Map(degrees.map((d) => [d.semitones % 12, d]));
  return {
    suffix: raw.suffix,
    degrees,
    intervals: [...degreeByInterval.keys()].sort((a, b) => a - b),
    required: degrees.filter((d) => !optional.has(d.label)).map((d) => d.semitones % 12),
    degreeByInterval,
    voicing: [...degrees].sort((a, b) => a.semitones - b.semitones),
  };
}

export const CHORD_TEMPLATE_GROUPS = RAW_TEMPLATE_GROUPS.map((g) => ({
  id: g.id,
  templates: g.templates.map(buildTemplate),
}));

export const CHORD_TEMPLATES = CHORD_TEMPLATE_GROUPS.flatMap((g) => g.templates);

// ─────────────────────────────────────────────
// CHORD DETECTION ENGINE
// ─────────────────────────────────────────────

// Fréquence d'usage par suffixe (plus petit = plus courant).
// Les clés doivent correspondre exactement aux suffixes des templates.
export const SUFFIX_RANK = {
  "":       1,
  "m":      1,
  "7":      1,
  "m7":     1,
  "5":      1,
  "sus2":   1,
  "sus4":   1,
  "maj7":   2,
  "6":      2,
  "m6":     2,
  "add9":   2,
  "madd9":  2,
  "9":      2,
  "m9":     2,
  "7sus4":  2,
  "6/9":    3,
  "7♯5":    3,
  "7♭5":    3,
  "m7♭5":   3,
  "dim7":   3,
  "9sus4":  3,
  "7♭9":    3,
  "7♯9":    3,
  "add11":  3,
  "mM7":    4,
  "dim":    4,
  "aug":    4,
  "aug7":   4,
  "11":     4,
  "m11":    4,
  "7♯11":   4,
  "m6/9":   4,
  "maj7♯11": 4,
  "7♭13":   4,
  "7♯5♭9":  4,
  "7♯5♯9":  4,
  "maj9":   5,
  "maj11":  5,
  "maj13":  5,
  "13":     5,
  "m13":    5,
  "mM9":    5,
  "13♯11":  5,
  "13♭9":   5,
  "maj7♯5": 5,
  "dimM7":  5,
};

// 1.5 > écart de rang entre "6" et "m7" : C E G A avec Do à la basse donne C6, pas Am7/C
const INVERSION_PENALTY = 1.5;
// Chaque note facultative absente rend la lecture un peu moins probable
const MISSING_NOTE_PENALTY = 1;

/**
 * Notes MIDI jouées → accords possibles, du plus probable au moins probable (4 au plus).
 * `accidentals` : "auto" | "sharp" | "flat" (voir ACCIDENTALS).
 * `allowIncomplete` : accepter un accord dont des notes facultatives ne sont pas
 *   jouées (sinon, toutes les notes du template sont obligatoires).
 * `key` : tonalité active (makeKey) ; en mode ♭/♯, la fondamentale s'écrit
 *   d'après son degré dans la tonalité (voir spellPc).
 *
 * Chaque résultat : { rootPc, root, bassPc, bass, suffix, chordName, isInversion,
 * noteIntervalPairs: [{ pc, note, interval, missing? }] } où `root`, `bass` et
 * `note` sont des notes orthographiées ({ letter, alter }). Les notes facultatives
 * non jouées figurent dans noteIntervalPairs avec `missing: true` et la touche
 * où on les attendrait (`midi`), à leur place du grave à l'aigu.
 */
export function identifyChords(
  midiNotes,
  accidentals = DEFAULT_ACCIDENTALS,
  { allowIncomplete = true, key = null } = {}
) {
  if (midiNotes.length < 2) return [];

  const sorted = [...midiNotes].sort((a, b) => a - b);
  const bassPc = sorted[0] % 12; // note la plus grave
  // Classes de hauteur, du grave à l'aigu (première apparition de chacune)
  const pitchClasses = [...new Set(sorted.map((n) => n % 12))];

  const results = [];

  for (let rootPc = 0; rootPc < 12; rootPc++) {
    const intervalSet = new Set(pitchClasses.map((pc) => (pc - rootPc + 12) % 12));

    for (const template of CHORD_TEMPLATES) {
      // Toutes les notes obligatoires, et aucune note étrangère à l'accord
      const required = allowIncomplete ? template.required : template.intervals;
      if (!required.every((i) => intervalSet.has(i))) continue;
      if ([...intervalSet].some((i) => !template.degreeByInterval.has(i))) continue;

      const missing = template.intervals.length - intervalSet.size;
      const isInversion = bassPc !== rootPc;
      const root = spellPc(rootPc, accidentals, key, template.suffix);

      const playedPairs = pitchClasses.map((pc) => {
        const degree = template.degreeByInterval.get((pc - rootPc + 12) % 12);
        return { pc, note: spellChordTone(root, degree, accidentals, key), interval: degree.label, degree };
      });
      // La basse s'écrit comme dans le tableau (première note jouée)
      const bass = isInversion ? playedPairs[0].note : null;
      const noteIntervalPairs = insertMissingDegrees(playedPairs, template, rootPc, root, sorted, accidentals, key);

      results.push({
        rootPc,
        root,
        bassPc: isInversion ? bassPc : null,
        bass,
        suffix: template.suffix,
        chordName: englishNoteName(root) + template.suffix + (bass ? "/" + englishNoteName(bass) : ""),
        isInversion,
        priority:
          (SUFFIX_RANK[template.suffix] ?? 6) +
          (isInversion ? INVERSION_PENALTY : 0) +
          missing * MISSING_NOTE_PENALTY,
        noteIntervalPairs,
      });
    }
  }

  // Ordre : lecture la plus probable d'abord, puis alphabétique
  results.sort((a, b) => a.priority - b.priority || a.chordName.localeCompare(b.chordName));

  // Une seule entrée par nom d'accord, 4 au plus
  const seen = new Set();
  return results
    .filter((r) => !seen.has(r.chordName) && seen.add(r.chordName))
    .slice(0, 4);
}

/**
 * Ajoute les notes facultatives non jouées au tableau (`missing: true`).
 * Chacune reçoit la touche où on l'attendrait (`midi`) : son degré au-dessus de
 * la fondamentale jouée la plus grave, donc une octave plus haut pour les
 * extensions (9, 11, 13). La portée l'écrit à cette hauteur (`buildScoreNotes`
 * dans score.js), et le tableau, rangé du grave à l'aigu (première apparition
 * de chaque note jouée), la place au même endroit : Dm6/9/F joué Fa Ré Si Mi
 * sans La donne Fa Ré (La) Si Mi.
 *
 * `sorted` : notes MIDI jouées, du grave à l'aigu.
 */
function insertMissingDegrees(playedPairs, template, rootPc, root, sorted, accidentals, key) {
  const firstMidi = (pc) => sorted.find((n) => n % 12 === pc);
  const rootMidi = firstMidi(rootPc); // la fondamentale n'est jamais facultative
  const pairs = playedPairs.map((p) => ({ ...p, at: firstMidi(p.pc) }));
  for (const degree of template.degrees) {
    if (pairs.some((p) => p.degree === degree)) continue;
    const midi = rootMidi + degree.semitones;
    pairs.push({
      pc: (rootPc + degree.semitones) % 12,
      note: spellChordTone(root, degree, accidentals, key),
      interval: degree.label,
      missing: true,
      midi,
      degree,
      at: midi,
    });
  }
  // Tri stable : les notes jouées gardent leur ordre, déjà du grave à l'aigu
  pairs.sort((a, b) => a.at - b.at);
  // `degree` et `at` ne servent qu'au placement : les notes jouées gardent la
  // forme { pc, note, interval }, les absentes { pc, note, interval, missing, midi }
  for (const pair of pairs) {
    delete pair.degree;
    delete pair.at;
  }
  return pairs;
}

/** Notes jouées sans accord reconnu → paires pour le tableau (noms selon le réglage). */
export function buildPendingNotePairs(midiNotes, accidentals = DEFAULT_ACCIDENTALS, key = null) {
  const sorted = [...midiNotes].sort((a, b) => a - b);
  return [...new Set(sorted.map((n) => n % 12))].map((pc) => ({
    pc,
    note: spellPc(pc, accidentals, key),
    interval: "—",
  }));
}

// ─────────────────────────────────────────────
// CHORD EXPLORER (sens inverse : accord → touches)
// ─────────────────────────────────────────────

/** Note la plus grave possible d'un voicing (Do3, Do central, convention française). */
export const VOICING_LOWEST_NOTE = 60;

/**
 * Voicing canonique d'un accord : basse dans l'octave [VOICING_LOWEST_NOTE, +11],
 * puis les degrés de `template.voicing` empilés vers le haut.
 *
 * Le renversement k est une rotation de cet empilement : le k-ième degré passe
 * à la basse, les suivants gardent leur ordre et chacun est placé juste
 * au-dessus du précédent, puis viennent les degrés d'avant (Dm9 : D F A C E,
 * puis F A C E D, A C E D F, C E D F A, E D F A C, et retour à D F A C E).
 * Renvoie [{ midi, degree }] trié du grave à l'aigu.
 *
 * L'écart grave→aigu ne dépasse jamais 22 demi-tons, donc le voicing tient
 * dans [60, 93].
 */
export function buildChordVoicing(rootPc, template, inversion = 0) {
  const stack = template.voicing;
  const k = ((inversion % stack.length) + stack.length) % stack.length;
  const notes = [];
  for (const degree of [...stack.slice(k), ...stack.slice(0, k)]) {
    let midi = rootPc + degree.semitones;
    const prev = notes.at(-1)?.midi;
    // Juste au-dessus de la note précédente (1 à 12 demi-tons plus haut)
    if (prev !== undefined) midi = prev + 1 + ((((midi - prev - 1) % 12) + 12) % 12);
    notes.push({ midi, degree });
  }

  // Ramène la basse dans l'octave la plus grave du clavier
  const bass = notes[0].midi;
  const shift = VOICING_LOWEST_NOTE + (((bass - VOICING_LOWEST_NOTE) % 12) + 12) % 12 - bass;
  return notes.map((n) => ({ ...n, midi: n.midi + shift }));
}

/** Nombre de positions (état fondamental + renversements) d'un accord. */
export const inversionCount = (template) => template.voicing.length;

/** Données d'affichage (même forme que identifyChords) pour un voicing choisi. */
export function describeVoicing(rootPc, template, voicing, accidentals = DEFAULT_ACCIDENTALS, key = null) {
  const root = spellPc(rootPc, accidentals, key, template.suffix);
  const noteIntervalPairs = voicing.map((n) => ({
    pc: n.midi % 12,
    note: spellChordTone(root, n.degree, accidentals, key),
    interval: n.degree.label,
  }));
  const bassPc = voicing[0].midi % 12;
  const isInversion = bassPc !== rootPc;
  // La basse s'écrit comme dans le tableau des notes
  const bass = isInversion ? noteIntervalPairs[0].note : null;

  return {
    rootPc,
    root,
    bassPc: isInversion ? bassPc : null,
    bass,
    suffix: template.suffix,
    chordName: englishNoteName(root) + template.suffix + (bass ? "/" + englishNoteName(bass) : ""),
    isInversion,
    noteIntervalPairs,
  };
}

// ─────────────────────────────────────────────
// TONALITÉ ET DEGRÉS EN CHIFFRES ROMAINS
// Une tonalité est { signature, mode, tonic, tonicPc } (makeKey) :
// - signature : armure, de -7 (7♭) à +7 (7♯)
// - mode : "major" | "minor"
// - tonic : tonique orthographiée, déduite de l'armure et du mode (1♯ : Sol
//   majeur ou Mi mineur)
// ─────────────────────────────────────────────

export const MAX_SIGNATURE = 7;

const pcOfNote = (note) => (((LETTER_PCS[note.letter] + note.alter) % 12) + 12) % 12;

/** Tonique orthographiée d'une armure dans un mode (0 : Do majeur ou La mineur). */
export function keyTonic(signature, mode) {
  // Chaque dièse monte la tonique majeure d'une quinte (4 lettres, 7 demi-tons)
  const letter = (((signature * 4) % 7) + 7) % 7;
  const pc = (((signature * 7) % 12) + 12) % 12;
  const major = { letter, alter: ((pc - LETTER_PCS[letter] + 18) % 12) - 6 };
  // Relative mineure : sixte majeure au-dessus de la tonique majeure
  return mode === "minor" ? spellDegree(major, { step: 5, semitones: 9 }) : major;
}

/** Tonalité d'une armure et d'un mode. */
export function makeKey(signature, mode) {
  const tonic = keyTonic(signature, mode);
  return { signature, mode, tonic, tonicPc: pcOfNote(tonic) };
}

// Gamme de la tonalité (intervalles au-dessus de la tonique). En mineur : la
// mineure naturelle plus la sensible (mineure harmonique), sinon V et vii°
// seraient toujours hors gamme.
const MINOR_SCALE = [0, 2, 3, 5, 7, 8, 10, 11];
const keyScale = (mode) => (mode === "minor" ? MINOR_SCALE : MAJOR_SCALE);

// Lettre (nombre de lettres au-dessus de la tonique) de chaque intervalle,
// d'après le chiffre romain qu'il reçoit : ♭II, II, ♭III, III, IV, ♯IV, V,
// ♭VI, VI, ♭VII, VII (mêmes lettres en mineur classique : III, ♯III, VI, ♯VI…).
const STEP_BY_INTERVAL = [0, 1, 1, 2, 2, 3, 3, 4, 5, 5, 6, 6];

const inScale = (interval, key) => keyScale(key.mode).includes(interval);

/**
 * Degré (1 à 7) de chaque classe de hauteur de la gamme de la tonalité :
 * Map pc → degré. En mineur, la mineure naturelle seule (sans la sensible, que
 * le clavier montrerait comme un reste de la gamme majeure).
 */
export function scaleDegrees(key) {
  return new Map(
    keyScale(key.mode).slice(0, 7).map((interval, i) => [(key.tonicPc + interval) % 12, i + 1])
  );
}

// Accords diminués et demi-diminués : hors de la gamme, ils mènent au degré du
// dessus, dont ils sont la sensible. Ils s'écrivent donc avec un dièse sur le
// degré du dessous : C♯°7 en Do est ♯i°7 (vers ii), pas D♭°7 ni ♭ii°7.
const LEADING_SUFFIXES = new Set(["dim", "dim7", "dimM7", "m7♭5"]);
const leadsUp = (interval, suffix, key) => LEADING_SUFFIXES.has(suffix) && !inScale(interval, key);

/**
 * Nom d'une note de la gamme tel que l'écrit la tonalité (C♭ en Sol♭ majeur),
 * ou null si elle n'est pas dans la gamme ou s'écrirait avec 𝄪 ou 𝄫 (la
 * sensible F𝄪 de sol♯ mineur : le mode ♭/♯ n'écrit jamais de double altération).
 */
function keySpelling(pc, key) {
  const interval = (pc - key.tonicPc + 12) % 12;
  if (!inScale(interval, key)) return null;
  const note = spellDegree(key.tonic, { step: STEP_BY_INTERVAL[interval], semitones: interval });
  return Math.abs(note.alter) < 2 ? note : null;
}

/**
 * Note écrite d'après son degré dans la tonalité (mode ♭/♯) : sa lettre vient
 * du chiffre romain de l'intervalle (B♭ en Do = ♭VII, G♯ en Mi = III). Une note
 * de la gamme garde le nom que lui donne l'armure, même E♯, B♯, C♭ ou F♭ (le I
 * de Do♭ majeur est C♭, pas B) ; seuls 𝄪 et 𝄫 sont simplifiés, comme les
 * notes hors gamme (simplifyNote).
 * `suffix` : fondamentale d'un accord diminué hors gamme, écrite comme la
 * sensible du degré du dessus (voir LEADING_SUFFIXES).
 */
function spellInKey(pc, key, suffix = null) {
  const interval = (pc - key.tonicPc + 12) % 12;
  const step = STEP_BY_INTERVAL[leadsUp(interval, suffix, key) ? interval - 1 : interval];
  const note = spellDegree(key.tonic, { step, semitones: interval });
  return keySpelling(pc, key) ? note : simplifyNote(note);
}

const NUMERALS = ["I", "II", "III", "IV", "V", "VI", "VII"];
// [altération, degré 0–6] de chaque intervalle au-dessus de la tonique.
// Majeur, et mineur en notation jazz/pop (comptée depuis la gamme majeure de la tonique)
const ROMAN_MAJOR = [
  ["", 0], ["♭", 1], ["", 1], ["♭", 2], ["", 2], ["", 3],
  ["♯", 3], ["", 4], ["♭", 5], ["", 5], ["♭", 6], ["", 6],
];
// Mineur, notation classique (comptée depuis la gamme mineure)
const ROMAN_MINOR_CLASSICAL = [
  ["", 0], ["♭", 1], ["", 1], ["", 2], ["♯", 2], ["", 3],
  ["♯", 3], ["", 4], ["", 5], ["♯", 5], ["", 6], ["♯", 6],
];

export const ROMAN_NOTATIONS = ["classical", "jazz"];
export const DEFAULT_ROMAN_NOTATION = "classical";

// Symbole ajouté au chiffre : ° diminué, ø demi-diminué, + augmenté
const DEGREE_SYMBOLS = { dim: "°", dim7: "°", dimM7: "°", "m7♭5": "ø", aug: "+", aug7: "+" };

// Suffixe affiché après le chiffre : celui de l'accord, sans ce que la casse
// (m) ou le symbole (dim, aug) disent déjà. Une entrée par template (vérifié
// par les tests).
export const DEGREE_SUFFIXES = {
  "": "", m: "", dim: "", aug: "", sus2: "sus2", sus4: "sus4", 5: "5",
  6: "6", m6: "6", "6/9": "6/9", "m6/9": "6/9",
  maj7: "maj7", 7: "7", m7: "7", mM7: "(maj7)", dim7: "7", "m7♭5": "7", aug7: "7",
  "7sus4": "7sus4", "7♭5": "7♭5", "7♯5": "7♯5", "maj7♯5": "maj7♯5", dimM7: "(maj7)",
  maj9: "maj9", 9: "9", m9: "9", mM9: "(maj9)", add9: "add9", madd9: "add9", "9sus4": "9sus4",
  "7♭9": "7♭9", "7♯9": "7♯9", "7♯5♭9": "7♯5♭9", "7♯5♯9": "7♯5♯9",
  11: "11", m11: "11", maj11: "maj11", add11: "add11", "7♯11": "7♯11", "maj7♯11": "maj7♯11",
  13: "13", m13: "13", maj13: "maj13", "13♯11": "13♯11", "13♭9": "13♭9", "7♭13": "7♭13",
};

const TEMPLATES_BY_SUFFIX = new Map(CHORD_TEMPLATES.map((tpl) => [tpl.suffix, tpl]));

/** Degrés d'un type d'accord (« 1 », « ♭3 », « ♯5 »…). */
export const suffixDegrees = (suffix) => TEMPLATES_BY_SUFFIX.get(suffix).degrees.map((d) => d.label);

/** Vrai si l'accord a une tierce mineure (♭3) sans tierce majeure : chiffre en minuscules. */
export function hasMinorThird(suffix) {
  const labels = suffixDegrees(suffix);
  return labels.includes("♭3") && !labels.includes("3");
}

/**
 * Degré d'un accord dans une tonalité, en données (pas en texte) :
 * { accidental, numeral, lowercase, symbol, suffix, inKey, interval }.
 * Le texte affiché est romanText(degré) : « ♭VII7 », « ii7 », « viiø7 ».
 *
 * - `chord` : un résultat d'identifyChords ou de describeVoicing (rootPc,
 *   suffix, noteIntervalPairs), ou un élément d'historique ({ rootPc, suffix,
 *   pcs } : `pcs`, les classes de hauteur jouées ; sans elles, les degrés
 *   obligatoires du type).
 * - `notation` : "classical" (en mineur, comptée depuis la gamme mineure :
 *   III, VI, VII) ou "jazz" (depuis la gamme majeure de la tonique : ♭III,
 *   ♭VI, ♭VII). En majeur, les deux sont identiques.
 * - `inKey` : toutes les notes jouées sont dans la gamme (les notes facultatives
 *   absentes ne comptent pas).
 */
export function romanNumeral(chord, key, notation = DEFAULT_ROMAN_NOTATION) {
  const interval = (chord.rootPc - key.tonicPc + 12) % 12;
  const table = key.mode === "minor" && notation === "classical" ? ROMAN_MINOR_CLASSICAL : ROMAN_MAJOR;
  let [accidental, step] = table[interval];
  const symbol = DEGREE_SYMBOLS[chord.suffix] ?? "";
  // Accord diminué sur la sensible, en mineur classique : vii° et non ♯vii°
  if (interval === 11 && (symbol === "°" || symbol === "ø")) accidental = "";
  // Accord diminué hors gamme : sensible du degré du dessus (♯i°7 et non ♭ii°7)
  if (accidental === "♭" && leadsUp(interval, chord.suffix, key)) {
    accidental = "♯";
    step = (step + 6) % 7;
  }
  const scale = keyScale(key.mode);
  // Élément d'historique : ses notes jouées (pcs), à défaut les degrés obligatoires du type
  const playedPcs = chord.noteIntervalPairs
    ? chord.noteIntervalPairs.filter((p) => !p.missing).map((p) => p.pc)
    : chord.pcs ?? TEMPLATES_BY_SUFFIX.get(chord.suffix).required.map((i) => (chord.rootPc + i) % 12);
  const inKey = playedPcs.every((pc) => scale.includes((pc - key.tonicPc + 12) % 12));
  return {
    accidental,
    numeral: NUMERALS[step],
    lowercase: hasMinorThird(chord.suffix),
    symbol,
    suffix: DEGREE_SUFFIXES[chord.suffix] ?? chord.suffix,
    inKey,
    interval,
  };
}

/** Texte d'un degré : altération, chiffre (minuscules si tierce mineure), symbole, suffixe. */
export const romanText = (degree) =>
  degree.accidental + (degree.lowercase ? degree.numeral.toLowerCase() : degree.numeral) + degree.symbol + degree.suffix;

/**
 * Tonalité active : les lectures dont toutes les notes sont dans la gamme
 * passent devant, l'ordre d'identifyChords étant gardé dans chaque groupe
 * (en Do majeur, Am7 (vi7) avant C6). Sans tonalité, rien ne change.
 */
export function rankForKey(chords, key) {
  if (!key) return chords;
  const inKey = chords.map((c) => romanNumeral(c, key).inKey);
  return [...chords.filter((_, i) => inKey[i]), ...chords.filter((_, i) => !inKey[i])];
}
