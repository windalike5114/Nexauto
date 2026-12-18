export type CurrencyCode = "nzd";
export type MinorUnitAmount = number;
export function toMinorUnits(value: number) { return Math.round(value * 100); }
export function fromMinorUnits(value: number) { return value / 100; }
