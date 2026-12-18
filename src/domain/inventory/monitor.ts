import type { InventoryHealthSnapshot } from './health';

export type InventoryMonitorReport = {
  kind: 'healthy' | 'alert' | 'unavailable' | 'recovered';
  checkedAt: string;
  snapshot: InventoryHealthSnapshot | null;
};
export type InventoryMonitorClaim = { key: string; token: string; report: InventoryMonitorReport };
export interface InventoryMonitorRepository {
  claim(report: InventoryMonitorReport): Promise<InventoryMonitorClaim | null>;
  finish(key: string, token: string, providerId: string): Promise<void>;
}
export type InventoryMonitorPorts = InventoryMonitorRepository & {
  now(): number;
  snapshot(): Promise<InventoryHealthSnapshot>;
  send(key: string, report: InventoryMonitorReport): Promise<string>;
};
