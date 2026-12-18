import {recoveryHandlers} from '@/src/infrastructure/di/recovery';
export const dynamic='force-dynamic';
export const GET=recoveryHandlers.webhooksGET;
export const POST=recoveryHandlers.webhooksPOST;
