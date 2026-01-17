// scripts/seed.ts

/**
 * Database Seeder
 * Populates the database with initial/test data
 *
 * Usage:
 *   npm run seed              # Run all seeders
 *   npm run seed -- --clean   # Clean and reseed
 *   npm run seed -- --only=users,categories  # Seed specific collections
 */

import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import 'dotenv/config';

// ==================== CONFIG ====================

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/superapp';
const BCRYPT_ROUNDS = 12;

// ==================== COLORS ====================

const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
  dim: '\x1b[2m',
};

const log = {
  info: (msg: string) => console.log(`${colors.cyan}ℹ${colors.reset} ${msg}`),
  success: (msg: string) => console.log(`${colors.green}✓${colors.reset} ${msg}`),
  error: (msg: string) => console.log(`${colors.red}✗${colors.reset} ${msg}`),
  warn: (msg: string) => console.log(`${colors.yellow}⚠${colors.reset} ${msg}`),
  dim: (msg: string) => console.log(`${colors.dim}  ${msg}${colors.reset}`),
};

// ==================== SCHEMAS ====================

// Inline schemas to avoid import issues
const userSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true },
  email: { type: String, required: true, unique: true },
  passwordHash: { type: String, required: true },
  displayName: { type: String, required: true },
  avatar: String,
  bio: String,
  isPrivate: { type: Boolean, default: false },
  isVerified: { type: Boolean, default: false },
  role: { type: String, enum: ['user', 'admin', 'superadmin'], default: 'user' },
  stats: {
    postsCount: { type: Number, default: 0 },
    followersCount: { type: Number, default: 0 },
    followingCount: { type: Number, default: 0 },
    likesCount: { type: Number, default: 0 },
  },
  subscription: {
    plan: { type: String, enum: ['free', 'premium', 'business'], default: 'free' },
  },
  status: { type: String, enum: ['active', 'suspended', 'banned', 'deleted'], default: 'active' },
  verification: {
    email: { type: Boolean, default: false },
    phone: { type: Boolean, default: false },
    identity: { type: Boolean, default: false },
  },
  modules: {
    dating: { type: Boolean, default: false },
    listings: { type: Boolean, default: false },
  },
}, { timestamps: true });

const categorySchema = new mongoose.Schema({
  name: { type: String, required: true },
  slug: { type: String, required: true, unique: true },
  description: String,
  icon: String,
  parent: { type: mongoose.Schema.Types.ObjectId, ref: 'Category' },
  order: { type: Number, default: 0 },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

const featureFlagSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  description: String,
  enabled: { type: Boolean, default: false },
  rolloutPercentage: { type: Number, default: 0 },
  conditions: mongoose.Schema.Types.Mixed,
}, { timestamps: true });

// ==================== MODELS ====================

const User = mongoose.model('User', userSchema);
const Category = mongoose.model('Category', categorySchema);
const FeatureFlag = mongoose.model('FeatureFlag', featureFlagSchema);

// ==================== SEED DATA ====================

const seedUsers = async () => {
  log.info('Seeding users...');

  const password = await bcrypt.hash('Password123!', BCRYPT_ROUNDS);

  const users = [
    {
      username: 'admin',
      email: 'admin@superapp.com',
      passwordHash: password,
      displayName: 'Admin User',
      role: 'superadmin',
      isVerified: true,
      verification: { email: true, phone: true, identity: true },
      bio: 'Platform administrator',
    },
    {
      username: 'moderator',
      email: 'mod@superapp.com',
      passwordHash: password,
      displayName: 'Moderator',
      role: 'admin',
      isVerified: true,
      verification: { email: true, phone: false, identity: false },
      bio: 'Content moderator',
    },
    {
      username: 'testuser',
      email: 'test@superapp.com',
      passwordHash: password,
      displayName: 'Test User',
      role: 'user',
      isVerified: false,
      bio: 'Just a test account',
    },
    {
      username: 'johndoe',
      email: 'john@example.com',
      passwordHash: password,
      displayName: 'John Doe',
      role: 'user',
      isVerified: true,
      verification: { email: true },
      bio: 'Software developer & coffee lover ☕',
      subscription: { plan: 'premium' },
    },
    {
      username: 'janedoe',
      email: 'jane@example.com',
      passwordHash: password,
      displayName: 'Jane Doe',
      role: 'user',
      isVerified: true,
      verification: { email: true },
      bio: 'Designer & creative enthusiast 🎨',
    },
  ];

  for (const userData of users) {
    await User.findOneAndUpdate(
      { email: userData.email },
      userData,
      { upsert: true, new: true }
    );
  }

  log.success(`Seeded ${users.length} users`);
  log.dim('Default password: Password123!');
};

const seedCategories = async () => {
  log.info('Seeding categories...');

  const categories = [
    // Main categories
    { name: 'Electronics', slug: 'electronics', icon: '📱', order: 1 },
    { name: 'Vehicles', slug: 'vehicles', icon: '🚗', order: 2 },
    { name: 'Real Estate', slug: 'real-estate', icon: '🏠', order: 3 },
    { name: 'Fashion', slug: 'fashion', icon: '👕', order: 4 },
    { name: 'Home & Garden', slug: 'home-garden', icon: '🏡', order: 5 },
    { name: 'Services', slug: 'services', icon: '🔧', order: 6 },
    { name: 'Jobs', slug: 'jobs', icon: '💼', order: 7 },
    { name: 'Other', slug: 'other', icon: '📦', order: 99 },
  ];

  // Insert main categories
  const mainCats: Record<string, mongoose.Types.ObjectId> = {};
  for (const cat of categories) {
    const result = await Category.findOneAndUpdate(
      { slug: cat.slug },
      cat,
      { upsert: true, new: true }
    );
    mainCats[cat.slug] = result._id as mongoose.Types.ObjectId;
  }

  // Subcategories
  const subcategories = [
    { name: 'Phones', slug: 'phones', parent: mainCats['electronics'], order: 1 },
    { name: 'Computers', slug: 'computers', parent: mainCats['electronics'], order: 2 },
    { name: 'Tablets', slug: 'tablets', parent: mainCats['electronics'], order: 3 },
    { name: 'TVs', slug: 'tvs', parent: mainCats['electronics'], order: 4 },
    { name: 'Cars', slug: 'cars', parent: mainCats['vehicles'], order: 1 },
    { name: 'Motorcycles', slug: 'motorcycles', parent: mainCats['vehicles'], order: 2 },
    { name: 'Apartments', slug: 'apartments', parent: mainCats['real-estate'], order: 1 },
    { name: 'Houses', slug: 'houses', parent: mainCats['real-estate'], order: 2 },
    { name: 'Land', slug: 'land', parent: mainCats['real-estate'], order: 3 },
  ];

  for (const subcat of subcategories) {
    await Category.findOneAndUpdate(
      { slug: subcat.slug },
      subcat,
      { upsert: true, new: true }
    );
  }

  log.success(`Seeded ${categories.length + subcategories.length} categories`);
};

const seedFeatureFlags = async () => {
  log.info('Seeding feature flags...');

  const flags = [
    {
      key: 'dating_module',
      name: 'Dating Module',
      description: 'Enable dating features for users',
      enabled: false,
      rolloutPercentage: 0,
    },
    {
      key: 'listings_module',
      name: 'Listings Module',
      description: 'Enable marketplace listings',
      enabled: false,
      rolloutPercentage: 0,
    },
    {
      key: 'video_posts',
      name: 'Video Posts',
      description: 'Allow users to upload video posts',
      enabled: true,
      rolloutPercentage: 100,
    },
    {
      key: 'voice_messages',
      name: 'Voice Messages',
      description: 'Enable voice messages in chat',
      enabled: true,
      rolloutPercentage: 100,
    },
    {
      key: 'stories',
      name: 'Stories',
      description: '24-hour disappearing stories',
      enabled: false,
      rolloutPercentage: 0,
    },
    {
      key: 'premium_features',
      name: 'Premium Features',
      description: 'Unlock premium-only features',
      enabled: true,
      rolloutPercentage: 100,
    },
    {
      key: 'ai_moderation',
      name: 'AI Content Moderation',
      description: 'Use AI to auto-moderate content',
      enabled: false,
      rolloutPercentage: 0,
    },
    {
      key: 'push_notifications',
      name: 'Push Notifications',
      description: 'Enable push notification delivery',
      enabled: true,
      rolloutPercentage: 100,
    },
  ];

  for (const flag of flags) {
    await FeatureFlag.findOneAndUpdate(
      { key: flag.key },
      flag,
      { upsert: true, new: true }
    );
  }

  log.success(`Seeded ${flags.length} feature flags`);
};

// ==================== MAIN ====================

const cleanDatabase = async () => {
  log.warn('Cleaning database...');

  const collections = ['users', 'categories', 'featureflags'];
  for (const name of collections) {
    try {
      await mongoose.connection.db?.dropCollection(name);
      log.dim(`Dropped ${name}`);
    } catch {
      // Collection might not exist
    }
  }

  log.success('Database cleaned');
};

const main = async () => {
  console.log('\n🌱 SuperApp Database Seeder\n');

  // Parse args
  const args = process.argv.slice(2);
  const shouldClean = args.includes('--clean');
  const onlyArg = args.find(a => a.startsWith('--only='));
  const only = onlyArg ? onlyArg.split('=')[1].split(',') : null;

  try {
    // Connect to MongoDB
    log.info(`Connecting to MongoDB...`);
    await mongoose.connect(MONGODB_URI);
    log.success('Connected to MongoDB');

    // Clean if requested
    if (shouldClean) {
      await cleanDatabase();
    }

    // Run seeders
    const seeders: Record<string, () => Promise<void>> = {
      users: seedUsers,
      categories: seedCategories,
      featureflags: seedFeatureFlags,
    };

    for (const [name, seeder] of Object.entries(seeders)) {
      if (!only || only.includes(name)) {
        await seeder();
      }
    }

    console.log('\n✨ Seeding completed!\n');
  } catch (error) {
    log.error(`Seeding failed: ${error}`);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
  }
};

main();
