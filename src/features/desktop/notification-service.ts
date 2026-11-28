import { addMinutes, differenceInHours, endOfDay, isAfter, parseISO, startOfDay, subHours } from "date-fns";
import i18n from "@/i18n";
import { errorMessage } from "@/shared/lib/errors";
import { logger } from "@/shared/lib/logger";
import { isMobileApp, isTauriApp } from "@/shared/lib/platform";
import type { CalendarEntry, UserPreferences } from "@/types/media";
import { scheduledNotificationsKey, sentNotificationsKey } from "@/shared/constants/local-storage-keys";

// A reminder delivered to one viewer must not consume another viewer's reminder.
/** Maximum number of sent notification IDs retained to prevent re-notifying. */
const MAX_SENT_NOTIFICATIONS = 500;

/**
 * iOS keeps at most 64 pending local notifications and silently drops the
 * rest; stay under it so nothing else (e.g. a future feature) gets starved.
 */
const MAX_SCHEDULED_NOTIFICATIONS = 60;

function readIdSet(key: string): Set<string> {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "[]") as unknown;
    return new Set(Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);
  } catch {
    return new Set();
  }
}

const readSentNotifications = (profileId: string) => readIdSet(sentNotificationsKey(profileId));

/** Stable 31-bit integer id for an entry: the OS needs a numeric id to dedupe and cancel by. */
function notificationIdFor(entryId: string): number {
  let hash = 2166136261;
  for (let index = 0; index < entryId.length; index += 1) {
    hash ^= entryId.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash & 0x7fffffff;
}

function reminderBody(entry: CalendarEntry): string {
  return entry.kind === "episode"
    ? i18n.t("notifications.episodeBody", {
        season: entry.seasonNumber,
        episode: entry.episodeNumber,
        title: entry.episodeTitle ?? i18n.t("tracking.newEpisodeFallback"),
      })
    : i18n.t("notifications.theatricalReleaseBody");
}

// Passes run one after another: the boot-time check and the recurring
// interval can overlap, and two passes reading the sent-set before either
// has written it back would each show the same reminder.
let dueQueue: Promise<unknown> = Promise.resolve();

export const notificationService = {
  async isPermissionGranted(): Promise<boolean> {
    if (!isTauriApp()) return "Notification" in window && Notification.permission === "granted";
    const { isPermissionGranted } = await import("@tauri-apps/plugin-notification");
    return isPermissionGranted();
  },

  async requestPermission(): Promise<boolean> {
    if (!isTauriApp()) {
      if (!("Notification" in window) || Notification.permission === "denied") return false;
      if (Notification.permission === "granted") return true;
      return (await Notification.requestPermission()) === "granted";
    }
    const { isPermissionGranted, requestPermission } = await import("@tauri-apps/plugin-notification");
    return (await isPermissionGranted()) || (await requestPermission()) === "granted";
  },

  async send(title: string, body: string): Promise<void> {
    if (!(await this.isPermissionGranted())) return;
    if (!isTauriApp()) {
      new Notification(title, { body });
      return;
    }
    const { sendNotification } = await import("@tauri-apps/plugin-notification");
    await Promise.resolve(sendNotification({ title, body }));
  },

  /**
   * Mobile only: hands the upcoming reminders to the OS scheduler so they
   * arrive while the app is suspended or closed (a JS interval can't run
   * then). Replaces every pending reminder each time, so a changed lead time,
   * a removed title or a profile switch never leaves a stale one behind. Pass
   * no entries (or disable notifications) to just clear them. Run it *after*
   * `notifyDue`, which first settles the reminders that already fired.
   * Returns how many were scheduled.
   */
  async syncScheduled(entries: CalendarEntry[], preferences: UserPreferences): Promise<number> {
    if (!isMobileApp()) return 0;
    const { Schedule, cancelAll, sendNotification } = await import("@tauri-apps/plugin-notification");
    const key = scheduledNotificationsKey(preferences.activeProfileId);
    await cancelAll();
    const enabled =
      preferences.notificationsEnabled && preferences.desktopNotificationsEnabled && (await this.isPermissionGranted());
    if (!enabled) {
      localStorage.removeItem(key);
      return 0;
    }
    const sent = readSentNotifications(preferences.activeProfileId);
    // A minute of margin: a time already past by the time the OS sees it would
    // fire immediately or be dropped, depending on the platform.
    const earliest = addMinutes(new Date(), 1);
    const upcoming = entries
      .map((entry) => ({ entry, fireAt: subHours(startOfDay(parseISO(entry.date)), preferences.notifyHoursBefore) }))
      .filter(({ entry, fireAt }) => !sent.has(entry.id) && isAfter(fireAt, earliest))
      .sort((a, b) => a.fireAt.getTime() - b.fireAt.getTime())
      .slice(0, MAX_SCHEDULED_NOTIFICATIONS);
    const scheduledIds: string[] = [];
    for (const { entry, fireAt } of upcoming) {
      await Promise.resolve(
        sendNotification({
          id: notificationIdFor(entry.id),
          title: entry.title,
          body: reminderBody(entry),
          schedule: Schedule.at(fireAt, false, true),
        })
      );
      scheduledIds.push(entry.id);
    }
    try {
      localStorage.setItem(key, JSON.stringify(scheduledIds));
    } catch (error) {
      logger.warn(`Could not persist the scheduled-notifications record: ${errorMessage(error)}`);
    }
    return scheduledIds.length;
  },

  notifyDue(entries: CalendarEntry[], preferences: UserPreferences): Promise<number> {
    const run = dueQueue.then(() => this.deliverDue(entries, preferences));
    dueQueue = run.catch(() => undefined);
    return run;
  },

  async deliverDue(entries: CalendarEntry[], preferences: UserPreferences): Promise<number> {
    if (
      !preferences.notificationsEnabled ||
      !preferences.desktopNotificationsEnabled ||
      !(await this.isPermissionGranted())
    )
      return 0;
    const sent = readSentNotifications(preferences.activeProfileId);
    const scheduled = isMobileApp()
      ? readIdSet(scheduledNotificationsKey(preferences.activeProfileId))
      : new Set<string>();
    let count = 0;
    const now = new Date();
    // Saved even when a send throws partway: otherwise every notification
    // already shown in this pass would be shown again on the next one.
    try {
      for (const entry of entries) {
        const releaseDate = parseISO(entry.date);
        const hours = differenceInHours(startOfDay(releaseDate), now);
        if (isAfter(now, endOfDay(releaseDate)) || hours > preferences.notifyHoursBefore || sent.has(entry.id))
          continue;
        // On mobile the OS already delivered what it was handed (even with the
        // app suspended): record it as sent without showing it a second time.
        if (!scheduled.has(entry.id)) {
          await this.send(entry.title, reminderBody(entry));
          count += 1;
        }
        sent.add(entry.id);
      }
    } finally {
      // Guarded: a storage failure here (quota, blocked storage) must not
      // replace the error a failed send is already propagating.
      try {
        localStorage.setItem(
          sentNotificationsKey(preferences.activeProfileId),
          JSON.stringify([...sent].slice(-MAX_SENT_NOTIFICATIONS))
        );
      } catch (error) {
        logger.warn(`Could not persist the sent-notifications record: ${errorMessage(error)}`);
      }
    }
    return count;
  },
};
