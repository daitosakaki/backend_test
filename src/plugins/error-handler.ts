// backend/src/plugins/error-handler.ts

/**
 * Global Error Handler Plugin
 * Centralized error handling and response formatting
 */

import fp from 'fastify-plugin';
import { FastifyInstance, FastifyError, FastifyRequest, FastifyReply } from 'fastify';
import { ZodError } from 'zod';
import { isProd } from '../config/env.js';
import { AppError } from '../shared/errors/app-error.js';
import { ERROR_CODES } from '../shared/errors/error-codes.js';

// ==================== TYPES ====================

interface ErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
    stack?: string;
  };
}

// ==================== PLUGIN ====================

async function errorHandlerPlugin(fastify: FastifyInstance): Promise<void> {
  // Set custom error handler
  fastify.setErrorHandler(
    (error: FastifyError | Error, request: FastifyRequest, reply: FastifyReply) => {
      // Log error
      request.log.error(
        {
          error: {
            message: error.message,
            stack: error.stack,
            name: error.name,
          },
          url: request.url,
          method: request.method,
          userId: (request.user as { userId?: string })?.userId,
        },
        'Request error'
      );

      // Build error response
      const response = buildErrorResponse(error);

      // Set status code
      const statusCode = getStatusCode(error);

      return reply.code(statusCode).send(response);
    }
  );

  // Set not found handler
  fastify.setNotFoundHandler(
    (request: FastifyRequest, reply: FastifyReply) => {
      const response: ErrorResponse = {
        success: false,
        error: {
          code: ERROR_CODES.NOT_FOUND,
          message: `Route ${request.method} ${request.url} not found`,
        },
      };

      return reply.code(404).send(response);
    }
  );

  fastify.log.info('Error handler plugin registered');
}

// ==================== HELPERS ====================

/**
 * Build standardized error response
 */
function buildErrorResponse(error: FastifyError | Error): ErrorResponse {
  // AppError - our custom error class
  if (error instanceof AppError) {
    return {
      success: false,
      error: {
        code: error.code,
        message: error.message,
        details: error.details,
        ...(!isProd && { stack: error.stack }),
      },
    };
  }

  // Zod validation error
  if (error instanceof ZodError) {
    return {
      success: false,
      error: {
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Validation error',
        details: error.errors.map((e) => ({
          field: e.path.join('.'),
          message: e.message,
          code: e.code,
        })),
      },
    };
  }

  // Fastify validation error
  if ('validation' in error && error.validation) {
    return {
      success: false,
      error: {
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Validation error',
        details: error.validation,
      },
    };
  }

  // MongoDB duplicate key error
  if (error.name === 'MongoServerError' && (error as { code?: number }).code === 11000) {
    const match = error.message.match(/index: (\w+)_/);
    const field = match ? match[1] : 'field';
    return {
      success: false,
      error: {
        code: ERROR_CODES.ALREADY_EXISTS,
        message: `A record with this ${field} already exists`,
        details: { field },
      },
    };
  }

  // MongoDB validation error
  if (error.name === 'ValidationError') {
    return {
      success: false,
      error: {
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Database validation error',
        details: error.message,
      },
    };
  }

  // MongoDB cast error (invalid ObjectId, etc.)
  if (error.name === 'CastError') {
    return {
      success: false,
      error: {
        code: ERROR_CODES.INVALID_INPUT,
        message: 'Invalid ID format',
      },
    };
  }

  // JWT errors
  if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
    return {
      success: false,
      error: {
        code: error.name === 'TokenExpiredError' 
          ? ERROR_CODES.TOKEN_EXPIRED 
          : ERROR_CODES.TOKEN_INVALID,
        message: error.message,
      },
    };
  }

  // Rate limit error
  if ('statusCode' in error && error.statusCode === 429) {
    return {
      success: false,
      error: {
        code: ERROR_CODES.RATE_LIMITED,
        message: error.message || 'Too many requests',
      },
    };
  }

  // Default error
  return {
    success: false,
    error: {
      code: ERROR_CODES.INTERNAL_ERROR,
      message: isProd ? 'An unexpected error occurred' : error.message,
      ...(!isProd && { stack: error.stack }),
    },
  };
}

/**
 * Get HTTP status code from error
 */
function getStatusCode(error: FastifyError | Error): number {
  // AppError has statusCode
  if (error instanceof AppError) {
    return error.statusCode;
  }

  // Fastify error has statusCode
  if ('statusCode' in error && typeof error.statusCode === 'number') {
    return error.statusCode;
  }

  // Zod validation error
  if (error instanceof ZodError) {
    return 400;
  }

  // MongoDB errors
  if (error.name === 'MongoServerError' && (error as { code?: number }).code === 11000) {
    return 409;
  }
  if (error.name === 'ValidationError' || error.name === 'CastError') {
    return 400;
  }

  // JWT errors
  if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
    return 401;
  }

  // Default
  return 500;
}

export const errorHandlerPluginExport = fp(errorHandlerPlugin, {
  name: 'error-handler',
});

// Re-export with consistent naming
export { errorHandlerPluginExport as errorHandlerPlugin };
