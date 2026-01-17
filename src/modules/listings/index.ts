// index.ts
import { FastifyPluginAsync } from 'fastify';
import { EventEmitter } from 'events';
import { listingsRoutes } from './listings.routes.js';
import { ListingsService } from './listings.service.js';
import { categoriesRoutes } from './categories/categories.routes.js';
import { CategoriesService } from './categories/categories.service.js';
import { favoritesRoutes } from './favorites/favorites.routes.js';
import { FavoritesService } from './favorites/favorites.service.js';
import { searchRoutes } from './search/search.routes.js';
import { SearchService } from './search/search.service.js';
import { ListingSettingsService } from './settings/listing-settings.service.js';
import { CacheService } from '../../shared/cache/cache.service.js';

// Local event emitter for listings module
class ListingsEventEmitter extends EventEmitter {
  constructor() {
    super();
    this.setMaxListeners(50);
  }
}

export interface ListingsModuleOptions {
  prefix?: string;
}

export const listingsModule: FastifyPluginAsync<ListingsModuleOptions> = async (
  fastify,
  opts
) => {
  // Initialize services
  const cacheService = new CacheService(fastify.redis);
  const eventEmitter = new ListingsEventEmitter();
  const favoritesService = new FavoritesService(cacheService);
  const listingsService = new ListingsService(cacheService, eventEmitter as any, favoritesService);
  const categoriesService = new CategoriesService(cacheService);
  const searchService = new SearchService(cacheService);
  const settingsService = new ListingSettingsService(cacheService);

  // Decorate fastify instance with services (optional, for use in other modules)
  fastify.decorate('listingsService', listingsService);
  fastify.decorate('categoriesService', categoriesService);
  fastify.decorate('favoritesService', favoritesService);
  fastify.decorate('searchService', searchService);
  fastify.decorate('listingSettingsService', settingsService);

  // Register routes
  await fastify.register(listingsRoutes({ listingsService }), { prefix: '/' });
  await fastify.register(categoriesRoutes({ categoriesService }), { prefix: '/categories' });
  await fastify.register(favoritesRoutes({ favoritesService }), { prefix: '/favorites' });
  await fastify.register(searchRoutes({ searchService }), { prefix: '/search' });

  // Register event handlers
  registerEventHandlers(eventEmitter, {
    listingsService,
    favoritesService,
    settingsService,
  });

  fastify.log.info('Listings module registered');
};

// Event handlers registration
function registerEventHandlers(
  eventEmitter: ListingsEventEmitter,
  services: {
    listingsService: ListingsService;
    favoritesService: FavoritesService;
    settingsService: ListingSettingsService;
  }
) {
  // Handle listing creation
  eventEmitter.on('listing:created', async (data) => {
    console.log(`Listing created: ${data.listingId}`);
    // Additional logic: send to moderation queue, update category counts, etc.
  });

  // Handle listing update
  eventEmitter.on('listing:updated', async (data) => {
    console.log(`Listing updated: ${data.listingId}`);
  });

  // Handle listing deletion
  eventEmitter.on('listing:deleted', async (data) => {
    console.log(`Listing deleted: ${data.listingId}`);
    // Remove from favorites, update category counts, etc.
  });

  // Handle contact seller
  eventEmitter.on('listing:contact', async (data) => {
    console.log(`Contact initiated for listing: ${data.listingId}`);
    // Create conversation via messaging module
  });
}

// Type augmentation for Fastify
declare module 'fastify' {
  interface FastifyInstance {
    listingsService: ListingsService;
    categoriesService: CategoriesService;
    favoritesService: FavoritesService;
    searchService: SearchService;
    listingSettingsService: ListingSettingsService;
  }
}

export default listingsModule;

// Re-export types and models
export * from './listings.types.js';
export * from './listings.model.js';
export * from './listings.schema.js';
export { ListingsService } from './listings.service.js';
