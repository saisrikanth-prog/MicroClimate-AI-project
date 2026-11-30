declare namespace Plotly {
  export interface PlotData {
    [key: string]: unknown;
  }
  export type Data = PlotData;

  export interface Layout {
    [key: string]: unknown;
  }

  export interface Config {
    displayModeBar?: boolean;
    responsive?: boolean;
    [key: string]: unknown;
  }

  export interface PlotDatum {
    x?: number | string;
    y?: number | string;
    pointIndex?: number;
    pointNumber?: number;
    curveNumber?: number;
    customdata?: unknown;
    data?: PlotData;
  }

  export interface PlotMouseEvent {
    points: PlotDatum[];
    event: MouseEvent;
  }
}

declare module 'plotly.js-dist-min' {
  const PlotlyLib: {
    react: (
      root: HTMLElement,
      data: Plotly.Data[],
      layout?: Partial<Plotly.Layout>,
      config?: Partial<Plotly.Config>
    ) => Promise<HTMLElement>;
    purge: (root: HTMLElement) => void;
    Plots: {
      resize: (root: HTMLElement) => void;
    };
  };

  export default PlotlyLib;
}
