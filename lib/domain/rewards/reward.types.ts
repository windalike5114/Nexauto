export type RewardStatus = "cancelled" | "available" | "reserved" | "redeemed" | "expired" | "used";
export type RewardTransactionType = "grant" | "reserve" | "release" | "redeem" | "expire" | "adjust";
export type RewardAccount = {
    id: string;
    email: string;
    currency: "nzd";
    balanceMinor: number;
    status: "cancelled" | "available" | "reserved" | "redeemed" | "expired" | "used";
    createdAt: string;
    userId?: string | undefined;
    updatedAt?: string | undefined;
};
export type RewardTransaction = {
    id: string;
    rewardAccountId: string;
    type: "grant" | "reserve" | "release" | "redeem" | "expire" | "adjust";
    amountMinor: number;
    currency: "nzd";
    metadata: Record<string, unknown>;
    createdAt: string;
    orderId?: string | undefined;
    reservationId?: string | undefined;
};
export type RewardReservation = {
    id: string;
    rewardAccountId: string;
    orderDraftId: string;
    amountMinor: number;
    currency: "nzd";
    status: "redeemed" | "expired" | "active" | "released";
    expiresAt: string;
    createdAt: string;
};
export type RewardRedemption = {
    id: string;
    rewardAccountId: string;
    orderId: string;
    amountMinor: number;
    currency: "nzd";
    createdAt: string;
    reservationId?: string | undefined;
};
