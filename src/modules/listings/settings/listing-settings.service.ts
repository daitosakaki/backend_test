// settings/listing-settings.service.ts
import { Types } from 'mongoose';
import {
  ListingSettings,
  IListingSettingsDocument,
  ISellerProfile,
  IContactSettings,
  IDefaultLocation,
  ISavedSearch,
} from './listing-settings.model.js';
import { CacheService } from '../../../shared/cache/cache.service.js';
import { AppError } from '../../../shared/errors/app-error.js';

export interface ListingSettingsResponse {
  sellerProfile: ISellerProfile;
  contact: IContactSettings;
  defaultLocation: IDefaultLocation;
  savedSearches: SavedSearchResponse[];
}

export interface SavedSearchResponse {
  id: string;
  name: string;
  query?: string;
  filters: Record<string, unknown>;
  notificationsEnabled: boolean;
  createdAt: string;
}

export interface UpdateSellerProfileDto {
  storeName?: string;
  description?: string;
}

export interface UpdateContactSettingsDto {
  showPhone?: boolean;
  alternativePhone?: string;
  whatsappEnabled?: boolean;
}

export interface UpdateDefaultLocationDto {
  coordinates?: [number, number];
  city?: string;
  district?: string;
}

export interface CreateSavedSearchDto {
  name: string;
  query?: string;
  filters?: Record<string, unknown>;
  notificationsEnabled?: boolean;
}

export class ListingSettingsService {
  private readonly CACHE_TTL = 600; // 10 minutes
  private readonly CACHE_PREFIX = 'listing-settings:';

  constructor(private readonly cacheService: CacheService) {}

  // ==================== GET SETTINGS ====================
  async getSettings(userId: string): Promise<ListingSettingsResponse> {
    // Try cache first
    const cacheKey = `${this.CACHE_PREFIX}${userId}`;
    const cached = await this.cacheService.get<ListingSettingsResponse>(cacheKey);

    if (cached) {
      return cached;
    }

    const settings = await ListingSettings.getOrCreate(userId);
    const response = this.toResponse(settings);

    // Cache the result
    await this.cacheService.set(cacheKey, response, this.CACHE_TTL);

    return response;
  }

  // ==================== UPDATE SELLER PROFILE ====================
  async updateSellerProfile(
    userId: string,
    dto: UpdateSellerProfileDto
  ): Promise<ListingSettingsResponse> {
    const settings = await ListingSettings.getOrCreate(userId);

    if (dto.storeName !== undefined) {
      settings.sellerProfile.storeName = dto.storeName;
    }
    if (dto.description !== undefined) {
      settings.sellerProfile.description = dto.description;
    }

    await settings.save();
    await this.invalidateCache(userId);

    return this.toResponse(settings);
  }

  // ==================== UPDATE CONTACT SETTINGS ====================
  async updateContactSettings(
    userId: string,
    dto: UpdateContactSettingsDto
  ): Promise<ListingSettingsResponse> {
    const settings = await ListingSettings.getOrCreate(userId);

    if (dto.showPhone !== undefined) {
      settings.contact.showPhone = dto.showPhone;
    }
    if (dto.alternativePhone !== undefined) {
      settings.contact.alternativePhone = dto.alternativePhone;
    }
    if (dto.whatsappEnabled !== undefined) {
      settings.contact.whatsappEnabled = dto.whatsappEnabled;
    }

    await settings.save();
    await this.invalidateCache(userId);

    return this.toResponse(settings);
  }

  // ==================== UPDATE DEFAULT LOCATION ====================
  async updateDefaultLocation(
    userId: string,
    dto: UpdateDefaultLocationDto
  ): Promise<ListingSettingsResponse> {
    const settings = await ListingSettings.getOrCreate(userId);

    if (dto.coordinates !== undefined) {
      settings.defaultLocation.coordinates = dto.coordinates;
    }
    if (dto.city !== undefined) {
      settings.defaultLocation.city = dto.city;
    }
    if (dto.district !== undefined) {
      settings.defaultLocation.district = dto.district;
    }

    await settings.save();
    await this.invalidateCache(userId);

    return this.toResponse(settings);
  }

  // ==================== SAVED SEARCHES ====================
  async getSavedSearches(userId: string): Promise<SavedSearchResponse[]> {
    const settings = await ListingSettings.findByUserId(userId);

    if (!settings) {
      return [];
    }

    return settings.savedSearches.map((s) => this.savedSearchToResponse(s));
  }

  async createSavedSearch(
    userId: string,
    dto: CreateSavedSearchDto
  ): Promise<SavedSearchResponse> {
    const settings = await ListingSettings.getOrCreate(userId);

    const savedSearch = await settings.addSavedSearch({
      name: dto.name,
      query: dto.query,
      filters: dto.filters || {},
      notificationsEnabled: dto.notificationsEnabled ?? true,
    });

    await this.invalidateCache(userId);

    return this.savedSearchToResponse(savedSearch);
  }

  async updateSavedSearch(
    userId: string,
    searchId: string,
    dto: Partial<CreateSavedSearchDto>
  ): Promise<SavedSearchResponse> {
    const settings = await ListingSettings.findByUserId(userId);

    if (!settings) {
      throw new AppError('Settings not found', 404);
    }

    const searchIndex = settings.savedSearches.findIndex(
      (s) => s._id?.toString() === searchId
    );

    if (searchIndex === -1) {
      throw new AppError('Saved search not found', 404);
    }

    const search = settings.savedSearches[searchIndex];

    if (dto.name !== undefined) {
      search.name = dto.name;
    }
    if (dto.query !== undefined) {
      search.query = dto.query;
    }
    if (dto.filters !== undefined) {
      search.filters = dto.filters;
    }
    if (dto.notificationsEnabled !== undefined) {
      search.notificationsEnabled = dto.notificationsEnabled;
    }

    await settings.save();
    await this.invalidateCache(userId);

    return this.savedSearchToResponse(search);
  }

  async deleteSavedSearch(userId: string, searchId: string): Promise<void> {
    const settings = await ListingSettings.findByUserId(userId);

    if (!settings) {
      throw new AppError('Settings not found', 404);
    }

    const removed = await settings.removeSavedSearch(searchId);

    if (!removed) {
      throw new AppError('Saved search not found', 404);
    }

    await this.invalidateCache(userId);
  }

  async toggleSavedSearchNotifications(
    userId: string,
    searchId: string,
    enabled: boolean
  ): Promise<SavedSearchResponse> {
    return this.updateSavedSearch(userId, searchId, { notificationsEnabled: enabled });
  }

  // ==================== SELLER VERIFICATION ====================
  async verifySeller(userId: string): Promise<void> {
    const settings = await ListingSettings.getOrCreate(userId);
    settings.sellerProfile.isVerified = true;
    await settings.save();
    await this.invalidateCache(userId);
  }

  async unverifySeller(userId: string): Promise<void> {
    const settings = await ListingSettings.findByUserId(userId);
    if (settings) {
      settings.sellerProfile.isVerified = false;
      await settings.save();
      await this.invalidateCache(userId);
    }
  }

  async isSellerVerified(userId: string): Promise<boolean> {
    const settings = await ListingSettings.findByUserId(userId);
    return settings?.sellerProfile.isVerified ?? false;
  }

  // ==================== HELPERS ====================
  private toResponse(settings: IListingSettingsDocument): ListingSettingsResponse {
    return {
      sellerProfile: {
        storeName: settings.sellerProfile.storeName,
        description: settings.sellerProfile.description,
        isVerified: settings.sellerProfile.isVerified,
      },
      contact: {
        showPhone: settings.contact.showPhone,
        alternativePhone: settings.contact.alternativePhone,
        whatsappEnabled: settings.contact.whatsappEnabled,
      },
      defaultLocation: {
        coordinates: settings.defaultLocation.coordinates,
        city: settings.defaultLocation.city,
        district: settings.defaultLocation.district,
      },
      savedSearches: settings.savedSearches.map((s) => this.savedSearchToResponse(s)),
    };
  }

  private savedSearchToResponse(search: ISavedSearch): SavedSearchResponse {
    return {
      id: search._id?.toString() || '',
      name: search.name,
      query: search.query,
      filters: search.filters,
      notificationsEnabled: search.notificationsEnabled,
      createdAt: search.createdAt.toISOString(),
    };
  }

  private async invalidateCache(userId: string): Promise<void> {
    await this.cacheService.del(`${this.CACHE_PREFIX}${userId}`);
  }
}
