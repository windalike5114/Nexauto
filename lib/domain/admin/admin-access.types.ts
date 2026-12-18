export type AdminRole = "admin";

export type AdminAccessContext = {
  authUserId: string;
  email: string;
  role: AdminRole;
};

export type AdminAccessFailureReason = "signed_out" | "forbidden" | "not_configured" | "infrastructure";

export type AdminAccessResult = import('@/src/domain/result').Result<AdminAccessContext,{reason:AdminAccessFailureReason}>;
export interface AdminAccessRepository {currentUser():Promise<AdminSessionUser|null>;allowlist():string|undefined}

export type AdminSessionUser = {
  id?: string | null;
  email?: string | null;
};
