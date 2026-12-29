// Shown instantly while a page of the signed-in area loads, so navigation never feels frozen.
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="skel" style={{ height: 34, width: 200, marginBottom: 12 }} />
      <div className="skel" style={{ height: 16, width: 340, maxWidth: '100%', marginBottom: 34 }} />
      {[0, 1, 2].map(i => <div key={i} className="skel" style={{ height: 106, marginBottom: 10, borderRadius: 16 }} />)}
    </div>
  );
}
