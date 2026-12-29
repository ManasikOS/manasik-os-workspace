/** One past the highest day in use. Counting the days instead would reuse a taken number once a day in the middle is deleted. */
export function nextItineraryDayNumber(days: readonly { dayNumber: number }[]): number {
  return Math.max(0, ...days.map((day) => day.dayNumber)) + 1;
}
