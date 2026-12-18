import {mockRegularTradingDate} from './helpers/regular-trading-date';
import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateCartPricing,calculateOrderTotals} from '../lib/domain/pricing';
import {cartDrawerAmounts} from '../src/interface/cart';
import type {CartItem} from '../src/domain/storefront';

mockRegularTradingDate();

const item:CartItem={productId:'bulb',variantId:'bulb-1',sku:'NBL5001',name:'Bulb',category:'bulb',qty:1,price:20,attributes:{}};
test('drawer displays the existing payable total without GST with optional effective discount in one currency',()=>{
  const pricing=calculateCartPricing([item]);
  const noDiscount=Object.freeze(calculateOrderTotals(pricing));
  assert.deepEqual(cartDrawerAmounts(noDiscount),{subtotal:'$20.00',discount:null,shipping:'Calculated at checkout',total:'$20.00',gst:'$0.00'});
  const discounted=Object.freeze(calculateOrderTotals(pricing,5));
  assert.deepEqual(cartDrawerAmounts(discounted),{subtotal:'$20.00',discount:'$5.00',shipping:'Calculated at checkout',total:'$15.00',gst:'$0.00'});
  assert.equal(discounted.grandTotal,15);assert.equal(discounted.discount,5);
});
test('drawer discount display reconciles to the existing zero floor without changing stored reward or coupon values',()=>{
  const totals=Object.freeze(calculateOrderTotals(calculateCartPricing([{...item,price:5}]),10));
  assert.equal(totals.discount,10);assert.equal(totals.grandTotal,0);
  assert.deepEqual(cartDrawerAmounts(totals),{subtotal:'$5.00',discount:'$5.00',shipping:'Calculated at checkout',total:'$0.00',gst:'$0.00'});
  assert.equal(totals.discount,10);
  assert.deepEqual(cartDrawerAmounts({...totals,subtotal:0,discount:0}),{subtotal:'$0.00',discount:null,shipping:'Calculated at checkout',total:'$0.00',gst:'$0.00'});
  assert.deepEqual(cartDrawerAmounts({...totals,subtotal:20,shipping:8,shippingPending:false,grandTotal:23,gstIncluded:3}),{subtotal:'$20.00',discount:'$5.00',shipping:'$8.00',total:'$23.00',gst:'$3.00'});
});
