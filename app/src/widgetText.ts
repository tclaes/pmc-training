import type { Data } from './api';
import { clock, sameDay, shortMoment } from './format';
import { LOOK } from './look';

export interface WidgetText { title: string; text: `#${string}`; lamp: 0 | 1 | 2 | null; today: string; checked: string }

/** What the widget says. Follows the groups chosen in the app; without a choice it shows them all. */
export function widgetText(data: Data | null, groups: string[] | null, offline: boolean, now = new Date()): WidgetText {
  const status = data?.status;
  const look = LOOK[status?.state ?? 'unknown'];
  const today = (data?.sessions ?? []).filter((s) => sameDay(s.starts_at, now) && (!groups?.length || groups.includes(s.group_name)));
  const times = [...new Set(today.map((s) => clock(s.starts_at)))];
  const list = times.length > 1 ? `${times.slice(0, -1).join(', ')} en ${times.at(-1)}` : times[0];
  const plan = !list ? 'Vandaag niets in de kalender' : status?.state === 'off' ? `${list} vervallen` : `Vandaag om ${list}`;
  const checked = status ? `Gecontroleerd ${shortMoment(status.checked_at, now)}` : 'Open de app om te laden';
  return {
    title: look.title,
    text: look.text,
    lamp: look.lamp,
    today: data ? plan : '',
    checked: offline && status ? `${checked} · geen verbinding` : checked,
  };
}
