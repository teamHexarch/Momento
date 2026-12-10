import { enc, request, send } from './client';
import type {
  AlbumChanges, AlbumList, AlbumPage, AlbumPreview, AlbumSummary, AppNotification, Comment, Config, Device,
  DirectUploadPlan, GameLinks, GameRound, GamesAnswer, Group, HiddenPhoto, JoinResult, NearbyEvent, Notify, ReactionPerson, Review,
  ReviewInput, TrashPhoto, User,
} from './types';

export * from './client';
export * from './types';

type Ids = { photoIds: string[] } | { all: true; album?: string };
/** Where the phone is, as the server checks it (eventAdmission.js inZone): all four, timestamp in ms, at most 2 minutes old */
export type Location = { lat: number; lng: number; accuracy: number; timestamp: number };
/** 409 from login when the device limit is reached */
export type SessionLimit = { code: 'SESSION_LIMIT_REACHED'; max: number; devices: Device[]; pendingLoginToken: string; challenge?: string };

/** Every call the app makes. Paths and bodies match the website (Client/src/lib/api.ts) and the server's routes */
export const api = {
  config: () => request<Config>('/api/config'),
  support: (b: { topic: string; name: string; email: string; message: string }) => send<unknown>('POST', '/api/support', b),

  auth: {
    me: () => request<{ user: User | null }>('/api/auth/me'),
    consent: () => request<{ current: { tos: string; privacy: string }; upToDate: boolean; required?: boolean }>('/api/auth/consent'),
    acceptConsent: (v: { tos: string; privacy: string }) => send<{ upToDate: boolean }>('POST', '/api/auth/consent', v),
    update: (patch: { name?: string; notify?: Partial<Notify> }) => send<{ user: User }>('PATCH', '/api/auth/me', patch),
    /** The captcha token comes from the sign-up screen's robot box; the server checks the age and the terms too */
    signup: (b: { name: string; email: string; password: string; birthDate: string; guardianOk: boolean; acceptTerms: true; termsVersion?: string; captchaToken: string; joinCode?: string }) =>
      send<{ user: User }>('POST', '/api/auth/signup', b),
    login: (b: { email: string; password: string }) => send<{ user: User }>('POST', '/api/auth/login', b),
    /** Continue with Google: the ticket and secret from auth/googleSignIn.ts; a new account also needs the date of birth */
    google: (b: { ticket: string; verifier: string; acceptTerms: true; termsVersion?: string; birthDate?: string; guardianOk?: boolean }) =>
      send<{ user: User }>('POST', '/api/auth/google/app', b),
    logout: () => request<unknown>('/api/auth/logout', { method: 'POST' }),
    removeAvatar: () => request<{ user: User }>('/api/auth/avatar', { method: 'DELETE' }),
    exportData: () => request<unknown>('/api/auth/me/export'),
    deleteAccount: (password?: string) => send<unknown>('DELETE', '/api/auth/me', password ? { password } : {}),
    resendVerification: () => request<{ retryAt?: string }>('/api/auth/verify-email/resend', { method: 'POST' }),
    forgotPassword: (email: string) => send<unknown>('POST', '/api/auth/password/forgot', { email }),
    resetPassword: (token: string, password: string) => send<{ user: User }>('POST', '/api/auth/password/reset', { token, password }),
    changeEmail: (email: string, password?: string) => send<unknown>('POST', '/api/auth/email', { email, password }),
    passwordCode: (currentPassword: string) => send<unknown>('POST', '/api/auth/password/code', { currentPassword }),
    verifyPasswordCode: (code: string) => send<{ ticket: string }>('POST', '/api/auth/password/code/verify', { code }),
    setPassword: (ticket: string, newPassword: string, newPasswordAgain: string) => send<unknown>('POST', '/api/auth/password', { ticket, newPassword, newPasswordAgain }),
    /** Device limit reached: sign out one device (or the oldest) and log in here */
    takeover: (pendingLoginToken: string, pick: { deviceId: string } | { oldest: true }) =>
      send<{ user: User; signedOut?: { id: string; name: string | null } }>('POST', '/api/auth/devices/takeover', { pendingLoginToken, ...pick }),
    devices: () => request<{ devices: Device[]; max: number | null; count: number }>('/api/auth/devices'),
    signOutDevice: (id: string) => request<unknown>('/api/auth/devices/' + enc(id), { method: 'DELETE' }),
    signOutOthers: () => request<{ signedOut: number }>('/api/auth/devices/sign-out-others', { method: 'POST' }),
  },

  albums: {
    list: () => request<AlbumList>('/api/albums'),
    page: (id: string, q: { limit?: number; before?: string | null; sort?: string; order?: 'asc' | 'desc' } = {}) => {
      const p = new URLSearchParams();
      p.set('limit', String(q.limit ?? 200));
      if (q.before) p.set('before', q.before);
      if (q.sort) p.set('sort_by', q.sort);
      if (q.order) p.set('order', q.order);
      return request<AlbumPage>(`/api/albums/${enc(id)}?${p}`);
    },
    changes: (id: string, since: number) => request<AlbumChanges>(`/api/albums/${enc(id)}?since=${since}`),
    create: (b: Record<string, unknown>) => send<{ album: AlbumSummary }>('POST', '/api/albums', b),
    update: (id: string, b: Record<string, unknown>) => send<{ album: AlbumSummary }>('PATCH', '/api/albums/' + enc(id), b),
    remove: (id: string) => request<unknown>('/api/albums/' + enc(id), { method: 'DELETE' }),
    leave: (id: string) => request<unknown>('/api/albums/' + enc(id) + '/membership', { method: 'DELETE' }),
    save: (id: string, saved: boolean) => send<{ saved: boolean }>('POST', `/api/albums/${enc(id)}/save`, { saved }),
    hide: (id: string, b: { photoIds: string[]; hidden?: boolean }) => send<{ hiddenCount: number }>('POST', `/api/albums/${enc(id)}/hidden`, b),
    join: (code: string, location?: Location) => send<JoinResult>('POST', '/api/albums/join', location ? { code, location } : { code }),
    preview: (code: string) => request<AlbumPreview>('/api/albums/preview/' + enc(code)),
    remind: (id: string) => request<unknown>(`/api/albums/${enc(id)}/remind`, { method: 'POST' }),
    removeCover: (id: string) => request<{ album: AlbumSummary }>(`/api/albums/${enc(id)}/cover`, { method: 'DELETE' }),
    known: (id: string, hashes: string[]) => send<{ known: string[] }>('POST', `/api/albums/${enc(id)}/photos/known`, { hashes }),
    consent: (id: string, termsVersion: string) => send<{ ok: true }>('POST', `/api/albums/${enc(id)}/consent`, { termsVersion }),
    planUploads: (id: string, files: { name: string; size: number; sha256: string }[]) =>
      send<DirectUploadPlan>('POST', `/api/albums/${enc(id)}/uploads`, { files }),
    processUploads: (id: string, tickets: string[]) => send<Record<string, unknown>>('POST', `/api/albums/${enc(id)}/uploads/process`, { tickets }, { timeoutMs: 120000 }),
    checks: (id: string) => request<{ checks: unknown[] }>(`/api/albums/${enc(id)}/checks`),
    dismissCheck: (id: string, check: string) => request<unknown>(`/api/albums/${enc(id)}/checks/${enc(check)}`, { method: 'DELETE' }),
  },

  photos: {
    bookmarked: () => request<{ photos: import('./types').Photo[] }>('/api/photos/bookmarked'),
    remove: (id: string) => request<unknown>('/api/photos/' + enc(id), { method: 'DELETE' }),
    bookmark: (id: string, bookmarked: boolean) => send<{ bookmarked: boolean }>('POST', `/api/photos/${enc(id)}/bookmark`, { bookmarked }),
    react: (id: string, emoji: string | null) => send<{ reactions: Record<string, number>; reaction: string | null }>('POST', `/api/photos/${enc(id)}/reaction`, { emoji }),
    reactions: (id: string) => request<{ people: ReactionPerson[] }>(`/api/photos/${enc(id)}/reactions`),
    comments: (id: string) => request<{ comments: Comment[]; allowComments?: boolean; [k: string]: unknown }>(`/api/photos/${enc(id)}/comments`),
    comment: (id: string, text: string) => send<{ comment: Comment; commentCount: number }>('POST', `/api/photos/${enc(id)}/comments`, { text }),
    deleteComment: (id: string, commentId: string) => request<unknown>(`/api/photos/${enc(id)}/comments/${enc(commentId)}`, { method: 'DELETE' }),
    report: (id: string, reason: 'nudity' | 'abuse' | 'privacy' | 'copyright' | 'other', note?: string) =>
      send<unknown>('POST', `/api/photos/${enc(id)}/report`, { reason, note }),
  },

  trash: {
    list: (album?: string) => request<{ photos: TrashPhoto[] }>('/api/trash' + (album ? '?album=' + enc(album) : '')),
    move: (photoIds: string[]) => send<{ moved: number; skipped: number }>('POST', '/api/trash', { photoIds }),
    restore: (b: Ids) => send<{ restored: number }>('POST', '/api/trash/restore', b),
    purge: (b: Ids) => send<{ purged: number }>('POST', '/api/trash/purge', b),
  },
  hidden: (album?: string) => request<{ photos: HiddenPhoto[] }>('/api/hidden' + (album ? '?album=' + enc(album) : '')),

  groups: {
    list: () => request<{ groups: Group[]; invites?: unknown[] }>('/api/groups'),
    create: (name: string) => send<{ group: Group }>('POST', '/api/groups', { name }),
    get: (id: string) => request<{ group: Group }>('/api/groups/' + enc(id)),
    rename: (id: string, name: string) => send<{ group: Group }>('PATCH', '/api/groups/' + enc(id), { name }),
    remove: (id: string) => request<unknown>('/api/groups/' + enc(id), { method: 'DELETE' }),
    join: (code: string) => send<{ group: Group }>('POST', '/api/groups/join', { code }),
    preview: (code: string) => request<{ group: Partial<Group> & { memberCount?: number; ownerName?: string } }>('/api/groups/preview/' + enc(code)),
    inviteLink: (id: string) => request<{ code?: string; url?: string }>(`/api/groups/${enc(id)}/invite-link`, { method: 'POST' }),
    leave: (id: string) => request<unknown>(`/api/groups/${enc(id)}/members/me`, { method: 'DELETE' }),
    removeMember: (id: string, member: string) => request<unknown>(`/api/groups/${enc(id)}/members/${enc(member)}`, { method: 'DELETE' }),
    acceptInvite: (id: string) => request<unknown>(`/api/groups/invites/${enc(id)}/accept`, { method: 'POST' }),
    declineInvite: (id: string) => request<unknown>(`/api/groups/invites/${enc(id)}/decline`, { method: 'POST' }),
  },

  events: {
    nearby: (lat: number, lng: number, radius: number) =>
      request<{ events: NearbyEvent[] }>(`/api/events/nearby?lat=${lat.toFixed(5)}&lng=${lng.toFixed(5)}&radius=${radius}`),
    requests: () => request<{ requests: { name: string; status: string }[] }>('/api/events/requests'),
    answerRequest: (albumId: string, userId: string, approve: boolean) => send<unknown>('POST', `/api/events/${enc(albumId)}/requests/${enc(userId)}`, { approve }),
    policy: (albumId: string, b: { joiningOpen?: boolean; locationRequired?: boolean; joinDeadline?: string | null }) =>
      send<{ ok: true }>('PATCH', `/api/events/${enc(albumId)}/policy`, b),
    join: (albumId: string, location?: Location) => send<{ already?: boolean; pending?: boolean; album?: AlbumSummary }>('POST', `/api/events/${enc(albumId)}/join`, location ? { location } : {}),
  },

  games: {
    list: (albumId: string) => request<GamesAnswer>(`/api/albums/${enc(albumId)}/games`),
    one: (albumId: string, round: string) => request<{ game: GameRound }>(`/api/albums/${enc(albumId)}/games/${enc(round)}`),
    /** vote, answer, guess, claims, entries, pick, start, next, end, shortlist, podium */
    act: <T = { game?: GameRound }>(albumId: string, round: string, action: string, body: Record<string, unknown> = {}) =>
      send<T>('POST', `/api/albums/${enc(albumId)}/games/${enc(round)}/${action}`, body),
    /** Take back a bingo claim (claims/:tile), a battle entry (entries/:photo) or a competition entry (submissions/:id) */
    undo: (albumId: string, round: string, what: string) =>
      request<unknown>(`/api/albums/${enc(albumId)}/games/${enc(round)}/${what}`, { method: 'DELETE' }),
    create: (albumId: string, body: Record<string, unknown>) => send<{ game: GameRound }>('POST', `/api/albums/${enc(albumId)}/games`, body),
    remove: (albumId: string, round: string) => request<unknown>(`/api/albums/${enc(albumId)}/games/${enc(round)}`, { method: 'DELETE' }),
    pair: (albumId: string, round: string) =>
      request<{ pair: (GameLinks & { photo: string })[] | null; reason?: string }>(`/api/albums/${enc(albumId)}/games/${enc(round)}/pair`),
  },

  reviews: {
    mine: () => request<{ mine: Review | null }>('/api/reviews'),
    post: (b: ReviewInput) => send<{ review: Review }>('POST', '/api/reviews', b),
    remove: (id: string) => request<{ ok: true }>('/api/reviews/' + enc(id), { method: 'DELETE' }),
  },

  notifications: {
    list: (before?: string) => request<{ notifications: AppNotification[]; unread: number; more: boolean }>('/api/notifications' + (before ? '?before=' + enc(before) : '')),
    unread: () => request<{ unread: number }>('/api/notifications/unread'),
    read: (b: { ids?: string[]; album?: string; all?: true } = {}) => send<{ unread: number }>('POST', '/api/notifications/read', b),
    clear: (before?: string) => send<unknown>('POST', '/api/notifications/clear', { before }),
  },
};
