import {makeReadCheckoutCompletion} from '../lib/application/checkout';
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {verifyCheckoutPayment} from "../lib/application/checkout/verify-checkout-payment";

const id = "cs_test_verifiedPayment123";
const paid = { id, status: "complete", payment_status: "paid" };

test("missing, repeated and malformed session parameters cannot confirm or contact Stripe", async () => {
  for (const value of [undefined, null, "", "anything", [id, id], "cs_test_<script>", "cs_test_" + "a".repeat(241)]) {
    let calls = 0;
    assert.deepEqual(await verifyCheckoutPayment(value, async () => { calls++; return paid; }), {ok:true,value:null});
    assert.equal(calls, 0);
  }
});

test("only completed and paid provider sessions confirm payment", async () => {
  for (const status of ["open", "expired", "complete", null]) {
    for (const payment_status of ["unpaid", "no_payment_required", "paid"]) {
      const session = { id, status, payment_status };
      const result = await verifyCheckoutPayment(id, async requested => {
        assert.equal(requested, id);
        return session;
      });
      assert.deepEqual(result, {ok:true,value:status === "complete" && payment_status === "paid" ? session : null});
    }
  }
});

test("provider outage or unknown session falls back to pending", async () => {
  assert.deepEqual(await verifyCheckoutPayment(id, async () => { throw new Error("Stripe unavailable"); }), {ok:false,error:{code:"PAYMENT_VERIFICATION_UNAVAILABLE"}});
});

test("a different returned session cannot confirm the requested payment", async () => {
  assert.deepEqual(await verifyCheckoutPayment(id, async () => ({ ...paid, id: "cs_test_other" })), {ok:true,value:null});
});

test("live and test sessions use the same payment verification", async () => {
  const live = { ...paid, id: "cs_live_verifiedPayment123" };
  assert.deepEqual(await verifyCheckoutPayment(live.id, async () => live), {ok:true,value:live});
  assert.deepEqual(await verifyCheckoutPayment(id, async () => paid), {ok:true,value:paid});
});

test("completion page uses injected receipt data and disables shared caching",()=>{
  const page=readFileSync('app/checkout/success/page.tsx','utf8');
  assert.match(page,/readCheckoutCompletion/);assert.match(page,/export const dynamic = "force-dynamic"/);
  assert.match(page,/<CheckoutReceipt state=\{state\}/);
});

test("client refuses to clear the cart or show success without server confirmation", () => {
  const client = readFileSync("components/checkout/completion.tsx", "utf8");
  assert.match(client, /complete.current\?\.\(paymentConfirmed\)/);
  assert.match(client, /if \(!paymentConfirmed\) return null/);
});

test('completion reads order details only after fresh confirmed payment and handles deferred data',async()=>{
 let reads=0;
 const session={...paid,customerEmail:'buyer@example.invalid',customerName:'Buyer',invoiceUrl:''};
 const read=makeReadCheckoutCompletion({payment:async()=>session,order:async()=>{reads++;throw Error('not written yet');},signedIn:async()=>false});
 assert.deepEqual(await read(id),{ok:true,value:{paymentConfirmed:true,session,order:null,signedIn:false}});assert.equal(reads,1);
 for(const input of [undefined,'forged']){const result=await read(input);assert.equal(result.ok&&result.value.paymentConfirmed,false);}
 assert.equal(reads,1);
 const pending=makeReadCheckoutCompletion({payment:async()=>({...session,payment_status:'unpaid'}),order:async()=>{reads++;return null;},signedIn:async()=>{throw Error('outage');}});
 const result=await pending(id);assert.equal(result.ok&&result.value.paymentConfirmed,false);assert.equal(reads,1);
});
