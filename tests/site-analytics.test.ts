import test from 'node:test';
import assert from 'node:assert/strict';
import {analyticsPath, channelFrom, safeCampaign, checkoutFailureCategory, type SiteAnalyticsRepository} from '@/src/domain/site-analytics';
import {makeSiteAnalytics} from '@/src/application/site-analytics';
import {analyticsVisit, makeSiteAnalyticsPost, stripeAnalyticsEvent} from '@/src/interface/site-analytics';

const visitId = '11111111-1111-4111-8111-111111111111';
const orderId = '22222222-2222-4222-8222-222222222222';
const browserEvent = {
  id: crypto.randomUUID(), visitId, pageId: crypto.randomUUID(),
  name: 'page_view', path: '/wipers/WPFP1824', channel: 'facebook', device: 'mobile', campaign: 'bf2026_earlybird',
};

test('analytics only allows public paths and approved attribution values', () => {
  assert.equal(analyticsPath('/checkout'), '/checkout');
  assert.equal(analyticsPath('/faq'), '/faq');
  assert.equal(analyticsPath('/checkout/cancel'), '/checkout/cancel');
  assert.equal(analyticsPath('/blog/wiper-guides'), '/blog/wiper-guides');
  assert.equal(analyticsPath('/products/abc123'), '/products');
  assert.equal(analyticsPath('/products'), '/products');
  for (const path of ['/account', '/admin', '/checkout/success', '/checkout?email=person@example.com']) {
    assert.equal(analyticsPath(path), null);
  }
  assert.equal(channelFrom('fb',''), 'facebook');
  assert.equal(channelFrom(null,'l.instagram.com'), 'instagram');
  assert.equal(channelFrom(null,'www.google.co.nz'), 'google');
  assert.equal(channelFrom('newsletter',''), 'email');
  assert.equal(channelFrom(null,''), 'direct');
  assert.equal(channelFrom(null,'www.nexautoparts.co.nz'), 'direct');
  assert.equal(channelFrom(null,'facebook.com.example.org'), 'other');
  assert.equal(safeCampaign('bf2026_earlybird'), 'bf2026_earlybird');
  assert.equal(safeCampaign(null), null);
  assert.equal(safeCampaign('other@example.com'), null);
  for (const category of ['CHECKOUT_CONFLICT','CHECKOUT_RECOVERY_REQUIRED','CHECKOUT_SESSION_REQUIRED',
    'INVENTORY_UNAVAILABLE','INVENTORY_NOT_CONFIGURED','WELCOME_COUPON_UNAVAILABLE','COUPON_INVALID',
    'PRODUCT_UNAVAILABLE','PAYMENT_SESSION_CREATION_FAILED']) assert.equal(checkoutFailureCategory(category), category);
  assert.equal(checkoutFailureCategory('raw error with customer details'), 'CHECKOUT_UNAVAILABLE');
});

function request(body: unknown, extra: Record<string, string> = {}, origin = 'https://example.test') {
  return new Request('https://example.test/api/site-analytics', {
    method: 'POST', headers: {origin, 'x-nexauto-analytics-visit': visitId, ...extra}, body: JSON.stringify(body),
  });
}

test('automatic first-party analytics respects browser privacy signals and rejects invalid events', async () => {
  let writes = 0;
  const endpoint = makeSiteAnalyticsPost({browser: async () => {
    writes++;
    return {ok: true, value: undefined};
  }}, async () => true);
  assert.equal(analyticsVisit(request(browserEvent)), visitId);
  for (const headers of [{dnt:'1'}, {'sec-gpc':'1'}, {cookie:'nexauto-site-analytics=denied'}]) {
    assert.equal(analyticsVisit(request(browserEvent,headers)), null);
    assert.equal((await endpoint(request(browserEvent,headers))).status, 403);
  }
  assert.equal((await endpoint(request(browserEvent,{},'https://elsewhere.test'))).status, 403);
  for (const invalid of [
    {email:'person@example.invalid'}, {name:'payment_succeeded'}, {path:'/account'},
    {name:'page_active', seconds:31}, {name:'exit_feedback', path:'/checkout/cancel'},
    {name:'exit_feedback', reason:'price', path:'/checkout/cancel'},
    {path:'/checkout?session_id=cs_test_token'}, {path:'/products/rawid'}, {campaign:'email@example.invalid'},
  ]) assert.equal((await endpoint(request({...browserEvent,...invalid}))).status, 400);
  assert.equal(writes, 0);
  assert.equal((await endpoint(request(browserEvent))).status, 202);
  assert.equal((await endpoint(request({...browserEvent,name:'page_active', seconds: 15}))).status, 202);
  assert.equal((await endpoint(request({...browserEvent,name:'checkout_returned',path:'/checkout/cancel'}))).status, 202);
  assert.equal(writes, 3);
});

test('analytics repository is unreachable through unauthorized admin reads', async () => {
  const unavailable = async () => {throw new Error('Storage offline');};
  const repository: SiteAnalyticsRepository = {
    recordBrowser: unavailable, recordCheckout: unavailable, overview: unavailable, visit: async () => null,
  };
  assert.deepEqual(await makeSiteAnalytics(repository,async () => ({ok:false})).overview(7),{ok:false,error:'forbidden'});
  assert.deepEqual(await makeSiteAnalytics(repository,unavailable).visit(visitId),{ok:false,error:'unavailable'});
  const admin = makeSiteAnalytics(repository,async () => ({ok:true}));
  assert.deepEqual(await admin.visit(visitId),{ok:true,value:null});
  assert.deepEqual(await admin.overview(30),{ok:false,error:'unavailable'});
  assert.deepEqual(await admin.checkout({id:'test-event', name:'checkout_error', visitId:null,orderId:null,reason:null}),
    {ok:false,error:'unavailable'});
});

test('Stripe analytics records safe payment facts, keeping unpaid and test sessions separate', () => {
  const object = {livemode:true,metadata:{order_id:orderId},payment_status:'unpaid'};
  const event = {id:'evt_check',type:'checkout.session.completed',created:1794598370,data:{object}};
  assert.equal(stripeAnalyticsEvent(event)?.name,'payment_processing');
  assert.equal(stripeAnalyticsEvent({...event,data:{object:{...object,payment_status:'paid'}}})?.name,'payment_succeeded');
  assert.equal(stripeAnalyticsEvent({...event,type:'checkout.session.expired'})?.name,'payment_expired');
  assert.equal(stripeAnalyticsEvent({...event,type:'checkout.session.async_payment_succeeded'}),null);
  assert.equal(stripeAnalyticsEvent({...event,type:'customer.created'}),null);
  assert.equal(stripeAnalyticsEvent({...event,data:{object:{...object,livemode:false}}}),null);
  const failure = stripeAnalyticsEvent({...event,type:'payment_intent.payment_failed',data:{object:{
    ...object,last_payment_error:{code:'card_declined',decline_code:'insufficient_funds',message:'private provider details'},
  }}});
  assert.deepEqual(failure,{id:'stripe:evt_check',orderId,visitId:null,name:'payment_failed',
    reason:'insufficient_funds',occurredAt:'2026-11-13T19:32:50.000Z'});
});
