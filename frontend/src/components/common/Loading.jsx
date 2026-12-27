export default function Loading({ label = 'Loading...' }) {
  return (
    <div className="surface" style={{ padding: '2rem', textAlign: 'center', color: '#91aabd' }}>
      {label}
    </div>
  )
}
