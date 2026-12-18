import {validateCatalogueSelections} from './catalogue-selection';
import {calculateOrderPricing} from '@/lib/application/pricing';
import {compareLegacyCartPricing,type CouponBenefit,type PricingInputItem} from '@/lib/domain/pricing';
import {fromMinorUnits,toMinorUnits} from '@/lib/domain/shared';
import {buildPreparedCheckout,CheckoutApplicationError,ProductUnavailableError,CouponInvalidError,PricingFailedError,OrderCreationError,
  PaymentSessionCreationError,CheckoutPersistenceError,type CreateCheckoutCommand,type CreateCheckoutResult,type CheckoutServiceDependencies,
  type PreparedCheckout,type TrustedCartItem} from '@/lib/domain/checkout';
import type {VerifiedCheckoutSelection} from '@/lib/domain/checkout';
import type {Result} from '@/src/domain/result';
import {campaignState,campaignPercent,welcomeRegistrationAllowed,welcomeCouponEnabled,christmas,blackFriday} from '@/src/domain/campaign';

type CheckoutResult<T>=Result<T,CheckoutApplicationError>;
export async function prepareCheckout(command:CreateCheckoutCommand,deps:CheckoutServiceDependencies):Promise<CheckoutResult<PreparedCheckout>>{
  const logger=deps.logger??console,context={checkoutRequestId:command.checkoutRequestId};
  if(!command.items.length)return {ok:false,error:new ProductUnavailableError('Cart is empty.',context)};
  logger.info('checkout.started',context);
  let items:TrustedCartItem[];
  try{items=await deps.products.loadTrustedCartItems(command.items);}
  catch(error){return {ok:false,error:error instanceof ProductUnavailableError?error:new ProductUnavailableError(undefined,context)};}
  const selected=await validateCatalogueSelections(items.map((item,index)=>({...item,attributes:{...item.attributes,...(command.items[index]?.attributes.vehicle_selection!==undefined?{vehicle_selection:command.items[index]?.attributes.vehicle_selection}:{})}})),deps.selections??{decode:()=>null,resolve:async()=>null});
  if(!selected.ok)return selected;
  items=items.map((item,index)=>({...item,attributes:{...item.attributes,...selected.value.get(index)?.attributes}}));
  try{
    const hasCampaign=campaignState().active&&items.some(item=>campaignPercent(item)>0);
    const coupon=command.couponCode?await deps.coupons.resolveCoupon(command.couponCode):undefined;
    if(command.couponCode&&!coupon)return {ok:false,error:new CouponInvalidError(undefined,context)};
    const eligible=Boolean(welcomeCouponEnabled()&&!hasCampaign&&command.welcomeRewardApplied&&command.customer.userId&&command.customer.email&&welcomeRegistrationAllowed(command.customer.registeredAt)&&!(await deps.customers.hasExistingOrders(command.customer.email)));
    return priceCheckout(command,items,coupon??undefined,eligible,deps,selected.value);
  }catch(error){return {ok:false,error:error instanceof CheckoutApplicationError?error:new PricingFailedError(undefined,context)};}
}
function pricingItems(items:TrustedCartItem[]):PricingInputItem[]{
  return items.map(item=>({lineId:item.lineId,productId:item.productId,variantId:item.variantId,sku:item.sku,name:item.name,category:item.category,
    quantity:item.qty,unitAmountMinor:toMinorUnits(item.price),regularUnitAmountMinor:toMinorUnits(item.regularPrice??item.price),...(campaignState().active&&campaignPercent(item)>0&&item.compareAtPrice?{referenceUnitAmountMinor:toMinorUnits(item.compareAtPrice)}:{}),bundleEligible:item.bundleEligible??false,bundleCategory:item.bundleCategory,attributes:item.attributes}));
}
function priceCheckout(command:CreateCheckoutCommand,items:TrustedCartItem[],coupon:CouponBenefit|undefined,eligible:boolean,deps:CheckoutServiceDependencies,selections:ReadonlyMap<number,VerifiedCheckoutSelection>):CheckoutResult<PreparedCheckout>{
  const calculated=calculateOrderPricing({currency:'nzd',items:pricingItems(items),customer:{welcomeRewardEligible:eligible},coupon,
    shipping:{country:'NZ',promotionalFreeShipping:campaignState().id===blackFriday.id,standardShippingMinor:900,address:campaignState().id===blackFriday.id?undefined:command.shippingAddress}});
  if(!calculated.ok)return {ok:false,error:new PricingFailedError()};
  if(campaignState().id!==christmas.id){
    const comparison=compareLegacyCartPricing(items,calculated.value,fromMinorUnits(calculated.value.result.welcomeRewardMinor));
    if(!comparison.productsSubtotalMatches||!comparison.bundleDiscountMatches)(deps.logger??console).error('checkout.pricing_comparison_mismatch',{checkoutRequestId:command.checkoutRequestId,comparison});
  }
  return {ok:true,value:buildPreparedCheckout(command,items,calculated.value,coupon,eligible,selections)};
}
export async function createCheckoutSession(command:CreateCheckoutCommand,deps:CheckoutServiceDependencies):Promise<CheckoutResult<CreateCheckoutResult>>{
  const prepared=await prepareCheckout(command,deps);
  if(!prepared.ok)return prepared;
  const pending=await persistPending(prepared.value,deps);
  if(!pending.ok)return pending;
  return startPayment(command,prepared.value,pending.value,deps);
}
async function persistPending(prepared:PreparedCheckout,deps:CheckoutServiceDependencies):Promise<CheckoutResult<{id:string;orderNumber:string|null}>>{
  try{return {ok:true,value:await deps.orders.createPendingOrder(prepared.pendingOrderInput)};}
  catch{return {ok:false,error:new OrderCreationError()};}
}
async function startPayment(command:CreateCheckoutCommand,prepared:PreparedCheckout,order:{id:string;orderNumber:string|null},deps:CheckoutServiceDependencies):Promise<CheckoutResult<CreateCheckoutResult>>{
  const logger=deps.logger??console,context={checkoutRequestId:command.checkoutRequestId,orderId:order.id};
  let session:{sessionId:string;checkoutUrl:string};
  try{session=await deps.payments.createCheckoutSession({...prepared.paymentInput,orderId:order.id,orderNumber:order.orderNumber});}
  catch{
    try{await deps.orders.markCheckoutSessionFailed(order.id,'stripe_session_creation_failed');}catch{logger.error('checkout.failure_record_failed',context);}
    logger.error('checkout.stripe_session_failed',context);
    return {ok:false,error:new PaymentSessionCreationError(undefined,context)};
  }
  try{await deps.orders.attachStripeSession(order.id,session.sessionId);}
  catch{
    const failed={...context,stripeSessionId:session.sessionId};logger.error('checkout.attach_session_failed',failed);
    return {ok:false,error:new CheckoutPersistenceError('Could not attach Stripe session to pending order.',failed)};
  }
  logger.info('checkout.completed',{...context,stripeSessionId:session.sessionId});
  return {ok:true,value:{checkoutRequestId:command.checkoutRequestId,orderId:order.id,orderNumber:order.orderNumber,stripeSessionId:session.sessionId,checkoutUrl:session.checkoutUrl}};
}
