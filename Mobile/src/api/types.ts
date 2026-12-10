import type { Picture } from '@/ui/imageUri';

/**
 * The Momento API's shapes, as the server sends them. Copied from Client/src/lib/api.ts (the website's typed
 * client) and the server's controllers; keep the three in step.
 */
export type Notify = { photos: boolean; closing: boolean; recap: boolean; activity?: boolean; feedback?: boolean };
export type User = {
  id: string; name: string; email: string; avatarUrl?: string; hasAvatar?: boolean;
  emailVerified?: boolean; verificationResendAt?: string | null; plan?: string; hasPassword?: boolean; providers?: string[];
  notify: Notify;
};

export type Role = 'host' | 'guest' | 'public';
export type Venue = { address?: string; placeId?: string; lat?: number; lng?: number };
export type Zone = { lat: number; lng: number; radiusM: number };
export type AlbumSummary = {
  id: string; name: string; date: string; place?: string; saved: boolean;
  venue?: Venue; startsAt?: string; endsAt?: string; uploadLeadMin?: number;
  role: Role; status?: string; live?: boolean; opensAt?: string; closes?: string;
  /** false once photos can't be added any more; plain albums take photos any time (anytimeUploads) and are always "live" */
  open?: boolean; anytimeUploads?: boolean;
  joiningOpen?: boolean; locationRequired?: boolean; joinDeadline?: string | null; requests?: JoinRequest[];
  zone?: Zone; visibility?: 'invite' | 'public' | string;
  code?: string;
  photos: number; mine: number; guests: number;
  trashCount?: number;
  pics?: string[]; hostName?: string; hostIsYou?: boolean;
  cover?: Picture; hasHostCover?: boolean; keepHostCover?: boolean;
  group?: { id: string; name: string }; anywhere?: boolean;
  waiting?: number; unread?: number; muteActivity?: boolean;
  games?: boolean; allowComments?: boolean;
};
export type JoinRequest = { user: string; name: string; status: 'pending' | 'approving' | 'declined'; at: string };
export type Reactions = Record<string, number>;
export type Photo = {
  id: string; url: string; thumbnailUrl: string; miniUrl?: string; downloadUrl?: string;
  by: string; mine?: boolean; at?: string; takenAt?: string | null; name?: string; size?: number;
  liked?: boolean; bookmarked?: boolean; reactions?: Reactions; reaction?: string | null;
  commentCount?: number; hidden?: boolean;
};
export type UploadCheck = { id: string; state: string; name?: string; reason?: string; [k: string]: unknown };
export type AlbumDetail = AlbumSummary & {
  hiddenCount?: number; trashCount?: number; uploadConsent?: { termsVersion: string; at: string } | null; termsVersion?: string;
};
export type AlbumPage = {
  album: AlbumDetail; photos: Photo[]; checks?: UploadCheck[];
  total?: number; nextBefore?: string | null; nextSince?: number;
};
export type AlbumChanges = { photos: Photo[]; removed: string[]; total: number; nextSince: number; tooMany?: boolean; checks?: UploadCheck[] };
export type AlbumList = {
  albums: AlbumSummary[];
  recent?: { albumId: string; photoId: string; url: string; by: string; at: string }[];
  /** the newest photos grouped into who-added-what batches ("You" for your own), newest first */
  feed?: { albumId: string; by: string; n: number; pics: string[]; at: string }[];
  invites?: { id: string; code: string; name: string; date: string; place?: string; by: string; at: string }[];
  trashCount: number; hiddenCount: number;
};
export type AlbumPreview = {
  album: {
    code: string; name: string; date: string; place?: string; venue?: { address?: string };
    startsAt?: string; endsAt?: string; status?: string; live?: boolean; opensAt?: string;
    hostName: string; hostAvatar?: string; photos: number; guests: number; visibility?: string; group?: boolean; cover?: Picture;
    joining: { open: boolean; needsLocation: boolean; radiusM?: number; approval: boolean };
  };
  signedIn: boolean; member: boolean;
};
export type JoinResult = { already?: boolean; album?: AlbumSummary; pending?: boolean };

export type TrashPhoto = Pick<Photo, 'id' | 'url' | 'thumbnailUrl' | 'miniUrl' | 'downloadUrl'> & { albumId: string; albumName: string; deletedAt: string; purgeAt: string };
export type HiddenPhoto = Pick<Photo, 'id' | 'url' | 'thumbnailUrl' | 'miniUrl' | 'downloadUrl' | 'by'> & { albumId: string; albumName: string };

export type Comment = { id: string; text: string; by: string; at: string; mine?: boolean; canDelete?: boolean; avatarUrl?: string; [k: string]: unknown };
export type ReactionPerson = { name: string; emoji: string; you?: boolean; avatarUrl?: string };

export type GroupMember = { id: string; name: string; avatarUrl?: string; role: 'owner' | 'member'; you: boolean; since: string };
export type Group = { id: string; name: string; role: 'owner' | 'member'; members: GroupMember[]; inviteCode?: string; invites?: unknown[] };
export type GroupInvite = { id: string; group: { id: string; name: string }; by?: string; at?: string };

/** GET /api/config (Server/src/app.js) */
export type Config = {
  captcha?: { provider: string; siteKey: string } | null; googleClientId?: string | null; mapsApiKey?: string | null;
  features?: { groups?: boolean; push?: boolean; gameTypes?: string[] };
  termsVersion?: string;
  uploads?: { maxPhotoMB: number; maxRawMB: number; rawTypes?: string[]; direct?: boolean };
};
export type Device = { id: string; name: string; loggedInAt?: string; lastActiveAt?: string; expiresAt: string; current?: boolean; ipPrefix?: string | null };
/** GET /api/events/nearby (Server/src/controllers/eventController.js) */
export type NearbyEvent = Omit<AlbumSummary, 'role' | 'saved' | 'mine'> & { distanceM?: number; inside?: boolean; joined?: boolean; direction?: string };

export type ReviewPart = 'join' | 'upload' | 'quality' | 'find';
export type ReviewRole = 'host' | 'guest';
export type ReviewScores = Partial<Record<ReviewPart, number>>;
export type Review = { id: string; rating: 1 | 2 | 3 | 4 | 5; scores?: ReviewScores; role?: ReviewRole; body?: string; createdAt: string; updatedAt?: string };
export type ReviewInput = { rating: number; scores: ReviewScores; role?: ReviewRole; body?: string };

/** One inbox item (Server/src/services/notifyService.js describe()) */
export type AppNotification = {
  id: string; type: string; read: boolean; at: string; emoji?: string; count?: number;
  actor?: { id: string; name: string; avatarUrl?: string };
  by?: string; avatarUrl?: string; albumId?: string; albumName?: string;
  photoIds?: string[]; photoId?: string; gameId?: string; gameTitle?: string; thumbUrl?: string;
  title: string; text: string; body?: string;
};

export type DirectUploadLink = { i: number; ticket: string; url: string; method: 'PUT'; headers: Record<string, string> };
export type DirectUploadPlan = { uploads: DirectUploadLink[]; skipped: number[]; tooBig: string[]; expiresIn: number };
export type UploadAnswer = { checks?: UploadCheck[]; skipped?: number; [k: string]: unknown };

/** One game round (GET /api/albums/:id/games). The server's shape varies by game type: kept loose */
export type GameType = 'poll' | 'trivia' | 'crop' | 'bingo' | 'battle' | 'contest';
export type GameLinks = { url: string; thumbnailUrl: string; miniUrl?: string };
type GameBase = {
  id: string; title: string; status: 'draft' | 'live' | 'ended';
  startedAt: string | null; endedAt: string | null; endsAt: string | null; minutes: number | null; untilEventEnds: boolean;
  results?: { name: string; points: number; place: number; mine: boolean }[]; iWon?: boolean;
};
export type PollRound = GameBase & {
  type: 'poll'; question: string; total: number; myChoice: number | null;
  options: { id: number; text: string; votes: number; percent: number }[];
};
export type QuizRound = GameBase & {
  type: 'trivia' | 'crop'; questionCount: number; current: number | null; myScore: number;
  question: null | {
    index: number; text: string; options: string[]; seconds: number; endsAt: string; answer?: number; answers: number;
    stage?: number; stages?: number; points?: number; image?: string; nextStageAt?: string | null; photo?: string; url?: string; thumbnailUrl?: string;
  };
  myAnswer: null | { option: number; correct?: boolean; points?: number };
};
export type BingoRound = GameBase & {
  type: 'bingo'; size: number; myTiles: number; myLines: number; fullCard: boolean; myScore: number;
  tiles: { index: number; prompt: string; claims: number; mine: (GameLinks & { photo: string }) | null }[];
  leaders: { rank: number; name: string; mine: boolean; tiles: number; lines: number; full: boolean; points: number }[];
};
export type BattleRound = GameBase & {
  type: 'battle'; maxEntries: number; entries: number; myEntries: string[]; myVotes: number; canEnter: boolean; canVote: boolean;
  standings: (GameLinks & { rank: number; photo: string; by: string; mine: boolean; wins: number; losses: number; rating: number; place?: number | null })[];
};
export type ContestEntryView = GameLinks & { entry: string; by: string; mine: boolean };
export type ContestRound = GameBase & {
  type: 'contest'; phase: string; maxEntries: number; entries: number; canEnter: boolean;
  myEntries: (GameLinks & { id: string })[];
  finalists: (ContestEntryView & { score?: number; reason?: string })[];
  podium: (ContestEntryView & { place: number })[];
  all?: (GameLinks & { id: string; by: string; level: number; score: number | null })[];
  top?: (ContestEntryView & { rank: number })[];
};
export type GameRound = PollRound | QuizRound | BingoRound | BattleRound | ContestRound;
export type GamesAnswer = {
  enabled: boolean; off: boolean; host: boolean; pollEveryMs: number; rounds: GameRound[];
  leaderboard: { rank: number; name: string; points: number; mine: boolean }[];
  winsBoard: { rank: number; name: string; wins: number; points: number; mine: boolean }[];
  myPoints: number; myWins: number;
};
