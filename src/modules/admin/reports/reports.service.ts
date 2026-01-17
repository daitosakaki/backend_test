// backend/src/modules/admin/reports/reports.service.ts

/**
 * Reports Service
 * User report handling and moderation
 */

import { Types } from 'mongoose';
import { Report, ReportDocument } from './reports.model.js';
import { AdminLog } from '../admin-logs.model.js';
import { moderationService } from '../moderation.service.js';
import { AppError } from '../../../shared/errors/app-error.js';
import { ERROR_CODES } from '../../../shared/errors/error-codes.js';
import { emitter } from '../../../shared/events/emitter.js';
import {
  ReportStatus,
  ReportReason,
  ReportTargetType,
  ReportAction,
  ReportResponse,
  AdminReportsQuery,
  CreateReportDto,
  ResolveReportDto,
} from '../admin.types.js';

// ==================== SERVICE ====================

export class ReportsService {
  // ==================== CREATE REPORT ====================

  /**
   * Create a new report (used by users)
   */
  async createReport(
    reporterId: string,
    dto: CreateReportDto
  ): Promise<{ id: string; message: string }> {
    // Check if already reported
    const hasReported = await Report.hasReported(
      reporterId,
      dto.targetType,
      dto.targetId
    );

    if (hasReported) {
      throw AppError.conflict('You have already reported this content', ERROR_CODES.ALREADY_REPORTED);
    }

    // Get target owner ID if applicable
    let targetOwnerId: string | undefined;

    if (dto.targetType === 'post') {
      // Would need to fetch post and get authorId
    } else if (dto.targetType === 'comment') {
      // Would need to fetch comment and get authorId
    } else if (dto.targetType === 'user') {
      targetOwnerId = dto.targetId;
    }

    const report = await Report.createReport({
      reporterId,
      targetType: dto.targetType,
      targetId: dto.targetId,
      targetOwnerId,
      reason: dto.reason,
      description: dto.description,
      screenshots: dto.screenshots,
    });

    // Emit event for notification
    emitter.emit('report.created', {
      reportId: report._id.toString(),
      reporterId,
      targetType: dto.targetType,
      targetId: dto.targetId,
      reason: dto.reason,
    });

    return {
      id: report._id.toString(),
      message: 'Report submitted successfully',
    };
  }

  // ==================== GET REPORTS ====================

  /**
   * Get reports with filtering and pagination (admin)
   */
  async getReports(query: AdminReportsQuery): Promise<{
    reports: ReportResponse[];
    pagination: { hasMore: boolean; nextCursor: string | null; total: number };
  }> {
    const {
      status,
      reason,
      targetType,
      priority,
      sortBy = 'createdAt',
      sortOrder = 'desc',
      cursor,
      limit = 20,
    } = query;

    // Build filter
    const filter: Record<string, unknown> = {};

    if (status) {
      filter.status = status;
    } else {
      // Default to pending and reviewing
      filter.status = { $in: ['pending', 'reviewing'] };
    }

    if (reason) {
      filter.reason = reason;
    }

    if (targetType) {
      filter['target.type'] = targetType;
    }

    if (priority) {
      filter.priority = priority;
    }

    // Cursor pagination
    if (cursor) {
      try {
        const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString());
        filter._id = { $lt: new Types.ObjectId(decoded.id) };
      } catch {
        // Invalid cursor
      }
    }

    // Sort
    const sort: Record<string, 1 | -1> = {};
    if (sortBy === 'priority') {
      sort.priority = sortOrder === 'desc' ? -1 : 1;
      sort.createdAt = 1; // Older first within same priority
    } else {
      sort.createdAt = sortOrder === 'desc' ? -1 : 1;
    }

    // Execute query
    const [reports, total] = await Promise.all([
      Report.find(filter)
        .sort(sort)
        .limit(limit + 1)
        .populate('reporterId', 'username displayName avatar')
        .lean(),
      Report.countDocuments(filter),
    ]);

    const hasMore = reports.length > limit;
    const resultReports = hasMore ? reports.slice(0, limit) : reports;

    let nextCursor: string | null = null;
    if (hasMore && resultReports.length > 0) {
      const lastReport = resultReports[resultReports.length - 1];
      nextCursor = Buffer.from(
        JSON.stringify({ id: lastReport._id.toString() })
      ).toString('base64url');
    }

    return {
      reports: resultReports.map((report) => this.formatReportResponse(report)),
      pagination: { hasMore, nextCursor, total },
    };
  }

  /**
   * Get single report detail
   */
  async getReport(reportId: string): Promise<ReportResponse> {
    const report = await Report.findById(reportId)
      .populate('reporterId', 'username displayName avatar')
      .populate('resolution.resolvedBy', 'name email')
      .lean();

    if (!report) {
      throw AppError.notFound('Report', ERROR_CODES.REPORT_NOT_FOUND);
    }

    return this.formatReportResponse(report);
  }

  // ==================== REPORT ACTIONS ====================

  /**
   * Start reviewing a report
   */
  async startReview(reportId: string): Promise<void> {
    const report = await Report.findById(reportId);

    if (!report) {
      throw AppError.notFound('Report', ERROR_CODES.REPORT_NOT_FOUND);
    }

    if (report.status !== 'pending') {
      throw AppError.badRequest('Report is not pending', ERROR_CODES.INVALID_STATUS);
    }

    await report.startReview();
  }

  /**
   * Resolve a report with action
   */
  async resolveReport(
    reportId: string,
    adminId: string,
    dto: ResolveReportDto,
    clientInfo?: { ip?: string; userAgent?: string }
  ): Promise<ReportResponse> {
    const report = await Report.findById(reportId);

    if (!report) {
      throw AppError.notFound('Report', ERROR_CODES.REPORT_NOT_FOUND);
    }

    if (report.status === 'resolved' || report.status === 'dismissed') {
      throw AppError.badRequest('Report is already resolved', ERROR_CODES.ALREADY_RESOLVED);
    }

    // Execute the action
    await this.executeReportAction(report, dto.action, adminId, clientInfo);

    // Resolve the report
    await report.resolve(adminId, dto.action, dto.notes);

    // Log action
    await AdminLog.createLog({
      adminId,
      action: 'report_resolved',
      target: { type: 'report', id: report._id },
      details: {
        after: { action: dto.action, notes: dto.notes },
      },
      ip: clientInfo?.ip,
      userAgent: clientInfo?.userAgent,
    });

    // Emit event
    emitter.emit('report.resolved', {
      reportId: report._id.toString(),
      action: dto.action,
      resolvedBy: adminId,
    });

    // Reload with populated fields
    const resolved = await Report.findById(reportId)
      .populate('reporterId', 'username displayName avatar')
      .populate('resolution.resolvedBy', 'name email')
      .lean();

    return this.formatReportResponse(resolved!);
  }

  /**
   * Dismiss a report
   */
  async dismissReport(
    reportId: string,
    adminId: string,
    notes?: string,
    clientInfo?: { ip?: string; userAgent?: string }
  ): Promise<ReportResponse> {
    const report = await Report.findById(reportId);

    if (!report) {
      throw AppError.notFound('Report', ERROR_CODES.REPORT_NOT_FOUND);
    }

    if (report.status === 'resolved' || report.status === 'dismissed') {
      throw AppError.badRequest('Report is already resolved', ERROR_CODES.ALREADY_RESOLVED);
    }

    // Dismiss the report
    await report.dismiss(adminId, notes);

    // Log action
    await AdminLog.createLog({
      adminId,
      action: 'report_dismissed',
      target: { type: 'report', id: report._id },
      details: { notes },
      ip: clientInfo?.ip,
      userAgent: clientInfo?.userAgent,
    });

    // Emit event
    emitter.emit('report.dismissed', {
      reportId: report._id.toString(),
      dismissedBy: adminId,
    });

    const dismissed = await Report.findById(reportId)
      .populate('reporterId', 'username displayName avatar')
      .populate('resolution.resolvedBy', 'name email')
      .lean();

    return this.formatReportResponse(dismissed!);
  }

  // ==================== EXECUTE ACTIONS ====================

  /**
   * Execute the moderation action
   */
  private async executeReportAction(
    report: ReportDocument,
    action: ReportAction,
    adminId: string,
    clientInfo?: { ip?: string; userAgent?: string }
  ): Promise<void> {
    const targetOwnerId = report.target.ownerId?.toString();

    switch (action) {
      case 'warning':
        // Send warning notification to user
        if (targetOwnerId) {
          emitter.emit('notification.create', {
            userId: targetOwnerId,
            type: 'warning',
            data: {
              reason: report.reason,
              targetType: report.target.type,
            },
          });
        }
        break;

      case 'content_removed':
        // Remove the reported content
        if (report.target.type === 'post') {
          await moderationService.deletePost(
            report.target.id.toString(),
            adminId,
            `Removed due to ${report.reason} report`,
            clientInfo
          );
        } else if (report.target.type === 'comment') {
          await moderationService.deleteComment(
            report.target.id.toString(),
            adminId,
            `Removed due to ${report.reason} report`,
            clientInfo
          );
        }
        break;

      case 'user_suspended':
        // Suspend the user
        if (targetOwnerId) {
          await moderationService.suspendUser(
            targetOwnerId,
            adminId,
            `Suspended due to ${report.reason} violation`,
            72, // 72 hours
            clientInfo
          );
        }
        break;

      case 'user_banned':
        // Ban the user
        if (targetOwnerId) {
          await moderationService.banUser(
            targetOwnerId,
            adminId,
            `Banned due to ${report.reason} violation`,
            false,
            clientInfo
          );
        }
        break;

      case 'none':
      default:
        // No action needed
        break;
    }
  }

  // ==================== STATISTICS ====================

  /**
   * Get report statistics
   */
  async getStats(): Promise<{
    pending: number;
    reviewing: number;
    resolved: number;
    dismissed: number;
    byReason: Record<ReportReason, number>;
  }> {
    return Report.getStats();
  }

  /**
   * Get pending report count
   */
  async getPendingCount(): Promise<number> {
    return Report.countPending();
  }

  // ==================== HELPERS ====================

  /**
   * Format report for response
   */
  private formatReportResponse(report: any): ReportResponse {
    return {
      id: report._id.toString(),
      reporter: report.reporterId
        ? {
            id: report.reporterId._id?.toString() || report.reporterId.toString(),
            username: report.reporterId.username || 'Unknown',
            displayName: report.reporterId.displayName || 'Unknown',
          }
        : {
            id: 'unknown',
            username: 'Unknown',
            displayName: 'Unknown',
          },
      target: {
        type: report.target.type,
        id: report.target.id.toString(),
        ownerId: report.target.ownerId?.toString(),
      },
      reason: report.reason,
      description: report.description,
      screenshots: report.screenshots,
      status: report.status,
      priority: report.priority,
      resolution: report.resolution
        ? {
            action: report.resolution.action,
            resolvedBy:
              report.resolution.resolvedBy?._id?.toString() ||
              report.resolution.resolvedBy?.toString(),
            resolvedAt: report.resolution.resolvedAt?.toISOString(),
            notes: report.resolution.notes,
          }
        : undefined,
      createdAt: report.createdAt.toISOString(),
    };
  }
}

// ==================== SINGLETON ====================

export const reportsService = new ReportsService();
