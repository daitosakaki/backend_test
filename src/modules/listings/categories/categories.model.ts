// categories/categories.model.ts
import mongoose, { Schema, Document, Model } from 'mongoose';

export enum AttributeType {
  TEXT = 'text',
  NUMBER = 'number',
  SELECT = 'select',
  MULTISELECT = 'multiselect',
  BOOLEAN = 'boolean',
}

export interface ICategoryAttribute {
  key: string;
  label: {
    tr: string;
    en: string;
  };
  type: AttributeType;
  options?: string[];
  required: boolean;
  filterable: boolean;
  order: number;
}

export interface ICategory {
  slug: string;
  name: {
    tr: string;
    en: string;
  };
  parentId?: mongoose.Types.ObjectId;
  path: string;
  level: number;
  icon?: string;
  order: number;
  attributes: ICategoryAttribute[];
  isActive: boolean;
  listingsCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface ICategoryDocument extends ICategory, Document {
  getChildren(): Promise<ICategoryDocument[]>;
}

export interface ICategoryModel extends Model<ICategoryDocument> {
  findByPath(path: string): Promise<ICategoryDocument | null>;
  findActiveCategories(): Promise<ICategoryDocument[]>;
  getTree(): Promise<ICategoryDocument[]>;
  incrementListingsCount(slug: string, delta: number): Promise<void>;
}

const CategoryAttributeSchema = new Schema(
  {
    key: { type: String, required: true },
    label: {
      tr: { type: String, required: true },
      en: { type: String, required: true },
    },
    type: {
      type: String,
      enum: Object.values(AttributeType),
      default: AttributeType.TEXT,
    },
    options: [String],
    required: { type: Boolean, default: false },
    filterable: { type: Boolean, default: false },
    order: { type: Number, default: 0 },
  },
  { _id: false }
);

const CategorySchema = new Schema<ICategoryDocument, ICategoryModel>(
  {
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    name: {
      tr: { type: String, required: true },
      en: { type: String, required: true },
    },
    parentId: {
      type: Schema.Types.ObjectId,
      ref: 'ListingCategory',
      default: null,
    },
    path: {
      type: String,
      required: true,
      index: true,
    },
    level: {
      type: Number,
      default: 0,
      min: 0,
      max: 3,
    },
    icon: { type: String },
    order: { type: Number, default: 0 },
    attributes: {
      type: [CategoryAttributeSchema],
      default: [],
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    listingsCount: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// ==================== INDEXES ====================
CategorySchema.index({ slug: 1 }, { unique: true });
CategorySchema.index({ parentId: 1, order: 1 });
CategorySchema.index({ path: 1 });

// ==================== VIRTUALS ====================
CategorySchema.virtual('children', {
  ref: 'ListingCategory',
  localField: '_id',
  foreignField: 'parentId',
});

// ==================== METHODS ====================
CategorySchema.methods.getChildren = async function (): Promise<ICategoryDocument[]> {
  return ListingCategory.find({ parentId: this._id, isActive: true }).sort({ order: 1 });
};

// ==================== STATICS ====================
CategorySchema.statics.findByPath = async function (
  path: string
): Promise<ICategoryDocument | null> {
  return this.findOne({ path, isActive: true });
};

CategorySchema.statics.findActiveCategories = async function (): Promise<ICategoryDocument[]> {
  return this.find({ isActive: true }).sort({ order: 1 });
};

CategorySchema.statics.getTree = async function (): Promise<ICategoryDocument[]> {
  return this.find({ parentId: null, isActive: true })
    .sort({ order: 1 })
    .populate({
      path: 'children',
      match: { isActive: true },
      options: { sort: { order: 1 } },
      populate: {
        path: 'children',
        match: { isActive: true },
        options: { sort: { order: 1 } },
      },
    });
};

CategorySchema.statics.incrementListingsCount = async function (
  slug: string,
  delta: number
): Promise<void> {
  await this.updateOne({ slug }, { $inc: { listingsCount: delta } });
};

// ==================== MIDDLEWARES ====================
CategorySchema.pre('save', function (next) {
  // Auto-generate path based on parent
  if (this.isModified('parentId') || this.isModified('slug')) {
    // Path will be set by service based on parent
  }
  next();
});

export const ListingCategory = mongoose.model<ICategoryDocument, ICategoryModel>(
  'ListingCategory',
  CategorySchema
);
