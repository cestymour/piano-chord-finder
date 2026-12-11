// Tonalité et degrés en chiffres romains (chords.js) : tonique d'une armure,
// orthographe selon l'armure, romanNumeral, rankForKey.
import { describe, expect, test } from "vitest";
import {
  CHORD_TEMPLATES,
  DEGREE_SUFFIXES,
  buildChordVoicing,
  buildPendingNotePairs,
  describeVoicing,
  englishNoteName,
  identifyChords,
  keyTonic,
  makeKey,
  rankForKey,
  romanNumeral,
  romanText,
  scaleDegrees,
  spellPc,
} from "./chords.js";

const template = (suffix) => CHORD_TEMPLATES.find((tpl) => tpl.suffix === suffix);
/** Accord du dictionnaire (état fondamental), comme identifyChords le décrit. */
const chordOf = (rootPc, suffix, key = null) => {
  const tpl = template(suffix);
  return describeVoicing(rootPc, tpl, buildChordVoicing(rootPc, tpl), "auto", key);
};
const degreeText = (rootPc, suffix, key, notation = "classical") => romanText(romanNumeral(chordOf(rootPc, suffix), key, notation));

const C_MAJOR = makeKey(0, "major");
const A_MINOR = makeKey(0, "minor");

describe("keyTonic : tonique d'une armure", () => {
  test("les 15 armures en majeur et en mineur", () => {
    const major = [];
    const minor = [];
    for (let s = -7; s <= 7; s++) {
      major.push(englishNoteName(keyTonic(s, "major")));
      minor.push(englishNoteName(keyTonic(s, "minor")));
    }
    expect(major).toEqual(["C♭", "G♭", "D♭", "A♭", "E♭", "B♭", "F", "C", "G", "D", "A", "E", "B", "F♯", "C♯"]);
    expect(minor).toEqual(["A♭", "E♭", "B♭", "F", "C", "G", "D", "A", "E", "B", "F♯", "C♯", "G♯", "D♯", "A♯"]);
  });

  test("makeKey : classe de hauteur de la tonique", () => {
    expect(makeKey(2, "major").tonicPc).toBe(2);
    expect(makeKey(-6, "minor").tonicPc).toBe(3);
    expect(makeKey(-7, "major").tonicPc).toBe(11);
  });
});

describe("scaleDegrees : touches de la gamme sur le clavier", () => {
  test("Do majeur : les 7 touches blanches, Do degré 1", () => {
    expect([...scaleDegrees(makeKey(0, "major"))]).toEqual(
      [[0, 1], [2, 2], [4, 3], [5, 4], [7, 5], [9, 6], [11, 7]]
    );
  });

  test("mineur : la mineure naturelle seule, sans la sensible", () => {
    const aMinor = scaleDegrees(makeKey(0, "minor"));
    expect(aMinor.size).toBe(7);
    expect(aMinor.get(9)).toBe(1);
    expect(aMinor.get(7)).toBe(7); // Sol
    expect(aMinor.has(8)).toBe(false); // Sol♯
  });

  test("chaque tonalité a 7 degrés, la tonique en 1", () => {
    for (let s = -7; s <= 7; s++) {
      for (const mode of ["major", "minor"]) {
        const key = makeKey(s, mode);
        const degrees = scaleDegrees(key);
        expect(degrees.size).toBe(7);
        expect(degrees.get(key.tonicPc)).toBe(1);
      }
    }
  });
});

describe("romanNumeral", () => {
  // Accords naturels (triades et septièmes) de chaque tonalité, sur les 12 toniques
  const MAJOR_TRIADS = [[0, ""], [2, "m"], [4, "m"], [5, ""], [7, ""], [9, "m"], [11, "dim"]];
  const MAJOR_SEVENTHS = [[0, "maj7"], [2, "m7"], [4, "m7"], [5, "maj7"], [7, "7"], [9, "m7"], [11, "m7♭5"]];
  const MINOR_TRIADS = [[0, "m"], [2, "dim"], [3, ""], [5, "m"], [7, ""], [8, ""], [10, ""], [11, "dim"]];

  test.each([-7, -5, -3, -1, 0, 1, 2, 4, 6, 7])("majeur, armure %i : I ii iii IV V vi vii° et leurs septièmes", (s) => {
    const key = makeKey(s, "major");
    for (const notation of ["classical", "jazz"]) {
      expect(MAJOR_TRIADS.map(([i, suf]) => degreeText((key.tonicPc + i) % 12, suf, key, notation)))
        .toEqual(["I", "ii", "iii", "IV", "V", "vi", "vii°"]);
      expect(MAJOR_SEVENTHS.map(([i, suf]) => degreeText((key.tonicPc + i) % 12, suf, key, notation)))
        .toEqual(["Imaj7", "ii7", "iii7", "IVmaj7", "V7", "vi7", "viiø7"]);
    }
    for (const [i, suf] of [...MAJOR_TRIADS, ...MAJOR_SEVENTHS]) {
      expect(romanNumeral(chordOf((key.tonicPc + i) % 12, suf), key).inKey).toBe(true);
    }
  });

  test.each([-6, -3, 0, 1, 3, 5])("mineur, armure %i : classique et jazz/pop", (s) => {
    const key = makeKey(s, "minor");
    const texts = (notation) => MINOR_TRIADS.map(([i, suf]) => degreeText((key.tonicPc + i) % 12, suf, key, notation));
    expect(texts("classical")).toEqual(["i", "ii°", "III", "iv", "V", "VI", "VII", "vii°"]);
    expect(texts("jazz")).toEqual(["i", "ii°", "♭III", "iv", "V", "♭VI", "♭VII", "vii°"]);
    for (const [i, suf] of MINOR_TRIADS) expect(romanNumeral(chordOf((key.tonicPc + i) % 12, suf), key).inKey).toBe(true);
    // v mineur (sans la sensible) reste dans la gamme
    expect(romanNumeral(chordOf((key.tonicPc + 7) % 12, "m"), key).inKey).toBe(true);
  });

  test("les 12 intervalles chromatiques (accords majeurs)", () => {
    const all = (key, notation) => Array.from({ length: 12 }, (_, i) => degreeText(i, "", key, notation));
    const major = ["I", "♭II", "II", "♭III", "III", "IV", "♯IV", "V", "♭VI", "VI", "♭VII", "VII"];
    expect(all(C_MAJOR, "classical")).toEqual(major);
    expect(all(C_MAJOR, "jazz")).toEqual(major);
    expect(all(makeKey(-3, "minor"), "jazz")).toEqual(major); // do mineur, jazz : comme en majeur
    const aMinor = (i) => degreeText((9 + i) % 12, "", A_MINOR, "classical");
    expect(Array.from({ length: 12 }, (_, i) => aMinor(i)))
      .toEqual(["I", "♭II", "II", "III", "♯III", "IV", "♯IV", "V", "VI", "♯VI", "VII", "♯VII"]);
  });

  test("vii° sans ♯ sur la sensible en mineur classique, ♯vii ailleurs", () => {
    expect(degreeText(8, "dim", A_MINOR)).toBe("vii°");
    expect(degreeText(8, "m7♭5", A_MINOR)).toBe("viiø7");
    expect(degreeText(8, "dim7", A_MINOR)).toBe("vii°7");
    expect(degreeText(8, "m", A_MINOR)).toBe("♯vii");
  });

  test("diminué hors gamme : sensible du degré du dessus (♯, pas ♭)", () => {
    expect(degreeText(1, "dim7", C_MAJOR)).toBe("♯i°7");
    expect(degreeText(3, "dim", C_MAJOR)).toBe("♯ii°");
    expect(degreeText(8, "dim7", C_MAJOR)).toBe("♯v°7");
    expect(degreeText(10, "m7♭5", C_MAJOR)).toBe("♯viø7");
    expect(degreeText(6, "dim7", C_MAJOR)).toBe("♯iv°7"); // déjà ♯
    // Mineur : ♯i° hors gamme ; un diminué de la gamme garde son chiffre
    expect(degreeText(10, "dim", A_MINOR)).toBe("♯i°");
    expect(degreeText(0, "dim", A_MINOR, "jazz")).toBe("♭iii°");
    // Les autres types gardent le ♭ : D♭ = ♭II
    expect(degreeText(1, "", C_MAJOR)).toBe("♭II");
  });

  test.each([
    [0, "", "I"], [2, "m", "ii"], [2, "m7", "ii7"], [7, "7", "V7"], [0, "maj7", "Imaj7"],
    [7, "sus4", "Vsus4"], [7, "7sus4", "V7sus4"], [11, "dim", "vii°"], [11, "m7♭5", "viiø7"],
    [11, "dim7", "vii°7"], [4, "aug", "III+"], [9, "m9", "vi9"], [7, "7♭9", "V7♭9"],
    [7, "9", "V9"], [0, "6/9", "I6/9"], [2, "m6", "ii6"], [10, "", "♭VII"], [8, "", "♭VI"], [5, "m", "iv"],
  ])("en Do : pc %i %s → %s", (pc, suffix, expected) => {
    expect(degreeText(pc, suffix, C_MAJOR)).toBe(expected);
  });

  test("Am(maj7) en la mineur : i(maj7)", () => {
    expect(degreeText(9, "mM7", A_MINOR)).toBe("i(maj7)");
  });

  test("chaque type d'accord a un suffixe de degré", () => {
    expect(Object.keys(DEGREE_SUFFIXES).sort()).toEqual(CHORD_TEMPLATES.map((tpl) => tpl.suffix).sort());
  });

  test("le renversement ne change pas le degré", () => {
    const cOverE = identifyChords([64, 67, 72], "auto", { key: C_MAJOR })[0];
    expect(cOverE.chordName).toBe("C/E");
    expect(romanText(romanNumeral(cOverE, C_MAJOR))).toBe("I");
  });

  test("hors gamme : fondamentale hors gamme, ou type inattendu", () => {
    expect(romanNumeral(chordOf(10, ""), C_MAJOR).inKey).toBe(false); // B♭ = ♭VII
    expect(romanNumeral(chordOf(5, "m"), C_MAJOR).inKey).toBe(false); // Fm = iv
    expect(romanNumeral(chordOf(2, "7"), C_MAJOR).inKey).toBe(false); // D7 (F♯)
  });

  test("inKey ne compte pas les notes facultatives absentes", () => {
    // G7 sans quinte en Do, puis Dm7 sans quinte : la quinte absente ne compte pas
    const g7 = identifyChords([67, 71, 77], "auto", { key: C_MAJOR }).find((c) => c.chordName === "G7");
    expect(g7.noteIntervalPairs.some((p) => p.missing)).toBe(true);
    expect(romanNumeral(g7, C_MAJOR).inKey).toBe(true);
    // C7 sans quinte en Fa majeur (1♭) : dans la gamme ; avec un Fa♯ ajouté, non
    const c7 = identifyChords([60, 64, 70], "auto", { key: makeKey(-1, "major") })[0];
    expect(romanNumeral(c7, makeKey(-1, "major")).inKey).toBe(true);
  });

  test("élément d'historique (sans tableau des notes) : degrés obligatoires du type", () => {
    expect(romanNumeral({ rootPc: 7, suffix: "7" }, C_MAJOR).inKey).toBe(true);
    expect(romanNumeral({ rootPc: 10, suffix: "" }, C_MAJOR).inKey).toBe(false);
    expect(romanText(romanNumeral({ rootPc: 11, suffix: "m7♭5" }, C_MAJOR))).toBe("viiø7");
  });

  test("élément d'historique avec ses notes jouées : même couleur que la carte", () => {
    // Bm7 en Do avec sa quinte Fa♯ (facultative) : hors gamme, comme sur la carte
    const bm7 = identifyChords([59, 62, 66, 69], "auto", { key: C_MAJOR }).find((c) => c.chordName === "Bm7");
    expect(romanNumeral(bm7, C_MAJOR).inKey).toBe(false);
    expect(romanNumeral({ rootPc: 11, suffix: "m7", pcs: [11, 2, 6, 9] }, C_MAJOR).inKey).toBe(false);
    // Sans sa quinte : dans la gamme (degrés joués seulement)
    expect(romanNumeral({ rootPc: 11, suffix: "m7", pcs: [11, 2, 9] }, C_MAJOR).inKey).toBe(true);
  });
});

describe("rankForKey", () => {
  test("sans tonalité : même tableau", () => {
    const chords = identifyChords([60, 64, 67, 69], "auto");
    expect(rankForKey(chords, null)).toBe(chords);
  });

  test("lectures de la gamme d'abord, tri stable dans chaque groupe", () => {
    // D F♯ A C : D7 (hors gamme en Do) ; en Sol majeur, D7 = V7 dans la gamme
    const fake = [
      { rootPc: 1, suffix: "", noteIntervalPairs: [{ pc: 1 }, { pc: 5 }, { pc: 8 }], id: "a" },
      { rootPc: 0, suffix: "", noteIntervalPairs: [{ pc: 0 }, { pc: 4 }, { pc: 7 }], id: "b" },
      { rootPc: 3, suffix: "", noteIntervalPairs: [{ pc: 3 }, { pc: 7 }, { pc: 10 }], id: "c" },
      { rootPc: 9, suffix: "m", noteIntervalPairs: [{ pc: 9 }, { pc: 0 }, { pc: 4 }], id: "d" },
    ];
    expect(rankForKey(fake, C_MAJOR).map((c) => c.id)).toEqual(["b", "d", "a", "c"]);
  });

  test("en Do majeur, C E G A : C6 et Am7/C dans la gamme, ordre gardé", () => {
    const chords = rankForKey(identifyChords([60, 64, 67, 69], "auto", { key: C_MAJOR }), C_MAJOR);
    expect(chords.slice(0, 2).map((c) => c.chordName)).toEqual(["C6", "Am7/C"]);
  });
});

describe("orthographe selon l'armure (mode ♭/♯ seulement)", () => {
  const E_MAJOR = makeKey(4, "major");
  const F_MAJOR = makeKey(-1, "major");

  test("fondamentale écrite depuis la tonique et le degré", () => {
    // G♯m en Mi majeur (iii), et non A♭m
    expect(identifyChords([68, 71, 75], "auto", { key: E_MAJOR })[0].chordName).toBe("G♯m");
    expect(identifyChords([68, 71, 75], "auto")[0].chordName).toBe("A♭m");
    // B♭ en Fa majeur (IV) ; A♯ en Si majeur
    expect(identifyChords([70, 74, 77], "auto", { key: F_MAJOR })[0].chordName).toBe("B♭");
    expect(identifyChords([70, 74, 77], "auto", { key: makeKey(5, "major") })[0].chordName).toBe("A♯");
  });

  test("touches hors accord : selon l'armure", () => {
    expect(englishNoteName(spellPc(8, "auto", E_MAJOR))).toBe("G♯");
    expect(englishNoteName(spellPc(6, "auto", makeKey(-6, "major")))).toBe("G♭");
    expect(englishNoteName(spellPc(10, "auto", C_MAJOR))).toBe("B♭");
    expect(buildPendingNotePairs([68], "auto", E_MAJOR).map((p) => englishNoteName(p.note))).toEqual(["G♯"]);
  });

  const names = (chord) => chord.noteIntervalPairs.map((p) => englishNoteName(p.note));

  test("notes de la gamme : le nom de l'armure, même E♯, B♯, C♭, F♭", () => {
    // 7♯ : la sensible de Do♯ majeur s'écrit B♯ ; 6♭ : le IV de Sol♭ majeur est C♭
    expect(englishNoteName(spellPc(0, "auto", makeKey(7, "major")))).toBe("B♯");
    expect(englishNoteName(spellPc(11, "auto", makeKey(-6, "major")))).toBe("C♭");
    // Do♭ majeur : le I s'appelle C♭, comme le bouton de la tonalité
    const cFlat = makeKey(-7, "major");
    const tonic = identifyChords([59, 63, 66], "auto", { key: cFlat })[0];
    expect(tonic.chordName).toBe("C♭");
    expect(names(tonic)).toEqual(["C♭", "E♭", "G♭"]);
    // Fa♯ majeur : vii° = E♯dim (E♯ G♯ B)
    const fSharp = makeKey(6, "major");
    expect(names(chordOf(5, "dim", fSharp))).toEqual(["E♯", "G♯", "B"]);
    expect(chordOf(5, "dim", fSharp).chordName).toBe("E♯dim");
  });

  test("notes hors gamme et doubles altérations : simplifiées", () => {
    // E en Sol♭ majeur (♭VII) : E G♯ B, et non F♭ ni C♭
    const gFlat = makeKey(-6, "major");
    expect(chordOf(4, "", gFlat).chordName).toBe("E");
    expect(names(chordOf(4, "", gFlat))).toEqual(["E", "G♯", "B"]);
    // Sol♯ mineur : la sensible F𝄪 s'écrit G (jamais de 𝄪 en mode ♭/♯)
    const gSharpMinor = makeKey(5, "minor");
    expect(englishNoteName(spellPc(7, "auto", gSharpMinor))).toBe("G");
    expect(names(chordOf(3, "", gSharpMinor))).toEqual(["D♯", "G", "A♯"]);
    // Sans tonalité, rien ne change
    expect(englishNoteName(spellPc(11, "auto"))).toBe("B");
  });

  test("accord diminué hors gamme : sensible du degré du dessus", () => {
    // C♯°7 en Do (vers ii), G♯°7 (vers vi), D♯° (vers iii), A♯ø7 (vers vii)
    expect(chordOf(1, "dim7", C_MAJOR).chordName).toBe("C♯dim7");
    expect(chordOf(8, "dim7", C_MAJOR).chordName).toBe("G♯dim7");
    expect(chordOf(3, "dim", C_MAJOR).chordName).toBe("D♯dim");
    expect(chordOf(10, "m7♭5", C_MAJOR).chordName).toBe("A♯m7♭5");
    // Les autres types gardent leur nom : D♭ (♭II), A♭ (♭VI)
    expect(chordOf(1, "", C_MAJOR).chordName).toBe("D♭");
    expect(chordOf(8, "", C_MAJOR).chordName).toBe("A♭");
    // Diminué de la gamme : inchangé (ii° de la mineur)
    expect(chordOf(11, "dim", A_MINOR).chordName).toBe("Bdim");
  });

  test("réglages ♯ et ♭ inchangés", () => {
    expect(identifyChords([68, 71, 75], "sharp", { key: makeKey(-4, "major") })[0].chordName).toBe("G♯m");
    expect(identifyChords([68, 71, 75], "flat", { key: E_MAJOR })[0].chordName).toBe("A♭m");
    expect(englishNoteName(spellPc(8, "flat", E_MAJOR))).toBe("A♭");
  });

  test("toutes les tonalités et toutes les touches : la bonne hauteur", () => {
    const pcOf = (n) => ([0, 2, 4, 5, 7, 9, 11][n.letter] + n.alter + 12) % 12;
    for (let s = -7; s <= 7; s++) {
      for (const mode of ["major", "minor"]) {
        const key = makeKey(s, mode);
        for (let pc = 0; pc < 12; pc++) expect(pcOf(spellPc(pc, "auto", key))).toBe(pc);
      }
    }
  });
});
