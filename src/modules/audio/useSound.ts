"use client";

import { useSyncExternalStore } from "react";
import { sound } from "./engine";

export function useSound() {
  return useSyncExternalStore(sound.subscribe, sound.getStatus, sound.getServerStatus);
}
