// search/search.service.ts
import { Types, FilterQuery, SortOrder } from 'mongoose';
import { Listing, IListingDocument } from '../listings.model.js';
import {
  ListingResponse,
  ListingStatus,
  ModerationStatus,
  PaginatedListingsResponse,
} from '../listings.types.js';
import { CacheService } from '../../../shared/cache/cache.service.js';
import { encodeCursor, decodeCursor, CursorData as BaseCursorData } from '../../../shared/utils/pagination.js';

export interface SearchParams {
  q: string;
  category?: string;
  city?: string;
  district?: string;
  minPrice?: number;
  maxPrice?: number;
  lat?: number;
  lng?: number;
  radius?: number;
  cursor?: string;
  limit?: number;
  sort?: 'relevance' | 'newest' | 'price_asc' | 'price_desc';
}

export interface SearchSuggestion {
  type: 'category' | 'location' | 'keyword';
  value: string;
  displayText: string;
  count?: number;
}

export interface SavedSearch {
  id: string;
  name: string;
  query: string;
  filters: Record<string, unknown>;
  notificationsEnabled: boolean;
  createdAt: string;
}

interface CursorData extends BaseCursorData {
  id: string;
  createdAt: string;
  score?: number;
  price?: number;
}

export class SearchService {
  private readonly CACHE_TTL = 300; // 5 minutes
  private readonly SUGGESTIONS_CACHE_TTL = 3600; // 1 hour
  private readonly CACHE_PREFIX = 'search:';

  constructor(private readonly cacheService: CacheService) {}

  // ==================== SEARCH LISTINGS ====================
  async searchListings(params: SearchParams): Promise<PaginatedListingsResponse> {
    const {
      q,
      category,
      city,
      district,
      minPrice,
      maxPrice,
      lat,
      lng,
      radius = 50,
      cursor,
      limit = 20,
      sort = 'relevance',
    } = params;

    // Build search query
    const query: FilterQuery<IListingDocument> = {
      status: ListingStatus.ACTIVE,
      moderationStatus: ModerationStatus.APPROVED,
    };

    // Text search
    if (q && q.trim()) {
      query.$text = { $search: q.trim() };
    }

    // Category filter
    if (category) {
      query['category.path'] = { $regex: `^${category}` };
    }

    // Location filters
    if (city) {
      query['location.city'] = city;
    }
    if (district) {
      query['location.district'] = district;
    }

    // Geo search
    if (lat !== undefined && lng !== undefined) {
      query['location'] = {
        $nearSphere: {
          $geometry: {
            type: 'Point',
            coordinates: [lng, lat],
          },
          $maxDistance: radius * 1000, // km to meters
        },
      };
    }

    // Price filter
    if (minPrice !== undefined || maxPrice !== undefined) {
      query['price.amount'] = {};
      if (minPrice !== undefined) {
        query['price.amount'].$gte = minPrice;
      }
      if (maxPrice !== undefined) {
        query['price.amount'].$lte = maxPrice;
      }
    }

    // Cursor pagination
    const cursorData = cursor ? decodeCursor<CursorData>(cursor) : null;
    if (cursorData) {
      const cursorQuery = this.buildCursorQuery(cursorData, sort);
      Object.assign(query, cursorQuery);
    }

    // Build sort
    const sortConfig = this.getSortConfig(sort, !!q);

    // Execute query
    let queryBuilder = Listing.find(query);

    // Add text score projection for relevance sorting
    if (q && sort === 'relevance') {
      queryBuilder = queryBuilder.select({ score: { $meta: 'textScore' } });
    }

    const listings = await queryBuilder
      .sort(sortConfig)
      .limit(limit + 1)
      .populate('sellerId', 'username avatar isVerified')
      .lean();

    // Build response
    const hasMore = listings.length > limit;
    const data = hasMore ? listings.slice(0, limit) : listings;

    const lastItem = data[data.length - 1] as IListingDocument & { score?: number };
    const nextCursor =
      hasMore && lastItem
        ? encodeCursor({
            id: lastItem._id.toString(),
            createdAt: lastItem.createdAt.toISOString(),
            score: lastItem.score,
            price: lastItem.price?.amount,
          })
        : null;

    return {
      data: data.map((l) => this.toResponse(l as IListingDocument)),
      pagination: {
        hasMore,
        nextCursor,
      },
    };
  }

  // ==================== GET SEARCH SUGGESTIONS ====================
  async getSearchSuggestions(query: string): Promise<SearchSuggestion[]> {
    if (!query || query.length < 2) {
      return [];
    }

    const cacheKey = `${this.CACHE_PREFIX}suggestions:${query.toLowerCase()}`;
    const cached = await this.cacheService.get<SearchSuggestion[]>(cacheKey);

    if (cached) {
      return cached;
    }

    const suggestions: SearchSuggestion[] = [];

    // Search in listings titles
    const titleMatches = await Listing.aggregate([
      {
        $match: {
          status: ListingStatus.ACTIVE,
          moderationStatus: ModerationStatus.APPROVED,
          title: { $regex: query, $options: 'i' },
        },
      },
      {
        $group: {
          _id: { $toLower: '$title' },
          count: { $sum: 1 },
        },
      },
      { $sort: { count: -1 } },
      { $limit: 5 },
    ]);

    titleMatches.forEach((match) => {
      suggestions.push({
        type: 'keyword',
        value: match._id,
        displayText: match._id,
        count: match.count,
      });
    });

    // Search in categories
    const { ListingCategory } = await import('../categories/categories.model.js');
    const categoryMatches = await ListingCategory.find({
      isActive: true,
      $or: [
        { 'name.tr': { $regex: query, $options: 'i' } },
        { 'name.en': { $regex: query, $options: 'i' } },
      ],
    })
      .select('slug name path listingsCount')
      .limit(3);

    categoryMatches.forEach((cat) => {
      suggestions.push({
        type: 'category',
        value: cat.path,
        displayText: cat.name.tr,
        count: cat.listingsCount,
      });
    });

    // Search in locations
    const locationMatches = await Listing.aggregate([
      {
        $match: {
          status: ListingStatus.ACTIVE,
          'location.city': { $regex: query, $options: 'i' },
        },
      },
      {
        $group: {
          _id: '$location.city',
          count: { $sum: 1 },
        },
      },
      { $sort: { count: -1 } },
      { $limit: 3 },
    ]);

    locationMatches.forEach((match) => {
      suggestions.push({
        type: 'location',
        value: match._id,
        displayText: match._id,
        count: match.count,
      });
    });

    // Cache suggestions
    await this.cacheService.set(cacheKey, suggestions, this.SUGGESTIONS_CACHE_TTL);

    return suggestions;
  }

  // ==================== GET POPULAR SEARCHES ====================
  async getPopularSearches(limit = 10): Promise<string[]> {
    const cacheKey = `${this.CACHE_PREFIX}popular`;
    const cached = await this.cacheService.get<string[]>(cacheKey);

    if (cached) {
      return cached;
    }

    // This would typically come from a search analytics service
    // For now, return popular categories
    const { ListingCategory } = await import('../categories/categories.model.js');
    const popularCategories = await ListingCategory.find({ isActive: true, level: 0 })
      .sort({ listingsCount: -1 })
      .limit(limit)
      .select('name');

    const searches = popularCategories.map((cat) => cat.name.tr);

    await this.cacheService.set(cacheKey, searches, this.SUGGESTIONS_CACHE_TTL);

    return searches;
  }

  // ==================== GET RECENT SEARCHES ====================
  async getRecentSearches(userId: string): Promise<string[]> {
    const cacheKey = `${this.CACHE_PREFIX}recent:${userId}`;
    const cached = await this.cacheService.get<string[]>(cacheKey);

    return cached || [];
  }

  // ==================== SAVE RECENT SEARCH ====================
  async saveRecentSearch(userId: string, query: string): Promise<void> {
    const cacheKey = `${this.CACHE_PREFIX}recent:${userId}`;
    let recentSearches = await this.cacheService.get<string[]>(cacheKey);

    if (!recentSearches) {
      recentSearches = [];
    }

    // Remove duplicate if exists
    recentSearches = recentSearches.filter((s) => s.toLowerCase() !== query.toLowerCase());

    // Add to beginning
    recentSearches.unshift(query);

    // Keep only last 10
    recentSearches = recentSearches.slice(0, 10);

    // Save with long TTL (30 days)
    await this.cacheService.set(cacheKey, recentSearches, 30 * 24 * 60 * 60);
  }

  // ==================== CLEAR RECENT SEARCHES ====================
  async clearRecentSearches(userId: string): Promise<void> {
    const cacheKey = `${this.CACHE_PREFIX}recent:${userId}`;
    await this.cacheService.del(cacheKey);
  }

  // ==================== HELPERS ====================
  private buildCursorQuery(
    cursorData: CursorData,
    sort: string
  ): FilterQuery<IListingDocument> {
    const { id, createdAt, score, price } = cursorData;

    switch (sort) {
      case 'relevance':
        if (score !== undefined) {
          return {
            $or: [
              { score: { $lt: score } },
              { score, _id: { $lt: new Types.ObjectId(id) } },
            ],
          };
        }
        return { _id: { $lt: new Types.ObjectId(id) } };

      case 'price_asc':
        return {
          $or: [
            { 'price.amount': { $gt: price } },
            { 'price.amount': price, _id: { $gt: new Types.ObjectId(id) } },
          ],
        };

      case 'price_desc':
        return {
          $or: [
            { 'price.amount': { $lt: price } },
            { 'price.amount': price, _id: { $lt: new Types.ObjectId(id) } },
          ],
        };

      case 'newest':
      default:
        return {
          $or: [
            { createdAt: { $lt: new Date(createdAt) } },
            { createdAt: new Date(createdAt), _id: { $lt: new Types.ObjectId(id) } },
          ],
        };
    }
  }

  private getSortConfig(sort: string, hasTextSearch: boolean): { [key: string]: SortOrder | { $meta: string } } {
    switch (sort) {
      case 'relevance':
        return hasTextSearch
          ? { score: { $meta: 'textScore' }, 'promotion.isPromoted': -1, createdAt: -1 }
          : { 'promotion.isPromoted': -1, createdAt: -1 };

      case 'price_asc':
        return { 'price.amount': 1, _id: 1 };

      case 'price_desc':
        return { 'price.amount': -1, _id: -1 };

      case 'newest':
      default:
        return { 'promotion.isPromoted': -1, createdAt: -1, _id: -1 };
    }
  }

  private toResponse(listing: IListingDocument): ListingResponse {
    const seller = listing.sellerId as unknown as {
      _id: Types.ObjectId;
      username: string;
      avatar?: string;
      isVerified: boolean;
    };

    return {
      id: listing._id.toString(),
      sellerId: seller?._id?.toString() || listing.sellerId?.toString(),
      seller: seller?._id
        ? {
            id: seller._id.toString(),
            username: seller.username,
            avatar: seller.avatar,
            isVerified: seller.isVerified || false,
          }
        : undefined,
      category: {
        main: listing.category.main,
        sub: listing.category.sub,
        path: listing.category.path,
      },
      title: listing.title,
      description: listing.description,
      price: {
        amount: listing.price.amount,
        currency: listing.price.currency,
        isNegotiable: listing.price.isNegotiable,
        priceType: listing.price.priceType,
      },
      media: listing.media || [],
      location: {
        city: listing.location.city,
        district: listing.location.district,
        neighborhood: listing.location.neighborhood,
      },
      attributes:
        listing.attributes instanceof Map
          ? Object.fromEntries(listing.attributes)
          : listing.attributes || {},
      stats: {
        viewsCount: listing.stats?.viewsCount || 0,
        favoritesCount: listing.stats?.favoritesCount || 0,
        messagesCount: listing.stats?.messagesCount || 0,
      },
      promotion: {
        isPromoted: listing.promotion?.isPromoted || false,
        promotedUntil: listing.promotion?.promotedUntil?.toISOString(),
        promotionType: listing.promotion?.promotionType,
      },
      status: listing.status,
      expiresAt: listing.expiresAt?.toISOString(),
      createdAt: listing.createdAt?.toISOString() || new Date().toISOString(),
      updatedAt: listing.updatedAt?.toISOString() || new Date().toISOString(),
    };
  }
}
