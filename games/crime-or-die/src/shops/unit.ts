/** One shop in a building, and a building that is one big room on every floor, such as a mall. */
import type { House } from "../map/finder";
import type { ZoneName } from "../map/settings";
import type { BankSite, CivicSite, DenSite, WarehouseSite } from "./buildingsites";
import type { Hotel } from "./hotelsite";
import type { ShopKind } from "./kind";
import type { Title } from "./names";

/** One shop: a rectangle in a building with its front on the street. */
export interface Unit {
  /** The same on every device: island, building and which shop in it. */
  key: string;
  house: House;
  kind: ShopKind;
  /** What this one is called, and the word on its front. */
  title: Title;
  /** The left end of the front, seen from the street. `ux, uy` runs along it, inwards is (-uy, ux). */
  x: number;
  y: number;
  ux: number;
  uy: number;
  wide: number;
  deep: number;
  seed: number;
  /** On which wall: the front, a side along another street, or one along an alley. */
  face: "front" | "side" | "alley";
  /** Which of its own side walls are on a street too, and have windows. */
  corner?: { left: boolean; right: boolean };
  /** One floor of a mall: a room with other shops in it. See `mall.ts`. */
  mall?: Mall & { level: number };
}

export interface Mall {
  house: House;
  zone: ZoneName;
  levels: number;
  seed: number;
  title: Title;
  /** It is no mall but a hotel: see `hotel.ts`. */
  hotel?: Hotel;
  /** Or a bank: see `bank.ts`. */
  bank?: { site: BankSite };
  /** Or a building where people work, such as a police station: see `civic.ts`. */
  civic?: { site: CivicSite };
  /** Or a hall with racks: see `warehouse.ts`. */
  warehouse?: { site: WarehouseSite };
  /** Or a safehouse, that lies below its building: see `den.ts`. */
  den?: DenSite;
}
