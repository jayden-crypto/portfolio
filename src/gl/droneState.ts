// Shared between the drone mesh and the particle spine: where the drone is and how far it has burned.
import { Matrix4 } from "three";

export const drone = {
  /** Model → world matrix of the hero drone, updated every frame it's on screen. */
  matrix: new Matrix4(),
  /** Dissolve front, 0 (whole) → ~1.05 (gone). Same value drives the mesh discard and particle release. */
  dissolve: { value: 0 },
  ready: false,
};
