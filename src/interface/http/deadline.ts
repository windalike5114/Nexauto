// Bound the complete operation, including body reads and transports that ignore abort.
export async function withRequestDeadline<T>(operation: (signal: AbortSignal) => Promise<T>, milliseconds: number, parent?: AbortSignal): Promise<T> {
  if (parent?.aborted) throw new Error('Request cancelled');
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let cancel = () => {};
  const interrupted = new Promise<never>((_,reject) => {
    cancel = () => { reject(new Error('Request cancelled')); controller.abort(); };
    timer = setTimeout(() => { reject(new Error('Request timed out')); controller.abort(); },milliseconds);
    parent?.addEventListener('abort',cancel,{once:true});
  });
  try { return await Promise.race([operation(controller.signal),interrupted]); }
  finally { clearTimeout(timer); parent?.removeEventListener('abort',cancel); }
}
