import type { GameRound, GameType } from '@/api';
import type { Palette } from '@/theme/tokens';

/** Each game's colour and symbol, as on the website (text on these colours is always dark ink) */
export const GAME_TYPES: Record<GameType, { name: string; blurb: string; color: string; icon: string }> = {
  poll: { name: 'Poll', blurb: 'Everyone votes on one question.', color: '#3BA4F5', icon: '📊' },
  trivia: { name: 'Quiz', blurb: 'Timed questions; quick right answers score more.', color: '#FFB020', icon: '🧠' },
  battle: { name: 'Photo battle', blurb: 'Guests enter photos and vote between two at a time.', color: '#FF5A5F', icon: '⚔️' },
  bingo: { name: 'Scavenger bingo', blurb: 'Fill a card of prompts with your own photos.', color: '#2FCB8E', icon: '🎯' },
  crop: { name: 'Mystery crop', blurb: 'Guess the event photo from a close-up.', color: '#2F7F77', icon: '🔍' },
  contest: { name: 'Photo competition', blurb: 'Guests upload entries; you pick the winners.', color: '#FF4FA3', icon: '📸' },
};
/** A game's colour in this theme: the quiz's amber is moonlit violet at night, where the app has no orange */
export const gameColor = (type: GameType, c: Palette) => (type === 'trivia' && c.scheme === 'dark' ? '#B3A6FF' : GAME_TYPES[type].color);
export const TYPE_ORDER: GameType[] = ['poll', 'trivia', 'battle', 'bingo', 'crop', 'contest'];
/** Games that can have a time limit (the server's TIMED_TYPES) */
export const TIMED = new Set<GameType>(['poll', 'battle', 'bingo']);
export const LIMIT_MINUTES = [2, 5, 10, 15, 30, 60, 120];
export const GAME_INK = '#10201E';

/** "4:05", "1 h 20 min", "12 s" */
export function timeLeft(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  if (s >= 3600) { const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60); return `${h} h${m ? ` ${m} min` : ''}`; }
  if (s >= 60) return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  return `${s} s`;
}

export const MEDALS: Record<number, string> = { 1: '🥇', 2: '🥈', 3: '🥉' };

/** The clock a round shows: a live game with a time limit, or the current quiz question */
export function clockOf(r: GameRound, now: number): number | null {
  if (r.status !== 'live') return null;
  if ((r.type === 'trivia' || r.type === 'crop') && r.question) return new Date(r.question.endsAt).getTime() - now;
  return r.endsAt ? new Date(r.endsAt).getTime() - now : null;
}
