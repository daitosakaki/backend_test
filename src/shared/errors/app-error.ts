// backend/src/shared/errors/app-error.ts

/**
 * AppError Class
 * Custom error class for application-specific errors
 * Provides factory methods for common error types
 */

export class AppError extends Error {
  public readonly isOperational = true;
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(messageOrStatusCode: string | number, statusCodeOrCode?: number | string, codeOrMessage?: string, details?: unknown) {
    // Support both: new AppError('message', 404) and new AppError(404, 'CODE', 'message')
    let message: string;
    let statusCode: number;
    let code: string;

    if (typeof messageOrStatusCode === 'string' && typeof statusCodeOrCode === 'number') {
      // Legacy format: new AppError('message', 404) or new AppError('message', 404, 'CODE')
      message = messageOrStatusCode;
      statusCode = statusCodeOrCode;
      code = (codeOrMessage as string) || 'ERROR';
    } else if (typeof messageOrStatusCode === 'number') {
      // New format: new AppError(404, 'CODE', 'message')
      statusCode = messageOrStatusCode;
      code = (statusCodeOrCode as string) || 'ERROR';
      message = codeOrMessage || 'An error occurred';
    } else {
      // Fallback
      message = messageOrStatusCode;
      statusCode = 500;
      code = 'ERROR';
    }

    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Error.captureStackTrace(this, this.constructor);
  }

  // ==================== FACTORY METHODS ====================

  /**
   * 400 Bad Request
   */
  static badRequest(message: string, code = 'BAD_REQUEST', details?: unknown): AppError {
    return new AppError(400, code, message, details);
  }

  /**
   * 401 Unauthorized
   */
  static unauthorized(message = 'Unauthorized', code = 'UNAUTHORIZED'): AppError {
    return new AppError(401, code, message);
  }

  /**
   * 403 Forbidden
   */
  static forbidden(message = 'Forbidden', code = 'FORBIDDEN'): AppError {
    return new AppError(403, code, message);
  }

  /**
   * 404 Not Found
   */
  static notFound(resource = 'Resource', code = 'NOT_FOUND'): AppError {
    return new AppError(404, code, `${resource} not found`);
  }

  /**
   * 409 Conflict
   */
  static conflict(message: string, code = 'CONFLICT'): AppError {
    return new AppError(409, code, message);
  }

  /**
   * 422 Unprocessable Entity
   */
  static unprocessable(message: string, code = 'UNPROCESSABLE_ENTITY', details?: unknown): AppError {
    return new AppError(422, code, message, details);
  }

  /**
   * 429 Too Many Requests
   */
  static tooMany(message = 'Too many requests', code = 'RATE_LIMITED'): AppError {
    return new AppError(429, code, message);
  }

  /**
   * 429 Too Many Requests (alias)
   */
  static tooManyRequests(message = 'Too many requests', code = 'RATE_LIMITED'): AppError {
    return new AppError(429, code, message);
  }

  /**
   * 500 Internal Server Error
   */
  static internal(message = 'Internal server error', code = 'INTERNAL_ERROR'): AppError {
    return new AppError(500, code, message);
  }

  /**
   * 503 Service Unavailable
   */
  static serviceUnavailable(message = 'Service unavailable', code = 'SERVICE_UNAVAILABLE'): AppError {
    return new AppError(503, code, message);
  }

  // ==================== UTILITY METHODS ====================

  /**
   * Convert error to JSON response format
   */
  toJSON(): Record<string, unknown> {
    return {
      code: this.code,
      message: this.message,
      ...(this.details && { details: this.details }),
    };
  }

  /**
   * Check if an error is an AppError
   */
  static isAppError(error: unknown): error is AppError {
    return error instanceof AppError;
  }
}
