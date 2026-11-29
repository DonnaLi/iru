/** Date/time labels: "Today, 6:00 PM", "Fri, 7:30 AM", "Dec 12, 9:00 AM". */

function dayDiff(d: Date, now = new Date()): number {
  const a = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const b = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((a - b) / 86_400_000);
}

export function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function dayLabel(iso: string): string {
  const d = new Date(iso);
  const diff = dayDiff(d);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff > 1 && diff < 7) return d.toLocaleDateString([], { weekday: 'short' });
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function whenLabel(iso: string): string {
  return `${dayLabel(iso)}, ${timeLabel(iso)}`;
}

/** "Posting today." / "Posting tomorrow." / "Posting on Fri." */
export function postingPhrase(iso: string): string {
  const day = dayLabel(iso);
  return day === 'Today' || day === 'Tomorrow' ? `Posting ${day.toLowerCase()}.` : `Posting on ${day}.`;
}

/** Value for <input type="datetime-local">. */
export function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
