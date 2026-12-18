export type QuotaFailureDetails = {
  reason: 'configuration' | 'busy' | 'timeout' | 'network' | 'http' | 'invalid-response';
  elapsedMs: number;
  attempts: number;
  status?: number;
  databaseCode?: '55P03' | '57014' | 'PGRST003';
};

export class QuotaStorageError extends Error {
  constructor(readonly details: QuotaFailureDetails) {
    super('Shared quota storage unavailable');
    this.name = 'QuotaStorageError';
  }
}
