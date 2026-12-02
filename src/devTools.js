/**
 * Outils de mise au point (moteurs micro de test, durée d'analyse, mode simulation,
 * micro et piano ensemble) : seulement avec `npm run debug` (serveur de développement
 * en mode Vite « debug »). `npm run dev` montre l'appli telle qu'en production.
 */
export const DEV_TOOLS = import.meta.env.DEV && import.meta.env.MODE === "debug";
