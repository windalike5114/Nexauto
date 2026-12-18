import type {AdminOrderDetailRepositoryResult,AdminOrderDetailOrderRow} from './admin-order-detail-types';
import type {AdminCustomerDetailRepositoryResult,AdminCustomerDetailProfileRow} from './admin-customer-detail-types';
import type {AdminOrderListQuery,AdminOrderPageRows,AdminOrderListSummaries} from './admin-order-list-types';
export type LoadedAdminOrderDetail=Omit<AdminOrderDetailRepositoryResult,'order'>&{order:AdminOrderDetailOrderRow};
export type LoadedAdminCustomerDetail=Omit<AdminCustomerDetailRepositoryResult,'profile'>&{profile:AdminCustomerDetailProfileRow};
export type LoadedAdminOrderList={query:AdminOrderListQuery;page:AdminOrderPageRows;summaries:AdminOrderListSummaries;stalePendingBefore:string};
