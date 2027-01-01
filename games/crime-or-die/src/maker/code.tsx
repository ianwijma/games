/** This map as a QR code, for a phone. */
import { useMemo } from "react";
import { encode } from "uqr";

export function Code({ link }: { link: string }) {
  const qr = useMemo(() => {
    try {
      return encode(link, { ecc: "L", border: 2 });
    } catch {
      return null;
    }
  }, [link]);
  if (!qr) return <p className="cod-note">Too many changes for a QR code. Share a link instead.</p>;
  let path = "";
  qr.data.forEach((row, y) => {
    row.forEach((dark, x) => {
      if (dark) path += `M${x} ${y}h1v1h-1z`;
    });
  });
  return (
    <svg
      className="cod-qr"
      viewBox={`0 0 ${qr.size} ${qr.size}`}
      role="img"
      aria-label="QR code of this map"
    >
      <rect width={qr.size} height={qr.size} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}
