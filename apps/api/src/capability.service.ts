import { Inject, Injectable } from "@nestjs/common";
import { RELEASED_FEATURE_IDS, evaluateCapability, featureById, type CapabilityResult } from "@velaq/contracts";
import type { EntitlementStore } from "./entitlements.js";

export const ENTITLEMENT_STORE = Symbol("ENTITLEMENT_STORE");

@Injectable()
export class CapabilityService {
  constructor(
    @Inject(ENTITLEMENT_STORE) private readonly store: EntitlementStore,
    private readonly released: ReadonlySet<string> = RELEASED_FEATURE_IDS,
  ) {}

  /** Readiness probe forwarded to the entitlement store (identity DB in Personal). */
  ping(): Promise<boolean> {
    return this.store.ping();
  }

  /** Allowed is supplied by the authorisation layer; until that exists, callers pass it explicitly. */
  async check(tenantId: string, featureId: string, allowed: boolean): Promise<CapabilityResult & { featureId: string }> {
    if (!featureById(featureId)) return { featureId, usable: false, denial: "not_released", enhancements: [] };
    let s = await this.store.get(tenantId, featureId);
    // While Velaq is in testing (ENFORCE_PLAN_LIMITS not "on"), every Personal plan's features are open
    // to everyone. A feature someone switched off stays off.
    const f = featureById(featureId)!;
    if (!s.entitled && f.product === "personal" && f.plan !== "free" && plansOpen()) s = { entitled: true, enabled: true };
    return {
      featureId,
      ...evaluateCapability({
        released: this.released.has(featureId),
        entitled: s.entitled,
        enabled: s.enabled,
        allowed,
      }),
    };
  }
}

/** Paid plans can't be bought yet, so their features stay open until ENFORCE_PLAN_LIMITS=on. */
export const plansOpen = (env: NodeJS.ProcessEnv = process.env) => env.ENFORCE_PLAN_LIMITS !== "on";
