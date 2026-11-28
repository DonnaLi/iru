export function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;
}

export function options<T extends string>(items: readonly { id: T; label: string }[] | readonly T[], selected: string): string {
  return items
    .map((it) => {
      const id = typeof it === 'string' ? it : it.id;
      const label = typeof it === 'string' ? it : it.label;
      return `<option value="${esc(id)}"${id === selected ? ' selected' : ''}>${esc(label)}</option>`;
    })
    .join('');
}

export const LETTERS = 'ABCDEFGHIJ';
