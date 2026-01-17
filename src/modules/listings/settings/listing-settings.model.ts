// settings/listing-settings.model.ts
import mongoose, { Schema, Document, Model } from 'mongoose';

export interface ISellerProfile {
  storeName?: string;
  description?: string;
  isVerified: boolean;
}

export interface IContactSettings {
  showPhone: boolean;
  alternativePhone?: string;
  whatsappEnabled: boolean;
}

export interface IDefaultLocation {
  coordinates?: [number, number];
  city?: string;
  district?: string;
}

export interface ISavedSearch {
  _id?: mongoose.Types.ObjectId;
  name: string;
  query?: string;
  filters: Record<string, unknown>;
  notificationsEnabled: boolean;
  createdAt: Date;
}

export interface IListingSettings {
  userId: mongoose.Types.ObjectId;
  sellerProfile: ISellerProfile;
  contact: IContactSettings;
  defaultLocation: IDefaultLocation;
  savedSearches: ISavedSearch[];
  createdAt: Date;
  updatedAt: Date;
}

export interface IListingSettingsDocument extends IListingSettings, Document {
  addSavedSearch(search: Omit<ISavedSearch, '_id' | 'createdAt'>): Promise<ISavedSearch>;
  removeSavedSearch(searchId: string): Promise<boolean>;
}

export interface IListingSettingsModel extends Model<IListingSettingsDocument> {
  findByUserId(userId: string): Promise<IListingSettingsDocument | null>;
  getOrCreate(userId: string): Promise<IListingSettingsDocument>;
}

const SellerProfileSchema = new Schema(
  {
    storeName: { type: String, maxlength: 100 },
    description: { type: String, maxlength: 500 },
    isVerified: { type: Boolean, default: false },
  },
  { _id: false }
);

const ContactSettingsSchema = new Schema(
  {
    showPhone: { type: Boolean, default: true },
    alternativePhone: { type: String, maxlength: 20 },
    whatsappEnabled: { type: Boolean, default: false },
  },
  { _id: false }
);

const DefaultLocationSchema = new Schema(
  {
    coordinates: {
      type: [Number],
      validate: {
        validator: (v: number[] | undefined) =>
          !v || (v.length === 2 && v[0] >= -180 && v[0] <= 180 && v[1] >= -90 && v[1] <= 90),
        message: 'Invalid coordinates',
      },
    },
    city: { type: String, maxlength: 100 },
    district: { type: String, maxlength: 100 },
  },
  { _id: false }
);

const SavedSearchSchema = new Schema(
  {
    name: { type: String, required: true, maxlength: 100 },
    query: { type: String, maxlength: 200 },
    filters: { type: Schema.Types.Mixed, default: {} },
    notificationsEnabled: { type: Boolean, default: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const ListingSettingsSchema = new Schema<IListingSettingsDocument, IListingSettingsModel>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    sellerProfile: {
      type: SellerProfileSchema,
      default: () => ({}),
    },
    contact: {
      type: ContactSettingsSchema,
      default: () => ({}),
    },
    defaultLocation: {
      type: DefaultLocationSchema,
      default: () => ({}),
    },
    savedSearches: {
      type: [SavedSearchSchema],
      default: [],
      validate: {
        validator: (v: ISavedSearch[]) => v.length <= 20,
        message: 'Maximum 20 saved searches allowed',
      },
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// ==================== INDEXES ====================
ListingSettingsSchema.index({ userId: 1 }, { unique: true });

// ==================== METHODS ====================
ListingSettingsSchema.methods.addSavedSearch = async function (
  search: Omit<ISavedSearch, '_id' | 'createdAt'>
): Promise<ISavedSearch> {
  if (this.savedSearches.length >= 20) {
    throw new Error('Maximum saved searches limit reached');
  }

  const newSearch: ISavedSearch = {
    ...search,
    createdAt: new Date(),
  };

  this.savedSearches.push(newSearch);
  await this.save();

  return this.savedSearches[this.savedSearches.length - 1];
};

ListingSettingsSchema.methods.removeSavedSearch = async function (
  searchId: string
): Promise<boolean> {
  const initialLength = this.savedSearches.length;
  this.savedSearches = this.savedSearches.filter(
    (s: ISavedSearch) => s._id?.toString() !== searchId
  );

  if (this.savedSearches.length === initialLength) {
    return false;
  }

  await this.save();
  return true;
};

// ==================== STATICS ====================
ListingSettingsSchema.statics.findByUserId = async function (
  userId: string
): Promise<IListingSettingsDocument | null> {
  return this.findOne({ userId: new mongoose.Types.ObjectId(userId) });
};

ListingSettingsSchema.statics.getOrCreate = async function (
  userId: string
): Promise<IListingSettingsDocument> {
  let settings = await this.findOne({ userId: new mongoose.Types.ObjectId(userId) });

  if (!settings) {
    settings = new this({ userId: new mongoose.Types.ObjectId(userId) });
    await settings.save();
  }

  return settings;
};

export const ListingSettings = mongoose.model<IListingSettingsDocument, IListingSettingsModel>(
  'ListingSettings',
  ListingSettingsSchema
);
