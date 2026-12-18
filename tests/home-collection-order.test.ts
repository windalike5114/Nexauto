import test from 'node:test';
import assert from 'node:assert/strict';
import { orderHomeCollection } from '../src/interface/home-collections';
import type { CatalogueEntry } from '../src/domain/catalogue';

test('home collections share catalogue category, pack price, single blade and established demand ranking',()=>{
  const entry=(sku:string,category:CatalogueEntry['category'],price:number):CatalogueEntry=>({id:sku,sku,name:sku,category,price,
    image:'/image.png',href:'/shop',attributes:{},purchasable:true});
  const catalogue=[entry('lamp','bulbs',100),entry('filter','filters',10),entry('brake','brakes',20),entry('pair','wipers',50),
    {...entry('single','wipers',100),attributes:{front_blade_count:['1']}},entry('cheap','bulbs',1),
    {...entry('popular','bulbs',2),popularity:{sku:'popular',paidQuantity:3,visitors:0}}];
  const cards=[{sku:'lamp'},{sku:'cheap'},{sku:'single'},{sku:'popular'},{sku:'filter'},{sku:'brake'},{sku:'pair'},{sku:'retired'},{}];
  const before=structuredClone(cards);
  assert.deepEqual(orderHomeCollection(cards,catalogue).map(card=>card.sku),['pair','single','brake','filter','popular','lamp','cheap','retired',undefined]);
  assert.deepEqual(cards,before);
  assert.equal(orderHomeCollection(cards,catalogue)[0],cards[6]);
});
