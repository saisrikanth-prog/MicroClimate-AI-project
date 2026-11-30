import React from 'react';
import { AlertCircle, AlertTriangle, ArrowUpRight, Info } from 'lucide-react';
import { AnomalyAlert } from '../../types/climate';
import { Badge } from '../ui/Badge';

interface AnomalyAlertsCardProps {
  anomalies: AnomalyAlert[];
  onInspectPanchayat: (panchayatId: string) => void;
}

export const AnomalyAlertsCard: React.FC<AnomalyAlertsCardProps> = ({
  anomalies,
  onInspectPanchayat,
}) => {
  return (
    <div className="divide-y divide-[var(--border-subtle)] max-h-[340px] overflow-y-auto">
      {anomalies.map((item) => {
        const severityVariant =
          item.severity === 'critical'
            ? 'critical'
            : item.severity === 'warning'
              ? 'warning'
              : 'sky';

        const SeverityIcon =
          item.severity === 'critical'
            ? AlertCircle
            : item.severity === 'warning'
              ? AlertTriangle
              : Info;

        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onInspectPanchayat(item.panchayatId)}
            className="group flex w-full items-start justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--bg-surface-hover)]"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <div
                className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border ${
                  item.severity === 'critical'
                    ? 'border-rose-500/30 bg-rose-500/12 text-rose-400'
                    : item.severity === 'warning'
                      ? 'border-amber-500/30 bg-amber-500/12 text-amber-400'
                      : 'border-sky-500/30 bg-sky-500/12 text-sky-400'
                }`}
              >
                <SeverityIcon className="h-3.5 w-3.5" />
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[12.5px] font-semibold text-slate-100 group-hover:text-teal-300 transition-colors">
                    {item.panchayatName}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {item.district}
                  </span>
                  <Badge variant={severityVariant}>{item.metric}</Badge>
                </div>
                <p className="mt-1 text-[11.5px] text-slate-400 leading-snug">
                  {item.detail}
                </p>
              </div>
            </div>

            <div className="flex flex-col items-end shrink-0 gap-1">
              <span className="font-mono text-[11px] font-medium text-slate-200 tabular-nums">
                {item.value}
              </span>
              <span className="inline-flex items-center gap-1 text-[10.5px] text-teal-400 opacity-75 group-hover:opacity-100">
                Locate <ArrowUpRight className="h-3 w-3" />
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );
};
