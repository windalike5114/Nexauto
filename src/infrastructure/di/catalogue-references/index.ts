import 'server-only';
import { makeCatalogueReferenceReader } from '../../catalogue';
import { createSupabaseAdminClient } from '@/src/infrastructure/di/database';
export const readCatalogueReferences=makeCatalogueReferenceReader(()=>{const client=createSupabaseAdminClient();if(!client)throw new Error('Catalogue references unavailable');return client;});
