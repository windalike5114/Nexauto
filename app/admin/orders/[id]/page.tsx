import {orderListReturnHref, type AdminOrderDetail} from '@/src/interface/admin';
import {appRoute} from '@/src/interface/navigation';
import {LinkFeedback} from '@/components/admin/interaction';
import Link from "next/link";
import { AdminOrderAttentionCard } from "@/components/admin/order-detail/admin-order-attention-card";
import { AdminOrderCustomerCard } from "@/components/admin/order-detail/admin-order-customer-card";
import { AdminOrderEmailCard } from "@/components/admin/order-detail/admin-order-email-card";
import { AdminOrderError } from "@/components/admin/order-detail/admin-order-error";
import { AdminOrderFulfilmentCard } from "@/components/admin/order-detail/admin-order-fulfilment-card";
import { AdminOrderHeader } from "@/components/admin/order-detail/admin-order-header";
import { AdminOrderItemsCard } from "@/components/admin/order-detail/admin-order-items-card";
import { AdminOrderPaymentCard } from "@/components/admin/order-detail/admin-order-payment-card";
import { AdminOrderPricingCard } from "@/components/admin/order-detail/admin-order-pricing-card";
import { AdminOrderTimeline } from "@/components/admin/order-detail/admin-order-timeline";
import { AdminOrderVehiclesCard } from "@/components/admin/order-detail/admin-order-vehicles-card";
import { AdminOrderWebhookCard } from "@/components/admin/order-detail/admin-order-webhook-card";
import {AdminOrderDetailInvalidIdError, AdminOrderDetailNotFoundError} from '@/lib/domain/admin';
import { AdminConfigurationError, AdminForbiddenError, AdminInfrastructureError, AdminUnauthenticatedError } from "@/lib/domain/admin";
import { loadAdminOrderDetailData } from "@/src/infrastructure/di/admin-dashboard";
import { retryOrderEmailAction, retryStripeWebhookAction, updateFulfillmentAction } from "../../actions";
import {AdminWorkspace} from '@/components/admin/workspace';

export const dynamic = "force-dynamic";

export default async function AdminOrderDetailPage({params, searchParams}: {
  params: Promise<{id: string}>; searchParams: Promise<{list?: string | string[]}>;
}) {
  const { id } = await params;
  const result = await loadOrder(id);
  if (!result.ok) return <AdminOrderError title={result.title} message={result.message} />;

  const order = result.order;
  const backHref = appRoute(`${orderListReturnHref((await searchParams).list)}#order-results`);
  return <OrderWorkspace order={order} backHref={backHref}/>;
}

function OrderWorkspace({order, backHref}: {order: AdminOrderDetail; backHref: ReturnType<typeof appRoute>}) {
  const emailErrors = order.sectionErrors.filter((error) => error.section === "email");
  const webhookErrors = order.sectionErrors.filter((error) => error.section === "webhook");
  const timelineErrors = order.sectionErrors.filter((error) => error.section === "audit");

  return (
    <AdminWorkspace active="orders" title={`Order ${order.identity.orderNumber}`} actions={<Link href={backHref} className="inline-flex min-h-11 items-center gap-2 rounded border border-black/15 px-3 text-sm font-semibold hover:border-ink">Back to orders<LinkFeedback/></Link>}>
        <div className="grid min-w-0 grid-cols-1 gap-5 [overflow-wrap:anywhere]">
          <AdminOrderHeader order={order} />
          <AdminOrderAttentionCard warnings={order.warnings} />

          <div className="grid min-w-0 grid-cols-1 gap-5 lg:grid-cols-[1.2fr_0.8fr]">
            <div className="grid min-w-0 grid-cols-1 gap-5">
              <AdminOrderItemsCard items={order.items} />
              <AdminOrderFulfilmentCard fulfilments={order.fulfilments} items={order.items} vehicles={order.vehicleSnapshots} action={updateFulfillmentAction} />
              <AdminOrderVehiclesCard vehicles={order.vehicleSelections} />
            </div>
            <div className="grid min-w-0 grid-cols-1 content-start gap-5">
              <AdminOrderCustomerCard customer={order.customer} />
              <AdminOrderPaymentCard payment={order.payment} />
              <AdminOrderPricingCard pricing={order.pricing} />
            </div>
          </div>

          <div className="grid min-w-0 grid-cols-1 gap-5 lg:grid-cols-2">
            <AdminOrderEmailCard orderId={order.identity.id} events={order.emailEvents} errors={emailErrors} retryAction={retryOrderEmailAction} />
            <AdminOrderWebhookCard orderId={order.identity.id} events={order.webhookEvents} errors={webhookErrors} retryAction={retryStripeWebhookAction} />
          </div>
          <AdminOrderTimeline events={order.auditTimeline} errors={timelineErrors} />
        </div>
    </AdminWorkspace>
  );
}

async function loadOrder(id:string):Promise<{ok:true;order:AdminOrderDetail}|{ok:false;title:string;message:string}>{
  try {
    return { ok: true, order: await loadAdminOrderDetailData(id) };
  } catch (error) {
    if (error instanceof AdminUnauthenticatedError) {
      return { ok: false, title: "Admin sign-in required", message: "Please sign in with an admin account before opening order details." };
    }
    if (error instanceof AdminForbiddenError) {
      return { ok: false, title: "Admin access required", message: "This account is not allowed to view admin order details." };
    }
    if (error instanceof AdminConfigurationError) {
      return { ok: false, title: "Admin configuration missing", message: "Admin access is not configured for this environment." };
    }
    if (error instanceof AdminOrderDetailInvalidIdError) {
      return { ok: false, title: "Invalid order", message: "This order link does not contain a valid order ID." };
    }
    if (error instanceof AdminOrderDetailNotFoundError) {
      return { ok: false, title: "Order not found", message: "No order exists for this ID." };
    }
    if (error instanceof AdminInfrastructureError) {
      return { ok: false, title: "Admin service unavailable", message: "Admin access could not be verified. Please try again shortly." };
    }
    console.error("admin.order_detail_failed", { error: getErrorLogDetails(error) });
    return { ok: false, title: "Order detail unavailable", message: "The critical order detail data could not be loaded safely." };
  }
}

function getErrorLogDetails(error: unknown) {
  if (error instanceof Error) return { name: error.name, message: error.message };
  if (error && typeof error === "object") {
    return { code: 'code' in error?error.code:undefined, message: 'message' in error?error.message:undefined };
  }
  return { message: "Unknown order detail error" };
}
