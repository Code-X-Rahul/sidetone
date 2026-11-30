import type { SidetoneAPI } from "../types";
import { createWebBridge } from "./webBridge";

let cached: SidetoneAPI | null = null;

export function getBridge(): SidetoneAPI {
  if (cached) return cached;
  cached = window.sidetone ?? createWebBridge();
  return cached;
}

export const isDesktop = Boolean(window.sidetone?.isElectron);
