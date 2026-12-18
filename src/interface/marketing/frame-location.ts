export function replaceMarketingFrameUrl(url: string | URL) {
    // Update the Pixel's public URL without navigating the iframe's Next router.
    History.prototype.replaceState.call(history, history.state, '', url);
}
