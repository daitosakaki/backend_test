// categories/categories.service.ts
import { Types } from 'mongoose';
import { ListingCategory, ICategoryDocument, ICategoryAttribute } from './categories.model.js';
import { CacheService } from '../../../shared/cache/cache.service.js';
import { AppError } from '../../../shared/errors/app-error.js';

export interface CategoryResponse {
  id: string;
  slug: string;
  name: {
    tr: string;
    en: string;
  };
  path: string;
  level: number;
  icon?: string;
  order: number;
  attributes: ICategoryAttribute[];
  listingsCount: number;
  children?: CategoryResponse[];
}

export interface CreateCategoryDto {
  slug: string;
  name: {
    tr: string;
    en: string;
  };
  parentSlug?: string;
  icon?: string;
  order?: number;
  attributes?: ICategoryAttribute[];
}

export class CategoriesService {
  private readonly CACHE_TTL = 3600; // 1 hour
  private readonly CACHE_KEY_TREE = 'categories:tree';
  private readonly CACHE_KEY_ALL = 'categories:all';
  private readonly CACHE_PREFIX = 'category:';

  constructor(private readonly cacheService: CacheService) {}

  // ==================== GET ALL CATEGORIES ====================
  async getAllCategories(): Promise<CategoryResponse[]> {
    // Try cache first
    const cached = await this.cacheService.get<CategoryResponse[]>(this.CACHE_KEY_ALL);
    if (cached) {
      return cached;
    }

    const categories = await ListingCategory.find({ isActive: true }).sort({
      level: 1,
      order: 1,
    });

    const response = categories.map((cat) => this.toResponse(cat));

    // Cache the result
    await this.cacheService.set(this.CACHE_KEY_ALL, response, this.CACHE_TTL);

    return response;
  }

  // ==================== GET CATEGORY TREE ====================
  async getCategoryTree(): Promise<CategoryResponse[]> {
    // Try cache first
    const cached = await this.cacheService.get<CategoryResponse[]>(this.CACHE_KEY_TREE);
    if (cached) {
      return cached;
    }

    const tree = await ListingCategory.getTree();
    const response = tree.map((cat) => this.toResponseWithChildren(cat));

    // Cache the result
    await this.cacheService.set(this.CACHE_KEY_TREE, response, this.CACHE_TTL);

    return response;
  }

  // ==================== GET CATEGORY BY SLUG ====================
  async getCategoryBySlug(slug: string): Promise<CategoryResponse> {
    const cacheKey = `${this.CACHE_PREFIX}${slug}`;
    const cached = await this.cacheService.get<CategoryResponse>(cacheKey);

    if (cached) {
      return cached;
    }

    const category = await ListingCategory.findOne({ slug, isActive: true }).populate({
      path: 'children',
      match: { isActive: true },
      options: { sort: { order: 1 } },
    });

    if (!category) {
      throw new AppError('Category not found', 404);
    }

    const response = this.toResponseWithChildren(category);
    await this.cacheService.set(cacheKey, response, this.CACHE_TTL);

    return response;
  }

  // ==================== GET CATEGORY BY PATH ====================
  async getCategoryByPath(path: string): Promise<CategoryResponse> {
    const category = await ListingCategory.findByPath(path);

    if (!category) {
      throw new AppError('Category not found', 404);
    }

    return this.toResponse(category);
  }

  // ==================== GET CATEGORY ATTRIBUTES ====================
  async getCategoryAttributes(slug: string): Promise<ICategoryAttribute[]> {
    const category = await ListingCategory.findOne({ slug, isActive: true });

    if (!category) {
      throw new AppError('Category not found', 404);
    }

    // Get parent attributes too (inherited)
    const attributes: ICategoryAttribute[] = [...category.attributes];

    if (category.parentId) {
      const parent = await ListingCategory.findById(category.parentId);
      if (parent) {
        attributes.unshift(...parent.attributes);

        // Get grandparent attributes if exists
        if (parent.parentId) {
          const grandparent = await ListingCategory.findById(parent.parentId);
          if (grandparent) {
            attributes.unshift(...grandparent.attributes);
          }
        }
      }
    }

    // Remove duplicates by key, keeping the most specific (child) version
    const uniqueAttributes = Array.from(
      new Map(attributes.map((attr) => [attr.key, attr])).values()
    );

    return uniqueAttributes.sort((a, b) => a.order - b.order);
  }

  // ==================== CREATE CATEGORY (Admin) ====================
  async createCategory(dto: CreateCategoryDto): Promise<CategoryResponse> {
    // Check if slug already exists
    const existing = await ListingCategory.findOne({ slug: dto.slug });
    if (existing) {
      throw new AppError('Category with this slug already exists', 400);
    }

    let parentId: Types.ObjectId | undefined;
    let path = dto.slug;
    let level = 0;

    // Handle parent category
    if (dto.parentSlug) {
      const parent = await ListingCategory.findOne({ slug: dto.parentSlug });
      if (!parent) {
        throw new AppError('Parent category not found', 404);
      }
      parentId = parent._id as Types.ObjectId;
      path = `${parent.path}/${dto.slug}`;
      level = parent.level + 1;

      if (level > 2) {
        throw new AppError('Maximum category depth is 3 levels', 400);
      }
    }

    const category = new ListingCategory({
      slug: dto.slug,
      name: dto.name,
      parentId,
      path,
      level,
      icon: dto.icon,
      order: dto.order || 0,
      attributes: dto.attributes || [],
    });

    await category.save();

    // Invalidate cache
    await this.invalidateCache();

    return this.toResponse(category);
  }

  // ==================== UPDATE CATEGORY (Admin) ====================
  async updateCategory(
    slug: string,
    updates: Partial<CreateCategoryDto>
  ): Promise<CategoryResponse> {
    const category = await ListingCategory.findOne({ slug });

    if (!category) {
      throw new AppError('Category not found', 404);
    }

    if (updates.name) {
      category.name = updates.name;
    }
    if (updates.icon !== undefined) {
      category.icon = updates.icon;
    }
    if (updates.order !== undefined) {
      category.order = updates.order;
    }
    if (updates.attributes) {
      category.attributes = updates.attributes;
    }

    await category.save();

    // Invalidate cache
    await this.invalidateCache();
    await this.cacheService.del(`${this.CACHE_PREFIX}${slug}`);

    return this.toResponse(category);
  }

  // ==================== DELETE CATEGORY (Admin) ====================
  async deleteCategory(slug: string): Promise<void> {
    const category = await ListingCategory.findOne({ slug });

    if (!category) {
      throw new AppError('Category not found', 404);
    }

    // Check if has children
    const children = await ListingCategory.countDocuments({ parentId: category._id });
    if (children > 0) {
      throw new AppError('Cannot delete category with subcategories', 400);
    }

    // Check if has listings
    if (category.listingsCount > 0) {
      throw new AppError('Cannot delete category with active listings', 400);
    }

    // Soft delete (set isActive to false)
    category.isActive = false;
    await category.save();

    // Invalidate cache
    await this.invalidateCache();
    await this.cacheService.del(`${this.CACHE_PREFIX}${slug}`);
  }

  // ==================== HELPERS ====================
  private toResponse(category: ICategoryDocument): CategoryResponse {
    return {
      id: category._id.toString(),
      slug: category.slug,
      name: category.name,
      path: category.path,
      level: category.level,
      icon: category.icon,
      order: category.order,
      attributes: category.attributes,
      listingsCount: category.listingsCount,
    };
  }

  private toResponseWithChildren(category: ICategoryDocument): CategoryResponse {
    const response = this.toResponse(category);

    // Handle populated children
    const children = (category as ICategoryDocument & { children?: ICategoryDocument[] }).children;
    if (children && Array.isArray(children) && children.length > 0) {
      response.children = children.map((child) => this.toResponseWithChildren(child));
    }

    return response;
  }

  private async invalidateCache(): Promise<void> {
    await this.cacheService.del(this.CACHE_KEY_TREE);
    await this.cacheService.del(this.CACHE_KEY_ALL);
  }
}
