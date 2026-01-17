// backend/src/plugins/multipart.ts

/**
 * Multipart Plugin
 * File upload handling with size and type validation
 */

import fp from 'fastify-plugin';
import multipart from '@fastify/multipart';
import { FastifyInstance } from 'fastify';
import { LIMITS, ALLOWED_MIME_TYPES } from '../config/constants.js';

// ==================== PLUGIN ====================

async function multipartPlugin(fastify: FastifyInstance): Promise<void> {
  await fastify.register(multipart, {
    // File size limits
    limits: {
      fileSize: LIMITS.VIDEO_MAX_SIZE, // Max file size (100MB for videos)
      files: 10, // Max number of files
      fields: 20, // Max number of fields
      fieldSize: 1024 * 1024, // Max field value size (1MB)
      headerPairs: 100, // Max header key-value pairs
    },

    // Attach files to request
    attachFieldsToBody: true,

    // Throw on file limit exceeded
    throwFileSizeLimit: true,

    // Handle files as streams or buffers
    // Using 'buffer' for small files, 'stream' for large
    // onFile: async (part) => { ... }
  });

  // Add file validation decorator
  fastify.decorate('validateFile', validateFile);

  fastify.log.info('Multipart plugin registered');
}

// ==================== FILE VALIDATION ====================

interface FileValidationOptions {
  maxSize?: number;
  allowedTypes?: string[];
  required?: boolean;
}

interface MultipartFile {
  filename: string;
  mimetype: string;
  encoding: string;
  toBuffer: () => Promise<Buffer>;
  file: NodeJS.ReadableStream;
}

function validateFile(
  file: MultipartFile | undefined,
  options: FileValidationOptions = {}
): { valid: boolean; error?: string } {
  const {
    maxSize = LIMITS.IMAGE_MAX_SIZE,
    allowedTypes = [
      ...ALLOWED_MIME_TYPES.IMAGE,
      ...ALLOWED_MIME_TYPES.VIDEO,
      ...ALLOWED_MIME_TYPES.AUDIO,
    ],
    required = true,
  } = options;

  // Check if file exists
  if (!file) {
    if (required) {
      return { valid: false, error: 'File is required' };
    }
    return { valid: true };
  }

  // Check mime type
  if (!allowedTypes.includes(file.mimetype)) {
    return {
      valid: false,
      error: `Invalid file type. Allowed types: ${allowedTypes.join(', ')}`,
    };
  }

  // Note: Size validation happens via limits config
  // Additional size check can be done after buffer conversion

  return { valid: true };
}

export const multipartPluginExport = fp(multipartPlugin, {
  name: 'multipart',
});

// Re-export with consistent naming
export { multipartPluginExport as multipartPlugin };

// ==================== TYPE AUGMENTATION ====================

declare module 'fastify' {
  interface FastifyInstance {
    validateFile: typeof validateFile;
  }
}

// ==================== HELPERS ====================

/**
 * Get file type category from mime type
 */
export function getFileCategory(
  mimetype: string
): 'image' | 'video' | 'audio' | 'unknown' {
  if (ALLOWED_MIME_TYPES.IMAGE.includes(mimetype as never)) {
    return 'image';
  }
  if (ALLOWED_MIME_TYPES.VIDEO.includes(mimetype as never)) {
    return 'video';
  }
  if (ALLOWED_MIME_TYPES.AUDIO.includes(mimetype as never)) {
    return 'audio';
  }
  return 'unknown';
}

/**
 * Get size limit for file type
 */
export function getSizeLimit(mimetype: string): number {
  const category = getFileCategory(mimetype);
  switch (category) {
    case 'image':
      return LIMITS.IMAGE_MAX_SIZE;
    case 'video':
      return LIMITS.VIDEO_MAX_SIZE;
    case 'audio':
      return LIMITS.VOICE_MAX_SIZE;
    default:
      return LIMITS.IMAGE_MAX_SIZE;
  }
}
