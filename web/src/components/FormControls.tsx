import React from 'react';
import { ALLERGEN_OPTIONS, CITIES, type Diet } from '../types';

export const DietSelect: React.FC<{
  value: string;
  onChange: (value: string) => void;
  includeVegan?: boolean;
  className?: string;
}> = ({ value, onChange, includeVegan = false, className = 'ed-input w-full rounded-xl px-3 py-2 text-xs font-medium' }) => (
  <select value={value} onChange={(e) => onChange(e.target.value)} className={className}>
    <option value="veg">Veg</option>
    <option value="jain">Jain</option>
    <option value="eggetarian">Eggetarian</option>
    <option value="nonveg">Non-Veg</option>
    {includeVegan && <option value="vegan">Vegan (veg + dairy/egg blocked)</option>}
  </select>
);

export const CitySelect: React.FC<{
  value: string;
  onChange: (value: string) => void;
  className?: string;
}> = ({ value, onChange, className = 'ed-input w-full rounded-xl px-3 py-2 text-xs font-medium' }) => (
  <select value={value} onChange={(e) => onChange(e.target.value)} className={className}>
    {CITIES.map((c) => (
      <option key={c} value={c}>
        {c}
      </option>
    ))}
  </select>
);

export const AllergenChips: React.FC<{
  selected: string[];
  onToggle: (allergen: string) => void;
}> = ({ selected, onToggle }) => (
  <div className="flex flex-wrap gap-1.5">
    {ALLERGEN_OPTIONS.map((a) => {
      const active = selected.includes(a);
      return (
        <button
          key={a}
          type="button"
          onClick={() => onToggle(a)}
          className={`rounded-full border px-3 py-1 text-[11px] font-medium capitalize transition ${
            active
              ? 'border-[#111111] bg-[#111111] text-white'
              : 'border-[#E5E2DC] bg-white text-[#52504C] hover:border-[#D97706]/50'
          }`}
        >
          {a.replace('_', ' ')}
        </button>
      );
    })}
  </div>
);

export const VegDot: React.FC<{ vegType: 'veg' | 'egg' | 'nonveg' }> = ({ vegType }) => {
  const color = vegType === 'veg' ? 'border-[#0F766E]' : vegType === 'egg' ? 'border-[#D97706]' : 'border-[#BE123C]';
  const fill = vegType === 'veg' ? 'bg-[#0F766E]' : vegType === 'egg' ? 'bg-[#D97706]' : 'bg-[#BE123C]';
  return (
    <span className={`inline-flex h-2.5 w-2.5 shrink-0 items-center justify-center rounded-sm border ${color}`}>
      <span className={`h-1 w-1 rounded-full ${fill}`} />
    </span>
  );
};

export type ToggleDiet = Diet;
