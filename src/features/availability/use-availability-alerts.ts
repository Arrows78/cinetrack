import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { availabilityMonitor } from "@/features/availability/availability-monitor";
import { matchAlertProviderIds } from "@/shared/utils/alert-providers";
import { availabilityRepository } from "@/features/availability/availability-repository";
import { useActiveProfileId, usePreferences } from "@/features/preferences/use-preferences";
import { useInvalidatingMutation } from "@/shared/lib/query-mutation";
import { queryKeys } from "@/shared/constants/query-keys";
import { mediaKey } from "@/shared/utils/media-key";
import type { AvailabilityAlert, AvailabilitySnapshot, MediaSummary } from "@/types/media";

export function useAvailabilityAlerts() {
  const profileId = useActiveProfileId();
  const query = useQuery({
    queryKey: queryKeys.local.availabilityAlerts(profileId),
    queryFn: () => availabilityRepository.listAlerts(),
  });
  const removeMutation = useInvalidatingMutation(
    async (id: string) => {
      await availabilityRepository.remove(id);
      availabilityMonitor.forgetBaseline(id);
    },
    [queryKeys.local.availabilityAlerts(profileId), queryKeys.local.tracking(profileId)]
  );
  const removeManyMutation = useInvalidatingMutation(
    async (ids: string[]) => {
      await availabilityRepository.removeMany(ids);
      ids.forEach((id) => availabilityMonitor.forgetBaseline(id));
    },
    [queryKeys.local.availabilityAlerts(profileId), queryKeys.local.tracking(profileId)]
  );
  return {
    ...query,
    remove: removeMutation.mutateAsync,
    isRemoving: removeMutation.isPending,
    removeMany: removeManyMutation.mutateAsync,
    isRemovingMany: removeManyMutation.isPending,
  };
}

// Not profile-scoped (see queryKeys.local.availabilitySnapshots's own
// comment) — every profile shares the same cache. Backs the smart-lists
// provider rule (see smart-list-evaluation.ts).
export function useAvailabilitySnapshots() {
  return useQuery({
    queryKey: queryKeys.local.availabilitySnapshots,
    queryFn: () => availabilityRepository.listSnapshots(),
  });
}

export interface AlertStatus {
  alert: AvailabilityAlert;
  matchedProviderIds: number[];
  available: boolean;
}

export interface AvailabilityStatusGroups {
  /** Enabled alerts whose title is currently on at least one of the alert's own selected providers — the Today Hub's "Désormais disponible" card. */
  availableNow: AlertStatus[];
  /** Enabled alerts still waiting for a match — the Today Hub's "Alertes" card. */
  pending: AlertStatus[];
}

/**
 * Joins enabled alerts against their cached snapshot to decide whether each
 * is currently available on the alert's own provider selection — the same
 * join tracking-service.ts's availabilityEntries mapping performs privately
 * for the Tracking page's unified feed. Exported for isolated unit testing.
 */
export function computeAlertStatuses(
  alerts: AvailabilityAlert[],
  snapshots: AvailabilitySnapshot[],
  // Falls back to the profile's own preferred streaming services when an
  // alert has none of its own selected — see availability-monitor.ts's
  // checkAll, which applies the same fallback before ever notifying.
  preferredProviderIds: number[] = []
): AvailabilityStatusGroups {
  const snapshotByKey = new Map(
    snapshots.map((snapshot) => [`${mediaKey(snapshot.mediaType, snapshot.mediaId)}:${snapshot.region}`, snapshot])
  );
  const groups: AvailabilityStatusGroups = { availableNow: [], pending: [] };

  for (const alert of alerts.filter((item) => item.enabled)) {
    const snapshot = snapshotByKey.get(`${mediaKey(alert.mediaType, alert.mediaId)}:${alert.region}`);
    const currentProviderIds = snapshot?.providerIds ?? [];
    const matchedProviderIds = matchAlertProviderIds(alert.providerIds, preferredProviderIds, currentProviderIds);
    const status: AlertStatus = { alert, matchedProviderIds, available: matchedProviderIds.length > 0 };
    (status.available ? groups.availableNow : groups.pending).push(status);
  }

  return groups;
}

/** The Today Hub's "Désormais disponible" / "Alertes" cards, from one shared alert+snapshot join. */
export function useAvailabilityStatus(): AvailabilityStatusGroups & { isLoading: boolean; isError: boolean } {
  const alertsQuery = useAvailabilityAlerts();
  const snapshotsQuery = useAvailabilitySnapshots();
  const preferencesQuery = usePreferences();
  const preferredProviderIds = preferencesQuery.data?.preferredProviderIds;
  const groups = useMemo(
    () => computeAlertStatuses(alertsQuery.data ?? [], snapshotsQuery.data ?? [], preferredProviderIds ?? []),
    [alertsQuery.data, snapshotsQuery.data, preferredProviderIds]
  );
  return {
    ...groups,
    isLoading: alertsQuery.isLoading || snapshotsQuery.isLoading,
    isError: alertsQuery.isError || snapshotsQuery.isError,
  };
}

export function useAvailabilityAlert(
  media: MediaSummary,
  region: string,
  providerIds: number[],
  options?: { enabled?: boolean }
) {
  const profileId = useActiveProfileId();
  const client = useQueryClient();
  const query = useQuery({
    queryKey: [...queryKeys.local.availabilityAlerts(profileId), media.mediaType, media.id],
    queryFn: () => availabilityRepository.getAlert(media.id, media.mediaType),
    enabled: options?.enabled ?? true,
  });
  const onAlertStored = (data: AvailabilityAlert | null) => {
    client.setQueryData([...queryKeys.local.availabilityAlerts(profileId), media.mediaType, media.id], data);
    void client.invalidateQueries({ queryKey: queryKeys.local.availabilityAlerts(profileId) });
    void client.invalidateQueries({ queryKey: queryKeys.local.tracking(profileId) });
    if (data) {
      // Baseline for the new alert (see availabilityMonitor.seedBaseline);
      // the lists refresh again once it is stored.
      void availabilityMonitor.seedBaseline(data).then((seeded) => {
        if (!seeded) return;
        void client.invalidateQueries({ queryKey: queryKeys.local.availabilitySnapshots });
        void client.invalidateQueries({ queryKey: queryKeys.local.tracking(profileId) });
      });
    }
  };
  const mutation = useMutation({
    mutationFn: async () => {
      const previous = query.data;
      // The button flips what it shows, but what is sent is the state wanted, not a flip: a
      // double click sends the same request twice and ends in the same state as one.
      const alert = await availabilityRepository.setAlert(media, region, providerIds, !previous);
      // Switched off: the alert is gone, so is the baseline it was tracked against.
      if (!alert && previous) availabilityMonitor.forgetBaseline(previous.id);
      return alert;
    },
    onSuccess: onAlertStored,
  });
  // The editor's save: the alert is switched on with exactly this provider
  // selection — created when there is none yet, updated in place otherwise.
  const saveMutation = useMutation({
    mutationFn: (selectedProviderIds: number[]) =>
      availabilityRepository.setAlert(media, region, selectedProviderIds, true),
    onSuccess: onAlertStored,
  });
  return {
    ...query,
    toggle: mutation.mutateAsync,
    isSaving: mutation.isPending || saveMutation.isPending,
    save: saveMutation.mutateAsync,
  };
}
