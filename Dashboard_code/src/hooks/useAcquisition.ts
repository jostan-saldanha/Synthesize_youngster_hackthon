"use client";

import { useEffect, useState } from "react";
import type { AcquisitionSnapshot } from "@/types/daq";
import { acquisitionStore } from "@/lib/AcquisitionStore";

/**
 * Subscribes a React component to the centralized AcquisitionStore snapshot.
 * Initializes with a deterministic SSR-safe snapshot so initial server and
 * client markup always match identically, then syncs browser state after mount.
 */
export function useAcquisition(): AcquisitionSnapshot {
  const [snapshot, setSnapshot] = useState<AcquisitionSnapshot>(() =>
    acquisitionStore.getInitialSnapshot()
  );

  useEffect(() => {
    const sync = () => setSnapshot(acquisitionStore.getSnapshot());
    const unsubscribe = acquisitionStore.subscribe(sync);
    sync();
    return unsubscribe;
  }, []);

  return snapshot;
}
