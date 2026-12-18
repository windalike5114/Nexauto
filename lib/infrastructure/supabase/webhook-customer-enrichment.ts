
import type {CustomerEnrichmentService} from '@/lib/domain/webhooks';
import type {GuestAccountRepository} from '@/src/domain/account';

export function createWebhookCustomerEnrichmentService(repository:GuestAccountRepository): CustomerEnrichmentService {
  return {
    async enrichFromFinalisedOrder(order) {
      if (!order.email) return;
      const profile=await repository.profile(order.email, order.customerName);

      if (order.vehicle?.a && order.vehicle.make && order.vehicle.model && order.vehicle.year) {
        await repository.vehicle(
          profile,
          {
            applicationId: String(order.vehicle.a),
            make: String(order.vehicle.make),
            model: String(order.vehicle.model),
            year: Number(order.vehicle.year)
          }
        );
      }
    }
  };
}
