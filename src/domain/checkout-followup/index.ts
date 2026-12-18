export type FollowupStage = '30m' | '1h';
export type FollowupCandidate = { orderId: string; sessionId: string; stage: FollowupStage };
export type FollowupClaim = { email: string; unsubscribeToken: string };
export type FollowupItem = { name: string; quantity: number; lineTotalMinor: number; imageUrl: string | null };
export type FollowupCheckout = {
  pricingVersion?: string;
  checkoutUrl: string;
  expiresAt: number;
  items: FollowupItem[];
  totalMinor: number;
  currency: 'nzd';
};
export type FollowupDelivery = FollowupClaim & Omit<FollowupCheckout, 'checkoutUrl'> & {
  orderId: string; stage: FollowupStage; returnUrl: string;
};

export interface FollowupRepository {
  candidates(): Promise<FollowupCandidate[]>;
  claim(orderId: string, stage: FollowupStage): Promise<FollowupClaim | null>;
  markSent(orderId: string, stage: FollowupStage): Promise<void>;
}
