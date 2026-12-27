import type { DateFieldProps } from './DateField';
import { font, useTheme } from '@/theme';

const pad = (n: number) => String(n).padStart(2, '0');

/** Solo per sviluppo e test nel browser: l'app distribuita usa DateField.tsx. */
export function DateField({ value, onChange }: DateFieldProps) {
  const { c, isDark } = useTheme();
  const local = `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}T${pad(value.getHours())}:${pad(value.getMinutes())}`;
  return (
    <input
      data-testid="when"
      type="datetime-local"
      value={local}
      onChange={(e) => e.target.value && onChange(new Date(e.target.value))}
      style={{ minHeight: 52, borderRadius: 12, border: 0, padding: '0 15px', background: c.surface, color: c.text, fontSize: 16, fontFamily: font.regular, colorScheme: isDark ? 'dark' : 'light' }}
    />
  );
}
