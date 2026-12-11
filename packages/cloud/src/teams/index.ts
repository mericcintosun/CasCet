import { Router } from "express";
import type { CloudModule } from "../context.js";

/** Stub: the teams module is built in wave1. It mounts no routes, so the server starts. */
export const module: CloudModule = { routes: () => Router() };

export function notBuilt(): never {
  throw new Error("teams is not built yet");
}
