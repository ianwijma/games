/**
 * What somebody is told who never played, each at the moment that it matters, and nothing to click away. What stars
 * are for comes on the card at the end (Over.tsx). After the first star nobody sees them any more.
 */

/** Above the ring, before the first throw. A mouse does it in another way than a thumb. */
export function AimTip() {
  return (
    <p className="unc-tip">
      Knock every can down.
      <br />
      <span className="unc-thumb">Drag to aim, let go to throw.</span>
      <span className="unc-mouse">Point and click to throw.</span>
    </p>
  );
}

/** Above the balls that are left, after the first throw. `best`: with so many you get three stars. */
export function BallsTip({ best }: { best: number }) {
  return (
    <div className="unc-balls" role="status">
      <p className="unc-tip">
        Fewer balls, more stars.
        <br />
        <span>With {best} you get all three.</span>
      </p>
    </div>
  );
}
