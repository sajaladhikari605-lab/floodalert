export default function AlertBadge({ severity }) {
  const value = String(severity || 'low').toLowerCase()
  return <span className={`badge badge-${value}`}>{value}</span>
}
