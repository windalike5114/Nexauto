import { MarketingFrame } from '@/components/marketing';
import { marketingSettings } from '@/src/infrastructure/di/marketing';
export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default function MetaTrackingPage() {
    return <MarketingFrame settings={marketingSettings()} />;
}
