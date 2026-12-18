type CompletionPorts = { persistEmptyCart: () => void; emitComplete: () => void; clearCart: () => void };

export function makeCheckoutCompletion(ports: CompletionPorts) {
  let isCompleted = false;
  return (isPaymentConfirmed: boolean) => {
    if (!isPaymentConfirmed || isCompleted) return;
    isCompleted = true;
    try { ports.persistEmptyCart(); } catch { /* In-memory cart clearing still works with storage disabled. */ }
    try { ports.emitComplete(); } finally { ports.clearCart(); }
  };
}
