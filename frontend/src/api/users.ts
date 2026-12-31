import type {
  EmailChangeResult,
  FollowState,
  Me,
  Page,
  PasswordChangeResult,
  Post,
  Profile,
  Reply,
  SignedInSession,
  TokenResponse,
  TwoFactorSetup,
  UserCard,
  UserSettings,
} from '@/types/api';

import { api, turnstileHeaders } from './client';
import { fitForUpload } from '@/utils/upload';

export interface ProfilePayload {
  display_name: string;
  bio: string | null;
  location: string | null;
  website: string | null;
  github_url?: string | null;
  linkedin_url?: string | null;
  twitter_url?: string | null;
  skills?: string[];
  availability?: string | null;
  banner_color?: string | null;
  banner_preset?: string | null;
}

export interface BookmarkFilters {
  collection_id?: number;
  oldest_first?: boolean;
  with_notes?: boolean;
}

export const usersApi = {
  me: () => api.get<Me>('/users/me').then((r) => r.data),
  updateProfile: (payload: ProfilePayload) => api.patch<Me>('/users/me/profile', payload).then((r) => r.data),
  updateUsername: (username: string) => api.patch<Me>('/users/me/username', { username }).then((r) => r.data),
  updateEmail: (email: string, current_password: string, turnstileToken?: string | null) =>
    api
      .post<EmailChangeResult>(
        '/users/me/email',
        { email, current_password },
        { headers: turnstileHeaders(turnstileToken) },
      )
      .then((r) => r.data),
  verifyEmail: (payload: { challenge_id: string; code: string }) =>
    api.post<Me>('/users/me/email/verify', payload).then((r) => r.data),
  changePassword: (
    payload: { current_password: string; new_password: string; new_password_confirm: string },
    turnstileToken?: string | null,
  ) =>
    api
      .post<PasswordChangeResult>('/users/me/password', payload, { headers: turnstileHeaders(turnstileToken) })
      .then((r) => r.data),
  verifyPassword: (payload: { challenge_id: string; code: string }) =>
    api.post<TokenResponse>('/users/me/password/verify', payload).then((r) => r.data),

  sessions: () => api.get<SignedInSession[]>('/users/me/sessions').then((r) => r.data),
  endSession: (id: number) => api.delete(`/users/me/sessions/${id}`),
  endOtherSessions: () => api.post<{ detail: string }>('/users/me/sessions/revoke-others').then((r) => r.data),
  identities: () =>
    api.get<import('@/types/api').ConnectedIdentity[]>('/users/me/identities').then((r) => r.data),
  disconnectIdentity: (provider: 'github' | 'google') => api.delete(`/users/me/identities/${provider}`),
  skills: () => api.get<string[]>('/users/skills').then((r) => r.data),
  githubShowcase: (username: string, year?: number) =>
    api
      .get<import('@/types/api').GitHubShowcaseData | null>(`/users/${encodeURIComponent(username)}/github`, {
        params: year ? { year } : undefined,
      })
      .then((r) => r.data),
  syncGitHub: () =>
    api.post<import('@/types/api').GitHubShowcaseData>('/users/me/github/sync').then((r) => r.data),
  updateGitHubPreferences: (payload: {
    show_on_profile?: boolean;
    show_contributions?: boolean;
    selected_repos?: string[];
  }) =>
    api.patch<import('@/types/api').GitHubShowcaseData>('/users/me/github/preferences', payload).then((r) => r.data),
  exportData: () => api.get('/users/me/export', { responseType: 'blob' }).then((r) => r.data as Blob),
  updateInterests: (interest_ids: number[]) => api.put<Me>('/users/me/interests', { interest_ids }).then((r) => r.data),
  updateSettings: (payload: Partial<UserSettings>) =>
    api.patch<UserSettings>('/users/me/settings', payload).then((r) => r.data),
  completeOnboarding: () => api.post<Me>('/users/me/onboarding/complete').then((r) => r.data),
  uploadAvatar: async (file: File, onProgress?: (percent: number) => void) => {
    const form = new FormData();
    form.append('file', await fitForUpload(file));
    return api
      .post<Me>('/users/me/avatar', form, {
        onUploadProgress: (event) => {
          if (event.total) onProgress?.(Math.round((event.loaded / event.total) * 100));
        },
      })
      .then((r) => r.data);
  },
  removeAvatar: () => api.delete<Me>('/users/me/avatar').then((r) => r.data),
  uploadBanner: async (file: File) => {
    const form = new FormData();
    form.append('file', await fitForUpload(file));
    return api.post<Me>('/users/me/banner', form).then((r) => r.data);
  },
  removeBanner: () => api.delete<Me>('/users/me/banner').then((r) => r.data),
  deleteAccount: (password: string) => api.delete('/users/me', { data: { password } }),
  bookmarks: (page: number, filters: BookmarkFilters = {}) =>
    api.get<Page<Post>>('/users/me/bookmarks', { params: { page, ...filters } }).then((r) => r.data),

  recommended: (limit = 6) => api.get<UserCard[]>('/users/recommended', { params: { limit } }).then((r) => r.data),
  profile: (username: string) => api.get<Profile>(`/users/${encodeURIComponent(username)}`).then((r) => r.data),
  pinnedPosts: (username: string) =>
    api.get<Post[]>(`/users/${encodeURIComponent(username)}/pinned`).then((r) => r.data),
  submitAppeal: (payload: { message: string; post_id?: number | null }) =>
    api.post('/users/me/appeals', payload).then((r) => r.data),
  myAppeals: () => api.get('/users/me/appeals').then((r) => r.data),
  posts: (username: string, page: number) =>
    api.get<Page<Post>>(`/users/${encodeURIComponent(username)}/posts`, { params: { page } }).then((r) => r.data),
  replies: (username: string, page: number) =>
    api.get<Page<Reply>>(`/users/${encodeURIComponent(username)}/replies`, { params: { page } }).then((r) => r.data),
  followers: (username: string, page: number) =>
    api
      .get<Page<UserCard>>(`/users/${encodeURIComponent(username)}/followers`, { params: { page } })
      .then((r) => r.data),
  following: (username: string, page: number) =>
    api
      .get<Page<UserCard>>(`/users/${encodeURIComponent(username)}/following`, { params: { page } })
      .then((r) => r.data),
  follow: (userId: number) => api.post<FollowState>(`/users/${userId}/follow`).then((r) => r.data),
  unfollow: (userId: number) => api.delete<FollowState>(`/users/${userId}/follow`).then((r) => r.data),

  block: (userId: number) => api.post(`/users/${userId}/block`),
  unblock: (userId: number) => api.delete(`/users/${userId}/block`),
  blocked: (page: number) => api.get<Page<UserCard>>('/users/me/blocked', { params: { page } }).then((r) => r.data),

  twoFactorSetup: (password: string) =>
    api.post<TwoFactorSetup>('/users/me/two-factor/setup', { password }).then((r) => r.data),
  twoFactorEnable: (code: string) =>
    api.post<{ recovery_codes: string[] }>('/users/me/two-factor/enable', { code }).then((r) => r.data.recovery_codes),
  twoFactorDisable: (password: string, code: string) => api.post('/users/me/two-factor/disable', { password, code }),
  newRecoveryCodes: (password: string) =>
    api
      .post<{ recovery_codes: string[] }>('/users/me/two-factor/recovery-codes', { password })
      .then((r) => r.data.recovery_codes),
};
