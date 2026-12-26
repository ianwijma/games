/** A switch as in the lobby, for the apps on the phone. */
export function Switch({
  id,
  name,
  about,
  on,
  set,
}: {
  id: string;
  name: string;
  about: string;
  on: boolean;
  set: (on: boolean) => void;
}) {
  return (
    <label className="switch" htmlFor={id}>
      <input
        id={id}
        type="checkbox"
        role="switch"
        checked={on}
        aria-checked={on}
        onChange={(e) => set(e.target.checked)}
      />
      <span className="switch-track" aria-hidden="true">
        <span className="switch-knob" />
      </span>
      <span className="switch-text">
        <span className="switch-name">{name}</span>
        <span>{about}</span>
      </span>
    </label>
  );
}
