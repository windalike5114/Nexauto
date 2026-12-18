import 'server-only';
import {makeAdminDashboardRepository} from '../../admin-dashboard';
import {makeReadAdminDashboard} from '../../../application/admin-dashboard';
import {makeAdminDashboardController} from '../../../interface/admin-dashboard';
import {checkAdminAccess as checkCentralAdminAccess,requireAdminAccess as requireCentralAdminAccess} from '../admin-access';
import {adminOrderRepository,adminOrderDetailRepository,adminCustomerDetailRepository} from '../admin-read';
import {commercialAccess} from '../commerce';
import {serviceDatabase} from '../database';
const repository=makeAdminDashboardRepository({database:serviceDatabase,offers:async skus=>{
  const result=await commercialAccess.offers(skus);if(!result.ok)throw new Error('Commercial catalogue unavailable');return result.value;
}});
export const {checkAdminAccess,loadAdminOverviewData,loadAdminOrdersData,loadAdminOrderListData,loadAdminOrderDetailData,
  loadAdminCustomerDetailData,loadAdminProductsData,loadAdminContentData,loadAdminEmailEventsData,loadAdminCustomersData,loadAdminEnquiriesData}=
  makeAdminDashboardController({reads:makeReadAdminDashboard(repository,checkCentralAdminAccess),
    check:checkCentralAdminAccess,require:requireCentralAdminAccess,orders:adminOrderRepository,
    orderDetail:adminOrderDetailRepository,customerDetail:adminCustomerDetailRepository});
export type * from '../../../domain/admin-dashboard';
