import type { FollowupCandidate, FollowupCheckout, FollowupDelivery, FollowupRepository } from '@/src/domain/checkout-followup';
import type { Result } from '@/src/domain/result';

type Dependencies = {
  repository: FollowupRepository;
  readCheckout(candidate: FollowupCandidate): Promise<FollowupCheckout | null>;
  createReturnLink(candidate: FollowupCandidate, expiresAt: number): Promise<string>;
  isUnpaid(candidate: FollowupCandidate): Promise<boolean>;
  send(delivery: FollowupDelivery): Promise<void>;
};

export function makeCheckoutFollowup(deps: Dependencies) {
  return async (): Promise<Result<{ sent: number; skipped: number; failed: number }, { code: 'FOLLOWUP_UNAVAILABLE' }>> => {
    try {
      const candidates = await deps.repository.candidates();
      const count = { sent: 0, skipped: 0, failed: 0 };
      if (candidates.length === 0) return { ok: true, value: count };
      for (const candidate of candidates) {
        try {
          const outcome = await deliver(deps, candidate);
          count[outcome]++;
        } catch {
          count.failed++;
        }
      }
      return { ok: true, value: count };
    } catch {
      return { ok: false, error: { code: 'FOLLOWUP_UNAVAILABLE' } };
    }
  };
}

export function makeCheckoutFollowupInspection(deps: Pick<Dependencies, 'repository' | 'isUnpaid'>) {
  return async (): Promise<Result<{
    candidates: number; eligible: number; failed: number;
  }, { code: 'FOLLOWUP_UNAVAILABLE' }>> => {
    try {
      const candidates = await deps.repository.candidates();
      const states = await Promise.allSettled(candidates.map(candidate => deps.isUnpaid(candidate)));
      return { ok: true, value: {
        candidates: candidates.length,
        eligible: states.filter(state => state.status === 'fulfilled' && state.value).length,
        failed: states.filter(state => state.status === 'rejected').length,
      } };
    } catch {
      return { ok: false, error: { code: 'FOLLOWUP_UNAVAILABLE' } };
    }
  };
}

async function deliver(deps: Dependencies, candidate: FollowupCandidate) {
  const checkout = await deps.readCheckout(candidate);
  if (!checkout || checkout.expiresAt <= Date.now() + 60_000) return 'skipped';
  const claim = await deps.repository.claim(candidate.orderId, candidate.stage);
  if (!claim) return 'skipped';
  const returnUrl = await deps.createReturnLink(candidate, checkout.expiresAt);
  if (!await deps.isUnpaid(candidate)) return 'skipped';
  await deps.send({ ...claim, orderId: candidate.orderId, stage: candidate.stage, returnUrl,
    items: checkout.items, totalMinor: checkout.totalMinor, currency: checkout.currency, expiresAt: checkout.expiresAt });
  await deps.repository.markSent(candidate.orderId, candidate.stage);
  return 'sent';
}
