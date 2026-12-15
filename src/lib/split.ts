export type ShareAllocation = {
  participantId: string
  quantity: number
}

/**
 * Deterministically divides `itemQuantity` across `participantIds` to 3 decimal places,
 * assigning any rounding residual (in thousandths) to the first selected participant so
 * the allocated quantities always sum to `itemQuantity`.
 */
export function computeEvenShares(itemQuantity: number, participantIds: string[]): ShareAllocation[] {
  const uniqueIds = Array.from(new Set(participantIds))
  if (uniqueIds.length === 0 || !Number.isFinite(itemQuantity) || itemQuantity <= 0) {
    return []
  }

  const totalMilli = Math.round(itemQuantity * 1000)
  const count = uniqueIds.length
  const baseMilli = Math.floor(totalMilli / count)
  const remainderMilli = totalMilli - baseMilli * count

  return uniqueIds
    .map((participantId, index) => ({
      participantId,
      quantity: Number(((baseMilli + (index === 0 ? remainderMilli : 0)) / 1000).toFixed(3)),
    }))
    .filter((entry) => entry.quantity > 0)
}
