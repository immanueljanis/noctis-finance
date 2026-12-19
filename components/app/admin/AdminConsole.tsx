"use client";

import { AdminControlsGrid } from "./AdminControlsGrid";
import { EventsExplorerPanel } from "./EventsExplorerPanel";
import { ProtocolParamsPanel } from "./ProtocolParamsPanel";
import { RelayerHealthPanel } from "./RelayerHealthPanel";

export function AdminConsole() {
  return (
    <div className="flex flex-col gap-[20px]">
      <RelayerHealthPanel />
      <AdminControlsGrid />
      <ProtocolParamsPanel />
      <EventsExplorerPanel />
    </div>
  );
}
