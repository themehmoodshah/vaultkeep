import { Capacitor } from '@capacitor/core';
import {
  LocalNotifications,
  type LocalNotificationSchema,
} from '@capacitor/local-notifications';
import { addDaysISO, todayISO } from '../data/presets';
import type { VaultItem } from '../types';

function hashId(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 2147483000;
}

function buildScheduleDate(isoDate: string, daysBefore: number): Date | null {
  const triggerIso = daysBefore === 0 ? isoDate : addDaysISO(isoDate, -daysBefore);
  const dt = new Date(`${triggerIso}T09:00:00`);
  if (Number.isNaN(dt.getTime())) return null;
  if (dt.getTime() <= Date.now() + 5000) return null;
  return dt;
}

export function buildPlannedNotifications(items: VaultItem[]): LocalNotificationSchema[] {
  const notifications: LocalNotificationSchema[] = [];

  for (const item of items) {
    if (item.status !== 'active') continue;

    const customLead =
      typeof item.reminderDaysBefore === 'number' && item.reminderDaysBefore >= 0
        ? item.reminderDaysBefore
        : undefined;

    if (item.type === 'subscription') {
      if (item.isFreeTrial && item.trialEndDate) {
        const leadDays = customLead ?? 2;
        const leadDate = buildScheduleDate(item.trialEndDate, leadDays);
        if (leadDate) {
          notifications.push({
            id: hashId(`${item.id}-trial-${leadDays}d`),
            title:
              leadDays === 0
                ? `Free trial ends today: ${item.name}`
                : `Free trial ending soon: ${item.name}`,
            body:
              leadDays === 0
                ? `Last day to cancel ${item.merchant} before auto-renewal.`
                : `${item.merchant} trial ends in ${leadDays} day${leadDays === 1 ? '' : 's'} (${item.trialEndDate}). Cancel before billing begins.`,
            schedule: { at: leadDate, allowWhileIdle: true },
          });
        }
        if (leadDays !== 0) {
          const dayOf = buildScheduleDate(item.trialEndDate, 0);
          if (dayOf) {
            notifications.push({
              id: hashId(`${item.id}-trial-0d`),
              title: `Trial ends today: ${item.name}`,
              body: `Last day to cancel ${item.merchant} before auto-renewal.`,
              schedule: { at: dayOf, allowWhileIdle: true },
            });
          }
        }
      } else if (item.nextRenewalDate) {
        const leadDays = customLead ?? 3;
        const leadDate = buildScheduleDate(item.nextRenewalDate, leadDays);
        if (leadDate) {
          notifications.push({
            id: hashId(`${item.id}-renew-${leadDays}d`),
            title:
              leadDays === 0
                ? `Renewal due today: ${item.name}`
                : `Renewal in ${leadDays} day${leadDays === 1 ? '' : 's'}: ${item.name}`,
            body: `${item.merchant} renews on ${item.nextRenewalDate}.`,
            schedule: { at: leadDate, allowWhileIdle: true },
          });
        }
      }
    }

    if (item.returnDeadline) {
      const leadDays = customLead ?? 2;
      const leadDate = buildScheduleDate(item.returnDeadline, leadDays);
      if (leadDate) {
        notifications.push({
          id: hashId(`${item.id}-return-${leadDays}d`),
          title: `Return window closing: ${item.name}`,
          body:
            leadDays === 0
              ? `${item.merchant} return deadline is today (${item.returnDeadline}).`
              : `${item.merchant} return deadline is in ${leadDays} day${leadDays === 1 ? '' : 's'} (${item.returnDeadline}).`,
          schedule: { at: leadDate, allowWhileIdle: true },
        });
      }
    }

    if (item.warrantyExpiry) {
      const leadDays = customLead ?? 30;
      const leadDate = buildScheduleDate(item.warrantyExpiry, leadDays);
      if (leadDate) {
        notifications.push({
          id: hashId(`${item.id}-warranty-${leadDays}d`),
          title:
            leadDays === 0
              ? `Warranty expires today: ${item.name}`
              : `Warranty expires in ${leadDays} day${leadDays === 1 ? '' : 's'}: ${item.name}`,
          body: `${item.merchant} coverage ends on ${item.warrantyExpiry}.`,
          schedule: { at: leadDate, allowWhileIdle: true },
        });
      }
    }
  }

  return notifications.slice(0, 48);
}

export async function requestAlertPermissions(): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    try {
      const perm = await LocalNotifications.requestPermissions();
      return perm.display === 'granted';
    } catch {
      return false;
    }
  }

  if (typeof Notification !== 'undefined') {
    if (Notification.permission === 'granted') return true;
    try {
      const res = await Notification.requestPermission();
      return res === 'granted';
    } catch {
      return false;
    }
  }

  return false;
}

export async function syncOfflineReminders(
  items: VaultItem[],
  enabled: boolean
): Promise<number> {
  const planned = enabled ? buildPlannedNotifications(items) : [];

  if (!Capacitor.isNativePlatform()) {
    return planned.length;
  }

  try {
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length > 0) {
      await LocalNotifications.cancel({
        notifications: pending.notifications.map((n) => ({ id: n.id })),
      });
    }

    if (!enabled || planned.length === 0) {
      return 0;
    }

    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') {
      return planned.length;
    }

    await LocalNotifications.schedule({ notifications: planned });
    return planned.length;
  } catch {
    return planned.length;
  }
}

export function countUpcomingAlerts(items: VaultItem[]): number {
  const today = todayISO();
  return buildPlannedNotifications(items).filter((n) => {
    const at = n.schedule?.at;
    return at ? at.toISOString().slice(0, 10) >= today : false;
  }).length;
}
