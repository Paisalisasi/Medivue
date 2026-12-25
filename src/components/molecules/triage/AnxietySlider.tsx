'use client';

import React from 'react';

interface Props {
  value: number;
  onChange: (val: number) => void;
  label?: string;
  sublabel?: string;
}

const LEVELS = [
  { num: 1, label: 'Sangat tenang', icon: '😌', color: 'text-brand-500' },
  { num: 2, label: 'Sedikit khawatir', icon: '🙂', color: 'text-brand-700' },
  { num: 3, label: 'Cukup cemas', icon: '😐', color: 'text-warning' },
  { num: 4, label: 'Cemas tinggi', icon: '😟', color: 'text-danger' },
  { num: 5, label: 'Sangat panik', icon: '😰', color: 'text-danger-strong' },
];

export default function AnxietySlider({ value, onChange, label, sublabel }: Props) {
  return (
    <div>
      {label && (
        <label className="block text-sm font-semibold text-brand-700">{label}</label>
      )}
      {sublabel && (
        <p className="mt-1 text-xs leading-5 text-slate-500">{sublabel}</p>
      )}

      <div className="grid gap-2 sm:mt-10 sm:grid-cols-5">
        {LEVELS.map((item) => {
          const isSelected = value === item.num;
          return (
            <button
              key={item.num}
              type="button"
              onClick={() => onChange(item.num)}
              aria-pressed={isSelected}
              aria-label={`Tingkat kecemasan ${item.num}: ${item.label}`}
              className={`flex items-center gap-3 rounded-xl border px-4 py-3 transition sm:flex-col sm:justify-center sm:gap-2 sm:px-1 sm:py-6 ${
                isSelected
                  ? 'border-[#005a9c] bg-blue-50 text-brand-900 ring-1 ring-[#005a9c]'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-brand-500'
              }`}
            >
              <span className="text-2xl sm:text-3xl">{item.icon}</span>
              <span className={`text-lg font-semibold sm:text-3xl ${isSelected ? 'text-brand-700' : item.color}`}>
                {item.num}
              </span>
              <span className="text-center text-sm leading-tight font-medium">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
