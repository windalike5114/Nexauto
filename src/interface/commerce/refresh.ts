import type { makeCommercialAccess } from '../../application/commerce';
import { refreshRequest } from './refresh-schema';

async function boundedBody(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return { ok:false, status:400 };
  let size = 0, text = '';
  const decoder = new TextDecoder();
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > 16384) { await reader.cancel(); return { ok:false, status:413 }; }
      text += decoder.decode(part.value, {stream:true});
    }
    return { ok:true, value:JSON.parse(text + decoder.decode()) };
  } catch { return { ok:false, status:400 }; }
  finally { reader.releaseLock(); }
}
const json = (body: unknown, status = 200) => Response.json(body, {status, headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});

export function createCartRefreshHandler(access: ReturnType<typeof makeCommercialAccess>) {
  return async (request: Request) => {
    if (request.headers.get('sec-fetch-site') === 'cross-site') return json({error:'Cross-site cart requests are not allowed.'},403);
    if (request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json') return json({error:'JSON is required.'},415);
    const body = await boundedBody(request);
    if (!body.ok) return json({error:'Invalid cart request.'},body.status);
    const parsed = refreshRequest.safeParse(body.value);
    if (!parsed.success) return json({error:'Invalid cart request.'},400);
    const result = await access.refresh(parsed.data.lines);
    if (!result.ok) return json({error:'Product availability could not be refreshed. Please try again.'},503);
    return json({ lines:result.value.map(state => ({
      index:state.index, managed:state.managed, available:state.available,
      ...(state.offer && state.offer.price>0 ? { item:{productId:state.offer.productId,variantId:state.offer.variantId,sku:state.offer.sku,name:state.offer.name,category:state.offer.category,price:state.offer.price,compareAtPrice:state.offer.compareAtPrice??null,regularPrice:state.offer.regularPrice??state.offer.price} } : {}),
    })) });
  };
}
