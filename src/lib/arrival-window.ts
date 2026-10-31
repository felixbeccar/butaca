const ARRIVAL_WINDOW = 14 * 24 * 60 * 60 * 1000;

// Arrived on our services within the last two weeks, after we added it.
export function isRecentArrival(availableSince: Date | null, addedAt: number, now = Date.now()) {
  const since = availableSince?.getTime();
  return !!since && since > addedAt && now - since < ARRIVAL_WINDOW;
}
