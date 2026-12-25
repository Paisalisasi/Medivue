import { Search } from 'lucide-react';
import { monthKey } from './usePage';

export const field = 'min-h-11 min-w-0 rounded-xl border border-brand-200 bg-white px-4 text-sm';
export const panel = 'rounded-2xl border border-blue-100 bg-white p-4 sm:p-5';

export function SearchBox({ placeholder, value, onChange }: { placeholder: string; value?: string; onChange: (text: string) => void }) {
  return (
    <label className="relative flex min-w-0 flex-1 items-center">
      <Search size={19} className="absolute left-4 text-brand-600" />
      <input type="search" value={value} aria-label={placeholder} placeholder={placeholder} className={field + ' w-full pl-11'} onChange={e => onChange(value === undefined ? e.target.value.trim().toLowerCase() : e.target.value)} />
    </label>
  );
}

export function MonthFilter({ dates, onChange }: { dates: string[]; onChange: (month: string) => void }) {
  const months = [...new Set(dates.map(monthKey).filter(Boolean))];
  return (
    <select aria-label="Filter bulan" className={field} onChange={e => onChange(e.target.value)}>
      <option value="">Semua tanggal</option>
      {months.map(month => <option key={month}>{month}</option>)}
    </select>
  );
}
