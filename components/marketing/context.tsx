'use client';
import { createContext, useContext } from 'react';
export type MarketingConsent = 'unknown' | 'granted' | 'denied';
export const MarketingContext = createContext<MarketingConsent>('unknown');
export function useMarketingConsent() { return useContext(MarketingContext); }
