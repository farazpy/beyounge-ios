export interface PendingRequest {
  signature: string;
  requestId: string;
}

export function getPendingRequestId(
  pending: { current: PendingRequest | null },
  signature: string
): string {
  if (pending.current?.signature === signature) return pending.current.requestId;
  const requestId = `ios-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 14)}`;
  pending.current = { signature, requestId };
  return requestId;
}

export function clearPendingRequestId(
  pending: { current: PendingRequest | null },
  requestId: string
): void {
  if (pending.current?.requestId === requestId) pending.current = null;
}
