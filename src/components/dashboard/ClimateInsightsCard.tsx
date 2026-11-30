import React from 'react';
import { Cpu, Layers, Sparkles } from 'lucide-react';
import {
  ClimateInsight,
  ClimateAnalyticsDataset,
  DataProvenanceMode,
} from '../../types/climate';
import { Badge } from '../ui/Badge';

interface ClimateInsightsCardProps {
  insights: ClimateInsight[];
  modelEvaluation: ClimateAnalyticsDataset['modelEvaluation'];
  pcaVariance: number[];
  provenanceMode: DataProvenanceMode;
}

export const ClimateInsightsCard: React.FC<ClimateInsightsCardProps> = ({
  insights,
  modelEvaluation,
  pcaVariance,
  provenanceMode,
}) => {
  const totalPcaPct = ((pcaVariance[0] + pcaVariance[1]) * 100).toFixed(1);

  return (
    <div className="flex h-full flex-col justify-between p-4 space-y-3.5">
      <div className="space-y-3">
        {insights.map((ins) => (
          <article
            key={ins.id}
            className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-3 transition-colors hover:border-[var(--border-default)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-teal-300">
                <Sparkles className="h-3 w-3 text-teal-400" />
                <span>{ins.category}</span>
              </div>
              <Badge variant={provenanceMode === 'demo' ? 'demo' : 'neutral'}>
                {ins.confidence}
              </Badge>
            </div>
            <h3 className="mt-1.5 text-[12.5px] font-semibold text-slate-100">
              {ins.title}
            </h3>
            <p className="mt-1 text-[11.5px] text-slate-400 leading-relaxed">
              {ins.summary}
            </p>
          </article>
        ))}
      </div>

      {/* Verified Model Telemetry Footer (never invented metrics) */}
      <div className="rounded-md border border-[var(--border-subtle)] bg-[#080D19] px-3 py-2.5">
        <div className="flex items-center justify-between text-[10.5px] font-medium text-slate-400 mb-2">
          <span className="flex items-center gap-1.5">
            <Cpu className="h-3.5 w-3.5 text-sky-400" />
            Computed Clustering Diagnostics ({modelEvaluation.algorithm})
          </span>
          <span className="flex items-center gap-1 font-mono text-slate-500">
            <Layers className="h-3 w-3" /> K={modelEvaluation.selectedK}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 border-t border-[var(--border-subtle)] pt-2">
          <div>
            <div className="text-[10px] text-slate-500">Silhouette</div>
            <div className="font-mono text-xs font-semibold text-teal-300 tabular-nums">
              {modelEvaluation.silhouetteScore.toFixed(4)}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-500">Davies-Bouldin</div>
            <div className="font-mono text-xs font-semibold text-slate-200 tabular-nums">
              {modelEvaluation.daviesBouldinIndex.toFixed(4)}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-500">PCA Var (2D)</div>
            <div className="font-mono text-xs font-semibold text-sky-300 tabular-nums">
              {totalPcaPct}%
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
