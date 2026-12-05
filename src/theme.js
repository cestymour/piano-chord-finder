/**
 * Thème (foncé, clair, système) et couleur d'accent réglable.
 * Module pur, sans React : testable depuis Node.
 *
 * La couleur d'accent se règle par sa seule teinte (0–360°, anneau des réglages).
 * Luminosité et saturation sont fixées ici, pour chaque thème, en OKLCH : à teinte
 * différente, la couleur paraît aussi claire (en HSL un jaune paraît bien plus clair
 * qu'un bleu) et reste lisible sur le fond du thème.
 */

export const THEMES = ["dark", "light", "system"];
export const DEFAULT_THEME = "dark";
export const THEME_STORAGE_KEY = "pianochordfinder.theme";
export const ACCENT_STORAGE_KEY = "pianochordfinder.accentHue";

/** Teinte OKLCH du turquoise d'origine (#3ef0e6, couleur du logo). */
export const DEFAULT_ACCENT_HUE = 189;

/** Fonds des cartes de chaque thème (--bg-card de App.css) : la couleur d'accent
 *  y est écrite, son contraste se mesure contre eux. */
const CARD_BACKGROUND = { dark: "#13161b", light: "#ffffff" };
/** Contraste minimal de l'accent sur ce fond (texte : 4,5 au moins en WCAG AA). */
const MIN_CONTRAST = { dark: 7, light: 4.6 };
/** Saturation maximale (chroma OKLCH) : celle du turquoise d'origine. */
const MAX_CHROMA = { dark: 0.14, light: 0.16 };

/** Teinte valide (nombre entier 0–359), sinon la teinte par défaut. */
export function normalizeHue(value) {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  if (typeof n !== "number" || !Number.isFinite(n)) return DEFAULT_ACCENT_HUE;
  return ((Math.round(n) % 360) + 360) % 360;
}

/** Thème réellement affiché : « system » suit le réglage clair/foncé de l'appareil. */
export function resolveTheme(theme, systemPrefersLight) {
  if (theme === "light" || theme === "dark") return theme;
  return systemPrefersLight ? "light" : "dark";
}

// ─── OKLCH ↔ sRGB (Björn Ottosson, https://bottosson.github.io/posts/oklab/) ───

function oklchToLinearRgb(L, C, hue) {
  const h = (hue * Math.PI) / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

const EPSILON = 1e-6;
const inGamut = (rgb) => rgb.every((v) => v >= -EPSILON && v <= 1 + EPSILON);

/** Plus grande chroma affichable en sRGB pour cette luminosité et cette teinte. */
function maxChroma(L, hue) {
  let lo = 0;
  let hi = 0.4;
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2;
    if (inGamut(oklchToLinearRgb(L, mid, hue))) lo = mid;
    else hi = mid;
  }
  return lo;
}

const encode = (x) => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);
const decode = (x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);

function linearToHex(rgb) {
  return "#" + rgb
    .map((v) => Math.round(Math.min(1, Math.max(0, encode(v))) * 255).toString(16).padStart(2, "0"))
    .join("");
}

/** Luminance relative WCAG d'une couleur « #rrggbb ». */
export function relativeLuminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => decode(Number.parseInt(hex.slice(i, i + 2), 16) / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Rapport de contraste WCAG entre deux couleurs « #rrggbb » (1 à 21). */
export function contrastRatio(hexA, hexB) {
  const [hi, lo] = [relativeLuminance(hexA), relativeLuminance(hexB)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Luminosité OKLCH de départ : celle de la couleur la plus saturée de cette
 *  teinte (le « sommet » du gamut sRGB), ramenée dans les bornes du thème. */
function cuspLightness(hue) {
  let best = { L: 0.5, C: 0 };
  for (let L = 0.3; L <= 0.99; L += 0.01) {
    const C = maxChroma(L, hue);
    if (C > best.C) best = { L, C };
  }
  return best.L;
}

function colorAt(L, hue, theme) {
  const C = Math.min(maxChroma(L, hue), MAX_CHROMA[theme]);
  return linearToHex(oklchToLinearRgb(L, C, hue));
}

/**
 * Couleur d'accent « #rrggbb » d'une teinte pour un thème :
 * - foncé : claire et vive (luminosité 0,74 à 0,87), au moins 7:1 sur les cartes ;
 * - clair : foncée (luminosité 0,50 à 0,60), au moins 4,6:1 sur le blanc.
 * Partie de la luminosité la plus saturée de la teinte, elle s'éclaircit (foncé) ou
 * s'assombrit (clair) jusqu'au contraste voulu.
 */
export function accentColor(hue, theme) {
  const h = normalizeHue(hue);
  const t = theme === "light" ? "light" : "dark";
  const background = CARD_BACKGROUND[t];
  const step = t === "dark" ? 0.01 : -0.01;
  const cusp = cuspLightness(h);
  let L = t === "dark" ? Math.min(0.87, Math.max(0.74, cusp)) : Math.min(0.6, Math.max(0.5, cusp));
  let hex = colorAt(L, h, t);
  while (contrastRatio(hex, background) < MIN_CONTRAST[t] && L > 0.2 && L < 0.98) {
    L += step;
    hex = colorAt(L, h, t);
  }
  return hex;
}

/**
 * Variables CSS posées sur <html> pour une teinte et un thème affiché :
 * --accent (textes, contours, onglet actif) et --accent-bright (touches enfoncées
 * du clavier, toujours la version vive : les touches restent blanches et noires
 * dans les deux thèmes). Les nuances dérivées (atténuée, lueur…) sont calculées
 * dans App.css avec color-mix().
 */
export function accentVariables(hue, resolvedTheme) {
  const bright = accentColor(hue, "dark");
  return {
    "--accent": resolvedTheme === "light" ? accentColor(hue, "light") : bright,
    "--accent-bright": bright,
  };
}

/** Pose le thème affiché et la couleur d'accent sur l'élément racine. */
export function applyAppearance(root, resolvedTheme, hue) {
  root.dataset.theme = resolvedTheme;
  for (const [name, value] of Object.entries(accentVariables(hue, resolvedTheme))) {
    root.style.setProperty(name, value);
  }
}
