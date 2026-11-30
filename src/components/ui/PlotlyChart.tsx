import React, { useEffect, useRef } from 'react';
import Plotly from 'plotly.js-dist-min';

interface PlotlyChartProps {
  data: Plotly.Data[];
  layout?: Partial<Plotly.Layout>;
  config?: Partial<Plotly.Config>;
  className?: string;
  height?: number;
  onPointClick?: (event: Plotly.PlotMouseEvent) => void;
}

export const DARK_PLOTLY_LAYOUT: Partial<Plotly.Layout> = {
  paper_bgcolor: 'rgba(0,0,0,0)',
  plot_bgcolor: 'rgba(0,0,0,0)',
  font: {
    family: 'Inter, system-ui, sans-serif',
    color: '#94A3B8',
    size: 11,
  },
  margin: { l: 48, r: 20, t: 16, b: 36 },
  hoverlabel: {
    bgcolor: '#090E1A',
    bordercolor: 'rgba(148, 163, 184, 0.35)',
    font: {
      family: 'Inter, system-ui, sans-serif',
      size: 11,
      color: '#F1F5F9',
    },
  },
};

export const PlotlyChart: React.FC<PlotlyChartProps> = ({
  data,
  layout,
  config,
  className = '',
  height = 280,
  onPointClick,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const clickHandlerRef = useRef(onPointClick);
  clickHandlerRef.current = onPointClick;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const mergedLayout: Partial<Plotly.Layout> = {
      ...DARK_PLOTLY_LAYOUT,
      ...layout,
      height,
      autosize: true,
    };

    const mergedConfig: Partial<Plotly.Config> = {
      displayModeBar: false,
      responsive: true,
      ...config,
    };

    Plotly.react(el, data, mergedLayout, mergedConfig);

    const handlePlotlyClick = (ev: Plotly.PlotMouseEvent) => {
      clickHandlerRef.current?.(ev);
    };

    const plotlyEl = el as unknown as {
      on?: (evt: string, fn: (e: Plotly.PlotMouseEvent) => void) => void;
      removeAllListeners?: (evt: string) => void;
    };
    if (plotlyEl.removeAllListeners) {
      plotlyEl.removeAllListeners('plotly_click');
    }
    if (plotlyEl.on && clickHandlerRef.current) {
      plotlyEl.on('plotly_click', handlePlotlyClick);
    }

    const observer = new ResizeObserver(() => {
      if (
        el &&
        el.isConnected &&
        el.offsetParent !== null &&
        el.clientWidth > 0 &&
        el.clientHeight > 0
      ) {
        try {
          Promise.resolve(Plotly.Plots.resize(el)).catch(() => {});
        } catch {
          // Ignore resize when plot container is transitioning or unmounting
        }
      }
    });
    observer.observe(el);

    return () => {
      observer.disconnect();
    };
  }, [data, layout, config, height]);

  useEffect(() => {
    const el = containerRef.current;
    return () => {
      if (el) {
        Plotly.purge(el);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className={`w-full ${className}`}
      style={{ height: `${height}px` }}
    />
  );
};
