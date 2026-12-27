import React from "react";
import {
  Activity,
  BarChart3,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Database,
  Gauge,
  GitCompare,
  History,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";

export const NAV_GROUPS = [
  {
    group: "MAIN",
    items: [
      { id: "optimizer", label: "Optimizer", sub: "Live Planner", icon: Gauge },
      { id: "timeline", label: "Worker Timeline", sub: "Gantt & What-If", icon: Activity },
      { id: "trace", label: "Algorithm Trace", sub: "Time-Travel & Race", icon: TrendingUp },
      { id: "benchmarks", label: "Benchmarks", sub: "50k × 1M Proof", icon: BarChart3 },
      { id: "edge-cases", label: "Edge Case Lab", sub: "Presets & Fuzz", icon: ShieldCheck },
    ],
  },
  {
    group: "DATA & ANALYSIS",
    items: [
      { id: "datasets", label: "Dataset Studio", sub: "Queues, Presets & CSV", icon: Database },
      { id: "compare", label: "Run Comparison", sub: "Deltas & Scenarios", icon: GitCompare },
      { id: "history", label: "History & Analytics", sub: "Stats & Exports", icon: History },
    ],
  },
  {
    group: "LEARN",
    items: [
      { id: "docs", label: "Docs & API", sub: "Concepts & /docs", icon: BookOpen },
    ],
  },
];

export const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

export function Sidebar({ activeTab, onSelect, collapsed, onToggleCollapse }) {
  return (
    <aside
      className={`flex shrink-0 flex-col bg-[var(--bg-sidebar)] border-r border-[var(--border-color)] sticky top-0 h-screen transition-all duration-200 ${
        collapsed ? "w-16 p-2" : "w-16 sm:w-56 p-2 sm:p-3"
      }`}
    >
      {/* Brand header matching ThresholdFit */}
      <div className={`flex items-center ${collapsed ? "flex-col gap-2 py-2" : "justify-between px-1 sm:px-2 py-2"} mb-2`}>
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl qf-gradient text-white flex items-center justify-center shrink-0 shadow-[0_0_14px_rgba(99,102,241,0.45)]">
            <Cpu size={16} strokeWidth={2.3} />
          </div>
          {!collapsed && (
            <div className="hidden sm:block min-w-0">
              <div className="font-bold text-sm leading-tight truncate text-[var(--text-primary)]">QueueFit</div>
              <div className="text-[10px] text-[var(--text-secondary)] truncate">Binary Search on Answer</div>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="hidden sm:flex w-6 h-6 rounded-lg items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] shrink-0"
        >
          {collapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
        </button>
      </div>

      {/* Grouped 9-Tab Navigation */}
      <nav className="flex-1 overflow-y-auto space-y-4 pr-0.5">
        {NAV_GROUPS.map(({ group, items }) => (
          <div key={group} className="space-y-1">
            {!collapsed && (
              <div className="hidden sm:block px-3 pb-1 text-[10px] font-bold tracking-[0.14em] uppercase text-[var(--text-secondary)]/75">
                {group}
              </div>
            )}
            {items.map(({ id, label, sub, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelect(id)}
                  title={`${label} — ${sub}`}
                  className={`w-full flex items-center ${
                    collapsed ? "justify-center px-2" : "justify-center sm:justify-start px-2 sm:px-3"
                  } gap-2.5 py-2 rounded-xl text-left transition ${
                    active
                      ? "qf-gradient text-white shadow-[0_0_18px_rgba(99,102,241,0.5)]"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Icon size={16} className="shrink-0" />
                  {!collapsed && (
                    <div className="hidden sm:block min-w-0">
                      <div className={`text-[13px] leading-tight truncate ${active ? "font-bold text-white" : "font-medium"}`}>
                        {label}
                      </div>
                      <div className={`text-[10px] leading-tight truncate ${active ? "text-indigo-100/90" : "text-[var(--text-secondary)]/80"}`}>
                        {sub}
                      </div>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {!collapsed && (
        <div className="hidden sm:block mt-3 p-2.5 rounded-xl surface-subtle border border-[var(--border-color)] text-[10.5px] text-[var(--text-secondary)] leading-relaxed">
          <div className="font-semibold text-[var(--text-primary)] mb-0.5">ThresholdFit Trifecta</div>
          Worker Pool · ThresholdFit &amp; CorridorFit (Live).
        </div>
      )}
    </aside>
  );
}
