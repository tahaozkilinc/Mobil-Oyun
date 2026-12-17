import { describe, expect, it, vi } from 'vitest';
import { cleanName, playerStats } from '../../../src/meta/profile';
import { leaderboardFromEnv, SupabaseLeaderboard } from '../../../src/services/leaderboard';

function memoryStorage(): Pick<Storage, 'getItem' | 'setItem'> {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
}

describe('profile', () => {
  it('cleans names for a public board', () => {
    expect(cleanName('  Taha   Usta!!  ')).toBe('Taha Usta');
    expect(cleanName('Şükrü Çağlar')).toBe('Şükrü Çağlar');
    expect(cleanName('<script>')).toBe('script');
    expect(cleanName('a')).toBe('');
    expect(cleanName('x'.repeat(40))).toHaveLength(16);
  });

  it('adds up every room best result', () => {
    const s = playerStats({ levels: { '0': { stars: 3, best: 0.95 }, '1': { stars: 1, best: 0.4 } } });
    expect(s).toEqual({ score: 1350, stars: 4, levels: 2 });
  });
});

describe('leaderboard service', () => {
  it('stays offline without a Supabase address and key', () => {
    expect(leaderboardFromEnv({}).online).toBe(false);
    expect(leaderboardFromEnv({ VITE_SUPABASE_URL: 'https://x.supabase.co' }).online).toBe(false);
  });

  it('signs in anonymously once and writes only its own row', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fetchMock = vi.fn((url: string, init: RequestInit) => {
      calls.push({ url, init });
      if (url.includes('/auth/v1/signup'))
        return Promise.resolve(
          new Response(
            JSON.stringify({
              access_token: 'tok',
              refresh_token: 'ref',
              expires_in: 3600,
              user: { id: 'u1' },
            }),
          ),
        );
      if (init.method === 'HEAD')
        return Promise.resolve(new Response(null, { headers: { 'content-range': '0-0/41' } }));
      if (init.method === 'POST') return Promise.resolve(new Response(null, { status: 201 }));
      return Promise.resolve(
        new Response(JSON.stringify([{ player_id: 'u1', name: 'Taha', score: 900, stars: 3, levels: 1 }])),
      );
    });
    vi.stubGlobal('fetch', fetchMock);
    const board = new SupabaseLeaderboard('https://x.supabase.co', 'anon', memoryStorage());
    expect(await board.submit('Taha', { score: 900, stars: 3, levels: 1 })).toBe(true);
    const write = calls.find((c) => c.url.includes('/rest/v1/leaderboard?on_conflict'));
    expect(JSON.parse(String(write?.init.body))).toMatchObject({ player_id: 'u1', name: 'Taha', score: 900 });
    expect((write?.init.headers as Record<string, string>).Authorization).toBe('Bearer tok');
    const rows = await board.top(10);
    expect(rows?.[0]).toMatchObject({ playerId: 'u1', name: 'Taha', score: 900 });
    expect(await board.rankOf(900)).toBe(42);
    expect(calls.filter((c) => c.url.includes('/auth/v1/signup'))).toHaveLength(1);
    vi.unstubAllGlobals();
  });

  it('reports an unreachable board as null instead of throwing', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new Error('offline'))),
    );
    const board = new SupabaseLeaderboard('https://x.supabase.co', 'anon', memoryStorage());
    expect(await board.top(10)).toBeNull();
    expect(await board.submit('Taha', { score: 1, stars: 1, levels: 1 })).toBe(false);
    vi.unstubAllGlobals();
  });
});
