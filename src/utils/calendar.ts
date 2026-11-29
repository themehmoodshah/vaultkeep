import type { VaultItem } from '../types';

function formatIcsDate(dateStr: string): string {
  return dateStr.replaceAll('-', '');
}

function escapeIcsText(text: string): string {
  return text
    .replaceAll('\\', '\\\\')
    .replaceAll(';', '\\;')
    .replaceAll(',', '\\,')
    .replaceAll('\n', '\\n');
}

export function getItemDeadlineInfo(item: VaultItem): {
  date: string;
  title: string;
  description: string;
} | null {
  if (item.type === 'return' && item.returnDeadline) {
    return {
      date: item.returnDeadline,
      title: `Return Deadline: ${item.name}`,
      description: `Last day to return ${item.name} to ${item.merchant}. Serial: ${item.serialNumber || 'N/A'}.`,
    };
  }
  if (item.type === 'warranty' && item.warrantyExpiry) {
    return {
      date: item.warrantyExpiry,
      title: `Warranty Expires: ${item.name}`,
      description: `Warranty coverage ends for ${item.name} (${item.merchant}). Serial: ${item.serialNumber || 'N/A'}.`,
    };
  }
  if (item.type === 'subscription' && item.nextRenewalDate) {
    return {
      date: item.nextRenewalDate,
      title: `Renewal Due: ${item.name}`,
      description: `Recurring ${item.billingCycle} plan with ${item.merchant} (${item.amount.toFixed(2)}). Cancel before renewal if no longer needed.`,
    };
  }
  if (item.returnDeadline) {
    return {
      date: item.returnDeadline,
      title: `Return Deadline: ${item.name}`,
      description: `Last day to return ${item.name} to ${item.merchant}.`,
    };
  }
  if (item.warrantyExpiry) {
    return {
      date: item.warrantyExpiry,
      title: `Warranty Expires: ${item.name}`,
      description: `Warranty coverage ends for ${item.name} (${item.merchant}).`,
    };
  }
  return null;
}

export function downloadCalendarReminder(item: VaultItem): boolean {
  const info = getItemDeadlineInfo(item);
  if (!info) return false;

  const ymd = formatIcsDate(info.date);
  const nextDayObj = new Date(`${info.date}T00:00:00`);
  nextDayObj.setDate(nextDayObj.getDate() + 1);
  const endYmd = nextDayObj.toISOString().slice(0, 10).replaceAll('-', '');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//VaultKeep//Warranty & Subscription Reminder//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:vaultkeep-${item.id}@vaultkeep.app`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${ymd}`,
    `DTEND;VALUE=DATE:${endYmd}`,
    `SUMMARY:${escapeIcsText(info.title)}`,
    `DESCRIPTION:${escapeIcsText(info.description)}`,
    'BEGIN:VALARM',
    'TRIGGER:-P2D',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(info.title)} in 2 days`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `vaultkeep-${item.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return true;
}
