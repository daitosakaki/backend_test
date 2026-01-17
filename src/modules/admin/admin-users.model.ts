// backend/src/modules/admin/admin-users.model.ts

/**
 * Admin Users Model
 * Mongoose model for admin panel users
 */

import mongoose, { Schema, Document, Model, Types } from 'mongoose';
import bcrypt from 'bcrypt';
import { IAdminUser, AdminRole, AdminStatus, ROLE_PERMISSIONS } from './admin.types.js';

// ==================== DOCUMENT INTERFACE ====================

export interface AdminUserDocument extends Omit<IAdminUser, '_id'>, Document {
  _id: Types.ObjectId;
  comparePassword(candidatePassword: string): Promise<boolean>;
  hasPermission(permission: string): boolean;
  hasAnyPermission(permissions: string[]): boolean;
  hasAllPermissions(permissions: string[]): boolean;
}

// ==================== MODEL INTERFACE ====================

export interface AdminUserModel extends Model<AdminUserDocument> {
  findByEmail(email: string): Promise<AdminUserDocument | null>;
  findActiveAdmins(): Promise<AdminUserDocument[]>;
  createAdmin(data: {
    email: string;
    password: string;
    name: string;
    role: AdminRole;
    permissions?: string[];
  }): Promise<AdminUserDocument>;
}

// ==================== SCHEMA ====================

const adminUserSchema = new Schema<AdminUserDocument, AdminUserModel>(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    avatar: {
      type: String,
    },
    role: {
      type: String,
      enum: ['super_admin', 'admin', 'moderator', 'support', 'analyst'],
      required: true,
      index: true,
    },
    permissions: {
      type: [String],
      default: [],
    },
    status: {
      type: String,
      enum: ['active', 'suspended'],
      default: 'active',
      index: true,
    },
    lastLoginAt: {
      type: Date,
    },
    lastLoginIp: {
      type: String,
    },
  },
  {
    timestamps: true,
    collection: 'admin_users',
  }
);

// ==================== INDEXES ====================

adminUserSchema.index({ status: 1, role: 1 });

// ==================== INSTANCE METHODS ====================

/**
 * Compare password with stored hash
 */
adminUserSchema.methods.comparePassword = async function (
  candidatePassword: string
): Promise<boolean> {
  const admin = await AdminUser.findById(this._id).select('+passwordHash');
  if (!admin || !admin.passwordHash) return false;
  return bcrypt.compare(candidatePassword, admin.passwordHash);
};

/**
 * Check if admin has specific permission
 */
adminUserSchema.methods.hasPermission = function (permission: string): boolean {
  // Super admin has all permissions
  if (this.role === 'super_admin') return true;

  // Check explicit permissions first
  if (this.permissions.includes(permission)) return true;

  // Check role-based permissions
  const rolePermissions = ROLE_PERMISSIONS[this.role] || [];
  return rolePermissions.includes(permission as any);
};

/**
 * Check if admin has any of the specified permissions
 */
adminUserSchema.methods.hasAnyPermission = function (permissions: string[]): boolean {
  return permissions.some((p) => this.hasPermission(p));
};

/**
 * Check if admin has all of the specified permissions
 */
adminUserSchema.methods.hasAllPermissions = function (permissions: string[]): boolean {
  return permissions.every((p) => this.hasPermission(p));
};

// ==================== STATIC METHODS ====================

/**
 * Find admin by email
 */
adminUserSchema.statics.findByEmail = function (
  email: string
): Promise<AdminUserDocument | null> {
  return this.findOne({ email: email.toLowerCase() });
};

/**
 * Find all active admins
 */
adminUserSchema.statics.findActiveAdmins = function (): Promise<AdminUserDocument[]> {
  return this.find({ status: 'active' }).sort({ role: 1, name: 1 });
};

/**
 * Create new admin
 */
adminUserSchema.statics.createAdmin = async function (data: {
  email: string;
  password: string;
  name: string;
  role: AdminRole;
  permissions?: string[];
}): Promise<AdminUserDocument> {
  const passwordHash = await bcrypt.hash(data.password, 12);

  return this.create({
    email: data.email.toLowerCase(),
    passwordHash,
    name: data.name,
    role: data.role,
    permissions: data.permissions || [],
    status: 'active',
  });
};

// ==================== MIDDLEWARE ====================

/**
 * Hash password before save if modified
 */
adminUserSchema.pre('save', async function (next) {
  // Only hash if password is modified and not already hashed
  if (this.isModified('passwordHash') && !this.passwordHash.startsWith('$2')) {
    this.passwordHash = await bcrypt.hash(this.passwordHash, 12);
  }
  next();
});

// ==================== MODEL EXPORT ====================

export const AdminUser = mongoose.model<AdminUserDocument, AdminUserModel>(
  'AdminUser',
  adminUserSchema
);
