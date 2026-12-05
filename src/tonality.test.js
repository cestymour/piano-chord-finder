import { describe, expect, test } from "vitest";
import { englishNoteName, identifyChords, makeKey } from "./chords.js";
import {
  EMPTY_KEY_PICKER,
  EMPTY_PROGRESSION,
  EMPTY_SEEN,
  HISTORY_MAX,
  addToProgression,
  buildsOn,
  chooseTonic,
  chordKey,
  defaultSignature,
  detectCadence,
  historyEntry,
  notesKey,
  pcsKey,
  pickerKey,
  pushHistory,
  releaseBlocked,
  restProgression,
  seeNotes,
  setKeyMode,
  stepSignature,
  tapTonic,
  tonicFromPlayed,
} from "./tonality.js";

/** Nom de la tonalité de la fenêtre (« D major », « B minor »), ou null. */
const keyName = (picker) => {
  const key = pickerKey(picker);
  return key ? `${englishNoteName(key.tonic)} ${key.mode}` : null;
};
const play = (picker, notes) => tonicFromPlayed(picker, notes, identifyChords(notes)[0] ?? null);

describe("fenêtre de choix de la tonalité", () => {
  test("vide à l'ouverture : aucune tonalité", () => {
    expect(pickerKey(EMPTY_KEY_PICKER)).toBe(null);
    expect(EMPTY_KEY_PICKER).toMatchObject({ mode: "major", signature: 0, chosen: false });
  });

  test("armure par défaut de chaque tonique", () => {
    expect(Array.from({ length: 12 }, (_, pc) => defaultSignature(pc, "major"))).toEqual([0, -5, 2, -3, 4, -1, 6, 1, -4, 3, -2, 5]);
    expect(Array.from({ length: 12 }, (_, pc) => defaultSignature(pc, "minor"))).toEqual([-3, 4, -1, -6, 1, -4, 3, -2, 5, 0, -5, 2]);
  });

  test("toucher la tonique choisie la désélectionne (le mode reste)", () => {
    const fSharp = tapTonic(EMPTY_KEY_PICKER, 6);
    expect(keyName(fSharp)).toBe("F♯ major");
    expect(tapTonic(fSharp, 6)).toEqual(EMPTY_KEY_PICKER);
    expect(keyName(tapTonic(fSharp, 2))).toBe("D major");
    const bMinor = tapTonic(setKeyMode(EMPTY_KEY_PICKER, "minor"), 11);
    expect(keyName(bMinor)).toBe("B minor");
    expect(tapTonic(bMinor, 11)).toEqual({ ...EMPTY_KEY_PICKER, mode: "minor" });
  });

  test("toucher une tonique : la tonalité et son armure", () => {
    const picker = chooseTonic(EMPTY_KEY_PICKER, 2);
    expect(keyName(picker)).toBe("D major");
    expect(picker.signature).toBe(2);
    expect(keyName(chooseTonic(setKeyMode(EMPTY_KEY_PICKER, "minor"), 3))).toBe("E♭ minor");
  });

  test("changer de mode après une tonique : la tonique reste, l'armure change", () => {
    const picker = setKeyMode(chooseTonic(EMPTY_KEY_PICKER, 2), "minor");
    expect(keyName(picker)).toBe("D minor");
    expect(picker.signature).toBe(-1);
  });

  test("changer de mode après l'armure : l'armure reste, la tonique glisse vers la relative", () => {
    const picker = setKeyMode(stepSignature(EMPTY_KEY_PICKER, 1), "minor");
    expect(keyName(picker)).toBe("E minor");
    expect(picker.signature).toBe(1);
    expect(keyName(setKeyMode(picker, "major"))).toBe("G major");
  });

  test("changer de mode sans tonique : seul le mode change", () => {
    const picker = setKeyMode(EMPTY_KEY_PICKER, "minor");
    expect(pickerKey(picker)).toBe(null);
    expect(picker.mode).toBe("minor");
  });

  test("l'armure choisit une tonalité, dans les limites 7♭ à 7♯", () => {
    expect(keyName(stepSignature(EMPTY_KEY_PICKER, -1))).toBe("F major");
    let picker = EMPTY_KEY_PICKER;
    for (let i = 0; i < 10; i++) picker = stepSignature(picker, 1);
    expect(picker.signature).toBe(7);
    expect(keyName(picker)).toBe("C♯ major");
    // 6♭ / 6♯ : même tonique sur les touches, nom différent
    const fSharp = chooseTonic(EMPTY_KEY_PICKER, 6);
    expect(keyName(fSharp)).toBe("F♯ major");
    expect(keyName(stepSignature(fSharp, -12))).toBe("G♭ major");
    expect(pickerKey(stepSignature(fSharp, -12)).tonicPc).toBe(6);
  });

  test("les 15 armures donnent toutes une tonalité dans les deux modes", () => {
    for (let s = -7; s <= 7; s++) {
      for (const mode of ["major", "minor"]) {
        const key = pickerKey({ mode, signature: s, chosen: true, last: "signature" });
        expect(key.signature).toBe(s);
        expect(key.mode).toBe(mode);
      }
    }
  });

  describe("tonique jouée au piano", () => {
    test("note seule : la tonique, le mode ne change pas", () => {
      expect(keyName(play(EMPTY_KEY_PICKER, [62]))).toBe("D major");
      expect(keyName(play(setKeyMode(EMPTY_KEY_PICKER, "minor"), [57, 69]))).toBe("A minor");
    });

    test("une note et sa tierce : tonique et mode, quelle que soit l'octave", () => {
      expect(keyName(play(setKeyMode(EMPTY_KEY_PICKER, "minor"), [60, 64]))).toBe("C major");
      expect(keyName(play(EMPTY_KEY_PICKER, [60, 63]))).toBe("C minor");
      // tierce sous la tonique (Mi3 Do4) : toujours Do majeur
      expect(keyName(play(setKeyMode(EMPTY_KEY_PICKER, "minor"), [52, 60]))).toBe("C major");
      expect(keyName(play(EMPTY_KEY_PICKER, [57, 72]))).toBe("A minor");
      expect(keyName(play(EMPTY_KEY_PICKER, [66, 70]))).toBe("F♯ major");
    });

    test("accord majeur ou mineur (7e comprise) : tonique et mode", () => {
      expect(keyName(play(EMPTY_KEY_PICKER, [57, 60, 64]))).toBe("A minor");
      expect(keyName(play(setKeyMode(EMPTY_KEY_PICKER, "minor"), [60, 64, 67, 71]))).toBe("C major");
      expect(keyName(play(EMPTY_KEY_PICKER, [62, 65, 69, 72]))).toBe("D minor");
    });

    test("accord sans tierce : la tonique seulement", () => {
      expect(keyName(play(setKeyMode(EMPTY_KEY_PICKER, "minor"), [62, 67, 69]))).toBe("D minor");
    });

    test("diminué ou augmenté : ignoré", () => {
      const picker = chooseTonic(EMPTY_KEY_PICKER, 0);
      expect(play(picker, [71, 74, 77])).toBe(picker);
      expect(play(picker, [60, 64, 68])).toBe(picker);
    });

    test("notes sans accord reconnu : ignorées", () => {
      expect(play(EMPTY_KEY_PICKER, [60, 61])).toBe(EMPTY_KEY_PICKER);
    });
  });
});

describe("historique", () => {
  const G = { rootPc: 7, suffix: "" };
  test("deux accords identiques de suite ne comptent qu'une fois", () => {
    const history = pushHistory([], G);
    expect(pushHistory(history, { ...G })).toBe(history);
    expect(pushHistory(history, { rootPc: 7, suffix: "7" })).toHaveLength(2);
  });

  test("les notes jouées (pcs) sont gardées quand elles sont données", () => {
    expect(pushHistory([], { rootPc: 11, suffix: "m7", pcs: [11, 2, 6, 9] })[0].pcs).toEqual([11, 2, 6, 9]);
    expect(pushHistory([], G)[0]).toEqual(G);
  });

  test("le renversement est gardé, sans distinguer deux accords", () => {
    const history = pushHistory([], { ...G, inversion: true });
    expect(history[0].inversion).toBe(true);
    expect(pushHistory(history, G)).toBe(history);
    expect(pushHistory([], { ...G, inversion: false })[0]).toEqual(G);
  });

  test(`${HISTORY_MAX} accords au plus, les plus récents gardés`, () => {
    let history = [];
    for (let i = 0; i < 12; i++) history = pushHistory(history, { rootPc: i, suffix: "" });
    expect(history).toHaveLength(HISTORY_MAX);
    expect(history.at(-1).rootPc).toBe(11);
  });
});

describe("cadences", () => {
  const C = makeKey(0, "major");
  const Am = makeKey(0, "minor");
  /** Degrés écrits à la main en Do majeur : [intervalle, suffixe]. */
  const seq = (key, ...chords) => chords.map(([i, suffix]) => ({ rootPc: (key.tonicPc + i) % 12, suffix }));

  test.each([
    ["V → I", [[7, ""], [0, ""]], "perfect"],
    ["V7 → I", [[7, "7"], [0, "maj7"]], "perfect"],
    ["vii° → I : imparfaite", [[11, "dim"], [0, ""]], "imperfect"],
    ["V → vii° → I : imparfaite", [[7, ""], [11, "dim7"], [0, ""]], "imperfect"],
    ["Vsus4 → V → I : une seule cadence parfaite", [[7, "sus4"], [7, ""], [0, ""]], "perfect"],
    ["ii → V → I", [[2, "m"], [7, ""], [0, ""]], "iiVI"],
    ["ii7 → V7 → Imaj7", [[2, "m7"], [7, "7"], [0, "maj7"]], "iiVI"],
    ["ii7 → V7sus4 → V7 → I", [[2, "m7"], [7, "7sus4"], [7, "7"], [0, ""]], "iiVI"],
    ["IV → I", [[5, ""], [0, ""]], "plagal"],
    ["iv → I", [[5, "m"], [0, ""]], "plagal"],
    ["V → vi", [[7, ""], [9, "m"]], "deceptive"],
    ["V7 → vi7", [[7, "7"], [9, "m7"]], "deceptive"],
    ["V7 → I7 (blues)", [[7, "7"], [0, "7"]], "perfect"],
    ["V7 → i (emprunt)", [[7, "7"], [0, "m"]], "perfect"],
    ["IVmaj7 → I", [[5, "maj7"], [0, ""]], "plagal"],
    ["V7 → I° (pas un accord d'arrivée)", [[7, "7"], [0, "dim"]], null],
    ["V7 → I+ (pas un accord d'arrivée)", [[7, "7"], [0, "aug"]], null],
    ["V7 → Isus4", [[7, "7"], [0, "sus4"]], null],
    ["V7 → I5", [[7, "7"], [0, "5"]], null],
    ["IV° → I (pas plagale)", [[5, "dim"], [0, ""]], null],
    ["IVsus2 → I (pas plagale)", [[5, "sus2"], [0, ""]], null],
    ["V7 → VI7 (V/ii, pas rompue)", [[7, "7"], [9, "7"]], null],
    ["V7 → VI (pas rompue)", [[7, "7"], [9, ""]], null],
    ["V7 → vi° (pas rompue)", [[7, "7"], [9, "dim"]], null],
    ["I → IV", [[0, ""], [5, ""]], null],
    ["v → I (pas une dominante)", [[7, "m"], [0, ""]], null],
    ["I seul", [[0, ""]], null],
  ])("Do majeur : %s", (_, chords, expected) => {
    expect(detectCadence(seq(C, ...chords), C)).toBe(expected);
  });

  test("la mineur : V → i parfaite, V → VI rompue, ii° → V → i", () => {
    expect(detectCadence(seq(Am, [7, ""], [0, "m"]), Am)).toBe("perfect");
    expect(detectCadence(seq(Am, [7, "7"], [8, ""]), Am)).toBe("deceptive");
    expect(detectCadence(seq(Am, [2, "m7♭5"], [7, "7"], [0, "m"]), Am)).toBe("iiVI");
  });

  test("la mineur : tierce picarde, VI mineur pas rompue, i° non", () => {
    expect(detectCadence(seq(Am, [7, "7"], [0, ""]), Am)).toBe("perfect");
    expect(detectCadence(seq(Am, [7, "7"], [8, "m"]), Am)).toBe(null);
    expect(detectCadence(seq(Am, [7, "7"], [0, "dim"]), Am)).toBe(null);
  });

  test("renversement : cadence imparfaite (V → I/E, V/D → I) ; ii – V – I reste reconnu", () => {
    const at = (key, i, suffix, inversion = false) => ({ rootPc: (key.tonicPc + i) % 12, suffix, inversion });
    expect(detectCadence([at(C, 7, "7"), at(C, 0, "", true)], C)).toBe("imperfect");
    expect(detectCadence([at(C, 7, "7", true), at(C, 0, "")], C)).toBe("imperfect");
    expect(detectCadence([at(C, 7, "7"), at(C, 0, "")], C)).toBe("perfect");
    expect(detectCadence([at(C, 2, "m7"), at(C, 7, "7", true), at(C, 0, "", true)], C)).toBe("iiVI");
    // Vsus4 renversé puis V à l'état fondamental : seul le dernier V compte
    expect(detectCadence([at(C, 7, "sus4", true), at(C, 7, "7"), at(C, 0, "")], C)).toBe("perfect");
  });

  test("demi-cadence : seulement au repos, sur V", () => {
    const history = seq(C, [0, ""], [7, ""]);
    expect(detectCadence(history, C)).toBe(null);
    expect(detectCadence(history, C, { atRest: true })).toBe("half");
    expect(detectCadence(seq(C, [0, ""], [5, ""]), C, { atRest: true })).toBe(null);
    expect(detectCadence(seq(C, [11, "dim"]), C, { atRest: true })).toBe(null);
  });

  test("sans tonalité ni historique : rien", () => {
    expect(detectCadence([], C)).toBe(null);
    expect(detectCadence(seq(C, [7, ""], [0, ""]), null)).toBe(null);
  });
});

describe("progression (historique + dernière cadence)", () => {
  const C = makeKey(0, "major");
  test("accords ajoutés, cadence reconnue, doublon et renversement sans effet", () => {
    let p = EMPTY_PROGRESSION;
    p = addToProgression(p, { rootPc: 7, suffix: "7" }, C);
    expect(p.cadence).toBe(null);
    const same = addToProgression(p, { rootPc: 7, suffix: "7" }, C);
    expect(same).toBe(p);
    p = addToProgression(p, { rootPc: 0, suffix: "" }, C);
    expect(p.cadence).toEqual({ type: "perfect", seq: 1 });
    // Un accord suivant sans cadence garde l'affichage de la dernière
    p = addToProgression(p, { rootPc: 5, suffix: "" }, C);
    expect(p.cadence.type).toBe("perfect");
    expect(p.history.map((e) => e.rootPc)).toEqual([7, 0, 5]);
  });

  test("silence après V : demi-cadence ; la même cadence deux fois change de numéro", () => {
    let p = addToProgression(EMPTY_PROGRESSION, { rootPc: 7, suffix: "" }, C);
    expect(restProgression(addToProgression(p, { rootPc: 0, suffix: "" }, C), C).cadence.type).toBe("perfect");
    p = restProgression(p, C);
    expect(p.cadence).toEqual({ type: "half", seq: 1 });
    expect(restProgression(p, C).cadence).toEqual({ type: "half", seq: 2 });
  });

  test("accord complété (buildsOn) : il remplace le dernier, la cadence est relue", () => {
    const G5 = { rootPc: 7, suffix: "5", pcs: [7, 2] };
    const G = { rootPc: 7, suffix: "", pcs: [7, 11, 2] };
    const G7 = { rootPc: 7, suffix: "7", pcs: [7, 11, 2, 5] };
    const Cmaj = { rootPc: 0, suffix: "", pcs: [0, 4, 7] };
    expect(buildsOn(G5, G)).toBe(true);
    expect(buildsOn(G, G7)).toBe(true);
    expect(buildsOn(G7, G)).toBe(false); // des notes en moins
    expect(buildsOn(G, { ...G })).toBe(false); // le même accord
    expect(buildsOn(G, Cmaj)).toBe(false);
    expect(buildsOn(undefined, G)).toBe(false);

    let p = addToProgression(EMPTY_PROGRESSION, G5, C);
    p = addToProgression(p, G, C, { replaceLast: true });
    p = addToProgression(p, G7, C, { replaceLast: true });
    expect(p.history.map((e) => e.suffix)).toEqual(["7"]);
    // Sans remplacement (enrichissement voulu) : V puis V7
    const both = addToProgression(addToProgression(EMPTY_PROGRESSION, G, C), G7, C);
    expect(both.history.map((e) => e.suffix)).toEqual(["", "7"]);
    // C5 entré puis complété en C : la cadence parfaite est reconnue
    let q = addToProgression(EMPTY_PROGRESSION, G7, C);
    q = addToProgression(q, { rootPc: 0, suffix: "5", pcs: [0, 7] }, C);
    expect(q.cadence).toBe(null);
    q = addToProgression(q, Cmaj, C, { replaceLast: true });
    expect(q.history.map((e) => e.rootPc)).toEqual([7, 0]);
    expect(q.cadence.type).toBe("perfect");
  });
});

describe("notes jouées pendant le choix de la tonalité (seeNotes)", () => {
  const played = (notes, virtual = []) => ({ pcs: pcsKey(notes), virtual: notesKey(virtual) });

  test("clés : classes de hauteur et touches triées", () => {
    expect(pcsKey([67, 60, 64, 72])).toBe("0,4,7");
    expect(notesKey([64, 60])).toBe("60,64");
  });

  test("rien de changé : même objet, pas de choix", () => {
    const seen = played([60, 64, 67]);
    expect(seeNotes(seen, played([72, 64, 67]))).toEqual({ seen, choose: false });
    expect(seeNotes(seen, played([72, 64, 67])).seen).toBe(seen);
  });

  test("une nouvelle classe de hauteur relance le choix", () => {
    const next = seeNotes(EMPTY_SEEN, played([60, 64, 67]));
    expect(next.choose).toBe(true);
    expect(seeNotes(next.seen, played([60, 63, 64, 67])).choose).toBe(true);
  });

  test("piano : relâcher des touches ne relance rien (Am7 relâché passerait par C)", () => {
    const seen = played([57, 60, 64, 67]);
    const next = seeNotes(seen, played([60, 64, 67]));
    expect(next.choose).toBe(false);
    expect(next.seen).not.toBe(seen); // mais les notes vues suivent
    expect(seeNotes(next.seen, played([])).choose).toBe(false);
  });

  test("clavier à l'écran : retirer une touche relance le choix", () => {
    const seen = played([60, 63, 64, 67], [60, 63, 64, 67]);
    expect(seeNotes(seen, played([60, 63, 67], [60, 63, 67])).choose).toBe(true);
    // Plus aucune touche : rien à choisir
    expect(seeNotes(seen, played([], [])).choose).toBe(false);
  });
});

describe("accords de l'historique", () => {
  const C = makeKey(0, "major");

  test("historyEntry : notes jouées (absentes exclues) et renversement", () => {
    const g7 = identifyChords([71, 74, 77, 79], "auto", { key: C }).find((c) => c.chordName === "G7/B");
    expect(historyEntry(g7)).toEqual({ rootPc: 7, suffix: "7", pcs: [11, 2, 5, 7], inversion: true });
    const g7NoFifth = identifyChords([67, 71, 77], "auto", { key: C }).find((c) => c.chordName === "G7");
    expect(historyEntry(g7NoFifth)).toEqual({ rootPc: 7, suffix: "7", pcs: [7, 11, 5], inversion: false });
  });

  test("releaseBlocked : l'accord bloqué le reste tant qu'il est affiché", () => {
    const c = { rootPc: 0, suffix: "" };
    const blocked = chordKey(c);
    expect(releaseBlocked(null, c)).toBe(null);
    expect(releaseBlocked(blocked, { ...c, isInversion: true })).toBe(blocked); // renversement : même accord
    expect(releaseBlocked(blocked, { rootPc: 7, suffix: "" })).toBe(null);
    expect(releaseBlocked(blocked, null)).toBe(null);
  });
});
