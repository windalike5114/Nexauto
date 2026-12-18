import type {MarketingEvent} from '../../domain/marketing';

export function makeMarketingMeasurement(send: (event: MarketingEvent) => void) {
    let lastKey: string | undefined;
    return (event: MarketingEvent | null, measurementKey?: string) => {
        if (!event || (measurementKey !== undefined && measurementKey === lastKey)) return;
        send(event);
        lastKey = measurementKey;
    };
}
