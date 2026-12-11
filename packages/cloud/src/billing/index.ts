import { Router } from "express";
import type { CloudModule } from "../context.js";

/** Stub: the billing module is built in wave1. It mounts no routes, so the server starts. */
export const module: CloudModule = { routes: () => Router() };

export function notBuilt(): never {
  throw new Error("billing is not built yet");
}
