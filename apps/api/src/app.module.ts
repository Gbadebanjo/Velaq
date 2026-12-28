import { type ModuleMetadata, Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { type TxRunner, appDatabaseUrl, isPlane, pgRunner } from "@velaq/db";
import { AI_CLIENT, aiFromEnv } from "./ai/ai.js";
import { AppController } from "./app.controller.js";
import { CapabilityService, ENTITLEMENT_STORE } from "./capability.service.js";
import { InMemoryEntitlementStore, PgEntitlementStore } from "./entitlements.js";
import { IdentityModule } from "./identity/identity.module.js";
import { BudgetService } from "./money/budgets.js";
import { BudgetsController } from "./money/budgets.controller.js";
import { GoalService } from "./money/goals.js";
import { GoalsController } from "./money/goals.controller.js";
import { TasksController } from "./tasks/tasks.controller.js";
import { TaskService } from "./tasks/tasks.service.js";
import { NotesController } from "./notes/notes.controller.js";
import { NoteService } from "./notes/notes.service.js";
import { VaultController } from "./vault/vault.controller.js";
import { VaultService } from "./vault/vault.service.js";
import { FreelanceController } from "./freelance/freelance.controller.js";
import { FreelanceService } from "./freelance/freelance.service.js";
import { NotificationsController } from "./notifications/notifications.controller.js";
import { NotificationService } from "./notifications/notifications.service.js";
import { MoneyController } from "./money/money.controller.js";
import { MoneyService } from "./money/money.service.js";
import { ProfileController } from "./profile/profile.controller.js";
import { ProfileService } from "./profile/profile.service.js";
import { TailorController } from "./profile/tailor.controller.js";
import { VersionService } from "./profile/versions.js";
import { SpaceModule } from "./space/space.module.js";
import { PERSONAL_DB } from "./space/space.service.js";

// One API process serves one product database (AR-0). Velaq Personal is built first.
const plane = process.env.PLANE ?? "personal";
if (!isPlane(plane)) throw new Error(`PLANE must be business, personal or marketplace, not "${plane}"`);

const entitlementStore: NonNullable<ModuleMetadata["providers"]>[number] =
  plane === "personal"
    ? { provide: ENTITLEMENT_STORE, useFactory: (db: TxRunner) => new PgEntitlementStore(db), inject: [PERSONAL_DB] }
    : {
        provide: ENTITLEMENT_STORE,
        useFactory: () => {
          const url = appDatabaseUrl(plane);
          return url ? new PgEntitlementStore(pgRunner(url)) : new InMemoryEntitlementStore();
        },
      };

@Module({
  imports: [
    // Per-IP throttle across the whole API. Identity endpoints add their own tighter per-email limits.
    ThrottlerModule.forRoot([
      { name: "short", ttl: 1_000, limit: 20 },
      { name: "medium", ttl: 60_000, limit: 300 },
      { name: "long", ttl: 3_600_000, limit: 3_000 },
    ]),
    IdentityModule.forPlane(plane),
    ...(plane === "personal" ? [SpaceModule] : []),
  ],
  // Personal features. Each is registered only on the Personal API.
  controllers: [AppController, ...(plane === "personal" ? [ProfileController, TailorController, MoneyController, BudgetsController, GoalsController, TasksController, NotesController, VaultController, FreelanceController, NotificationsController] : [])],
  providers: [
    ...(plane === "personal" ? [ProfileService, VersionService, MoneyService, BudgetService, GoalService, TaskService, NoteService, VaultService, FreelanceService, NotificationService] : []),
    // The AI gateway: null until ANTHROPIC_API_KEY is set, and AI features then say they aren't set up.
    { provide: AI_CLIENT, useFactory: () => aiFromEnv() },
    entitlementStore,
    { provide: CapabilityService, useFactory: (store: InMemoryEntitlementStore) => new CapabilityService(store), inject: [ENTITLEMENT_STORE] },
    // Global per-IP throttler. Runs AFTER the AuthGuard registered in IdentityModule, as NestJS calls guards in registration order.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
