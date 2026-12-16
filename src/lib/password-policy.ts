/** Règles de mot de passe affichées et vérifiées côté écran (le verrou réel reste Supabase). */
export const PASSWORD_MIN_LENGTH = 12;

/**
 * Renvoie un message d'erreur en français, ou null si le mot de passe est acceptable.
 * Les règles serveur de Supabase (longueur, fuite connue) restent prioritaires.
 */
export function validatePassword(password: string): string | null {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `Le mot de passe doit contenir au moins ${PASSWORD_MIN_LENGTH} caractères.`;
  }
  if (!/[A-Za-zÀ-ÿ]/.test(password)) {
    return "Ajoutez au moins une lettre au mot de passe.";
  }
  if (!/[0-9]/.test(password)) {
    return "Ajoutez au moins un chiffre au mot de passe.";
  }
  return null;
}
