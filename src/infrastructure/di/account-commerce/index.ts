import {makeGuestAccountRepository,makeWelcomeCouponReader} from '../../account';
import {serviceDatabase} from '../database';
import {createWebhookCustomerEnrichmentService} from '@/lib/infrastructure/supabase';

const guests=makeGuestAccountRepository(serviceDatabase);
export const checkoutCustomers={hasExistingOrders:makeWelcomeCouponReader(serviceDatabase)};
export const webhookCustomers=createWebhookCustomerEnrichmentService(guests);
