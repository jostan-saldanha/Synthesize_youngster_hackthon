"use client";

import React, { useEffect, useState } from "react";
import { Download } from "lucide-react";
import type { AcquisitionSnapshot } from "@/types/daq";

interface HeaderProps {
  snapshot: AcquisitionSnapshot;
  onExportCsv: () => void;
}

export function Header({ snapshot, onExportCsv }: HeaderProps) {
  const [clock, setClock] = useState<string>("");

  useEffect(() => {
    const update = () => {
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, "0");
      setClock(`${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`);
    };
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <header className="flex h-[52px] shrink-0 items-center justify-between border-b border-border bg-surface px-4">
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-7 min-w-[56px] items-center justify-center rounded-[2px] border border-accent bg-accent px-2.5 font-mono text-[12px] font-semibold tracking-wider text-white">
          FPGA
        </div>
        <div className="min-w-0 leading-tight">
          <div className="truncate text-[15px] font-semibold tracking-[0.02em] text-[#16202E]">
            7-CHANNEL FPGA DATA ACQUISITION SYSTEM
          </div>
          <div className="mt-0.5 truncate text-[10px] font-medium tracking-[0.08em] text-[#5A6B7C]">
            TEAM YOUNGSTARS
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <div className="hidden rounded-[2px] border border-border bg-surface-subtle px-2 py-1 font-mono text-[11px] font-medium text-ink-secondary tabular sm:block">
          {clock || "--:--:--"}
        </div>
        <button
          type="button"
          onClick={onExportCsv}
          title={
            snapshot.totalStoredCsvRows > 0
              ? `Export ${snapshot.totalStoredCsvRows.toLocaleString()} records`
              : "Export CSV"
          }
          className="inline-flex h-7 items-center gap-1.5 rounded-[2px] border border-accent-border bg-accent-subtle px-2.5 text-[11px] font-medium text-accent hover:bg-[#dce8f2]"
        >
          <Download className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Export CSV</span>
        </button>
      </div>
    </header>
  );
}
