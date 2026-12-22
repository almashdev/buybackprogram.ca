"use client";
import { useEffect } from "react";
import { startLens } from "@almash/kit/lens/recorder";
import { LENS_SKIP } from "@/lib/lens-skip";

// Lens (REQ-112, kit 0.46.0): clicks, scroll depth and a masked copy of public pages, only after the visitor chose "all" in the
// cookie notice. Nothing typed is read; portals, offers, sale and request pages are never recorded.
const consent = () => { try { return window.localStorage.getItem("bb_consent") === "analytics"; } catch { return false; } };
export function Lens() {
  useEffect(() => { startLens({ consent, skip: LENS_SKIP }); }, []);
  return null;
}
