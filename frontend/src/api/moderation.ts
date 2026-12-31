import type {
  Decision,
  DecisionResult,
  ModerationSummary,
  Page,
  ReportAck,
  ReportCase,
  ReportReason,
  RestrictedAccount,
} from '@/types/api';

import { api } from './client';

export const reportsApi = {
  report: (postId: number, reason: ReportReason, details: string | null) =>
    api.post<ReportAck>(`/posts/${postId}/report`, { reason, details }).then((r) => r.data),
};

/** Moderators only: the API answers 403 admin_required for everyone else. */
export const moderationApi = {
  summary: () => api.get<ModerationSummary>('/admin/summary').then((r) => r.data),
  cases: (status: 'open' | 'resolved', page: number) =>
    api.get<Page<ReportCase>>('/admin/reports', { params: { status, page } }).then((r) => r.data),
  case: (reportId: number) => api.get<ReportCase>(`/admin/reports/${reportId}`).then((r) => r.data),
  decide: (reportId: number, decision: Decision) =>
    api.post<DecisionResult>(`/admin/reports/${reportId}/decision`, decision).then((r) => r.data),
  restricted: () => api.get<RestrictedAccount[]>('/admin/restricted').then((r) => r.data),
  lift: (userId: number) => api.post<RestrictedAccount>(`/admin/users/${userId}/lift`).then((r) => r.data),
  securityOverview: () => api.get('/admin/security/overview').then((r) => r.data),
  securityEvents: (eventType?: string, limit = 50) =>
    api
      .get('/admin/security/events', { params: { event_type: eventType || undefined, limit } })
      .then((r) => r.data),
  auditLogs: (limit = 50) => api.get('/admin/security/audit-logs', { params: { limit } }).then((r) => r.data),
  securityUserAction: (
    userId: number,
    payload: {
      action: 'mark_legitimate' | 'set_trust' | 'warn' | 'restrict' | 'temp_suspend' | 'perm_suspend' | 'restore';
      reason?: string;
      days?: number;
      trust_level?: 'new' | 'regular' | 'trusted';
    },
  ) => api.post(`/admin/security/users/${userId}/action`, payload).then((r) => r.data),
  securityPostAction: (postId: number, payload: { action: 'restore' | 'hide' | 'remove'; reason?: string }) =>
    api.post(`/admin/security/posts/${postId}/action`, payload).then((r) => r.data),
  securityAppeals: (status = 'open', limit = 50) =>
    api.get('/admin/security/appeals', { params: { status, limit } }).then((r) => r.data),
  resolveAppeal: (appealId: number, payload: { decision: 'approved' | 'rejected'; note?: string }) =>
    api.post(`/admin/security/appeals/${appealId}/resolve`, payload).then((r) => r.data),
};
