import { isIP } from 'node:net';
import { quotaHash, quotaNetwork, verifyProxyOrigin } from '../quota';

export async function vehicleNetworkIdentity(request: Request, configuration: {
  signingSecret: string; originSecret?: string; production: boolean;
}) {
  if (!configuration.production) {
    const ip = '127.0.0.1';
    return { ip, networkKey: await quotaHash(configuration.signingSecret, 'vehicle-api-ip', ip) };
  }
  const cloudflareIp = request.headers.get('cf-connecting-ip')?.trim();
  const authenticatedProxy = await verifyProxyOrigin(request, configuration.originSecret, true);
  const ip = authenticatedProxy === 'allow' && cloudflareIp && isIP(cloudflareIp)
    ? cloudflareIp : quotaNetwork(request, true);
  if (!isIP(ip)) throw new Error('Vehicle network identity unavailable');
  return { ip, networkKey: await quotaHash(configuration.signingSecret, 'vehicle-api-ip', ip.toLowerCase()) };
}
