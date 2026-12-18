import test from 'node:test';
import assert from 'node:assert/strict';
import {orderConfirmationMessage,newOrderAlertMessage,type EmailPresentation} from '../src/interface/email';

const config:EmailPresentation={siteUrl:'https://shop.example.invalid',logo:'https://shop.example.invalid/logo.png',
  support:'support@example.invalid',orders:'orders@example.invalid',orderSender:'Orders <orders@example.invalid>',
  websiteSender:'Website <website@example.invalid>',noReplySender:'noreply@example.invalid'};

function messages(createdAt:string){
  const input={orderId:'synthetic-order',orderNumber:'NEX12345',email:'buyer@example.invalid',customerEmail:'buyer@example.invalid',
    customerName:null,createdAt,currency:'nzd',subtotal:53.4,total:53.4,status:'paid',shippingAddress:{},billingAddress:{},items:[]};
  return [orderConfirmationMessage(input,config),newOrderAlertMessage(input,config)];
}

test('order emails display the Auckland calendar date with an explicit timezone in both HTML and text',()=>{
  for(const message of messages('2026-11-06T20:47:09Z')){
    for(const body of [message.html,message.text]){
      assert.match(body,/7 Nov 2026, 9:47:09 am (?:NZDT|GMT\+13)/);
      assert.doesNotMatch(body,/6 Nov 2026|8:47:09 pm/);
    }
  }
});

test('order email times follow New Zealand standard time and the daylight saving transition',()=>{
  const cases=[
    ['2026-06-06T20:47:09Z',/7 Jun 2026, 8:47:09 am (?:NZST|GMT\+12)/],
    ['2026-09-26T13:59:59Z',/27 Sept 2026, 1:59:59 am (?:NZST|GMT\+12)/],
    ['2026-09-26T14:00:00Z',/27 Sept 2026, 3:00:00 am (?:NZDT|GMT\+13)/]
  ];
  for(const entry of cases){
    const [timestamp,expected]=entry;
    if(typeof timestamp!=='string'||!(expected instanceof RegExp))throw Error('Invalid timezone fixture');
    for(const message of messages(timestamp)){
      assert.match(message.html,expected);
      assert.match(message.text,expected);
    }
  }
});

