"use server";
import { writeAdminForm } from '@/src/infrastructure/di/admin-write';
import { retryWebhook } from "@/src/infrastructure/di/webhooks";
import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { retryOrderEmail } from '@/src/infrastructure/di/email-retry';
import { writeSystemAuditEvent } from '@/src/infrastructure/di/audit';
import { requireAdminAccess } from "@/src/infrastructure/di/admin-access";
import { appRoute } from '@/src/interface/navigation';
export async function updateFulfillmentAction(formData: FormData) {
    const receipt = await writeAdminForm('fulfilment', formData);
    revalidatePath('/admin');
    if (receipt.orderId)
        revalidatePath('/admin/orders/' + receipt.orderId);
}
export async function retryOrderEmailAction(formData: FormData) {
    const access = await requireAdminAccess();
    const orderId = requiredString(formData, "orderId");
    const emailEventId = optionalString(formData, "emailEventId");
    const outcome = await retryOrderEmail({ orderId, emailEventId: emailEventId ?? undefined });
    if (!outcome.ok)
        throw outcome.error;
    const result = outcome.value;
    await writeSystemAuditEvent({
        eventType: "admin_email_retry",
        entityType: "order",
        entityId: orderId,
        actorType: "admin",
        actorId: access.authUserId,
        summary: "Admin retried an order confirmation email.",
        metadata: {
            emailEventId: result.emailEventId,
            result: result.status
        }
    });
    revalidatePath("/admin");
    revalidatePath(`/admin/orders/${orderId}`);
}
export async function retryStripeWebhookAction(formData: FormData) {
    const access = await requireAdminAccess();
    const orderId = requiredString(formData, "orderId");
    const stripeEventId = requiredString(formData, "stripeEventId");
    const outcome = await retryWebhook({ stripeEventId });
    if (!outcome.ok)
        throw outcome.error;
    const result = outcome.value;
    await writeSystemAuditEvent({
        eventType: "admin_webhook_retry",
        entityType: "order",
        entityId: orderId,
        actorType: "admin",
        actorId: access.authUserId,
        summary: "Admin retried a Stripe webhook event.",
        metadata: {
            stripeEventId,
            result: result.status,
            resultOrderId: result.orderId ?? null
        }
    });
    revalidatePath("/admin");
    revalidatePath(`/admin/orders/${orderId}`);
}
export async function updateVariantAction(formData: FormData) {
    const receipt = await writeAdminForm('variant', formData);
    revalidateCatalogViews(receipt.productSlug);
    redirect(appRoute(buildAdminSuccessUrl('products', 'variant')));
}
export async function updateWiperSetAction(formData: FormData) {
    const receipt = await writeAdminForm('wiper', formData);
    revalidateCatalogViews();
    if (receipt.sku)
        revalidatePath('/wipers/' + receipt.sku);
    redirect(appRoute(buildAdminSuccessUrl('products', 'wiper-set')));
}
export async function updateRearAddonAction(formData: FormData) {
    await writeAdminForm('rear', formData);
    revalidateCatalogViews();
    redirect(appRoute(buildAdminSuccessUrl('products', 'rear-addon')));
}
export async function updateProductContentAction(formData: FormData) {
    const receipt = await writeAdminForm('product', formData);
    revalidateCatalogViews(receipt.productSlug);
    redirect(appRoute(buildAdminSuccessUrl('content', 'product-content')));
}
function requiredString(formData: FormData, key: string) {
    const value = formData.get(key);
    if (typeof value !== "string" || value.trim() === "")
        throw new Error(`${key} is required.`);
    return value.trim();
}
function optionalString(formData: FormData, key: string) {
    const value = formData.get(key);
    if (typeof value !== "string")
        return null;
    const trimmed = value.trim();
    return trimmed ? trimmed : null;
}
function revalidateCatalogViews(productSlug?: string | null) {
    revalidateTag('storefront-catalogue');
    revalidatePath('/parts');
    revalidatePath('/oil-filters/[sku]', 'page');
    revalidatePath('/brake-pads/[sku]', 'page');
    revalidatePath("/admin");
    revalidatePath("/");
    revalidatePath("/shop");
    revalidatePath("/promotion");
    revalidatePath("/specials");
    if (productSlug) {
        revalidatePath(`/products/${productSlug}`);
    }
}
function buildAdminSuccessUrl(tab: "products" | "content", saved: "variant" | "wiper-set" | "rear-addon" | "product-content") {
    return `/admin?tab=${tab}&saved=${saved}`;
}
