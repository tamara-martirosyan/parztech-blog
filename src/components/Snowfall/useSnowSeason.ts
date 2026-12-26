"use client";

import { useSyncExternalStore } from "react";

import { isSnowSeason } from "./season";

const subscribeNever = () => () => {};

/**
 * Whether it's snow season, decided in the browser (false while rendering
 * on the server), so a page built earlier still follows today's date
 */
export function useSnowSeason() {
  return useSyncExternalStore(subscribeNever, isSnowSeason, () => false);
}
