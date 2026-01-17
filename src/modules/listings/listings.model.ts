// listings.model.ts
import mongoose, { Schema, Document, Model } from 'mongoose';
import {
  IListing,
  ListingStatus,
  ModerationStatus,
  PriceType,
  PromotionType,
  MediaType,
} from './listings.types.js';

export interface IListingDocument extends Omit<IListing, '_id'>, Document {
  incrementViews(): Promise<void>;
  incrementFavorites(delta: number): Promise<void>;
}

export interface IListingModel extends Model<IListingDocument> {
  findActiveByCategory(categoryPath: string, limit?: number): Promise<IListingDocument[]>;
  findBySeller(sellerId: string): Promise<IListingDocument[]>;
  searchListings(query: string, filters?: Record<string, unknown>): Promise<IListingDocument[]>;
}

const ListingMediaSchema = new Schema(
  {
    type: {
      type: String,
      enum: Object.values(MediaType),
      default: MediaType.IMAGE,
    },
    url: { type: String, required: true },
    thumbnailUrl: { type: String },
    order: { type: Number, default: 0 },
    isMain: { type: Boolean, default: false },
  },
  { _id: false }
);

const ListingLocationSchema = new Schema(
  {
    type: {
      type: String,
      enum: ['Point'],
      default: 'Point',
    },
    coordinates: {
      type: [Number],
      required: true,
      validate: {
        validator: (v: number[]) =>
          v.length === 2 &&
          v[0] >= -180 && v[0] <= 180 && // longitude
          v[1] >= -90 && v[1] <= 90,     // latitude
        message: 'Invalid coordinates',
      },
    },
    city: { type: String, required: true },
    district: { type: String },
    neighborhood: { type: String },
  },
  { _id: false }
);

const ListingPriceSchema = new Schema(
  {
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'TRY' },
    isNegotiable: { type: Boolean, default: false },
    priceType: {
      type: String,
      enum: Object.values(PriceType),
      default: PriceType.FIXED,
    },
  },
  { _id: false }
);

const ListingCategorySchema = new Schema(
  {
    main: { type: String, required: true },
    sub: { type: String },
    path: { type: String, required: true },
  },
  { _id: false }
);

const ListingContactSchema = new Schema(
  {
    showPhone: { type: Boolean, default: true },
    phone: { type: String },
    whatsapp: { type: Boolean, default: false },
  },
  { _id: false }
);

const ListingStatsSchema = new Schema(
  {
    viewsCount: { type: Number, default: 0 },
    favoritesCount: { type: Number, default: 0 },
    messagesCount: { type: Number, default: 0 },
  },
  { _id: false }
);

const ListingPromotionSchema = new Schema(
  {
    isPromoted: { type: Boolean, default: false },
    promotedUntil: { type: Date },
    promotionType: {
      type: String,
      enum: Object.values(PromotionType),
    },
  },
  { _id: false }
);

const ListingSchema = new Schema<IListingDocument, IListingModel>(
  {
    sellerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    category: {
      type: ListingCategorySchema,
      required: true,
    },
    title: {
      type: String,
      required: true,
      maxlength: 100,
      trim: true,
    },
    description: {
      type: String,
      required: true,
      maxlength: 5000,
      trim: true,
    },
    price: {
      type: ListingPriceSchema,
      required: true,
    },
    media: {
      type: [ListingMediaSchema],
      validate: {
        validator: (v: unknown[]) => v.length <= 20,
        message: 'Maximum 20 media items allowed',
      },
    },
    location: {
      type: ListingLocationSchema,
      required: true,
    },
    attributes: {
      type: Map,
      of: Schema.Types.Mixed,
      default: new Map(),
    },
    contact: {
      type: ListingContactSchema,
      default: () => ({}),
    },
    stats: {
      type: ListingStatsSchema,
      default: () => ({}),
    },
    promotion: {
      type: ListingPromotionSchema,
      default: () => ({}),
    },
    status: {
      type: String,
      enum: Object.values(ListingStatus),
      default: ListingStatus.ACTIVE,
      index: true,
    },
    moderationStatus: {
      type: String,
      enum: Object.values(ModerationStatus),
      default: ModerationStatus.PENDING,
    },
    expiresAt: {
      type: Date,
      index: true,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// ==================== INDEXES ====================
ListingSchema.index({ 'category.path': 1, status: 1, createdAt: -1 });
ListingSchema.index({ sellerId: 1, status: 1, createdAt: -1 });
ListingSchema.index({ location: '2dsphere' });
ListingSchema.index({ status: 1, 'promotion.isPromoted': -1, createdAt: -1 });
ListingSchema.index({ 'price.amount': 1 });
ListingSchema.index({ title: 'text', description: 'text' });
ListingSchema.index({ 'location.city': 1, 'location.district': 1 });

// ==================== METHODS ====================
ListingSchema.methods.incrementViews = async function (): Promise<void> {
  await this.updateOne({ $inc: { 'stats.viewsCount': 1 } });
};

ListingSchema.methods.incrementFavorites = async function (delta: number): Promise<void> {
  await this.updateOne({ $inc: { 'stats.favoritesCount': delta } });
};

// ==================== STATICS ====================
ListingSchema.statics.findActiveByCategory = async function (
  categoryPath: string,
  limit = 20
): Promise<IListingDocument[]> {
  return this.find({
    'category.path': { $regex: `^${categoryPath}` },
    status: ListingStatus.ACTIVE,
    moderationStatus: ModerationStatus.APPROVED,
  })
    .sort({ 'promotion.isPromoted': -1, createdAt: -1 })
    .limit(limit)
    .populate('sellerId', 'username avatar isVerified');
};

ListingSchema.statics.findBySeller = async function (
  sellerId: string
): Promise<IListingDocument[]> {
  return this.find({ sellerId, status: { $ne: ListingStatus.DELETED } })
    .sort({ createdAt: -1 });
};

ListingSchema.statics.searchListings = async function (
  query: string,
  filters: Record<string, unknown> = {}
): Promise<IListingDocument[]> {
  const searchQuery: Record<string, unknown> = {
    $text: { $search: query },
    status: ListingStatus.ACTIVE,
    moderationStatus: ModerationStatus.APPROVED,
    ...filters,
  };

  return this.find(searchQuery, { score: { $meta: 'textScore' } })
    .sort({ score: { $meta: 'textScore' }, 'promotion.isPromoted': -1 })
    .limit(50);
};

// ==================== VIRTUALS ====================
ListingSchema.virtual('seller', {
  ref: 'User',
  localField: 'sellerId',
  foreignField: '_id',
  justOne: true,
});

// ==================== MIDDLEWARES ====================
ListingSchema.pre('save', function (next) {
  // Set expiration date if not set (30 days default)
  if (!this.expiresAt) {
    this.expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  }

  // Ensure at least one media is marked as main
  if (this.media.length > 0 && !this.media.some((m) => m.isMain)) {
    this.media[0].isMain = true;
  }

  // Parse category path
  if (this.category.path) {
    const parts = this.category.path.split('/');
    this.category.main = parts[0] || '';
    this.category.sub = parts[1] || undefined;
  }

  next();
});

export const Listing = mongoose.model<IListingDocument, IListingModel>('Listing', ListingSchema);
