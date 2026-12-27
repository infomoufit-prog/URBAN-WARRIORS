// The seller-center RPC returns legacy Connect metadata, not the current
// authorized payment-method snapshot. Never infer mode from that metadata.
export function sellerPaymentStatus(legacy, snapshot) {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
    return { ...(legacy || {}), livemode: null, backend_pending: true };
  }
  return {
    ...snapshot,
    livemode: typeof snapshot.livemode === 'boolean' ? snapshot.livemode : null,
  };
}
