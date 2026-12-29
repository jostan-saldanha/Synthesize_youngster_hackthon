"use client";

import React from "react";
import {
  Activity,
  BarChart3,
  Database,
  LayoutGrid,
  Settings,
  Terminal,
} from "lucide-react";
import type { NavSection } from "@/types/daq";

interface SidebarProps {
  active: NavSection;
  onSelect: (section: NavSection) => void;
  hasErrors: boolean;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "overview", label: "Overview", icon: LayoutGrid },
  { id: "live", label: "Live Monitoring", icon: Activity },
  { id: "analysis", label: "Channel Analysis", icon: BarChart3 },
  { id: "logger", label: "Data Logger", icon: Database },
  { id: "diagnostics", label: "Diagnostics", icon: Terminal },
  { id: "settings", label: "Settings", icon: Settings },
];

export function Sidebar({ active, onSelect, hasErrors }: SidebarProps) {
  return (
    <aside className="flex w-48 shrink-0 flex-col border-r border-border bg-surface">
      <nav className="flex-1 space-y-0.5 p-2">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = active === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              className={`flex w-full items-center justify-between rounded-[2px] border px-2.5 py-2 text-left text-[12px] font-medium transition-colors ${
                isActive
                  ? "border-accent-border bg-accent-subtle text-accent"
                  : "border-transparent text-ink-secondary hover:bg-surface-subtle hover:text-ink"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon
                  className={`h-4 w-4 shrink-0 ${isActive ? "text-accent" : "text-ink-muted"}`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === "diagnostics" && hasErrors && (
                <span className="h-1.5 w-1.5 rounded-full bg-status-err" />
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-border bg-surface-subtle px-3 py-2.5 font-mono text-[10px] text-ink-muted">
        <div className="text-ink-secondary">0x48: CH0 (DAC), CH1–CH3</div>
        <div className="mt-0.5 text-ink-secondary">0x49: CH4–CH6</div>
      </div>
    </aside>
  );
}
