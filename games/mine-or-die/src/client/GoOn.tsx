"use client";
/**
 * The waiting slip of a world resumed from the entry screen in the middle of a day (2B): nothing
 * moves until the owner taps "Go on". Guests see "Waiting for the owner"; the owner sees "Ready to go on?",
 * who is in, and the button. A same-room reload has no slip (d147).
 */
export function GoOnSlip({
  names,
  isOwner,
  onGoOn,
}: {
  /** The players in the room now, in seat order. */
  names: readonly string[];
  isOwner: boolean;
  onGoOn(): void;
}) {
  return (
    <div className="mod-goon" data-control>
      <div className="mod-goon-card" role="status" aria-live="polite">
        <h2 className="mod-goon-title">{isOwner ? "Ready to go on?" : "Waiting for the owner"}</h2>
        {isOwner ? (
          <>
            <p className="mod-goon-hint">Players in:</p>
            <ul className="mod-goon-list" aria-label="Players in">
              {names.map((n, i) => (
                // A name is not unique; the seat order is.
                // biome-ignore lint/suspicious/noArrayIndexKey: seat order is the identity here
                <li key={i}>{n}</li>
              ))}
            </ul>
            <button
              type="button"
              className="mod-confirm mod-goon-btn"
              data-control
              onClick={onGoOn}
            >
              Go on
            </button>
          </>
        ) : (
          <p className="mod-goon-hint">The world goes on when the owner says so.</p>
        )}
      </div>
    </div>
  );
}
