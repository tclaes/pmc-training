const TZ = 'Europe/Brussels';
const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('nl-BE', { timeZone: TZ, ...o });
const day = f({ weekday: 'long', day: 'numeric', month: 'long' });
const time = f({ hour: '2-digit', minute: '2-digit' });
const key = f({ year: 'numeric', month: '2-digit', day: '2-digit' });

export const dayName = (iso: string) => { const s = day.format(new Date(iso)); return s[0].toUpperCase() + s.slice(1); };
export const clock = (iso: string) => time.format(new Date(iso));
export const sameDay = (a: string | Date, b: string | Date) => key.format(new Date(a)) === key.format(new Date(b));
export const moment = (iso: string) => (sameDay(iso, new Date()) ? `vandaag om ${clock(iso)}` : `${day.format(new Date(iso))} om ${clock(iso)}`);
const short = f({ weekday: 'short', day: 'numeric', month: 'short' });
export const shortMoment = (iso: string, now: Date) => (sameDay(iso, now) ? `vandaag ${clock(iso)}` : `${short.format(new Date(iso))} ${clock(iso)}`);
