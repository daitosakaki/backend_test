DosyaBoyutAçıklamaadmin.types.ts10.7KBEnum'lar, interface'ler, DTO'laradmin.schema.ts8.8KBZod validasyon şemalarıadmin-users.model.ts5.0KBAdmin kullanıcı Mongoose modeliadmin-logs.model.ts6.5KBAudit log modeli (365 gün TTL)feature-flags.model.ts6.7KBFeature flag modeliadmin.middleware.ts7.3KBJWT auth, RBAC, rate limitingdashboard.service.ts8.2KBİstatistikler, sistem sağlığımoderation.service.ts16.0KBUser ban/suspend/verifyfeature-flags.service.ts12.7KBFlag CRUD, rollout, cachingadmin.routes.ts19.5KBTüm REST API endpoint'lerireports/reports.model.ts9.0KBReport modelireports/reports.service.ts12.1KBReport CRUD, resolve, dismissindex.ts3.2KBModule exports
Özellikler:

Admin authentication (ayrı JWT)
Role-based access (super_admin, admin, moderator, support, analyst)
User management (ban, suspend, verify)
Content moderation (post/comment silme)
Report handling (priority queue, actions)
Feature flags (rollout %, plan permissions, regions)
Dashboard statistics
Audit logging (365 gün retention)