// scripts/migrate.ts

/**
 * Database Migration Runner
 * Manages database schema changes and data migrations
 *
 * Usage:
 *   npm run migrate                    # Run pending migrations
 *   npm run migrate -- --status        # Show migration status
 *   npm run migrate -- --rollback      # Rollback last migration
 *   npm run migrate -- --rollback=3    # Rollback last 3 migrations
 *   npm run migrate -- --create=name   # Create new migration file
 */

import mongoose from 'mongoose';
import fs from 'fs/promises';
import path from 'path';
import 'dotenv/config';

// ==================== CONFIG ====================

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/superapp';
const MIGRATIONS_DIR = path.join(process.cwd(), 'migrations');

// ==================== COLORS ====================

const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
  dim: '\x1b[2m',
  bold: '\x1b[1m',
};

const log = {
  info: (msg: string) => console.log(`${colors.cyan}ℹ${colors.reset} ${msg}`),
  success: (msg: string) => console.log(`${colors.green}✓${colors.reset} ${msg}`),
  error: (msg: string) => console.log(`${colors.red}✗${colors.reset} ${msg}`),
  warn: (msg: string) => console.log(`${colors.yellow}⚠${colors.reset} ${msg}`),
  dim: (msg: string) => console.log(`${colors.dim}  ${msg}${colors.reset}`),
  title: (msg: string) => console.log(`\n${colors.bold}${msg}${colors.reset}\n`),
};

// ==================== MIGRATION SCHEMA ====================

const migrationSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true },
  batch: { type: Number, required: true },
  executedAt: { type: Date, default: Date.now },
});

const Migration = mongoose.model('Migration', migrationSchema);

// ==================== TYPES ====================

interface MigrationFile {
  name: string;
  up: (db: mongoose.Connection) => Promise<void>;
  down: (db: mongoose.Connection) => Promise<void>;
}

// ==================== BUILT-IN MIGRATIONS ====================

/**
 * Built-in migrations for initial setup
 * These run automatically if no migrations folder exists
 */
const builtInMigrations: MigrationFile[] = [
  {
    name: '001_create_indexes',
    async up(db) {
      // Users indexes
      const users = db.collection('users');
      await users.createIndex({ email: 1 }, { unique: true });
      await users.createIndex({ username: 1 }, { unique: true });
      await users.createIndex({ phone: 1 }, { unique: true, sparse: true });
      await users.createIndex({ 'oauth.google': 1 }, { sparse: true });
      await users.createIndex({ 'oauth.apple': 1 }, { sparse: true });
      await users.createIndex({ status: 1, createdAt: -1 });
      await users.createIndex({ displayName: 'text', username: 'text' });

      // Posts indexes
      const posts = db.collection('posts');
      await posts.createIndex({ author: 1, createdAt: -1 });
      await posts.createIndex({ createdAt: -1 });
      await posts.createIndex({ hashtags: 1 });
      await posts.createIndex({ 'location.coordinates': '2dsphere' }, { sparse: true });

      // Conversations indexes
      const conversations = db.collection('conversations');
      await conversations.createIndex({ participants: 1 });
      await conversations.createIndex({ updatedAt: -1 });

      // Messages indexes
      const messages = db.collection('messages');
      await messages.createIndex({ conversation: 1, createdAt: -1 });
      await messages.createIndex({ sender: 1 });

      // Notifications indexes
      const notifications = db.collection('notifications');
      await notifications.createIndex({ recipient: 1, createdAt: -1 });
      await notifications.createIndex({ recipient: 1, read: 1 });

      // Sessions indexes
      const sessions = db.collection('sessions');
      await sessions.createIndex({ userId: 1 });
      await sessions.createIndex({ refreshTokenHash: 1 });
      await sessions.createIndex({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 }); // 30 days TTL

      log.dim('Created database indexes');
    },
    async down(db) {
      // Drop all custom indexes (keep _id indexes)
      const collections = ['users', 'posts', 'conversations', 'messages', 'notifications', 'sessions'];
      for (const name of collections) {
        try {
          const collection = db.collection(name);
          const indexes = await collection.indexes();
          for (const index of indexes) {
            if (index.name !== '_id_') {
              await collection.dropIndex(index.name!);
            }
          }
        } catch {
          // Collection might not exist
        }
      }
      log.dim('Dropped database indexes');
    },
  },
  {
    name: '002_add_default_settings',
    async up(db) {
      // Insert default notification settings template
      const settings = db.collection('notificationsettings');
      await settings.updateOne(
        { _id: 'default_template' as any },
        {
          $setOnInsert: {
            _id: 'default_template',
            pushEnabled: true,
            emailEnabled: true,
            likes: true,
            comments: true,
            follows: true,
            mentions: true,
            messages: true,
            marketing: false,
          },
        },
        { upsert: true }
      );

      // Insert default messaging settings template
      const msgSettings = db.collection('messagingsettings');
      await msgSettings.updateOne(
        { _id: 'default_template' as any },
        {
          $setOnInsert: {
            _id: 'default_template',
            allowMessages: 'everyone',
            readReceipts: true,
            typingIndicators: true,
          },
        },
        { upsert: true }
      );

      log.dim('Added default settings templates');
    },
    async down(db) {
      await db.collection('notificationsettings').deleteOne({ _id: 'default_template' as any });
      await db.collection('messagingsettings').deleteOne({ _id: 'default_template' as any });
      log.dim('Removed default settings templates');
    },
  },
  {
    name: '003_add_stats_fields',
    async up(db) {
      // Ensure all users have stats fields
      await db.collection('users').updateMany(
        { stats: { $exists: false } },
        {
          $set: {
            stats: {
              postsCount: 0,
              followersCount: 0,
              followingCount: 0,
              likesCount: 0,
            },
          },
        }
      );

      // Ensure all posts have stats fields
      await db.collection('posts').updateMany(
        { stats: { $exists: false } },
        {
          $set: {
            stats: {
              likesCount: 0,
              commentsCount: 0,
              sharesCount: 0,
              viewsCount: 0,
            },
          },
        }
      );

      log.dim('Added stats fields to existing documents');
    },
    async down() {
      // No rollback needed - fields are part of schema
      log.dim('Stats fields rollback skipped (schema dependent)');
    },
  },
];

// ==================== HELPERS ====================

async function ensureMigrationsDir(): Promise<boolean> {
  try {
    await fs.access(MIGRATIONS_DIR);
    return true;
  } catch {
    return false;
  }
}

async function loadMigrationFiles(): Promise<MigrationFile[]> {
  const hasDir = await ensureMigrationsDir();

  if (!hasDir) {
    log.info('No migrations folder found, using built-in migrations');
    return builtInMigrations;
  }

  const files = await fs.readdir(MIGRATIONS_DIR);
  const migrationFiles = files
    .filter(f => f.endsWith('.ts') || f.endsWith('.js'))
    .sort();

  const migrations: MigrationFile[] = [];

  for (const file of migrationFiles) {
    const filePath = path.join(MIGRATIONS_DIR, file);
    const migration = await import(filePath);
    migrations.push({
      name: file.replace(/\.(ts|js)$/, ''),
      up: migration.up,
      down: migration.down,
    });
  }

  return migrations;
}

async function getExecutedMigrations(): Promise<string[]> {
  const executed = await Migration.find().sort({ batch: 1, name: 1 });
  return executed.map(m => m.name);
}

async function getLastBatch(): Promise<number> {
  const last = await Migration.findOne().sort({ batch: -1 });
  return last?.batch || 0;
}

// ==================== COMMANDS ====================

async function runMigrations() {
  log.title('Running Migrations');

  const allMigrations = await loadMigrationFiles();
  const executed = await getExecutedMigrations();
  const pending = allMigrations.filter(m => !executed.includes(m.name));

  if (pending.length === 0) {
    log.success('No pending migrations');
    return;
  }

  const batch = (await getLastBatch()) + 1;
  log.info(`Running ${pending.length} migration(s) in batch ${batch}`);

  for (const migration of pending) {
    try {
      log.dim(`Running: ${migration.name}`);
      await migration.up(mongoose.connection);

      await Migration.create({
        name: migration.name,
        batch,
        executedAt: new Date(),
      });

      log.success(`Migrated: ${migration.name}`);
    } catch (error) {
      log.error(`Failed: ${migration.name}`);
      throw error;
    }
  }

  log.success(`\nCompleted ${pending.length} migration(s)`);
}

async function rollbackMigrations(steps = 1) {
  log.title('Rolling Back Migrations');

  const lastBatch = await getLastBatch();

  if (lastBatch === 0) {
    log.warn('Nothing to rollback');
    return;
  }

  const targetBatch = Math.max(0, lastBatch - steps + 1);
  const toRollback = await Migration.find({ batch: { $gte: targetBatch } }).sort({ batch: -1, name: -1 });

  if (toRollback.length === 0) {
    log.warn('Nothing to rollback');
    return;
  }

  const allMigrations = await loadMigrationFiles();
  const migrationMap = new Map(allMigrations.map(m => [m.name, m]));

  log.info(`Rolling back ${toRollback.length} migration(s)`);

  for (const record of toRollback) {
    const migration = migrationMap.get(record.name);

    if (!migration) {
      log.warn(`Migration file not found: ${record.name}, skipping...`);
      continue;
    }

    try {
      log.dim(`Rolling back: ${record.name}`);
      await migration.down(mongoose.connection);
      await Migration.deleteOne({ _id: record._id });
      log.success(`Rolled back: ${record.name}`);
    } catch (error) {
      log.error(`Failed to rollback: ${record.name}`);
      throw error;
    }
  }

  log.success(`\nRolled back ${toRollback.length} migration(s)`);
}

async function showStatus() {
  log.title('Migration Status');

  const allMigrations = await loadMigrationFiles();
  const executed = await getExecutedMigrations();

  console.log('');
  console.log(`${'Migration'.padEnd(40)} ${'Status'.padEnd(10)} Batch`);
  console.log('-'.repeat(60));

  for (const migration of allMigrations) {
    const isExecuted = executed.includes(migration.name);
    const record = isExecuted
      ? await Migration.findOne({ name: migration.name })
      : null;

    const status = isExecuted
      ? `${colors.green}Ran${colors.reset}`
      : `${colors.yellow}Pending${colors.reset}`;

    const batch = record?.batch || '-';

    console.log(`${migration.name.padEnd(40)} ${status.padEnd(19)} ${batch}`);
  }

  console.log('');
}

async function createMigration(name: string) {
  // Ensure migrations directory exists
  await fs.mkdir(MIGRATIONS_DIR, { recursive: true });

  const timestamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  const filename = `${timestamp}_${name}.ts`;
  const filepath = path.join(MIGRATIONS_DIR, filename);

  const template = `// migrations/${filename}

import { Connection } from 'mongoose';

/**
 * Migration: ${name}
 * Created: ${new Date().toISOString()}
 */

export async function up(db: Connection): Promise<void> {
  // Write your migration here
  // Example:
  // await db.collection('users').updateMany({}, { $set: { newField: 'default' } });
}

export async function down(db: Connection): Promise<void> {
  // Write your rollback here
  // Example:
  // await db.collection('users').updateMany({}, { $unset: { newField: '' } });
}
`;

  await fs.writeFile(filepath, template);
  log.success(`Created migration: ${filename}`);
  log.dim(`Path: ${filepath}`);
}

// ==================== MAIN ====================

async function main() {
  console.log('\n🔄 SuperApp Migration Runner\n');

  // Parse args
  const args = process.argv.slice(2);
  const showStatusFlag = args.includes('--status');
  const rollbackArg = args.find(a => a.startsWith('--rollback'));
  const createArg = args.find(a => a.startsWith('--create='));

  try {
    // Handle create (no DB connection needed)
    if (createArg) {
      const name = createArg.split('=')[1];
      if (!name) {
        log.error('Please provide a migration name: --create=migration_name');
        process.exit(1);
      }
      await createMigration(name);
      return;
    }

    // Connect to MongoDB
    log.info('Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI);
    log.success('Connected to MongoDB');

    // Execute command
    if (showStatusFlag) {
      await showStatus();
    } else if (rollbackArg) {
      const steps = rollbackArg.includes('=')
        ? parseInt(rollbackArg.split('=')[1], 10)
        : 1;
      await rollbackMigrations(steps);
    } else {
      await runMigrations();
    }
  } catch (error) {
    log.error(`Migration failed: ${error}`);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
  }
}

main();
