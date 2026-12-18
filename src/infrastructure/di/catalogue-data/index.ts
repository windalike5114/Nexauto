import {cache} from 'react';
import {unstable_cache} from 'next/cache';
import {createSupabaseServerClient,serviceDatabase} from '../database';
import {wiperReader} from '../storefront-read';
import {commercialAccess} from '../commerce';
import {fitmentAccess} from '../fitment';
import {readCatalogueReferences} from '../catalogue-references';
import {makeCatalogueSnapshotRepository,makeCataloguePopularityReader} from '../../catalogue';
import {makeReadRankedCatalogue} from '../../../application/catalogue';
import {resultValue} from '../../../interface/result';
import {makeCatalogueMatcher} from '../../../interface/catalogue-match';
import {getWiperSetPreviewImage} from '@/lib/wiper-product-images';
const repository=makeCatalogueSnapshotRepository({database:()=>{
  const client=createSupabaseServerClient();if(!client)throw new Error('Catalogue unavailable');return client;
},sets:wiperReader.listWiperSets,references:readCatalogueReferences,image:getWiperSetPreviewImage,
offers:async skus=>{const result=await commercialAccess.offers(skus);if(!result.ok)throw new Error('Commercial catalogue unavailable');return result.value;}});
const popularity=unstable_cache(makeCataloguePopularityReader(serviceDatabase),['catalogue-popularity-30-days-v1'],{revalidate:300});
const readRankedCatalogue=makeReadRankedCatalogue({entries:repository.entries,popularity});
export const loadStorefrontCatalogue=cache(async()=>resultValue(await readRankedCatalogue()));
export const matchStorefrontCatalogue=makeCatalogueMatcher(fitmentAccess);
