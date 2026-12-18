import type {makeReadAdminDashboard} from '../../application/admin-dashboard';
import type {AdminAccessResult,AdminAccessContext,AdminOrderListRepository,AdminOrderDetailRepository,AdminCustomerDetailRepository} from '@/lib/domain/admin';
import {listAdminOrders,getAdminOrderDetail,getAdminCustomerDetail} from '@/lib/application/admin';
import {presentAdminOrderDetail,presentAdminCustomerDetail,presentAdminOrderList,parseAdminOrderListQuery} from '../admin';
import type {AdminOrderListResult,AdminOrderDetail,AdminCustomerDetail} from '../admin';
import {resultValue} from '../result';
export type AdminCheck =
  | { ok: true; email: string }
  | { ok: false; reason: "signed_out" | "forbidden" | "not_configured" | "infrastructure"; email?: string };
type Dependencies={reads:ReturnType<typeof makeReadAdminDashboard>;check:()=>Promise<AdminAccessResult>;require:()=>Promise<AdminAccessContext>;
orders:AdminOrderListRepository;orderDetail:AdminOrderDetailRepository;customerDetail:AdminCustomerDetailRepository};
export function makeAdminDashboardController(deps:Dependencies){
  return {
    async checkAdminAccess():Promise<AdminCheck>{const result=await deps.check();return result.ok?{ok:true,email:result.value.email}:{ok:false,reason:result.error.reason};},
    loadAdminOverviewData:async()=>resultValue(await deps.reads.overview()),loadAdminOrdersData:async()=>resultValue(await deps.reads.orders()),
    loadAdminProductsData:async()=>resultValue(await deps.reads.catalogue()),loadAdminContentData:async()=>resultValue(await deps.reads.content()),
    loadAdminEmailEventsData:async()=>resultValue(await deps.reads.emails()),loadAdminCustomersData:async()=>resultValue(await deps.reads.customers()),
    loadAdminEnquiriesData:async()=>resultValue(await deps.reads.enquiries()),
    loadAdminOrderListData:(params:Record<string,unknown>)=>loadAdminOrderListData(deps,params),
    loadAdminOrderDetailData:(id:string)=>loadAdminOrderDetailData(deps,id),loadAdminCustomerDetailData:(id:string)=>loadAdminCustomerDetailData(deps,id),
  };
}
async function loadAdminOrderListData(deps:Dependencies,searchParams: Record<string, unknown>): Promise<AdminOrderListResult> {
  const access = await deps.require();
  const query = parseAdminOrderListQuery(searchParams);

  try {
    const result=await listAdminOrders(query,access,deps.orders);
    if(!result.ok)throw result.error;
    return presentAdminOrderList(result.value);
  } catch (error) {
    console.error("admin.order_list_failed", {
      operation: "loadAdminOrderListData",
      adminAuthUserId: access.authUserId,
      filters: {
        search: query.search ? "[present]" : undefined,
        orderStatus: query.orderStatus,
        fulfilmentStatus: query.fulfilmentStatus,
        needsAttention: query.needsAttention,
        dateFrom: query.dateFrom,
        dateTo: query.dateTo,
        page: query.page,
        pageSize: query.pageSize,
        sort: query.sort
      },
      error: getAdminErrorLogDetails(error)
    });
    throw error;
  }
}

async function loadAdminOrderDetailData(deps:Dependencies,orderId: string): Promise<AdminOrderDetail> {
  const context=await deps.require();
  const result=await getAdminOrderDetail(orderId,context,deps.orderDetail);
  if(!result.ok)throw result.error;
  return presentAdminOrderDetail(result.value);
}

async function loadAdminCustomerDetailData(deps:Dependencies,customerProfileId: string): Promise<AdminCustomerDetail> {
  const context=await deps.require();
  const result=await getAdminCustomerDetail(customerProfileId,context,deps.customerDetail);
  if(!result.ok)throw result.error;
  return presentAdminCustomerDetail(result.value);
}
function getAdminErrorLogDetails(error:unknown){return error instanceof Error?{name:error.name,message:error.message}:{message:'Admin read failed'};}
export {summarizeRecentOrders} from './overview';
