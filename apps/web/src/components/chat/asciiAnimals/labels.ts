import { msg } from "gt-react";
import type { MaxPowerDraftAsciiBackdrop } from "@t3tools/contracts/settings";

export type BackdropKey = Exclude<MaxPowerDraftAsciiBackdrop, "off" | "random">;

export const BACKDROP_LABELS = {
  freestyle: msg("Drift from above"),
  chase: msg("Car chase"),
  blackHole: msg("Black hole"),
  galaxy: msg("Galaxy"),
  aquarium: msg("Aquarium"),
  cats: msg("Cats"),
  sakura: msg("Cherry blossoms"),
  turtles: msg("Turtles"),
  aurora: msg("Northern lights"),
  bees: msg("Bees"),
  meteors: msg("Meteors"),
  bats: msg("Bats"),
  matrix: msg("Digital rain"),
  fireflies: msg("Fireflies"),
  cranes: msg("Cranes"),
  koi: msg("Koi carp"),
  butterflies: msg("Butterflies"),
  jellyfish: msg("Jellyfish"),
  dragonflies: msg("Dragonflies"),
  frogs: msg("Frogs"),
  crabs: msg("Crabs"),
} as const satisfies Record<BackdropKey, string>;

export const BACKDROP_KEYS = Object.keys(BACKDROP_LABELS) as BackdropKey[];
