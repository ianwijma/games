import type { ButtonHTMLAttributes } from "react";

/** Class names come from table.css (the `btn` piece). `primary` is the one brass button per screen. */
const variants = {
  primary: "btn primary",
  secondary: "btn",
  danger: "btn danger",
};

export function Button({
  variant = "secondary",
  className = "",
  size,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof variants;
  size?: "small";
}) {
  return (
    <button
      type="button"
      className={`${variants[variant]}${size ? ` ${size}` : ""} ${className}`.trim()}
      {...props}
    />
  );
}

/** What something is, line by line: "Difficulty" and "Hard". For settings nobody can change any more. */
export function Facts({ facts }: { facts: readonly (readonly [what: string, value: string])[] }) {
  return (
    <dl className="facts">
      {facts.map(([what, value]) => (
        <div key={what}>
          <dt>{what}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Inputs and selects are styled by element in table.css, so this adds nothing. */
export const inputClass = "";

/** A slip of paper lying on the felt. */
export const cardClass = "paper slip";
