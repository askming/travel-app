// "Jun 13, 2026 – Jun 21, 2026" plus the number of days (inclusive).
export function formatTripDates(start, end) {
  if (!start) return null
  const fmt = d => new Date(d + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  const duration = end ? Math.round((new Date(end + 'T00:00:00') - new Date(start + 'T00:00:00')) / 86400000) + 1 : null
  return { dateStr: end ? `${fmt(start)} – ${fmt(end)}` : fmt(start), duration }
}
