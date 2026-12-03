/**
 * KhataCircle — Main Application Container
 * Central DI container wiring repositories, services, database, and sync engine.
 * Ensures UI components consume strictly through use-cases and never call Supabase directly.
 */

import { DatabaseAdapter } from '../database/DatabaseAdapter';
import { initializeDatabase } from '../database/index';
import { SyncQueueRepository } from '../repositories/SyncQueueRepository';
import { ProfileRepository } from '../repositories/ProfileRepository';
import { CustomerRepository } from '../repositories/CustomerRepository';
import { TransactionRepository } from '../repositories/TransactionRepository';
import { GroupRepository } from '../repositories/GroupRepository';
import { CircleJoinEngine } from '../services/CircleJoinEngine';
import { ExpenseRepository } from '../repositories/ExpenseRepository';
import { AttachmentRepository } from '../repositories/AttachmentRepository';
import { ConnectionRepository } from '../repositories/ConnectionRepository';
import { ConnectivityService } from '../services/ConnectivityService';
import { SecureStorageService } from '../services/SecureStorageService';
import { AppLockService } from '../services/AppLockService';
import { SyncEngine } from '../services/SyncEngine';
import { MigrationService } from '../services/MigrationService';
import {
  createRemoteSyncProvider,
  RemoteSyncProvider,
} from '../services/SupabaseClient';
import { ConflictResolver } from '../services/ConflictResolver';
import { ZeroCycleEngine } from '../services/ZeroCycleEngine';
import { HistoricalReportService } from '../services/HistoricalReportService';
import { IdentityService } from '../services/IdentityService';
import { GoogleAuthService } from '../services/GoogleAuthService';
import { UserConnectionService } from '../services/UserConnectionService';
import { NotificationService } from '../services/NotificationService';
import { RealtimeSyncService } from '../services/RealtimeSyncService';
import { CustomerAnalyticsEngine } from '../services/CustomerAnalyticsEngine';
import { CircleAnalyticsEngine } from '../services/CircleAnalyticsEngine';
import { BackupRecoveryService } from '../services/BackupRecoveryService';
import { RecurringExpenseRepository } from '../repositories/RecurringExpenseRepository';
import { RecurringExpenseEngine } from '../services/RecurringExpenseEngine';
import { NoteSuggestionService } from '../services/NoteSuggestionService';
import { CreatorIntegrityStatus, verifyCreatorIntegrity } from './CreatorWatermark';

export interface AppConfig {
  dbAdapter?: DatabaseAdapter;
  remoteProvider?: RemoteSyncProvider;
  initialOnlineStatus?: 'online' | 'offline';
}

export class KhataCircleApp {
  public db!: DatabaseAdapter;
  public syncQueueRepo!: SyncQueueRepository;
  public profileRepo!: ProfileRepository;
  public customerRepo!: CustomerRepository;
  public transactionRepo!: TransactionRepository;
  public groupRepo!: GroupRepository;
  public circleJoinEngine!: CircleJoinEngine;
  public expenseRepo!: ExpenseRepository;
  public attachmentRepo!: AttachmentRepository;
  public connectionRepo!: ConnectionRepository;
  public connectivity!: ConnectivityService;
  public secureStorage!: SecureStorageService;
  public appLock!: AppLockService;
  public syncEngine!: SyncEngine;
  public migrationService!: MigrationService;
  public conflictResolver!: ConflictResolver;
  public zeroCycleEngine!: ZeroCycleEngine;
  public historicalReportService!: HistoricalReportService;
  public customerAnalyticsEngine!: CustomerAnalyticsEngine;
  public circleAnalyticsEngine!: CircleAnalyticsEngine;
  public backupRecoveryService!: BackupRecoveryService;
  public recurringExpenseRepo!: RecurringExpenseRepository;
  public recurringExpenseEngine!: RecurringExpenseEngine;
  public noteSuggestionService!: NoteSuggestionService;
  public identityService!: IdentityService;
  public googleAuthService!: GoogleAuthService;
  public notificationService!: NotificationService;
  public userConnectionService!: UserConnectionService;
  public realtimeSyncService!: RealtimeSyncService;
  public creatorIntegrity!: CreatorIntegrityStatus;

  private isInitialized = false;

  verifyCreatorIntegrity(): CreatorIntegrityStatus {
    return verifyCreatorIntegrity();
  }

  async initialize(config?: AppConfig): Promise<void> {
    if (this.isInitialized) return;

    this.creatorIntegrity = verifyCreatorIntegrity();

    // 1. Local Database
    this.db = await initializeDatabase(config?.dbAdapter);

    // 2. Connectivity Service
    this.connectivity = new ConnectivityService(config?.initialOnlineStatus || 'online');

    // 3. Repositories
    this.syncQueueRepo = new SyncQueueRepository(this.db);
    this.profileRepo = new ProfileRepository(this.db, this.syncQueueRepo);
    this.customerRepo = new CustomerRepository(this.db, this.syncQueueRepo);
    this.transactionRepo = new TransactionRepository(this.db, this.customerRepo, this.syncQueueRepo);
    this.groupRepo = new GroupRepository(this.db, this.syncQueueRepo);
    this.circleJoinEngine = this.groupRepo.joinEngine;
    this.expenseRepo = new ExpenseRepository(this.db, this.syncQueueRepo);
    this.attachmentRepo = new AttachmentRepository(this.db, this.syncQueueRepo);
    this.connectionRepo = new ConnectionRepository(this.db, this.syncQueueRepo);

    // 4. Security & App Lock
    this.secureStorage = new SecureStorageService();
    this.appLock = new AppLockService(this.secureStorage);

    // 5. Phase 4 Identity Service
    this.identityService = new IdentityService(this.secureStorage, this.profileRepo);

    // 6. Conflict Resolution & Sync Engine
    this.conflictResolver = new ConflictResolver();
    const remoteProvider = config?.remoteProvider || createRemoteSyncProvider();
    this.syncEngine = new SyncEngine(
      this.syncQueueRepo,
      this.connectivity,
      remoteProvider,
      this.db,
      this.conflictResolver
    );

    // 7. Migration Service
    this.migrationService = new MigrationService(
      this.profileRepo,
      this.syncQueueRepo,
      this.db,
      this.syncEngine
    );

    // 8. Phase 4 Google Auth & Onboarding Service
    this.googleAuthService = new GoogleAuthService(
      this.profileRepo,
      this.migrationService,
      this.secureStorage
    );

    // 9. Phase 4 In-App Notifications
    this.notificationService = new NotificationService(this.db);

    // 10. Phase 4 User Connection Service
    this.userConnectionService = new UserConnectionService(
      this.connectionRepo,
      this.connectivity,
      this.notificationService
    );

    // 11. Phase 4 Realtime Sync Service
    this.realtimeSyncService = new RealtimeSyncService(
      this.db,
      remoteProvider,
      this.connectivity,
      this.conflictResolver,
      this.notificationService,
      this.syncQueueRepo
    );

    // 12. Phase 3 Engines: Zero Cycle & Historical Reports
    this.zeroCycleEngine = new ZeroCycleEngine(
      this.db,
      this.groupRepo,
      this.syncQueueRepo
    );
    this.historicalReportService = new HistoricalReportService(this.db);
    this.customerAnalyticsEngine = new CustomerAnalyticsEngine(this.db);
    this.circleAnalyticsEngine = new CircleAnalyticsEngine(this.db);
    this.backupRecoveryService = new BackupRecoveryService(this.db);
    this.recurringExpenseRepo = new RecurringExpenseRepository(this.db);
    this.recurringExpenseEngine = new RecurringExpenseEngine(
      this.recurringExpenseRepo,
      this.expenseRepo,
      this.groupRepo,
      this.notificationService
    );
    this.noteSuggestionService = new NoteSuggestionService(this.db);

    if (!config?.remoteProvider) {
      this.realtimeSyncService.startSupabaseRealtime();
    }

    this.isInitialized = true;
  }
}

let appInstance: KhataCircleApp | null = null;

export async function getKhataCircleApp(config?: AppConfig): Promise<KhataCircleApp> {
  if (!appInstance) {
    appInstance = new KhataCircleApp();
    await appInstance.initialize(config);
  }
  return appInstance;
}
