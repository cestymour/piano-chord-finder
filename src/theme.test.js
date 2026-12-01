import { describe, expect, test } from "vitest";
import {
  DEFAULT_ACCENT_HUE,
  THEMES,
  DEFAULT_THEME,
  accentColor,
  accentVariables,
  applyAppearance,
  contrastRatio,
  normalizeHue,
  resolveTheme,
} from "./theme.js";

const HUES = Array.from({ length: 72 }, (_, i) => i * 5);

describe("thème", () => {
  test("foncé par défaut, trois choix", () => {
    expect(THEMES).toEqual(["dark", "light", "system"]);
    expect(DEFAULT_THEME).toBe("dark");
  });

  test("système : suit l'appareil ; foncé et clair : imposés", () => {
    expect(resolveTheme("system", true)).toBe("light");
    expect(resolveTheme("system", false)).toBe("dark");
    expect(resolveTheme("dark", true)).toBe("dark");
    expect(resolveTheme("light", false)).toBe("light");
  });
});

describe("teinte", () => {
  test("ramenée à un entier de 0 à 359", () => {
    expect(normalizeHue(370)).toBe(10);
    expect(normalizeHue(-10)).toBe(350);
    expect(normalizeHue(359.6)).toBe(0);
    expect(normalizeHue("42")).toBe(42);
  });

  test("valeur invalide : teinte par défaut", () => {
    for (const value of [undefined, null, "", "abc", NaN, Infinity]) {
      expect(normalizeHue(value)).toBe(DEFAULT_ACCENT_HUE);
    }
  });
});

describe("couleur d'accent", () => {
  test("par défaut : le turquoise d'origine (#3ef0e6) en thème foncé", () => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(accentColor(DEFAULT_ACCENT_HUE, "dark").slice(i, i + 2), 16));
    expect(Math.abs(r - 0x3e)).toBeLessThanOrEqual(6);
    expect(Math.abs(g - 0xf0)).toBeLessThanOrEqual(6);
    expect(Math.abs(b - 0xe6)).toBeLessThanOrEqual(6);
  });

  test.each(HUES)("teinte %i : lisible sur les cartes des deux thèmes", (hue) => {
    expect(accentColor(hue, "dark")).toMatch(/^#[0-9a-f]{6}$/);
    expect(contrastRatio(accentColor(hue, "dark"), "#13161b")).toBeGreaterThanOrEqual(7);
    expect(contrastRatio(accentColor(hue, "light"), "#ffffff")).toBeGreaterThanOrEqual(4.5);
  });

  test("des teintes différentes donnent des couleurs différentes", () => {
    const colors = new Set([0, 60, 120, 180, 240, 300].map((h) => accentColor(h, "dark")));
    expect(colors.size).toBe(6);
  });

  test("variables : accent du thème affiché, version vive pour les touches", () => {
    expect(accentVariables(200, "dark")).toEqual({
      "--accent": accentColor(200, "dark"),
      "--accent-bright": accentColor(200, "dark"),
    });
    expect(accentVariables(200, "light")).toEqual({
      "--accent": accentColor(200, "light"),
      "--accent-bright": accentColor(200, "dark"),
    });
  });

  test("applyAppearance pose le thème et les variables sur la racine", () => {
    const props = {};
    const root = { dataset: {}, style: { setProperty: (name, value) => { props[name] = value; } } };
    applyAppearance(root, "light", 30);
    expect(root.dataset.theme).toBe("light");
    expect(props).toEqual(accentVariables(30, "light"));
  });
});
