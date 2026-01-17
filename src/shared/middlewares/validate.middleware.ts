// backend/src/shared/middlewares/validate.middleware.ts

/**
 * Validation Middleware
 * Zod schema validation for request data
 */

import { FastifyRequest, FastifyReply } from 'fastify';
import { z, ZodSchema, ZodError } from 'zod';
import { AppError } from '../errors/app-error.js';
import { ERROR_CODES } from '../errors/error-codes.js';

// ==================== TYPES ====================

export interface ValidationSchemas {
  body?: ZodSchema;
  params?: ZodSchema;
  query?: ZodSchema;
  headers?: ZodSchema;
}

export interface ValidationError {
  field: string;
  message: string;
}

// ==================== ERROR FORMATTING ====================

/**
 * Format Zod errors into a cleaner structure
 */
export function formatZodErrors(error: ZodError): ValidationError[] {
  return error.errors.map((err) => ({
    field: err.path.join('.'),
    message: err.message,
  }));
}

// ==================== MIDDLEWARE ====================

/**
 * Create validation middleware from Zod schemas
 */
export function validate(schemas: ValidationSchemas) {
  return async function validateMiddleware(
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<void> {
    const errors: ValidationError[] = [];

    try {
      // Validate body
      if (schemas.body) {
        const result = schemas.body.safeParse(request.body);
        if (!result.success) {
          errors.push(...formatZodErrors(result.error));
        } else {
          request.body = result.data;
        }
      }

      // Validate params
      if (schemas.params) {
        const result = schemas.params.safeParse(request.params);
        if (!result.success) {
          errors.push(...formatZodErrors(result.error));
        } else {
          request.params = result.data;
        }
      }

      // Validate query
      if (schemas.query) {
        const result = schemas.query.safeParse(request.query);
        if (!result.success) {
          errors.push(...formatZodErrors(result.error));
        } else {
          request.query = result.data;
        }
      }

      // Validate headers
      if (schemas.headers) {
        const result = schemas.headers.safeParse(request.headers);
        if (!result.success) {
          errors.push(...formatZodErrors(result.error));
        }
      }

      // Throw if any errors
      if (errors.length > 0) {
        throw AppError.badRequest('Validation failed', ERROR_CODES.VALIDATION_ERROR, errors);
      }
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }

      // Unexpected error
      throw AppError.badRequest(
        'Validation failed',
        ERROR_CODES.VALIDATION_ERROR,
        { message: (error as Error).message }
      );
    }
  };
}

// ==================== VALIDATION HELPERS ====================

/**
 * Validate body only
 */
export function validateBody<T extends ZodSchema>(schema: T) {
  return validate({ body: schema });
}

/**
 * Validate params only
 */
export function validateParams<T extends ZodSchema>(schema: T) {
  return validate({ params: schema });
}

/**
 * Validate query only
 */
export function validateQuery<T extends ZodSchema>(schema: T) {
  return validate({ query: schema });
}

// ==================== COMMON SCHEMAS ====================

/**
 * MongoDB ObjectId validation
 */
export const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId');

/**
 * Common pagination query schema
 */
export const paginationSchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().min(1).max(50).default(20),
});

/**
 * Common ID params schema
 */
export const idParamsSchema = z.object({
  id: objectIdSchema,
});

/**
 * UUID validation
 */
export const uuidSchema = z.string().uuid();

/**
 * Email validation with lowercase transform
 */
export const emailSchema = z.string().email().toLowerCase();

/**
 * Username validation
 */
export const usernameSchema = z
  .string()
  .min(3)
  .max(20)
  .regex(/^[a-z0-9_]+$/, 'Username can only contain lowercase letters, numbers, and underscores')
  .toLowerCase();

/**
 * Password validation
 */
export const passwordSchema = z.string().min(8).max(128);

/**
 * Phone validation (basic)
 */
export const phoneSchema = z
  .string()
  .regex(/^\+?[1-9]\d{1,14}$/, 'Invalid phone number format');

/**
 * URL validation
 */
export const urlSchema = z.string().url();

/**
 * Date string validation (ISO format)
 */
export const dateStringSchema = z.string().datetime();
