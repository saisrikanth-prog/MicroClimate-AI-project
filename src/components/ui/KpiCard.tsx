import React from 'react';
import { LucideIcon } from 'lucide-react';

interface KpiCardProps {
  label: string;
  value: string;
  unit?: string;
  caption: string;
  icon: LucideIcon;
  accent?: 'teal' | 'sky' | 'amber' | 'neutral';
  provenanceLabel?: string;
  isDemo?: boolean;
  isLoading?: boolean;
}

const ACCENT_ICON_STYLE = {
  teal: 'bg-teal-500/12 text-teal-400 border-teal-500/25',
  sky: 'bg-sky-500/12 text-sky-400 border-sky-500/25',
  amber: 'bg-amber-500/12 text-amber-400 border-amber-500/25',
  neutral: 'bg-slate-800/80 text-slate-300 border-slate-700/60',
};

export const KpiCard: React.FC<KpiCardProps> = ({
  label,
  value,
  unit,
  caption,
  icon: Icon,
  accent = 'teal',
  provenanceLabel,
  isDemo = false,
  isLoading = false,
}) => {
  return (
    <div className="flex flex-col justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3.5 transition-colors duration-150 hover:border-[var(--border-default)]">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
          {label}
        </span>
        <div
          className={`flex h-7 w-7 items-center justify-center rounded-md border ${ACCENT_ICON_STYLE[accent]}`}
        >
          <Icon className="h-3.5 w-3.5" />
        </div>
      </div>

      {isLoading ? (
        <div className="my-2.5 space-y-2">
          <div className="h-7 w-28 rounded bg-slate-800/80 animate-pulse" />
          <div className="h-3 w-40 rounded bg-slate-800/50 animate-pulse" />
        </div>
      ) : (
        <>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="font-mono text-2xl font-semibold tracking-tight text-slate-50 tabular-nums">
              {value}
            </span>
            {unit && (
              <span className="text-xs font-medium text-slate-400">{unit}</span>
            )}
          </div>

          <div className="mt-2 flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <span className="text-[11px] text-slate-400 truncate">
              {caption}
            </span>
            {provenanceLabel && (
              <span
                className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                  isDemo
                    ? 'bg-amber-500/12 text-amber-300 border border-amber-500/30'
                    : 'bg-slate-800 text-slate-300 border border-slate-700/60'
                }`}
              >
                {provenanceLabel}
              </span>
            )}
          </div>
        </>
      )}
    </div>
  );
};
