// favorites/favorites.model.ts
import mongoose, { Schema, Document, Model } from 'mongoose';

export interface IListingFavorite {
  userId: mongoose.Types.ObjectId;
  listingId: mongoose.Types.ObjectId;
  createdAt: Date;
}

export interface IListingFavoriteDocument extends IListingFavorite, Document {}

export interface IListingFavoriteModel extends Model<IListingFavoriteDocument> {
  findByUser(userId: string, limit?: number, offset?: number): Promise<IListingFavoriteDocument[]>;
  isFavorited(userId: string, listingId: string): Promise<boolean>;
  countByUser(userId: string): Promise<number>;
}

const ListingFavoriteSchema = new Schema<IListingFavoriteDocument, IListingFavoriteModel>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    listingId: {
      type: Schema.Types.ObjectId,
      ref: 'Listing',
      required: true,
      index: true,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// ==================== INDEXES ====================
// Compound unique index to prevent duplicates
ListingFavoriteSchema.index({ userId: 1, listingId: 1 }, { unique: true });
// For listing favorites queries
ListingFavoriteSchema.index({ userId: 1, createdAt: -1 });

// ==================== VIRTUALS ====================
ListingFavoriteSchema.virtual('listing', {
  ref: 'Listing',
  localField: 'listingId',
  foreignField: '_id',
  justOne: true,
});

ListingFavoriteSchema.virtual('user', {
  ref: 'User',
  localField: 'userId',
  foreignField: '_id',
  justOne: true,
});

// ==================== STATICS ====================
ListingFavoriteSchema.statics.findByUser = async function (
  userId: string,
  limit = 20,
  offset = 0
): Promise<IListingFavoriteDocument[]> {
  return this.find({ userId: new mongoose.Types.ObjectId(userId) })
    .sort({ createdAt: -1 })
    .skip(offset)
    .limit(limit)
    .populate({
      path: 'listing',
      match: { status: 'active' },
      populate: {
        path: 'sellerId',
        select: 'username avatar isVerified',
      },
    });
};

ListingFavoriteSchema.statics.isFavorited = async function (
  userId: string,
  listingId: string
): Promise<boolean> {
  const count = await this.countDocuments({
    userId: new mongoose.Types.ObjectId(userId),
    listingId: new mongoose.Types.ObjectId(listingId),
  });
  return count > 0;
};

ListingFavoriteSchema.statics.countByUser = async function (userId: string): Promise<number> {
  return this.countDocuments({ userId: new mongoose.Types.ObjectId(userId) });
};

export const ListingFavorite = mongoose.model<IListingFavoriteDocument, IListingFavoriteModel>(
  'ListingFavorite',
  ListingFavoriteSchema
);
