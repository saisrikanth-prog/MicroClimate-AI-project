import React from 'react';
import { AlertTriangle, Database, RefreshCw } from 'lucide-react';

interface StateOverlayProps {
  mode: 'loading' | 'empty' | 'error';
  title?: string;
  description?: string;
  onRetry?: () => void;
  minHeightClass?: string;
}

export const StateOverlay: React.FC<StateOverlayProps> = ({
  mode,
  title,
  description,
  onRetry,
  minHeightClass = 'min-h-[220px]',
}) => {
  if (mode === 'loading') {
    return (
      <div
        className={`flex flex-col justify-center gap-3 p-5 ${minHeightClass}`}
        role="status"
        aria-label="Loading geospatial data"
      >
        <div className="flex items-center gap-2.5 text-xs font-medium text-slate-400">
          <span className="h-2 w-2 rounded-full bg-teal-400 animate-pulse" />
          <span>{title ?? 'Synchronizing geospatial layers & telemetry...'}</span>
        </div>
        <div className="space-y-2.5">
          <div className="h-3 w-3/4 rounded bg-slate-800/80 animate-pulse" />
          <div className="h-3 w-full rounded bg-slate-800/60 animate-pulse" />
          <div className="h-24 w-full rounded bg-slate-800/40 animate-pulse" />
        </div>
      </div>
    );
  }

  if (mode === 'empty') {
    return (
      <div
        className={`flex flex-col items-center justify-center text-center px-6 py-8 ${minHeightClass}`}
      >
        <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-slate-700/60 bg-slate-800/60 text-slate-400">
          <Database className="h-5 w-5" />
        </div>
        <h4 className="text-sm font-medium text-slate-200">
          {title ?? 'No matching spatial records'}
        </h4>
        <p className="mt-1 max-w-sm text-xs text-slate-400 leading-relaxed">
          {description ??
            'Adjust the district or climate cluster filter to display monitored Grama Panchayats.'}
        </p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-4 inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-teal-500/40 hover:bg-slate-800"
          >
            <RefreshCw className="h-3.5 w-3.5 text-teal-400" />
            Reset Filters
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      className={`flex flex-col items-center justify-center text-center px-6 py-8 ${minHeightClass}`}
      role="alert"
    >
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-400">
        <AlertTriangle className="h-5 w-5" />
      </div>
      <h4 className="text-sm font-medium text-slate-100">
        {title ?? 'Telemetry layer failed to load'}
      </h4>
      <p className="mt-1 max-w-sm text-xs text-slate-400 leading-relaxed">
        {description ??
          'Unable to parse the geospatial boundary feed or meteorological summary.'}
      </p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex items-center gap-1.5 rounded-md border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-medium text-rose-200 transition-colors hover:bg-rose-500/25"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry Request
        </button>
      )}
    </div>
  );
};
