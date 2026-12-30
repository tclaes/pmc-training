import type { Data } from './api';
import { clock, sameDay, shortMoment } from './format';
import { LOOK } from './look';

export interface WidgetText { title: string; bg: `#${string}`; today: string; checked: string }

/** What the widget says. Follows the groups chosen in the app; without a choice it shows them all. */
export function widgetText(data: Data | null, groups: string[] | null, offline: boolean, now = new Date()): WidgetText {
  const status = data?.status;
  const look = LOOK[status?.state ?? 'unknown'];
  const today = (data?.sessions ?? []).filter((s) => sameDay(s.starts_at, now) && (!groups?.length || groups.includes(s.group_name)));
  const times = [...new Set(today.map((s) => clock(s.starts_at)))];
  const checked = status ? `Gecontroleerd ${shortMoment(status.checked_at, now)}` : 'Open de app om te laden';
  return {
    title: look.title,
    bg: look.bg,
    today: !data ? '' : times.length ? `Vandaag om ${times.join(', ')}` : 'Vandaag geen training in de kalender',
    checked: offline && status ? `${checked} · geen verbinding` : checked,
  };
}
