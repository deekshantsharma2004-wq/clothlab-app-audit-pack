import { store } from '../lib/store';

// Admin feature toggles (H-03). Stored settings live under the `cl_settings`
// AsyncStorage key via store.getSettings/saveSettings (store internals are
// owned by the store lane; this helper only reads through that API).
//
// FEATURE-TOGGLE OFF = FULLY ABSENT: when a toggle is off, its entry points
// and its route render nothing of the feature (no dead links, no empty gaps).
// Malformed or missing settings fall back to the safe default (feature ON)
// and never crash — a bad settings blob must not break the customer app.
export type AppToggles = {
  calculator: boolean;
  stainGuide: boolean;
  timeline: boolean;
  offerActive: boolean;
  finalBillApproval: boolean;
};

export const DEFAULT_TOGGLES: AppToggles = {
  calculator: true,
  stainGuide: true,
  timeline: true,
  offerActive: true,
  finalBillApproval: false,
};

// Coerce anything (null, string, partial object, wrong types) into a complete
// toggles object. Only an explicit boolean `false` turns a feature off.
export function normalizeToggles(raw: unknown): AppToggles {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const pick = (key: keyof AppToggles): boolean =>
    typeof r[key] === 'boolean' ? (r[key] as boolean) : DEFAULT_TOGGLES[key];
  return {
    calculator: pick('calculator'),
    stainGuide: pick('stainGuide'),
    timeline: pick('timeline'),
    offerActive: pick('offerActive'),
    finalBillApproval: pick('finalBillApproval'),
  };
}

export async function loadToggles(): Promise<AppToggles> {
  try {
    return normalizeToggles(await store.getSettings<unknown>(DEFAULT_TOGGLES));
  } catch {
    return { ...DEFAULT_TOGGLES };
  }
}
