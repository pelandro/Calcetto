const TZ = undefined; // orari mostrati nel fuso del telefono

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('it-IT', { timeZone: TZ, ...o });
const day = f({ weekday: 'long', day: 'numeric', month: 'long' });
const weekday = f({ weekday: 'long' });
const short = f({ day: 'numeric', month: 'short' });
const full = f({ day: 'numeric', month: 'long', year: 'numeric' });
const date = f({ day: 'numeric', month: 'long' });
const time = f({ hour: '2-digit', minute: '2-digit' });

export const fmtDay = (iso: string) => cap(day.format(new Date(iso)));
export const fmtWeekday = (iso: string) => cap(weekday.format(new Date(iso)));
export const fmtShort = (iso: string) => short.format(new Date(iso)).replace('.', '');
export const fmtDate = (iso: string) => date.format(new Date(iso));
export const fmtFull = (iso: string) => full.format(new Date(iso));
export const fmtTime = (iso: string) => time.format(new Date(iso));

/** 7.25 -> "7,25"; 7 -> "7"; 7.5 -> "7,5" */
export const fmtAvg = (v: number) => String(Math.round(v * 100) / 100).replace('.', ',');
/** Voto o media con decimali fissi, per incolonnare. */
export const fmtFixed = (v: number, digits = 2) => v.toFixed(digits).replace('.', ',');
/** Variazione con segno: "+0,4", "−1,2". */
export const fmtSigned = (v: number) => {
  const r = Math.round(v * 10) / 10;
  return `${r > 0 ? '+' : r < 0 ? '−' : ''}${String(Math.abs(r)).replace('.', ',')}`;
};

export function daysUntil(iso: string, now = new Date()): number {
  const a = new Date(iso);
  const day0 = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return Math.round((day0(a) - day0(now)) / 86_400_000);
}

/** "Oggi", "Domani", "Giovedì" entro la settimana, altrimenti "Giovedì 14 gennaio". */
export function relativeDay(iso: string, now = new Date()): string {
  const d = daysUntil(iso, now);
  if (d === 0) return 'Oggi';
  if (d === 1) return 'Domani';
  if (d === -1) return 'Ieri';
  return d > 1 && d < 7 ? fmtWeekday(iso) : fmtDay(iso);
}

/** Il giorno in due pezzi che non si ripetono: "Giovedi'" e "31 dicembre", oppure "13 gennaio" e "mercoledi'" se e' lontano. */
export function splitDay(iso: string, now = new Date()): [string, string] {
  const d = daysUntil(iso, now);
  return d > -2 && d < 7 ? [relativeDay(iso, now), fmtDate(iso)] : [fmtDate(iso), weekday.format(new Date(iso))];
}

/** Tempo che manca, grossolano: "2 giorni", "5 ore", "20 minuti". */
export function timeLeft(iso: string, now = Date.now()): string {
  const min = Math.max(0, Math.round((new Date(iso).getTime() - now) / 60_000));
  if (min < 60) return min === 1 ? '1 minuto' : `${min} minuti`;
  const h = Math.round(min / 60);
  if (h < 48) return h === 1 ? '1 ora' : `${h} ore`;
  return `${Math.round(h / 24)} giorni`;
}

export function timeAgo(iso: string, now = Date.now()): string {
  const min = Math.round((now - new Date(iso).getTime()) / 60_000);
  if (min < 1) return 'adesso';
  if (min < 60) return `${min} min fa`;
  if (min < 24 * 60) return `${Math.round(min / 60)} h fa`;
  return min < 7 * 24 * 60 ? `${Math.round(min / 1440)} g fa` : fmtShort(iso);
}

export const formatCode = (c: string) => `${c.slice(0, 4)}-${c.slice(4)}`;

export const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Stagione sportiva di una data: da agosto si passa alla successiva. */
export function seasonNameFor(d = new Date()): string {
  const y = d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1;
  return `${y}/${String((y + 1) % 100).padStart(2, '0')}`;
}

/** "Ale", "Ale e Bruno", "Ale, Bruno e Carlo" */
export const joinNames = (n: string[]) => (n.length < 2 ? (n[0] ?? '') : `${n.slice(0, -1).join(', ')} e ${n[n.length - 1]}`);
