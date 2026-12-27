export async function withDeadline(signal, run, timeout = 25000) {
  const controller = new AbortController();
  const cancel = () => controller.abort(signal.reason);
  if (signal?.aborted) cancel();
  else signal?.addEventListener("abort", cancel, { once: true });
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    return await run(controller.signal);
  } catch (error) {
    if (controller.signal.aborted && !signal?.aborted) {
      throw new Error("Server javobi kechikdi. Holatni yangilab, qayta urinib ko‘ring.", { cause: error });
    }
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
  }
}
