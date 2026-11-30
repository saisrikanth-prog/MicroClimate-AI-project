import React, { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  BarChart3,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Database,
  FlaskConical,
  LayoutDashboard,
  Map as MapIcon,
  Sprout,
  Target,
  X,
} from 'lucide-react';

import { DataModeChoice, YearChoice } from '../../types/climate';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  totalStatesAndUTs: number;
  totalDistricts: number;
  selectedYear?: YearChoice;
  dataMode?: DataModeChoice;
}

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
}

// 1. Primary User-Facing Modules
const USER_NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/map', label: 'Climate Map', icon: MapIcon },
  { to: '/analytics', label: 'Climate Analytics', icon: BarChart3 },
  { to: '/advisory', label: 'Crop Advisory', icon: Sprout },
];

// 2. Research & Model Lab Modules (Admin / Advanced)
const RESEARCH_NAV_ITEMS: NavItem[] = [
  { to: '/clustering', label: 'AI Clustering', icon: Cpu },
  { to: '/evaluation', label: 'Model Evaluation', icon: Target },
];

export const Sidebar: React.FC<SidebarProps> = ({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  totalStatesAndUTs,
  totalDistricts,
  selectedYear = 2025,
  dataMode = 'historical',
}) => {
  const location = useLocation();
  const isResearchActive =
    location.pathname.startsWith('/clustering') ||
    location.pathname.startsWith('/evaluation');

  // Collapsible state for Research & Model Lab section
  const [researchLabOpen, setResearchLabOpen] = useState<boolean>(true);

  // Auto-expand Research & Model Lab if user navigates to clustering or evaluation
  useEffect(() => {
    if (isResearchActive) {
      setResearchLabOpen(true);
    }
  }, [isResearchActive]);

  const sourceCaption =
    selectedYear === 2027 || dataMode === 'projection'
      ? 'MoES · CMIP6 Ensemble 2027'
      : selectedYear === 2026
        ? 'NASA POWER + ERA5 + NWP 2026'
        : `MoES · NASA POWER ${selectedYear}`;

  const sidebarContent = (isMobile: boolean) => {
    const isCompact = !isMobile && collapsed;

    return (
      <div className="flex h-full flex-col bg-[var(--bg-sidebar)] border-r border-[var(--border-subtle)] select-none">
        {/* Brand Header */}
        <div
          className={`flex h-14 items-center border-b border-[var(--border-subtle)] ${
            isCompact ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-teal-500/35 bg-teal-500/12">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="h-4 w-4 text-teal-400"
                aria-hidden="true"
              >
                <path
                  d="M12 2.5L20 7.1V16.9L12 21.5L4 16.9V7.1L12 2.5Z"
                  stroke="currentColor"
                  strokeWidth="1.6"
                />
                <circle
                  cx="12"
                  cy="12"
                  r="3"
                  stroke="#38BDF8"
                  strokeWidth="1.6"
                />
                <path
                  d="M12 2.5V9M12 15V21.5M4 7.1L9.4 10.5M14.6 13.5L20 16.9"
                  stroke="currentColor"
                  strokeOpacity="0.45"
                  strokeWidth="1.2"
                />
              </svg>
            </div>

            {!isCompact && (
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-[13px] font-semibold tracking-tight text-slate-100 truncate">
                    MicroClimate
                  </span>
                  <span className="rounded bg-teal-500/15 border border-teal-500/30 px-1 py-0.2 text-[10px] font-mono font-medium text-teal-300">
                    AI
                  </span>
                </div>
                <p className="text-[9.5px] font-medium uppercase tracking-widest text-slate-500 truncate">
                  SIH26074 · Group G36
                </p>
              </div>
            )}
          </div>

          {isMobile ? (
            <button
              type="button"
              onClick={onCloseMobile}
              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
              aria-label="Close navigation"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            !isCompact && (
              <button
                type="button"
                onClick={onToggleCollapse}
                className="rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-800/80 hover:text-slate-100"
                title="Collapse sidebar"
                aria-label="Collapse sidebar"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            )
          )}
        </div>

        {/* Navigation Area */}
        <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
          {/* Group 1: USER MODULES */}
          <div className="space-y-1">
            {!isCompact && (
              <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                User Modules
              </div>
            )}

            {USER_NAV_ITEMS.map((item) => {
              const Icon = item.icon;

              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => {
                    if (isMobile) onCloseMobile();
                  }}
                  title={isCompact ? item.label : undefined}
                  className={({ isActive }) =>
                    `group flex w-full items-center rounded-md text-left text-[12.5px] font-medium transition-colors duration-150 ${
                      isCompact
                        ? 'justify-center px-2 py-2.5'
                        : 'gap-2.5 px-2.5 py-2'
                    } ${
                      isActive
                        ? 'bg-teal-500/12 text-teal-300 border border-teal-500/30'
                        : 'text-slate-400 border border-transparent hover:bg-slate-800/50 hover:text-slate-200'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          isActive
                            ? 'text-teal-400'
                            : 'text-slate-500 group-hover:text-slate-300'
                        }`}
                      />
                      {!isCompact && (
                        <span className="truncate">{item.label}</span>
                      )}
                    </>
                  )}
                </NavLink>
              );
            })}
          </div>

          {/* Group 2: RESEARCH / ADMIN (Collapsible Research & Model Lab) */}
          <div className="pt-2 border-t border-[var(--border-subtle)]">
            {!isCompact ? (
              <div className="space-y-1">
                {/* Collapsible Section Header */}
                <button
                  type="button"
                  onClick={() => setResearchLabOpen((prev) => !prev)}
                  className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-[11px] font-semibold text-slate-400 hover:text-slate-200 hover:bg-slate-800/40 transition-colors"
                  aria-expanded={researchLabOpen}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <FlaskConical className="h-3.5 w-3.5 text-purple-400 shrink-0" />
                    <span className="truncate uppercase tracking-wider text-[10px] text-slate-400">
                      Research & Model Lab
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="rounded bg-purple-500/15 border border-purple-500/30 px-1 py-0.2 text-[9px] font-mono font-medium text-purple-300">
                      Lab
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 text-slate-500 transition-transform duration-200 ${
                        researchLabOpen ? 'rotate-0' : '-rotate-90'
                      }`}
                    />
                  </div>
                </button>

                {/* Sub-Items */}
                {researchLabOpen && (
                  <div className="mt-1 space-y-1 pl-1.5 border-l border-purple-500/25 ml-2.5">
                    {RESEARCH_NAV_ITEMS.map((item) => {
                      const Icon = item.icon;

                      return (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          onClick={() => {
                            if (isMobile) onCloseMobile();
                          }}
                          className={({ isActive }) =>
                            `group flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12px] font-medium transition-colors duration-150 ${
                              isActive
                                ? 'bg-purple-500/15 text-purple-300 border border-purple-500/35 font-semibold'
                                : 'text-slate-400 border border-transparent hover:bg-slate-800/40 hover:text-slate-200'
                            }`
                          }
                        >
                          {({ isActive }) => (
                            <>
                              <Icon
                                className={`h-3.5 w-3.5 shrink-0 ${
                                  isActive
                                    ? 'text-purple-400'
                                    : 'text-slate-500 group-hover:text-slate-300'
                                }`}
                              />
                              <span className="truncate">{item.label}</span>
                            </>
                          )}
                        </NavLink>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              /* Compact View when sidebar is collapsed */
              <div className="space-y-1">
                <div
                  className="flex justify-center py-1 text-[9px] font-mono text-purple-400 font-semibold"
                  title="Research & Model Lab"
                >
                  <FlaskConical className="h-3.5 w-3.5 text-purple-400" />
                </div>
                {RESEARCH_NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      title={item.label}
                      className={({ isActive }) =>
                        `group flex w-full items-center justify-center rounded-md p-2 transition-colors ${
                          isActive
                            ? 'bg-purple-500/15 text-purple-300 border border-purple-500/35'
                            : 'text-slate-400 border border-transparent hover:bg-slate-800/50 hover:text-slate-200'
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            isActive
                              ? 'text-purple-400'
                              : 'text-slate-500 group-hover:text-slate-300'
                          }`}
                        />
                      )}
                    </NavLink>
                  );
                })}
              </div>
            )}
          </div>
        </nav>

        {/* Expand button when collapsed */}
        {isCompact && (
          <div className="px-2 pb-2 flex justify-center">
            <button
              type="button"
              onClick={onToggleCollapse}
              className="flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border-subtle)] text-slate-400 hover:bg-slate-800 hover:text-slate-100"
              title="Expand sidebar"
              aria-label="Expand sidebar"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Provenance Footer */}
        <div className="border-t border-[var(--border-subtle)] p-3">
          {isCompact ? (
            <div
              className="flex h-8 w-full items-center justify-center rounded-md bg-slate-900/90 border border-[var(--border-subtle)]"
              title={`${totalStatesAndUTs} States & UTs · ${totalDistricts} Districts`}
            >
              <Database className="h-3.5 w-3.5 text-teal-400" />
            </div>
          ) : (
            <div className="rounded-md border border-[var(--border-subtle)] bg-[#0A1120] p-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-slate-300">
                  India National Grid
                </span>
                <span className="h-1.5 w-1.5 rounded-full bg-teal-400" />
              </div>
              <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400 font-mono tabular-nums">
                <span>{totalStatesAndUTs} States/UTs</span>
                <span>{totalDistricts} Districts</span>
              </div>
              <div className="mt-1.5 text-[10px] text-slate-500 truncate">
                {sourceCaption}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-200 ease-out ${
          collapsed ? 'w-[68px]' : 'w-[248px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{sidebarContent(false)}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 w-[260px] max-w-[85vw] h-full">
            {sidebarContent(true)}
          </div>
        </div>
      )}
    </>
  );
};
