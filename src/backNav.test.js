import { describe, it, expect, beforeEach } from "vitest";
import { createBackNav } from "./backNav.js";

/** Faux navigateur : historique d'états, popstate asynchrone comme dans un vrai. */
function fakeWindow() {
  const listeners = [];
  const queue = [];
  const win = {
    stack: [{ state: null }],
    pos: 0,
    exited: false,
    history: {
      pushState(state) {
        win.stack = win.stack.slice(0, win.pos + 1);
        win.stack.push({ state });
        win.pos += 1;
      },
      replaceState(state) {
        win.stack[win.pos] = { state };
      },
      go(delta) {
        queue.push(delta);
      },
      back() {
        queue.push(-1);
      },
    },
    addEventListener(type, fn) {
      if (type === "popstate") listeners.push(fn);
    },
    /** Exécute les déplacements en attente (fin de la tâche en cours). */
    flush() {
      while (queue.length) {
        const target = win.pos + queue.shift();
        if (target < 0) { win.exited = true; continue; }
        if (target >= win.stack.length) continue;
        win.pos = target;
        const event = { state: win.stack[target].state };
        listeners.forEach((fn) => fn(event));
      }
    },
    /** Bouton retour du téléphone. */
    pressBack() {
      win.history.back();
      win.flush();
    },
  };
  return win;
}

describe("backNav", () => {
  let win, nav, view;
  const show = (v) => { view = v; nav.setView(v); win.flush(); };

  beforeEach(() => {
    win = fakeWindow();
    nav = createBackNav(win);
    view = "home";
    nav.start("home", (v) => { view = v; nav.setView(v); });
  });

  it("revient à l'accueil puis quitte", () => {
    show("piano");
    win.pressBack();
    expect(view).toBe("home");
    expect(win.exited).toBe(false);
    win.pressBack();
    expect(win.exited).toBe(true);
  });

  it("retour après un changement d'onglet ramène à l'onglet précédent", () => {
    show("piano");
    show("explore");
    win.pressBack();
    expect(view).toBe("piano");
    win.pressBack();
    expect(view).toBe("home");
  });

  it("revenir à l'onglet d'avant redescend au lieu d'empiler", () => {
    show("piano");
    show("explore");
    show("piano");
    show("explore");
    show("piano");
    expect(win.pos).toBe(1);
    win.pressBack();
    expect(view).toBe("home");
  });

  it("retour ferme d'abord la fenêtre ouverte, puis les fenêtres en dessous", () => {
    show("piano");
    let settings = true, popup = true;
    nav.openOverlay(() => { settings = false; });
    nav.openOverlay(() => { popup = false; });
    win.pressBack();
    expect(popup).toBe(false);
    expect(settings).toBe(true);
    win.pressBack();
    expect(settings).toBe(false);
    expect(view).toBe("piano");
    win.pressBack();
    expect(view).toBe("home");
  });

  it("une fenêtre fermée sans retour ne coûte pas un appui de plus", () => {
    show("piano");
    const token = nav.openOverlay(() => {});
    nav.releaseOverlay(token); // Échap
    win.pressBack();
    expect(view).toBe("home");
  });

  it("une fenêtre fermée puis une autre ouverte réutilisent la même entrée", () => {
    show("piano");
    nav.releaseOverlay(nav.openOverlay(() => {}));
    let open = true;
    nav.openOverlay(() => { open = false; });
    expect(win.pos).toBe(2);
    win.pressBack();
    expect(open).toBe(false);
    win.pressBack();
    expect(view).toBe("home");
  });

  it("changer d'onglet avec une fenêtre ouverte (fermée en même temps)", () => {
    show("piano");
    const token = nav.openOverlay(() => {});
    show("explore");
    nav.releaseOverlay(token);
    win.pressBack();
    expect(view).toBe("piano");
    win.pressBack();
    expect(view).toBe("home");
  });

  it("ignore les entrées qui ne sont pas les siennes", () => {
    const listeners = [];
    const other = fakeWindow();
    other.addEventListener = (t, fn) => listeners.push(fn);
    const nav2 = createBackNav(other);
    let seen = null;
    nav2.start("home", (v) => { seen = v; });
    listeners.forEach((fn) => fn({ state: { pianoChordFinderNav: "autre", index: 0 } }));
    listeners.forEach((fn) => fn({ state: null }));
    expect(seen).toBe(null);
  });
});
