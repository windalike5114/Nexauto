export type TurnstileOptions = {
  sitekey: string; action: string; cData: string; appearance: 'interaction-only'; size: 'flexible';
  'response-field': boolean; retry: 'never'; callback(token: string): void;
  'error-callback'(): void; 'expired-callback'(): void; 'timeout-callback'(): void;
};
export interface TurnstileApi {
  render(container: HTMLElement, options: TurnstileOptions): string | undefined;
  remove(widgetId: string): void;
}
declare global { interface Window { turnstile?: TurnstileApi } }
