import { NextResponse } from 'next/server';
import type { FitmentApiGuard } from './guard';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VEHICLE_CATALOG_ID_PATTERN = /^(?:mk|md|ap)_[0-9a-f]{20}$/;
export function fitmentJson(body: unknown, guard: FitmentApiGuard, init: ResponseInit = {}) {
  const headers = new Headers(init.headers);
  guard.headers.forEach((value, key) => headers.set(key, value));
  return NextResponse.json(body, { ...init, headers });
}

export function parseFitmentId(value: string | null) {
  if (!value || value.length > 64 || (!UUID_PATTERN.test(value) && !VEHICLE_CATALOG_ID_PATTERN.test(value))) return null;
  return value;
}

export function parseVehicleYear(value: string | null, currentYear = new Date().getFullYear()) {
  if (!value || !/^\d{4}$/.test(value)) return null;
  const year = Number(value);
  return Number.isInteger(year) && year >= 1886 && year <= currentYear + 2 ? year : null;
}

export function hasOnlySearchParams(searchParams: URLSearchParams, allowed: readonly string[]) {
  const allowedSet = new Set(allowed);
  const seen = new Set<string>();
  return [...searchParams.keys()].every((key) => {
    if (!allowedSet.has(key) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function createBaseHeaders() {
  return new Headers({
    "Cache-Control": "private, no-store, max-age=0",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Pragma": "no-cache",
    "X-Content-Type-Options": "nosniff",
    "X-Robots-Tag": "noindex, nofollow, noarchive"
  });
}

