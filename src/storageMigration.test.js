import { describe, it, expect } from "vitest";
import { migrateLegacyStorage } from "./storageMigration.js";

/** Stockage minimal en mémoire, avec la même interface que localStorage. */
function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    get length() { return data.size; },
    key: (i) => [...data.keys()][i] ?? null,
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => { data.set(k, String(v)); },
    removeItem: (k) => { data.delete(k); },
    dump: () => Object.fromEntries(data),
  };
}

describe("migrateLegacyStorage", () => {
  it("copie les anciennes clés vers les nouvelles et supprime les anciennes", () => {
    const s = memoryStorage({
      "instantchordbt.language": "fr",
      "instantchordbt.bluetoothDevice": "abc",
      autre: "x",
    });
    migrateLegacyStorage(s);
    expect(s.dump()).toEqual({
      "pianochordfinder.language": "fr",
      "pianochordfinder.bluetoothDevice": "abc",
      autre: "x",
    });
  });

  it("n'écrase pas une valeur déjà présente sous la nouvelle clé", () => {
    const s = memoryStorage({ "instantchordbt.sound": "off", "pianochordfinder.sound": "on" });
    migrateLegacyStorage(s);
    expect(s.dump()).toEqual({ "pianochordfinder.sound": "on" });
  });

  it("ne fait rien sans ancienne clé, et ne lève pas si le stockage échoue", () => {
    const s = memoryStorage({ "pianochordfinder.theme": "light" });
    migrateLegacyStorage(s);
    expect(s.dump()).toEqual({ "pianochordfinder.theme": "light" });
    expect(() => migrateLegacyStorage({ get length() { throw new Error("bloqué"); } })).not.toThrow();
  });
});
