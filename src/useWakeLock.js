import { useEffect } from "react";

// Empêche l'écran de se mettre en veille tant que l'appli est affichée
// (Screen Wake Lock API) : on joue du piano sans toucher l'écran, qui ne doit
// pas s'éteindre au milieu d'un morceau. Le navigateur lâche le verrou dès que
// la page est cachée (autre appli, écran verrouillé) : on le redemande quand
// elle redevient visible. Sans l'API (anciens navigateurs), rien ne se passe.
export default function useWakeLock(active = true) {
  useEffect(() => {
    if (!active || typeof navigator === "undefined" || !navigator.wakeLock) return undefined;
    let sentinel = null;
    let cancelled = false;

    const request = async () => {
      if (cancelled || document.visibilityState !== "visible" || (sentinel && !sentinel.released)) return;
      try {
        const lock = await navigator.wakeLock.request("screen");
        if (cancelled) lock.release().catch(() => {});
        else sentinel = lock;
      } catch {
        // Refus (économie d'énergie, permission) : l'écran garde son délai habituel.
      }
    };

    const onVisibility = () => { request(); };
    request();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);
      sentinel?.release().catch(() => {});
    };
  }, [active]);
}
