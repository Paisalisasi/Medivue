import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export function monthKey(date: string) {
  const value = new Date(date);
  return Number.isNaN(value.getTime()) ? '' : value.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
}

export function usePage<T>(items: T[], size: number) {
  const [index, setIndex] = useState(0);
  const pages = Math.ceil(items.length / size);
  const page = Math.max(0, Math.min(index, pages - 1));
  const start = page * size;
  const rows = items.slice(start, start + size);
  const controls = pages > 1 && (
    <div className="mt-4 flex items-center gap-3 text-sm">
      <span className="mr-auto">{start + 1}–{start + rows.length} dari {items.length}</span>
      <button aria-label="Sebelumnya" disabled={!page} onClick={() => setIndex(page - 1)} className="rounded-lg bg-white p-2 ring-1 ring-blue-100 disabled:opacity-40"><ChevronLeft size={18} /></button>
      <span className="rounded-lg bg-[#1b365d] px-3 py-2 text-white">{page + 1}</span>
      <button aria-label="Selanjutnya" disabled={page + 1 >= pages} onClick={() => setIndex(page + 1)} className="rounded-lg bg-white p-2 ring-1 ring-blue-100 disabled:opacity-40"><ChevronRight size={18} /></button>
    </div>
  );
  return { rows, controls, reset: () => setIndex(0) };
}
