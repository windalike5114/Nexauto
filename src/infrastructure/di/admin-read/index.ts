import {serviceDatabase} from '../database';
import {createAdminOrderRepository,createAdminOrderDetailRepository,createAdminCustomerDetailRepository} from '@/lib/infrastructure/supabase';
export const adminOrderRepository=createAdminOrderRepository({database:serviceDatabase});
export const adminOrderDetailRepository=createAdminOrderDetailRepository({database:serviceDatabase});
export const adminCustomerDetailRepository=createAdminCustomerDetailRepository({database:serviceDatabase});
