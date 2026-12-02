/**
 * Migration des réglages sauvegardés : l'appli s'appelait « InstantChordBT » et ses
 * clés de localStorage commençaient par `instantchordbt.`. Elles commencent maintenant
 * par `pianochordfinder.`. Au lancement, chaque ancienne valeur est copiée vers la
 * nouvelle clé (sans écraser une valeur déjà présente), puis l'ancienne est supprimée.
 * Module pur : le stockage est passé en paramètre, donc testable depuis Node.
 */

export const LEGACY_STORAGE_PREFIX = "instantchordbt.";
export const STORAGE_PREFIX = "pianochordfinder.";

/** Déplace les clés `instantchordbt.*` vers `pianochordfinder.*`. Ne lève jamais. */
export function migrateLegacyStorage(storage) {
  try {
    const legacyKeys = [];
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (key && key.startsWith(LEGACY_STORAGE_PREFIX)) legacyKeys.push(key);
    }
    for (const key of legacyKeys) {
      const newKey = STORAGE_PREFIX + key.slice(LEGACY_STORAGE_PREFIX.length);
      if (storage.getItem(newKey) === null) storage.setItem(newKey, storage.getItem(key));
      storage.removeItem(key);
    }
  } catch {
    // Stockage indisponible (navigation privée, accès bloqué) : rien à migrer.
  }
}
