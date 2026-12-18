export type InstallationVideoSource = { embedUrl: string; watchUrl: string };

export function installationVideoSource(value: string): InstallationVideoSource | null {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    const id = url.hostname === 'youtu.be'
      ? /^\/([\w-]{11})\/?$/.exec(url.pathname)?.[1]
      : ['www.youtube.com', 'youtube.com'].includes(url.hostname) && url.pathname === '/watch'
        ? url.searchParams.get('v') : null;
    if (!id || !/^[\w-]{11}$/.test(id)) return null;
    return {
      embedUrl: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0`,
      watchUrl: `https://www.youtube.com/watch?v=${id}`,
    };
  } catch { return null; }
}
