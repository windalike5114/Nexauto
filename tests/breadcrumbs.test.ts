import test from 'node:test';
import assert from 'node:assert/strict';
import {buildBreadcrumbTrail,isAppRoute} from '../src/interface/navigation';

test('catalogue and product breadcrumbs reflect real hierarchy and keep the last item unlinked',()=>{
  assert.deepEqual(buildBreadcrumbTrail('/',null,false),[]);
  const parts=buildBreadcrumbTrail('/parts','filters',true);
  assert.deepEqual(parts.map(row=>row.label),['Home','Shop','Parts','Oil Filters']);
  assert.equal(parts.at(-1)?.href,undefined);assert.equal(parts[2]?.href,'/parts');
  const product=buildBreadcrumbTrail('/oil-filters/NOF1782',null,true);
  assert.deepEqual(product.map(row=>row.label),['Home','Shop','Parts','Oil Filters','NOF1782']);
  assert.equal(product[3]?.href,'/parts?category=filters');
  const anonymous=buildBreadcrumbTrail('/wipers/WPFP1826',null,false);
  assert.deepEqual(anonymous.map(row=>row.label),['Home','Shop','Wiper Blades','WPFP1826']);
  assert.equal(anonymous[2]?.href,'/shop?category=wipers');
  assert.deepEqual(buildBreadcrumbTrail('/parts','filters&redirect=evil',false).map(row=>row.label),['Home','Shop','Parts']);
});

test('secondary pages have useful trails and every ancestor stays inside known application routes',()=>{
  for(const path of ['/shop','/shop?unused','/cart','/checkout','/checkout/success','/checkout/cancel',
    '/account','/blog','/blog/example','/admin','/admin/inventory','/admin/orders/one','/admin/customers/one',
    '/contact','/products/one','/products/%invalid','/brake-pads/NBP1200','/bulbs/NBL5001']){
    const trail=buildBreadcrumbTrail(path,null,false);assert.equal(trail.at(-1)?.href,undefined);
    for(const item of trail)if(item.href)assert.equal(isAppRoute(item.href),true,item.href);
  }
  assert.equal(buildBreadcrumbTrail('/checkout/success',null,false).at(-1)?.label,'Payment status');
  assert.equal(buildBreadcrumbTrail('/checkout/cancel',null,false).at(-1)?.label,'Payment cancelled');
  assert.equal(buildBreadcrumbTrail('/checkout/draft-resume',null,false).at(-1)?.label,'Saved checkout');
  assert.equal(buildBreadcrumbTrail('/checkout/draft-return',null,false).at(-1)?.label,'Saved checkout');
  assert.equal(buildBreadcrumbTrail('/checkout/saved',null,false).at(-1)?.label,'Saved checkout');
});
