import React from 'react';
import { StateOverlay } from './StateOverlay';
import { ViewStateMode } from '../../types/climate';

interface PanelCardProps {
  title: string;
  subtitle?: string;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
  status?: ViewStateMode;
  emptyTitle?: string;
  emptyDescription?: string;
  errorTitle?: string;
  errorDescription?: string;
  onRetry?: () => void;
  className?: string;
  bodyClassName?: string;
  noPadding?: boolean;
}

export const PanelCard: React.FC<PanelCardProps> = ({
  title,
  subtitle,
  headerRight,
  children,
  status = 'ready',
  emptyTitle,
  emptyDescription,
  errorTitle,
  errorDescription,
  onRetry,
  className = '',
  bodyClassName = '',
  noPadding = false,
}) => {
  return (
    <section
      className={`flex flex-col rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-colors duration-150 hover:border-[var(--border-default)] ${className}`}
    >
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-4 py-3">
        <div className="min-w-0">
          <h2 className="text-[13px] font-semibold tracking-tight text-slate-100 truncate">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-0.5 text-[11px] text-slate-400 truncate">
              {subtitle}
            </p>
          )}
        </div>
        {headerRight && (
          <div className="flex items-center gap-2 shrink-0">{headerRight}</div>
        )}
      </header>

      <div
        className={`flex-1 min-h-0 ${noPadding ? '' : 'p-4'} ${bodyClassName}`}
      >
        {status === 'ready' ? (
          children
        ) : (
          <StateOverlay
            mode={status}
            title={
              status === 'empty'
                ? emptyTitle
                : status === 'error'
                  ? errorTitle
                  : undefined
            }
            description={
              status === 'empty'
                ? emptyDescription
                : status === 'error'
                  ? errorDescription
                  : undefined
            }
            onRetry={onRetry}
          />
        )}
      </div>
    </section>
  );
};
