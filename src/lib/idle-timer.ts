/** Déconnexion automatique après inactivité. */
export const IDLE_TIMEOUT_MS = 20 * 60 * 1000;
export const IDLE_WARNING_MS = 60 * 1000;

export type IdleState =
  { phase: "active" } | { phase: "warning"; remainingMs: number } | { phase: "expired" };

/**
 * État de la session à un instant donné.
 * - active : moins de 19 minutes sans activité
 * - warning : il reste IDLE_WARNING_MS avant la déconnexion (compte à rebours)
 * - expired : 20 minutes sans activité écoulées
 */
export function idleStateAt(now: number, lastActivity: number): IdleState {
  const elapsed = Math.max(0, now - lastActivity);
  if (elapsed >= IDLE_TIMEOUT_MS) return { phase: "expired" };
  if (elapsed >= IDLE_TIMEOUT_MS - IDLE_WARNING_MS) {
    return { phase: "warning", remainingMs: IDLE_TIMEOUT_MS - elapsed };
  }
  return { phase: "active" };
}
