// Tonalité choisie par l'utilisateur et suite des accords joués (fonctions
// pures, sans React) :
// - fenêtre de choix : tonique, mode et armure, toujours cohérents entre eux
// - historique des derniers accords et reconnaissance des cadences
// Le degré d'un accord (chiffres romains) est calculé par romanNumeral (chords.js).

import { MAX_SIGNATURE, hasMinorThird, makeKey, suffixDegrees } from "./chords.js"; // extension explicite : module importable tel quel depuis Node

// ─────────────────────────────────────────────
// FENÊTRE DE CHOIX DE LA TONALITÉ
// État : { mode, signature, chosen, last }
// - chosen : une tonique est choisie (la fonction est active)
// - last : dernière commande utilisée, "tonic" (tonique touchée ou jouée) ou
//   "signature" (armure) ; elle décide de ce qui reste quand le mode change.
// La tonalité n'est jamais gardée en mémoire : chaque ouverture repart de
// EMPTY_KEY_PICKER.
// ─────────────────────────────────────────────

export const EMPTY_KEY_PICKER = { mode: "major", signature: 0, chosen: false, last: null };

// Armure par défaut de chaque tonique (indice : classe de hauteur, 0 = Do)
const DEFAULT_SIGNATURES = {
  // Do, Ré♭, Ré, Mi♭, Mi, Fa, Fa♯, Sol, La♭, La, Si♭, Si
  major: [0, -5, 2, -3, 4, -1, 6, 1, -4, 3, -2, 5],
  // do, do♯, ré, mi♭, mi, fa, fa♯, sol, sol♯, la, si♭, si
  minor: [-3, 4, -1, -6, 1, -4, 3, -2, 5, 0, -5, 2],
};

/** Armure par défaut d'une tonique dans un mode. */
export const defaultSignature = (tonicPc, mode) => DEFAULT_SIGNATURES[mode][((tonicPc % 12) + 12) % 12];

/** Tonalité de l'état de la fenêtre, ou null si aucune tonique n'est choisie. */
export const pickerKey = (picker) => (picker.chosen ? makeKey(picker.signature, picker.mode) : null);

/** Tonique touchée ou jouée : l'armure suit (armure par défaut de la tonique). */
export function chooseTonic(picker, tonicPc, mode = picker.mode) {
  return { mode, signature: defaultSignature(tonicPc, mode), chosen: true, last: "tonic" };
}

/**
 * Tonique touchée dans la fenêtre : la tonique déjà choisie se désélectionne
 * (plus de tonalité, armure remise à 0, le mode reste) ; une autre est choisie.
 */
export function tapTonic(picker, tonicPc) {
  if (pickerKey(picker)?.tonicPc === tonicPc) return { ...EMPTY_KEY_PICKER, mode: picker.mode };
  return chooseTonic(picker, tonicPc);
}

/**
 * Changement de mode. La dernière commande l'emporte : une tonique choisie
 * reste et l'armure change (Ré majeur 2♯ → Ré mineur 1♭) ; une armure choisie
 * reste et la tonique glisse vers la relative (Sol majeur → Mi mineur, 1♯).
 * Sans tonique choisie, seul le mode change.
 */
export function setKeyMode(picker, mode) {
  if (mode === picker.mode) return picker;
  if (!picker.chosen || picker.last === "signature") return { ...picker, mode };
  return chooseTonic(picker, makeKey(picker.signature, picker.mode).tonicPc, mode);
}

/** Armure suivante (+1 : un dièse de plus ou un bémol de moins) ou précédente. */
export function stepSignature(picker, delta) {
  const signature = Math.max(-MAX_SIGNATURE, Math.min(MAX_SIGNATURE, picker.signature + delta));
  if (signature === picker.signature && picker.chosen) return picker;
  return { ...picker, signature, chosen: true, last: "signature" };
}

/**
 * Notes jouées pendant que la fenêtre est ouverte : elles règlent la tonique.
 * - une note seule (ou ses octaves) : la tonique, le mode ne change pas ;
 * - une note et sa tierce (deux classes de hauteur, quelle que soit l'octave) :
 *   la tonique et le mode (Do-Mi : Do majeur, Do-Mi♭ : Do mineur) ;
 * - un accord avec une tierce majeure ou mineure (7e et couleurs comprises) :
 *   la tonique et le mode ;
 * - un accord sans tierce (sus, quinte) : la tonique seulement ;
 * - un accord à quinte diminuée ou augmentée : ignoré.
 * `chord` : première lecture d'identifyChords (ou null).
 */
export function tonicFromPlayed(picker, midiNotes, chord) {
  const pcs = new Set(midiNotes.map((n) => n % 12));
  if (pcs.size === 1) return chooseTonic(picker, [...pcs][0]);
  if (pcs.size === 2) {
    // Une seule des deux distances (de a à b, de b à a) peut valoir 3 ou 4
    const [a, b] = [...pcs];
    for (const [low, high] of [[a, b], [b, a]]) {
      const third = (high - low + 12) % 12;
      if (third === 4) return chooseTonic(picker, low, "major");
      if (third === 3) return chooseTonic(picker, low, "minor");
    }
  }
  if (!chord) return picker;
  const degrees = suffixDegrees(chord.suffix);
  if (degrees.includes("♭5") || degrees.includes("♯5")) return picker;
  const mode = degrees.includes("3") ? "major" : degrees.includes("♭3") ? "minor" : picker.mode;
  return chooseTonic(picker, chord.rootPc, mode);
}

/** Classes de hauteur de notes MIDI, triées, en texte (« 0,4,7 ») : comparables d'un rendu à l'autre. */
export const pcsKey = (midiNotes) => [...new Set(midiNotes.map((n) => n % 12))].sort((a, b) => a - b).join(",");

/** Touches du clavier à l'écran, triées, en texte. */
export const notesKey = (midiNotes) => [...midiNotes].sort((a, b) => a - b).join(",");

// Notes déjà vues par la fenêtre de choix : { pcs, virtual } (pcsKey de toutes
// les notes jouées, notesKey des touches de l'écran).
export const EMPTY_SEEN = { pcs: "", virtual: "" };

/**
 * Les notes jouées changent : ont-elles été jouées (`choose` : relancer le
 * choix de la tonique, tonicFromPlayed, fenêtre ouverte ; l'accord peut entrer
 * dans l'historique) ou seulement relâchées ? Renvoie { seen, choose } (`seen` :
 * le même objet si rien n'a changé).
 * - une nouvelle classe de hauteur relance toujours le choix ;
 * - relâcher des touches du piano ne change rien : elles ne se relèvent pas
 *   toutes au même instant (Am7 relâché passerait par C) ;
 * - au clavier à l'écran, où l'on enlève une touche exprès (Do Mi Sol Mi♭,
 *   puis Mi retiré : do mineur), tout changement compte.
 */
export function seeNotes(seen, played) {
  if (played.pcs === seen.pcs && played.virtual === seen.virtual) return { seen, choose: false };
  const before = new Set(seen.pcs.split(","));
  const added = played.pcs.split(",").some((pc) => !before.has(pc));
  return { seen: played, choose: played.pcs !== "" && (added || played.virtual !== seen.virtual) };
}

// ─────────────────────────────────────────────
// HISTORIQUE ET CADENCES
// Un élément d'historique est { rootPc, suffix, pcs, inversion } : le
// renversement ne le distingue pas (C puis C/E ne compte qu'une fois) ; `pcs`
// (classes de hauteur jouées, facultatif) sert à dire si l'accord est dans la
// gamme, comme sur sa carte (romanNumeral) ; `inversion` (facultatif) : joué
// renversé, ce qui rend une cadence imparfaite.
// ─────────────────────────────────────────────

export const HISTORY_MAX = 8;

/** Ajoute un accord à l'historique (même tableau si c'est le même que le dernier). */
export function pushHistory(history, chord) {
  const last = history.at(-1);
  if (last && last.rootPc === chord.rootPc && last.suffix === chord.suffix) return history;
  const entry = { rootPc: chord.rootPc, suffix: chord.suffix };
  if (chord.pcs) entry.pcs = chord.pcs;
  if (chord.inversion) entry.inversion = true;
  return [...history, entry].slice(-HISTORY_MAX);
}

/** Identité d'un accord pour l'historique : fondamentale et type (pas le renversement). */
export const chordKey = (chord) => `${chord.rootPc}|${chord.suffix}`;

/**
 * Élément d'historique d'un accord affiché (résultat d'identifyChords) : ses
 * notes jouées (les facultatives absentes exclues) et son renversement.
 */
export function historyEntry(chord) {
  const pcs = chord.noteIntervalPairs.filter((p) => !p.missing).map((p) => p.pc);
  return { rootPc: chord.rootPc, suffix: chord.suffix, pcs, inversion: chord.isInversion };
}

/**
 * Accord joué pour choisir la tonique (`blocked`, chordKey) : il n'entre pas
 * dans l'historique tant qu'il reste affiché ; dès que l'accord affiché change,
 * le blocage tombe (null). Renvoie `blocked` tel quel sinon.
 */
export const releaseBlocked = (blocked, shownChord) =>
  blocked && (!shownChord || chordKey(shownChord) !== blocked) ? null : blocked;

export const CADENCES = ["perfect", "imperfect", "plagal", "deceptive", "iiVI", "half"];

const interval = (entry, key) => (entry.rootPc - key.tonicPc + 12) % 12;

// Famille du V : V, V7, Vsus4, V9, V7♭9… (pas v mineur), et vii°, viiø7 sur la sensible
const DIMINISHED = new Set(["dim", "dim7", "m7♭5", "dimM7"]);
function isDominant(entry, key) {
  const i = interval(entry, key);
  if (i === 7) return !hasMinorThird(entry.suffix);
  return i === 11 && DIMINISHED.has(entry.suffix);
}
// V lui-même (pas vii°) : la demi-cadence s'arrête sur lui
const isFifth = (entry, key) => interval(entry, key) === 7 && !hasMinorThird(entry.suffix);
// ii, ii7, iiø7 (tierce mineure)
const isTwo = (entry, key) => interval(entry, key) === 2 && hasMinorThird(entry.suffix);

// Accord d'arrivée (I, IV, vi…) : une tierce (majeure ou mineure) et une quinte
// juste. Les accords diminués, augmentés, sus et quintes seules n'en sont pas
// (G7 → Cdim n'est pas une cadence parfaite). Les 7e et couleurs restent (I7 du
// blues, IVmaj7, vi7) ; tierce majeure ou mineure dans les deux modes (tierce
// picarde en mineur, i d'emprunt en majeur).
function isStable(entry) {
  const degrees = suffixDegrees(entry.suffix);
  return degrees.includes("5") && (degrees.includes("3") || degrees.includes("♭3"));
}
// vi en majeur (tierce mineure), VI en mineur (tierce majeure) : V → A7 en Do
// n'est pas une cadence rompue (c'est un V/ii)
function isSubmediant(entry, key) {
  if (!isStable(entry)) return false;
  return key.mode === "minor"
    ? interval(entry, key) === 8 && !hasMinorThird(entry.suffix)
    : interval(entry, key) === 9 && hasMinorThird(entry.suffix);
}

/**
 * Cadence formée par les derniers accords de l'historique, ou null. Lecture
 * par fonction, pas par nom exact ; l'accord d'arrivée (I, IV, vi) doit avoir
 * une tierce et une quinte juste (isStable) :
 * - V → I (ou i), tous deux à l'état fondamental : "perfect" ; plusieurs
 *   accords de la famille du V de suite comptent comme un seul (Vsus4 → V → I) ;
 * - famille du V → I avec un renversement (V → I/E, V/D → I), ou vii° → I :
 *   "imperfect" ;
 * - ii → V → I : "iiVI" ;
 * - IV (ou iv) → I : "plagal" ;
 * - V → vi mineur (VI majeur en mineur) : "deceptive" ;
 * - `atRest` (toutes les touches relâchées depuis un moment) et dernier
 *   accord V : "half" (demi-cadence).
 */
export function detectCadence(history, key, { atRest = false } = {}) {
  const last = history.at(-1);
  if (!last || !key) return null;
  if (atRest) return isFifth(last, key) ? "half" : null;
  if (history.length < 2) return null;
  const prev = history.at(-2);

  if (interval(last, key) === 0) {
    if (!isStable(last)) return null;
    // Accords de la famille du V juste avant le I
    let j = history.length - 2;
    let fifth = false;
    while (j >= 0 && isDominant(history[j], key)) {
      fifth ||= isFifth(history[j], key);
      j--;
    }
    if (j < history.length - 2) {
      if (fifth && j >= 0 && isTwo(history[j], key)) return "iiVI";
      // Parfaite : V puis I, tous deux à l'état fondamental
      return isFifth(prev, key) && !prev.inversion && !last.inversion ? "perfect" : "imperfect";
    }
    if (interval(prev, key) === 5 && isStable(prev)) return "plagal";
    return null;
  }

  if (isSubmediant(last, key) && isFifth(prev, key)) return "deceptive";
  return null;
}

// Suite des accords de l'écran Piano : { history, cadence } ; cadence est
// { type, seq } (seq change à chaque cadence reconnue, même deux fois la même)
// ou null.
export const EMPTY_PROGRESSION = { history: [], cadence: null };

const withCadence = (progression, history, type) => ({
  history,
  cadence: type ? { type, seq: (progression.cadence?.seq ?? 0) + 1 } : progression.cadence,
});

/**
 * `chord` complète le dernier accord de l'historique `last` : toutes les notes
 * de `last` y sont, et ce n'est pas le même accord (G5 → G → G7).
 */
export function buildsOn(last, chord) {
  if (!last?.pcs || !chord.pcs || chordKey(last) === chordKey(chord)) return false;
  return last.pcs.every((pc) => chord.pcs.includes(pc));
}

/**
 * Un accord est resté joué assez longtemps : il entre dans l'historique.
 * `replaceLast` : il remplace le dernier (accord encore en train de se poser,
 * voir buildsOn) au lieu de s'ajouter après.
 */
export function addToProgression(progression, chord, key, { replaceLast = false } = {}) {
  const base = replaceLast ? progression.history.slice(0, -1) : progression.history;
  const history = pushHistory(base, chord);
  if (!replaceLast && history === progression.history) return progression;
  return withCadence(progression, history, detectCadence(history, key));
}

/** Silence (toutes les touches relâchées) : demi-cadence si le dernier accord est V. */
export function restProgression(progression, key) {
  const type = detectCadence(progression.history, key, { atRest: true });
  return type ? withCadence(progression, progression.history, type) : progression;
}
