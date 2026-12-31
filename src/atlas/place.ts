import { spot, type Spot } from "./globe.ts";

/** A stop on a march: where, and when the army was there. */
export interface Stop extends Spot {
  /** Written beside the stop. */
  name?: string;
  /** Written in the corner while the march passes. */
  when?: string;
  /** A battle was fought here. */
  fought?: boolean;
  /** Which side of the stop the name stands on. */
  side?: "left" | "right" | "above" | "below";
  /** The way to this stop is argued over, so it is drawn in pencil. */
  guess?: boolean;
}

export interface March {
  /** The colour its army wears in version 1. */
  ink: "madder" | "woad";
  /** Shares of the drawing during which this army moves. */
  from: number;
  until: number;
  stops: Stop[];
}

/** Where a battle lies and how the armies came there. Everything else about it is in the scenario of the same id. */
export interface BattlePlace extends Spot {
  id: string;
  where: string;
  /** Why it is worth playing, in one line, to whoever leads the first army. */
  lure: string;
  marches: March[];
  /** Pictures of the land in sheets/, widest first. */
  sheets: string[];
  /** The view once this battle is chosen: the middle of the picture, and degrees from top to bottom. */
  look: Spot;
  span: number;
  /** Compass direction at the top of the battlefield, degrees. */
  top: number;
  /** The battlefield has another river or other hills than the map of today, so the map fades to bare paper before the field shows. */
  strays?: true;
  /** Names on the map that only matter near this battle. */
  names?: Name[];
  /** Its map or its field has a river from OpenStreetMap, whose licence asks that people see where they are from. */
  osm?: true;
}

export const stop = (lon: number, lat: number, more: Partial<Stop> = {}): Stop => ({ ...spot(lon, lat), ...more });

export interface Name {
  text: string;
  kind: "sea" | "land" | "town";
  /** Widest and narrowest view, in degrees, in which it is written. */
  spans: [number, number];
  /** One place, or a curve that the letters follow. */
  at: Spot[];
}

export const name = (text: string, kind: Name["kind"], spans: Name["spans"], ...at: [number, number][]): Name => ({ text, kind, spans, at: at.map(([a, b]) => spot(a, b)) });
