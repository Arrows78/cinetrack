/**
 * Reserved provider id meaning "any streaming service" in an alert's stored
 * `providerIds`. TMDB provider ids are positive, so 0 can never collide with
 * a real one, and the list keeps round-tripping through the Rust command, the
 * backup and cloud sync untouched — none of them interpret the ids.
 */
export const ANY_PROVIDER_ID = 0;

/** What an availability alert waits for: any service, the profile's own, or a set picked for this title. */
export type AlertProviderMode = "any" | "mine" | "custom";

/**
 * The mode a stored provider list stands for: `[]` follows the profile's
 * streaming services (and any service while it has none — the original
 * behaviour of every alert created before this editor), `[ANY_PROVIDER_ID]`
 * is any service, anything else a custom set.
 */
export function alertProviderMode(alertProviderIds: readonly number[]): AlertProviderMode {
  if (alertProviderIds.includes(ANY_PROVIDER_ID)) return "any";
  return alertProviderIds.length ? "custom" : "mine";
}

/** The provider list to store for a mode; `customProviderIds` only matters to "custom". */
export function providerIdsForMode(mode: AlertProviderMode, customProviderIds: readonly number[] = []): number[] {
  if (mode === "any") return [ANY_PROVIDER_ID];
  if (mode === "mine") return [];
  return customProviderIds.filter((id) => id !== ANY_PROVIDER_ID);
}

/**
 * The providers an availability alert cares about, out of those currently
 * offering the title: any of them when the alert is set to any service;
 * otherwise the ones the alert itself selected, or — when it selected none —
 * the profile's own streaming services, or — when it has neither — any
 * provider at all.
 *
 * The one rule behind both "should this alert notify" (availability-monitor)
 * and "is this alert available now" (the alert list and the tracking feed),
 * so the three can never disagree on what an alert is waiting for.
 */
export function matchAlertProviderIds(
  alertProviderIds: readonly number[],
  preferredProviderIds: readonly number[],
  currentProviderIds: readonly number[]
): number[] {
  if (alertProviderMode(alertProviderIds) === "any") return [...currentProviderIds];
  const relevant = alertProviderIds.length ? alertProviderIds : preferredProviderIds;
  return relevant.length ? currentProviderIds.filter((id) => relevant.includes(id)) : [...currentProviderIds];
}
