/**
 * How many reports there may be: so many an hour from one address, and so many a day in all. In memory: there is one of this
 * server, and after a restart everybody starts again. Nobody from outside can restart it, and a report too many costs little.
 */
import { createHmac, randomBytes } from "node:crypto";

export const PER_HOUR = 10;
export const PER_DAY = 100;
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export class Limits {
  /** An address is only kept like this, with a key that is gone after a restart. */
  private readonly key = randomBytes(32);
  private hits: { who: string; at: number }[] = [];

  /** Counts one. The function takes it back, for when nothing came of it. Null: too many. */
  hit(address: string, now: number): (() => void) | null {
    this.hits = this.hits.filter((h) => h.at > now - DAY);
    const who = createHmac("sha256", this.key).update(network(address)).digest("base64");
    const lately = this.hits.filter((h) => h.who === who && h.at > now - HOUR).length;
    if (lately >= PER_HOUR || this.hits.length >= PER_DAY) return null;
    const own = { who, at: now };
    this.hits.push(own);
    return () => {
      this.hits = this.hits.filter((h) => h !== own);
    };
  }
}

/** One home has a whole /64 of IPv6, so those count as one address. */
export function network(address: string): string {
  const own = address.trim().toLowerCase();
  if (!own.includes(":")) return own;
  // An IPv4 address in the clothes of an IPv6 one.
  const four = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(own)?.[1];
  if (four) return four;
  const [head = "", tail] = own.split("::");
  const start = head.split(":").filter(Boolean);
  const end = tail === undefined ? [] : tail.split(":").filter(Boolean);
  const gap = tail === undefined ? 0 : Math.max(0, 8 - start.length - end.length);
  const all = [...start, ...Array.from({ length: gap }, () => "0"), ...end];
  return all
    .slice(0, 4)
    .map((part) => Number.parseInt(part, 16).toString(16))
    .join(":");
}
