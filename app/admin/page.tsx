import Link from "next/link";
import {FulfilmentEdit} from "@/components/admin/fulfilment-edit";
import {
  FileText,
  ShieldAlert,
  ShoppingCart,
  Wallet
} from "lucide-react";
import {formatMoney} from '@/src/interface/format';
import { AdminOrderList } from "@/components/admin/order-list/admin-order-list";
import {checkAdminAccess, loadAdminContentData, loadAdminCustomersData, loadAdminEmailEventsData, loadAdminEnquiriesData, loadAdminOrderListData, loadAdminOrdersData, loadAdminOverviewData, loadAdminProductsData, type AdminCustomer, type AdminEmailEvent, type AdminEnquiry, type AdminOrder, type AdminProduct, type AdminRearAddon, type AdminVariant, type AdminWiperSet} from '@/src/infrastructure/di/admin-dashboard';
import {type AdminOrderListResult} from '@/src/interface/admin';
import {
  updateFulfillmentAction,
  updateProductContentAction,
  updateRearAddonAction,
  updateVariantAction,
  updateWiperSetAction
} from "./actions";
import {appRoute} from '@/src/interface/navigation';
import {AdminWorkspace} from '@/components/admin/workspace';
import {summarizeRecentOrders} from '@/src/interface/admin-dashboard';


export const dynamic = "force-dynamic";

type AdminSearchParams = {
  tab?: string;
  saved?: string;
  search?: string;
  orderStatus?: string;
  fulfilmentStatus?: string;
  emailStatus?: string;
  needsAttention?: string;
  dateFrom?: string;
  dateTo?: string;
  page?: string;
  pageSize?: string;
  sort?: string;
};

const tabs = ['overview','orders','fulfillment','products','fitment','customers','enquiries','emails','content','settings'];

export default async function AdminPage({ searchParams }: { searchParams: Promise<AdminSearchParams> }) {
  const params = await searchParams;
  const activeTab = tabs.find(tab=>tab===params.tab)??"overview";
  const access = await checkAdminAccess();
  const saveNotice = getAdminSaveNotice(params.saved, activeTab);

  if (!access.ok) {
    return <AdminGate reason={access.reason} email={access.email} />;
  }

  const tabData = await loadAdminTabData(activeTab, params);

  return (
    <AdminWorkspace active={activeTab}>
          {saveNotice ? <AdminSaveNotice message={saveNotice} /> : null}

          {activeTab === "overview" ? (
            <OverviewPanel
              orders={tabData.orders}
              variants={tabData.variants}
              emailEvents={tabData.emailEvents}
              enquiries={tabData.enquiries}
            />
          ) : null}
          {activeTab === "orders" && tabData.orderList ? <AdminOrderList result={tabData.orderList} /> : null}
          {activeTab === "fulfillment" ? <FulfillmentPanel orders={tabData.orders} /> : null}
          {activeTab === "products" ? (
            <ProductsPanel variants={tabData.variants} wiperSets={tabData.wiperSets} rearAddons={tabData.rearAddons} />
          ) : null}
          {activeTab === "fitment" ? <PlaceholderPanel title="Vehicle fitment" text="Fitment review is unavailable here." /> : null}
          {activeTab === "customers" ? <CustomersPanel customers={tabData.customers} /> : null}
          {activeTab === "enquiries" ? <EnquiriesPanel enquiries={tabData.enquiries} /> : null}
          {activeTab === "content" ? <ContentPanel products={tabData.products} /> : null}
          {activeTab === "emails" ? <EmailHistoryPanel emailEvents={tabData.emailEvents} /> : null}
          {activeTab === "settings" ? <SettingsPanel /> : null}
    </AdminWorkspace>
  );
}

async function loadAdminTabData(activeTab: string, params: AdminSearchParams) {
  const empty:{orders:AdminOrder[];orderList:AdminOrderListResult | null;products:AdminProduct[];variants:AdminVariant[];wiperSets:AdminWiperSet[];rearAddons:AdminRearAddon[];emailEvents:AdminEmailEvent[];customers:AdminCustomer[];enquiries:AdminEnquiry[]} = {
    orders: [],
    orderList: null,
    products: [],
    variants: [],
    wiperSets: [],
    rearAddons: [],
    emailEvents: [],
    customers: [],
    enquiries: []
  };

  if (activeTab === "overview") {
    return { ...empty, ...(await loadAdminOverviewData()) };
  }

  if (activeTab === "orders") {
    return { ...empty, orderList: await loadAdminOrderListData(params) };
  }

  if (activeTab === "fulfillment") {
    return { ...empty, orders: await loadAdminOrdersData() };
  }

  if (activeTab === "products") {
    return { ...empty, ...(await loadAdminProductsData()) };
  }

  if (activeTab === "content") {
    return { ...empty, products: await loadAdminContentData() };
  }

  if (activeTab === "customers") {
    return { ...empty, customers: await loadAdminCustomersData() };
  }

  if (activeTab === "enquiries") {
    return { ...empty, enquiries: await loadAdminEnquiriesData() };
  }

  if (activeTab === "emails") {
    return { ...empty, emailEvents: await loadAdminEmailEventsData() };
  }

  return empty;
}

function AdminSaveNotice({ message }: { message: string }) {
  return (
    <div className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-900">
      {message}
    </div>
  );
}

function OverviewPanel({
  orders,
  variants,
  emailEvents,
  enquiries
}: {
  orders: AdminOrder[];
  variants: AdminVariant[];
  emailEvents: AdminEmailEvent[];
  enquiries: AdminEnquiry[];
}) {
  const summary = summarizeRecentOrders(orders, new Date());
  const lowStock = variants.filter((variant) => variant.commercial ? variant.commercial.inventoryQuantity !== null && variant.commercial.inventoryQuantity <= 5 : variant.stock <= 5);
  const failedEmails = emailEvents.filter((event) => ["failed", "bounced", "complained"].includes(event.status));
  const newEnquiries = enquiries.filter((enquiry) => enquiry.status === "new");

  return (
    <section className="grid gap-6">
      <OverviewMetrics summary={summary}/>
      <OverviewAttention awaitingFulfilment={summary.awaitingFulfilment} lowStock={lowStock} newEnquiries={newEnquiries} failedEmails={failedEmails}/>

      <OverviewRecentOrders orders={orders} lowStock={lowStock}/>
    </section>
  );
}

function AdminGate({ reason, email }: { reason: "signed_out" | "forbidden" | "not_configured" | "infrastructure"; email?: string }) {
  const title =
    reason === "not_configured"
      ? "Admin is not configured"
      : reason === "forbidden"
        ? "Admin access denied"
        : reason === "infrastructure"
          ? "Admin access could not be verified"
          : "Sign in required";
  const body =
    reason === "not_configured"
      ? "Administrator access has not been configured."
      : reason === "forbidden"
        ? `${email ?? "This account"} is not authorized for admin access.`
        : reason === "infrastructure"
          ? "Please try again shortly. The admin session could not be checked safely."
          : "Sign in with your administrator account.";

  return (
    <main className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:px-8">
      <div className="rounded-lg border border-black/10 bg-white p-8 shadow-panel">
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-1 h-6 w-6 shrink-0 text-signal"/>
          <h1 className="text-3xl font-black">{title}</h1>
        </div>
        <p className="mt-3 leading-7 text-steel">{body}</p>
        <Link href="/account" className="mt-6 inline-flex h-11 items-center justify-center rounded bg-ink px-5 font-black text-white">
          {reason==='signed_out'?'Sign in':'Go to account'}
        </Link>
      </div>
    </main>
  );
}



function FulfillmentPanel({ orders }: { orders: AdminOrder[] }) {
  const fulfillments = orders.filter((order) => order.fulfillment);

  return (
    <section className="mt-8 grid gap-4">
      {fulfillments.map((order) => {
        const fulfillment = order.fulfillment;
        if(!fulfillment)return null;
        return (
          <FulfilmentOrderCard key={fulfillment.id} fulfillment={fulfillment} order={order}/>
        );
      })}
      {fulfillments.length === 0 ? <EmptyState text="No wiper fulfillment rows yet." /> : null}
    </section>
  );
}

function ProductsPanel({
  variants,
  wiperSets,
  rearAddons
}: {
  variants: AdminVariant[];
  wiperSets: AdminWiperSet[];
  rearAddons: AdminRearAddon[];
}) {
  return (
    <section className="mt-8 grid gap-6">
      <div className="rounded-lg border border-black/10 bg-white p-5 shadow-sm">
        <h2 className="text-xl font-black">Wiper pair SKU pricing</h2>
        <div className="mt-5 grid gap-3">
          {wiperSets.slice(0, 24).map((wiperSet) => (
            <WiperPriceForm key={wiperSet.id} wiperSet={wiperSet}/>
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-lg border border-black/10 bg-white p-5 shadow-sm">
          <h2 className="text-xl font-black">Rear add-ons</h2>
          <div className="mt-5 grid gap-3">
            {rearAddons.map((addon) => (
              <RearBladePriceForm key={addon.id} addon={addon}/>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-black/10 bg-white p-5 shadow-sm">
          <h2 className="text-xl font-black">Variant prices and ordering</h2>
          <Link href="/admin/inventory" className="mt-2 inline-block text-sm font-bold underline">Manage warehouse stock and returns</Link>
          <div className="mt-5 grid gap-3">
            {variants.map((variant) => (
              <VariantPriceForm key={variant.id} variant={variant}/>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function ContentPanel({ products }: { products: AdminProduct[] }) {
  return (
    <section className="mt-8 grid gap-4">
      <div className="rounded-lg border border-black/10 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <FileText className="h-5 w-5 text-signal" />
          <h2 className="text-xl font-black">Product content</h2>
        </div>
        
      </div>

      {products.map((product) => (
        <form key={product.id} action={updateProductContentAction} className="rounded-lg border border-black/10 bg-white p-5 shadow-sm">
          <input type="hidden" name="productId" value={product.id} />
          <div className="grid gap-4 lg:grid-cols-[1fr_140px_120px]">
            <Field label="Name" name="name" defaultValue={product.name} />
            <Field label="Price" name="price" type="number" step="0.01" defaultValue={String(product.price)} />
            <Toggle label="Active" name="active" defaultChecked={product.active} />
          </div>
          <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_0.85fr]">
            <label className="block">
              <span className="text-xs font-black uppercase tracking-[0.14em] text-steel">Description</span>
              <textarea
                name="description"
                defaultValue={product.description}
                className="mt-2 min-h-28 w-full rounded border border-black/10 p-3 text-sm font-bold"
              />
            </label>
            <Field label="Video URL" name="videoUrl" defaultValue={product.videoUrl ?? ""} />
          </div>
          <label className="mt-4 block">
            <span className="text-xs font-black uppercase tracking-[0.14em] text-steel">Detail sections JSON</span>
            <textarea
              name="detailSections"
              defaultValue={JSON.stringify(product.detailSections, null, 2)}
              className="mt-2 min-h-40 w-full rounded border border-black/10 p-3 font-mono text-xs font-bold"
            />
          </label>
          <button type="submit" className="mt-4 h-11 rounded bg-ink px-5 text-sm font-black text-white">Save content</button>
        </form>
      ))}
    </section>
  );
}

function EmailHistoryPanel({ emailEvents }: { emailEvents: AdminEmailEvent[] }) {
  return (
    <section className="mt-8 rounded-lg border border-black/10 bg-white p-5 shadow-sm">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-xl font-black">Email history</h2>
          
        </div>
        <Badge>{emailEvents.length} recent</Badge>
      </div>

      <div className="mt-5 overflow-hidden rounded border border-black/10">
        <div className="hidden grid-cols-[150px_1fr_170px_110px_130px] gap-3 border-b border-black/10 bg-zinc-50 px-4 py-3 text-xs font-black uppercase tracking-[0.14em] text-steel lg:grid">
          <span>Type</span>
          <span>Subject</span>
          <span>Recipient</span>
          <span>Status</span>
          <span>Created</span>
        </div>
        <div className="divide-y divide-black/10">
          {emailEvents.map((event) => (
            <article key={event.id} className="grid gap-3 px-4 py-4 text-sm lg:grid-cols-[150px_1fr_170px_110px_130px] lg:items-start">
              <div>
                <p className="font-black">{event.type.replaceAll("_", " ")}</p>
                {event.orderId ? <p className="mt-1 font-mono text-xs font-bold text-steel">{event.orderId.slice(0, 8)}</p> : null}
              </div>
              <div>
                <p className="font-bold">{event.subject ?? "No subject"}</p>
                {event.errorCode ? <p className="mt-1 text-xs font-bold text-signal">{event.errorCode}</p> : null}
                {event.resendEmailId ? <p className="mt-1 font-mono text-xs text-steel">{event.resendEmailId}</p> : null}
              </div>
              <p className="break-all font-bold text-steel">{event.recipient}</p>
              <Badge>{event.status}</Badge>
              <p className="font-bold text-steel">{new Date(event.createdAt).toLocaleDateString("en-NZ")}</p>
            </article>
          ))}
        </div>
      </div>
      {emailEvents.length === 0 ? <EmptyState text="No email events yet." /> : null}
    </section>
  );
}

function CustomersPanel({ customers }: { customers: AdminCustomer[] }) {
  return (
    <Panel title="Customers" className="mt-0">
      <div className="overflow-hidden rounded-lg border border-black/10">
        <div className="hidden grid-cols-[1fr_220px_90px_130px_120px_110px] gap-3 border-b border-black/10 bg-zinc-50 px-4 py-3 text-xs font-black uppercase tracking-[0.14em] text-steel lg:grid">
          <span>Customer</span>
          <span>Email</span>
          <span>Orders</span>
          <span>Total Spent</span>
          <span>Joined</span>
          <span>Profile</span>
        </div>
        <div className="divide-y divide-black/10">
          {customers.map((customer) => (
            <article key={customer.id} className="grid gap-3 px-4 py-4 text-sm lg:grid-cols-[1fr_220px_90px_130px_120px_110px] lg:items-center">
              <div>
                <Link href={`/admin/customers/${customer.id}`} className="font-black hover:text-signal">
                  {customer.name ?? "Customer"}
                </Link>
                <p className="font-mono text-xs font-bold text-steel">{customer.id.slice(0, 8)}</p>
              </div>
              <p className="break-all font-bold text-steel">{customer.email}</p>
              <p className="font-black">{customer.orderCount}</p>
              <p className="font-black">{formatMoney(customer.totalSpent)}</p>
              <p className="font-bold text-steel">{new Date(customer.joinedAt).toLocaleDateString("en-NZ")}</p>
              <Link href={`/admin/customers/${customer.id}`} className="inline-flex h-9 items-center justify-center rounded bg-ink px-3 text-xs font-black text-white hover:bg-black">
                View
              </Link>
            </article>
          ))}
        </div>
      </div>
      {customers.length === 0 ? <EmptyState text="No customers yet." /> : null}
    </Panel>
  );
}

function EnquiriesPanel({ enquiries }: { enquiries: AdminEnquiry[] }) {
  return (
    <Panel title="Enquiries" className="mt-0">
      <div className="grid gap-4">
        {enquiries.map((enquiry) => (
          <article key={enquiry.id} className="rounded-lg border border-black/10 bg-zinc-50 p-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <p className="font-black">{enquiry.name}</p>
                <p className="mt-1 break-all text-sm font-bold text-steel">{enquiry.email}</p>
                {enquiry.partOrSku ? <p className="mt-2 font-mono text-xs font-black text-signal">{enquiry.partOrSku}</p> : null}
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge>{enquiry.status.replaceAll("_", " ")}</Badge>
                <Badge>{new Date(enquiry.createdAt).toLocaleDateString("en-NZ")}</Badge>
              </div>
            </div>
            <p className="mt-4 rounded-lg bg-white p-3 text-sm font-bold leading-6 text-ink">{enquiry.message}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <a href={`mailto:${enquiry.email}`} className="rounded bg-ink px-3 py-2 text-xs font-black text-white">
                Reply by Email
              </a>
              {enquiry.sourceUrl ? (
                <a href={enquiry.sourceUrl} className="rounded border border-black/10 bg-white px-3 py-2 text-xs font-black text-steel">
                  Source Page
                </a>
              ) : null}
            </div>
          </article>
        ))}
        {enquiries.length === 0 ? <EmptyState text="No enquiries yet." /> : null}
      </div>
    </Panel>
  );
}

function SettingsPanel() {
  return (
    <section className="grid gap-6 xl:grid-cols-2">
      <Panel title="Store Settings" className="mt-0">
        <ReadOnlySetting label="Business Name" value="NexAutoParts" />
        <ReadOnlySetting label="Website URL" value="https://nexautoparts.co.nz" />
        <ReadOnlySetting label="Support Email" value="support@nexautoparts.co.nz" />
        <ReadOnlySetting label="Order Email" value="orders@nexautoparts.co.nz" />
      </Panel>
      <Panel title="Integrations" className="mt-0">
        <ReadOnlySetting label="Supabase" value="Connected via server environment" />
        <ReadOnlySetting label="Stripe" value="Connected via webhook" />
        <ReadOnlySetting label="Resend" value="Connected when RESEND_API_KEY is set" />
        <p className="mt-4 rounded-lg bg-zinc-50 p-3 text-sm font-bold leading-6 text-steel">
          Secret keys are intentionally not shown in admin. Manage them in Vercel environment variables.
        </p>
      </Panel>
    </section>
  );
}

function PlaceholderPanel({ title, text }: { title: string; text: string }) {
  return (
    <Panel title={title} className="mt-0">
      <p className="text-sm font-bold leading-6 text-steel">{text}</p>
    </Panel>
  );
}

function Panel({ title, children, className = "" }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-black/10 bg-white p-5 shadow-sm ${className}`}>
      <h2 className="text-xl font-black">{title}</h2>
      <div className="mt-5">{children}</div>
    </section>
  );
}

function AttentionRow({ label, value, href }: { label: string; value: number; href: string }) {
  return (
    <Link href={appRoute(href)} className="flex items-center justify-between rounded-lg border border-black/10 bg-zinc-50 p-3 transition hover:-translate-y-0.5 hover:bg-white hover:shadow-sm">
      <div>
        <p className="font-black">{value}</p>
        <p className="text-sm font-bold text-steel">{label}</p>
      </div>
      <span className="text-sm font-black text-signal">View</span>
    </Link>
  );
}

function CompactOrders({ orders }: { orders: AdminOrder[] }) {
  return (
    <div className="overflow-hidden rounded-lg border border-black/10">
      <div className="divide-y divide-black/10">
        {orders.map((order) => (
          <article key={order.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 px-3 py-3 text-sm sm:px-4">
            <div>
              <Link href={{pathname:`/admin/orders/${order.id}`}} className="font-mono font-black underline decoration-black/25 underline-offset-4 hover:text-signal">
                {order.orderNumber || order.id.slice(0,8)}
              </Link>
              <p className="mt-1 break-words text-steel">{order.customerName ?? order.email ?? "Guest"}</p>
            </div>
            <p className="font-black tabular-nums">{formatMoney(order.subtotal)}</p>
            <div className="col-span-2 flex flex-wrap gap-1">
              <Badge>{order.status}</Badge>
              <Badge>{order.fulfillment?.connectorStatus ?? "unfulfilled"}</Badge>
            </div>
          </article>
        ))}
      </div>
      {orders.length === 0 ? <EmptyState text="No orders yet." /> : null}
    </div>
  );
}

function ReadOnlySetting({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between border-b border-black/10 py-3 last:border-b-0">
      <span className="text-sm font-black uppercase tracking-[0.12em] text-steel">{label}</span>
      <span className="text-right text-sm font-black">{value}</span>
    </div>
  );
}

function Metric({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-black/10 bg-white p-3 shadow-sm sm:p-4">
      <div className="flex items-center gap-2 text-steel">
        {icon}
        <span className="text-sm font-bold">{label}</span>
      </div>
      <p className="mt-2 break-words text-2xl font-black tabular-nums sm:text-3xl">{value}</p>
    </div>
  );
}

function Badge({ children }: { children: React.ReactNode }) {
  return <span className="rounded bg-white px-3 py-1 text-xs font-black uppercase tracking-[0.12em] text-steel">{children}</span>;
}

function Spec({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-black/10 bg-zinc-50 p-3">
      <p className="text-xs font-black uppercase tracking-[0.14em] text-steel">{label}</p>
      <p className="mt-1 text-2xl font-black">{value}</p>
    </div>
  );
}

function Field({
  label,
  name,
  defaultValue,
  type = "text",
  step
}: {
  label: string;
  name: string;
  defaultValue: string;
  type?: string;
  step?: string;
}) {
  return (
    <label className="block">
      <span className="text-xs font-black uppercase tracking-[0.14em] text-steel">{label}</span>
      <input
        name={name}
        type={type}
        step={step}
        defaultValue={defaultValue}
        className="mt-2 h-11 w-full rounded border border-black/10 bg-white px-3 text-sm font-bold"
      />
    </label>
  );
}

function Toggle({ label, name, defaultChecked }: { label: string; name: string; defaultChecked: boolean }) {
  return (
    <label className="flex h-11 items-center gap-2">
      <input name={name} type="checkbox" defaultChecked={defaultChecked} className="h-4 w-4 accent-red-600" />
      <span className="text-sm font-black">{label}</span>
    </label>
  );
}

function getAdminSaveNotice(saved: string | undefined, activeTab: string) {
  if (!saved) return null;

  const noticeBySaved: Record<string, string> = {
    variant: "Variant price and ordering updated. Product card and detail pricing have been refreshed.",
    "wiper-set": "Wiper pair pricing updated successfully.",
    "rear-addon": "Rear add-on pricing updated successfully.",
    "product-content": "Product content saved. Product detail, list price, and variant pricing have been refreshed."
  };

  if (activeTab !== "products" && activeTab !== "content") {
    return null;
  }

  return noticeBySaved[saved] ?? null;
}

function EmptyState({ text }: { text: string }) {
  return <div className="rounded-lg border border-black/10 bg-white p-8 text-center font-bold text-steel">{text}</div>;
}

function formatLength(value: number | null) {
  return value ? `${value}"` : "N/A";
}


function OverviewMetrics({summary}:{summary:ReturnType<typeof summarizeRecentOrders>}){
  return <section aria-label="Today's order activity">
    <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <h2 className="text-lg font-black">Paid orders created today</h2>
      <p className="text-xs text-steel">{summary.today} · Latest 50 paid or refunded orders</p>
    </div>
    <div className="grid grid-cols-2 gap-3">
      <Metric icon={<Wallet aria-hidden className="h-4 w-4" />} label="Paid order subtotal" value={formatMoney(summary.paidTodayTotal)} />
      <Metric icon={<ShoppingCart aria-hidden className="h-4 w-4" />} label="Paid orders" value={String(summary.paidToday)} />
    </div>
  </section>;
}


type OverviewAttentionProps={
  awaitingFulfilment:number;
  lowStock:AdminVariant[];
  newEnquiries:AdminEnquiry[];
  failedEmails:AdminEmailEvent[];
};
function OverviewAttention({awaitingFulfilment,lowStock,newEnquiries,failedEmails}:OverviewAttentionProps){
  return <Panel title="Needs attention">
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          <AttentionRow label="Orders awaiting fulfilment" value={awaitingFulfilment} href="/admin?tab=fulfillment" />
          <Link href={{pathname:'/admin/analytics',hash:'checkout-and-payment'}} className="flex items-center rounded-lg border border-black/10 bg-zinc-50 p-3 text-sm font-bold text-signal hover:bg-white">Review unpaid and failed checkouts →</Link>
          <AttentionRow label="Low-stock products" value={lowStock.length} href="/admin/inventory" />
          <AttentionRow label="New enquiries" value={newEnquiries.length} href="/admin?tab=enquiries" />
          <AttentionRow label="Failed emails" value={failedEmails.length} href="/admin?tab=emails" />
        </div>
      </Panel>;
}


type OverviewRecentOrdersProps={
  orders:AdminOrder[];
  lowStock:AdminVariant[];
};
function OverviewRecentOrders({orders,lowStock}:OverviewRecentOrdersProps){
  return (<div className="grid gap-6 xl:grid-cols-[1.35fr_0.65fr]">
        <Panel title="Recent orders">
          <CompactOrders orders={orders.slice(0, 6)} />
        </Panel>
        <Panel title="Low Stock">
          <div className="grid gap-3">
            {lowStock.slice(0, 8).map((variant) => (
              <div key={variant.id} className="flex items-center justify-between rounded-lg border border-black/10 bg-zinc-50 p-3">
                <div>
                  <p className="font-black">{variant.sku}</p>
                  <p className="text-xs font-bold text-steel">{variant.productName}</p>
                </div>
                <Badge>{variant.commercial?.inventoryQuantity ?? variant.stock} left</Badge>
              </div>
            ))}
            {lowStock.length === 0 ? <EmptyState text="No low-stock items." /> : null}
          </div>
        </Panel>
      </div>);
}


type WiperPriceFormProps={
  wiperSet:AdminWiperSet;
};
function WiperPriceForm({wiperSet}:WiperPriceFormProps){
  return (<form key={wiperSet.id} action={updateWiperSetAction} className="grid gap-3 rounded border border-black/10 bg-zinc-50 p-3 md:grid-cols-[1fr_120px_120px_100px_auto] md:items-end">
              <input type="hidden" name="wiperSetId" value={wiperSet.id} />
              <input type="hidden" name="sku" value={wiperSet.sku} />
              <div>
                <p className="font-black">{wiperSet.name}</p>
                <p className="font-mono text-xs font-bold text-steel">{wiperSet.sku}</p>
              </div>
              <Field label="Compare at" name="compareAtPrice" type="number" step="0.01" defaultValue={String(wiperSet.compareAtPrice ?? "")} />
              <Field label="Price" name="price" type="number" step="0.01" defaultValue={String(wiperSet.price)} />
              <Toggle label="Active" name="active" defaultChecked={wiperSet.active} />
              <button type="submit" className="h-11 rounded bg-ink px-4 text-sm font-black text-white">Save</button>
            </form>);
}


type RearBladePriceFormProps={
  addon:AdminRearAddon;
};
function RearBladePriceForm({addon}:RearBladePriceFormProps){
  return (<form key={addon.id} action={updateRearAddonAction} className="grid gap-3 rounded border border-black/10 bg-zinc-50 p-3 md:grid-cols-[1fr_120px_100px_auto] md:items-end">
                <input type="hidden" name="rearAddonId" value={addon.id} />
                <div>
                  <p className="font-black">{addon.name}</p>
                  <p className="text-xs font-bold text-steel">{formatLength(addon.rearLengthIn)}</p>
                </div>
                <Field label="Price" name="price" type="number" step="0.01" defaultValue={String(addon.price)} />
                <Toggle label="Active" name="active" defaultChecked={addon.active} />
                <button type="submit" className="h-11 rounded bg-ink px-4 text-sm font-black text-white">Save</button>
              </form>);
}


type VariantPriceFormProps={
  variant:AdminVariant;
};
function VariantPriceForm({variant}:VariantPriceFormProps){
  return (<form key={variant.id} action={updateVariantAction} className="grid grid-cols-2 items-end gap-3 rounded border border-black/10 bg-zinc-50 p-3">
                <input type="hidden" name="variantId" value={variant.id} />
                <input type="hidden" name="stock" value={variant.stock} />
                <div className="col-span-2 min-w-0 break-words">
                  <p className="font-black">{variant.productName}</p>
                  <p className="font-mono text-xs font-bold text-steel">{variant.sku}</p>
                  {variant.commercial?<p className="mt-1 text-xs font-bold text-steel">{variant.commercial.purchasable?'Ordering enabled':'Ordering unavailable'}</p>:null}
                </div>
                <Field label="Price" name="price" type="number" step="0.01" defaultValue={String(variant.price)} />
                <p className="text-sm font-bold">Available: {variant.stock}</p>
                <div className="col-span-2 flex flex-wrap items-end justify-end gap-3">
                  <Toggle label="Active" name="active" defaultChecked={variant.active} />
                  <button type="submit" className="h-11 rounded bg-ink px-4 text-sm font-black text-white">Save</button>
                </div>
              </form>);
}


type FulfilmentOrderCardProps={
  fulfillment:NonNullable<AdminOrder["fulfillment"]>;
  order:AdminOrder;
};
function FulfilmentOrderCard({fulfillment,order}:FulfilmentOrderCardProps){
  return (<article key={fulfillment.id} className="rounded-lg border border-black/10 bg-white p-5 shadow-sm">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <p className="text-xs font-black uppercase tracking-[0.14em] text-steel">Order {order.orderNumber}</p>
                <h2 className="mt-1 text-xl font-black">{order.email ?? "No email"}</h2>
                {order.vehicle ? (
                  <p className="mt-2 text-sm font-bold text-steel">
                    {order.vehicle.make} {order.vehicle.model} {order.vehicle.year}
                  </p>
                ) : null}
              </div>
              <Badge>{fulfillment.connectorStatus}</Badge>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <Spec label="Driver" value={formatLength(fulfillment.driverLengthIn)} />
              <Spec label="Passenger" value={formatLength(fulfillment.passengerLengthIn)} />
              <Spec label="Rear" value={formatLength(fulfillment.rearLengthIn)} />
            </div>

            <FulfilmentEdit id={fulfillment.id} status={fulfillment.connectorStatus} note={fulfillment.adminNote} action={updateFulfillmentAction}/>
          </article>);
}
