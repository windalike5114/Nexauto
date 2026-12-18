import type {AdvertisingBasis} from '../../domain/marketing';
export const consentKey = 'nexauto-marketing-consent-v1';

export function advertisingOptedOut() {
    return typeof navigator !== 'undefined' && (navigator.doNotTrack === '1' ||
        ('globalPrivacyControl' in navigator && navigator.globalPrivacyControl === true));
}

export function advertisingBasis(): AdvertisingBasis | null {
    try {
        if (advertisingOptedOut()) return null;
        const choice = localStorage.getItem(consentKey);
        if (choice === 'denied') return null;
        if (choice === 'granted') return 'explicit';
        return typeof document !== 'undefined' && document.cookie.split(';')
            .some(value => value.trim() === 'nexauto-ad-consent=default') ? 'nz_default' : null;
    } catch {
        return null;
    }
}

export function advertisingAllowed() { return advertisingBasis() !== null; }
