import test from 'node:test';
import assert from 'node:assert/strict';
import {christmasPageMetadata} from '@/src/interface/seo';

test('Christmas offer shares disclose the bulb bundle condition with matching social previews',()=>{
  for(const path of ['/specials']) {
    const metadata=christmasPageMetadata(path);
    assert.equal(metadata.alternates?.canonical,`https://nexautoparts.co.nz${path}`);
    assert.deepEqual(metadata.title,{absolute:'Christmas Deals – Selected Bulbs Up to 40% Off | NexAutoParts'});
    assert.match(String(metadata.description), /with an eligible front wiper pair/);
    assert.equal(metadata.openGraph?.title,metadata.twitter?.title);
    assert.equal(metadata.openGraph?.description,metadata.twitter?.description);
    assert.deepEqual(metadata.openGraph?.images,metadata.twitter?.images);
    assert.deepEqual(metadata.openGraph?.images,[{
      url:'https://nexautoparts.co.nz/campaigns/christmas-2026/christmas-share-v1.jpg',
      width:1200,height:630,
      alt:'NexAutoParts Christmas deals: selected bulbs up to 40% off with an eligible front wiper pair, 1–24 December.',
    }]);
  }
});
