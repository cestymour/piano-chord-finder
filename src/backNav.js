// Bouton retour (Android, ou « précédent » du navigateur) : l'appli n'a pas de pages,
// alors elle tient elle-même l'historique du navigateur à jour.
// - Chaque écran (« vue » : accueil, Piano, dictionnaire) a son entrée. Changer de vue
//   en ajoute une, sauf quand la vue demandée est celle de l'entrée d'en dessous : on
//   y redescend (Piano → dictionnaire → onglet Piano revient sur l'entrée Piano), pour
//   que l'historique reste court et que retour mène toujours à l'écran précédent.
// - Chaque fenêtre ouverte (paramètres, tonalité, explication ⓘ) a une entrée au-dessus :
//   retour la ferme. Fermée autrement (Échap, ✕, toucher ailleurs), son entrée est
//   marquée « morte » : la prochaine fenêtre la réutilise, et un retour qui y tombe
//   continue d'un cran, sans effet visible.
// - Sur l'entrée la plus basse (l'accueil), retour quitte l'appli, comme toute appli Android.
// Module sans React : `win` est injecté (window dans l'appli, un faux dans les tests).

export function createBackNav(win) {
  const history = win.history;
  const session = Array.from(crypto.getRandomValues(new Uint32Array(2)), (n) => n.toString(36)).join("");
  /** Miroir des entrées de l'appli : { view } ou { overlay: jeton, live } */
  let entries = [];
  let index = 0;
  let onView = () => {};
  let nextToken = 1;
  const overlays = new Map(); // jeton → fermeture, pour les fenêtres ouvertes
  let started = false;

  const stateAt = (i) => ({ pianoChordFinderNav: session, index: i });

  function push(entry) {
    entries = entries.slice(0, index + 1);
    entries.push(entry);
    index += 1;
    history.pushState(stateAt(index), "");
  }

  /** Entrée de vue la plus haute, à partir de `from` en descendant (−1 sans). */
  function viewEntryBelow(from) {
    for (let i = from; i >= 0; i--) if (entries[i] && "view" in entries[i]) return i;
    return -1;
  }

  function handlePopState(event) {
    const state = event.state;
    // Entrée d'avant un rechargement, ou d'une autre page : rien à faire
    if (!state || state.pianoChordFinderNav !== session) return;
    const from = index;
    const to = state.index;
    index = to;
    const landing = entries[to];
    if (!landing) return;
    if (to < from) {
      // Retour : les fenêtres encore ouvertes au-dessus se ferment
      let closed = false;
      for (let i = from; i > to; i--) {
        const entry = entries[i];
        if (entry && "overlay" in entry && entry.live) {
          entry.live = false;
          const close = overlays.get(entry.overlay);
          overlays.delete(entry.overlay);
          close?.();
          closed = true;
        }
      }
      // Rien de visible (seulement des entrées mortes, fenêtres déjà fermées) :
      // on continue d'un cran, pour qu'aucun appui ne paraisse perdu
      const shownView = entries[viewEntryBelow(from)]?.view;
      const landingView = entries[viewEntryBelow(to)]?.view;
      if (!closed && landingView === shownView) {
        history.back();
        return;
      }
    }
    // Vue de l'entrée atteinte (ou de la plus proche en dessous, si c'est une fenêtre)
    const view = entries[viewEntryBelow(to)]?.view;
    if (view !== undefined) onView(view);
  }

  return {
    /** Au lancement : la vue affichée devient la première entrée. */
    start(view, listener) {
      onView = listener;
      if (started) return;
      started = true;
      entries = [{ view }];
      index = 0;
      history.replaceState(stateAt(0), "");
      win.addEventListener("popstate", handlePopState);
    },

    /** La vue affichée a changé (choix de l'utilisateur ou connexion d'un piano). */
    setView(view) {
      if (!started) return;
      const current = viewEntryBelow(index);
      if (current >= 0 && entries[current].view === view) return; // déjà là (après un retour)
      const previous = viewEntryBelow(current - 1);
      if (previous >= 0 && entries[previous].view === view) {
        // Retour à l'écran d'avant : on redescend dans l'historique au lieu d'empiler
        const delta = previous - index;
        index = previous;
        history.go(delta);
        return;
      }
      const top = entries[index];
      if (top && "overlay" in top && !top.live) {
        // Entrée morte au sommet : réutilisée pour la nouvelle vue
        entries[index] = { view };
        entries = entries.slice(0, index + 1);
        history.replaceState(stateAt(index), "");
        return;
      }
      push({ view });
    },

    /** Fenêtre ouverte : renvoie son jeton ; `close` la fermera sur un retour. */
    openOverlay(close) {
      const token = nextToken++;
      overlays.set(token, close);
      if (!started) return token;
      const top = entries[index];
      if (top && "overlay" in top && !top.live) {
        entries[index] = { overlay: token, live: true };
        entries = entries.slice(0, index + 1);
      } else {
        push({ overlay: token, live: true });
      }
      return token;
    },

    /** Fenêtre fermée par l'appli (pas par un retour) : son entrée devient morte. */
    releaseOverlay(token) {
      if (!overlays.has(token)) return; // déjà fermée par un retour
      overlays.delete(token);
      const entry = entries.find((e) => "overlay" in e && e.overlay === token);
      if (entry) entry.live = false;
    },
  };
}
