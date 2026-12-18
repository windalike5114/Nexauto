import { z } from "zod";
export const CurrencyCodeSchema = z.literal("nzd");
export const MinorUnitAmountSchema = z.number().int().nonnegative();
