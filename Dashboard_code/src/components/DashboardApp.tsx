"use client";

import React, { useCallback, useState } from "react";
import type { AppSettings, NavSection } from "@/types/daq";
import { DEFAULT_SETTINGS } from "@/lib/constants";
import { acquisitionStore } from "@/lib/AcquisitionStore";
import { useAcquisition } from "@/hooks/useAcquisition";
import { Header } from "@/components/Header";
import { Sidebar } from "@/components/Sidebar";
import { ConnectionPanel } from "@/components/ConnectionPanel";
import { HardwareConnectionGuide } from "@/components/HardwareConnectionGuide";
import { OverviewView } from "@/components/views/OverviewView";
import { LiveMonitoringView } from "@/components/views/LiveMonitoringView";
import { ChannelAnalysisView } from "@/components/views/ChannelAnalysisView";
import { DataLoggerView } from "@/components/views/DataLoggerView";
import { DiagnosticsView } from "@/components/views/DiagnosticsView";
import { SettingsView } from "@/components/views/SettingsView";

export function DashboardApp() {
  const snapshot = useAcquisition();
  const [activeSection, setActiveSection] = useState<NavSection>("overview");
  const [selectedChannel, setSelectedChannel] = useState<number>(0);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [guideOpen, setGuideOpen] = useState(false);

  const handleSettingsChange = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      if (patch.baudRate !== undefined) {
        acquisitionStore.setBaudRate(patch.baudRate);
      }
      return next;
    });
  }, []);

  const handleConnect = useCallback(() => {
    void acquisitionStore.connect(settings.baudRate);
  }, [settings.baudRate]);

  const handleDisconnect = useCallback(() => {
    void acquisitionStore.disconnect();
  }, []);

  const handleReconnect = useCallback(() => {
    void acquisitionStore.reconnect(settings.baudRate);
  }, [settings.baudRate]);

  const handleExportCsv = useCallback(() => {
    acquisitionStore.exportCsv(settings.exportFilenamePrefix, settings.exportIncludeHeader);
  }, [settings.exportFilenamePrefix, settings.exportIncludeHeader]);

  const handleSelectChannelFromOverview = useCallback((ch: number) => {
    setSelectedChannel(ch);
    setActiveSection("analysis");
  }, []);

  const hasErrors =
    snapshot.integrity.uartErrors > 0 ||
    snapshot.integrity.invalidCsvRecords > 0 ||
    snapshot.channels.some((c) => c.errorCount > 0);

  return (
    <div className="flex h-screen flex-col bg-[#F4F6F8] text-ink">
      <Header snapshot={snapshot} onExportCsv={handleExportCsv} />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <Sidebar
          active={activeSection}
          onSelect={setActiveSection}
          hasErrors={hasErrors}
        />

        <main className="min-w-0 flex-1 overflow-y-auto p-4">
          <div className="mx-auto max-w-[1400px] space-y-4">
            <ConnectionPanel
              snapshot={snapshot}
              baudRate={settings.baudRate}
              onBaudRateChange={(baud) => handleSettingsChange({ baudRate: baud })}
              onConnect={handleConnect}
              onDisconnect={handleDisconnect}
              onReconnect={handleReconnect}
              onOpenGuide={() => setGuideOpen(true)}
            />

            {activeSection === "overview" && (
              <OverviewView
                snapshot={snapshot}
                settings={settings}
                onSelectChannel={handleSelectChannelFromOverview}
                onReconnect={handleReconnect}
              />
            )}

            {activeSection === "live" && (
              <LiveMonitoringView
                snapshot={snapshot}
                settings={settings}
                onSettingsChange={handleSettingsChange}
                onClearWaveform={() => acquisitionStore.clearWaveforms()}
              />
            )}

            {activeSection === "analysis" && (
              <ChannelAnalysisView
                snapshot={snapshot}
                settings={settings}
                selectedChannel={selectedChannel}
                onSelectChannel={setSelectedChannel}
              />
            )}

            {activeSection === "logger" && (
              <DataLoggerView
                snapshot={snapshot}
                settings={settings}
                onExportCsv={handleExportCsv}
                onClearVisibleLog={() => acquisitionStore.clearVisibleLogs()}
              />
            )}

            {activeSection === "diagnostics" && (
              <DiagnosticsView
                snapshot={snapshot}
                onResetSession={() => acquisitionStore.resetSession()}
              />
            )}

            {activeSection === "settings" && (
              <SettingsView
                settings={settings}
                isConnected={snapshot.connectionState === "connected"}
                onSettingsChange={handleSettingsChange}
                onResetSettings={() => {
                  setSettings(DEFAULT_SETTINGS);
                  acquisitionStore.setBaudRate(DEFAULT_SETTINGS.baudRate);
                }}
              />
            )}
          </div>
        </main>
      </div>

      <HardwareConnectionGuide open={guideOpen} onClose={() => setGuideOpen(false)} />
    </div>
  );
}
