import { z } from 'zod';

const updateSchema = z.object({
  id:z.string().uuid(), price:z.coerce.number().nonnegative().finite(), stock:z.coerce.number().int().nonnegative(), active:z.boolean(),
});
export function parseCommercialAdminForm(form: FormData) {
  return updateSchema.parse({id:form.get('variantId'),price:form.get('price'),stock:form.get('stock'),active:form.get('active')==='on'});
}
