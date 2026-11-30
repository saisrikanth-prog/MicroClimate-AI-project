import React from 'react';
import { ShieldCheck, FlaskConical } from 'lucide-react';

export type BadgeVariant =
  | 'neutral'
  | 'teal'
  | 'sky'
  | 'warning'
  | 'critical'
  | 'verified'
  | 'demo';

interface BadgeProps {
  variant?: BadgeVariant;
  children: React.ReactNode;
  className?: string;
  dotColor?: string;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'bg-slate-800/70 text-slate-300 border-slate-700/60',
  teal: 'bg-teal-500/12 text-teal-300 border-teal-500/30',
  sky: 'bg-sky-500/12 text-sky-300 border-sky-500/30',
  warning: 'bg-amber-500/12 text-amber-300 border-amber-500/30',
  critical: 'bg-rose-500/12 text-rose-300 border-rose-500/30',
  verified: 'bg-teal-500/10 text-teal-300 border-teal-500/30',
  demo: 'bg-amber-500/12 text-amber-300 border-amber-500/35',
};

export const Badge: React.FC<BadgeProps> = ({
  variant = 'neutral',
  children,
  className = '',
  dotColor,
}) => {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] font-medium tracking-wide ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {dotColor && (
        <span
          className="h-1.5 w-1.5 rounded-full shrink-0"
          style={{ backgroundColor: dotColor }}
        />
      )}
      {variant === 'verified' && !dotColor && (
        <ShieldCheck className="h-3 w-3 text-teal-400 shrink-0" />
      )}
      {variant === 'demo' && !dotColor && (
        <FlaskConical className="h-3 w-3 text-amber-400 shrink-0" />
      )}
      <span>{children}</span>
    </span>
  );
};
