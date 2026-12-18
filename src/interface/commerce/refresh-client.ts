import {withRequestDeadline} from '../http';
import {refreshResponse} from './refresh-schema';

export function requestCartRefresh(lines: unknown, parent: AbortSignal, transport: typeof fetch = fetch) {
  return withRequestDeadline(async signal => {
    const response = await transport('/api/cart/refresh',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({lines}),signal});
    if (!response.ok) throw new Error('Product availability could not be refreshed.');
    return refreshResponse.parse(await response.json());
  },10000,parent);
}
