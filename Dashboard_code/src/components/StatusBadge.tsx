"use client";

import React from "react";
import type { StatusCode } from "@/types/daq";
import { STATUS_LABELS } from "@/lib/constants";

interface StatusBadgeProps {
  status: StatusCode;
  waiting?: boolean;
  compact?: boolean;
}

export function StatusBadge({ status, waiting = false, compact = false }: StatusBadgeProps) {
  if (waiting) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-[2px] border border-border bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wide text-ink-muted ${
          compact ? "px-1 py-0" : ""
        }`}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-ink-muted" />
        WAITING
      </span>
    );
  }

  if (status === 0) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-[2px] border border-status-okBorder bg-status-okBg px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wide text-status-ok ${
          compact ? "px-1 py-0" : ""
        }`}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-status-ok" />
        {STATUS_LABELS[0]}
      </span>
    );
  }

  if (status === 4) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-[2px] border border-status-warnBorder bg-status-warnBg px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wide text-status-warn ${
          compact ? "px-1 py-0" : ""
        }`}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-status-warn" />
        {STATUS_LABELS[4]}
      </span>
    );
  }

  if (status === 2 || status === 6) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-[2px] border border-status-warnBorder bg-status-warnBg px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wide text-status-warn ${
          compact ? "px-1 py-0" : ""
        }`}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-status-warn" />
        {STATUS_LABELS[2]}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[2px] border border-status-errBorder bg-status-errBg px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wide text-status-err ${
        compact ? "px-1 py-0" : ""
      }`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-status-err" />
      {STATUS_LABELS[status]}
    </span>
  );
}
