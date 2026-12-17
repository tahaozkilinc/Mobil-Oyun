import type { PlayerStats } from '../meta/profile';

export interface LeaderboardRow {
  readonly playerId: string;
  readonly name: string;
  readonly score: number;
  readonly stars: number;
  readonly levels: number;
}

export interface LeaderboardService {
  /** False until a server is set up: the game then shows the board as "coming soon". */
  readonly online: boolean;
  /** This device's player id on the board, once it has one. */
  readonly playerId: string | null;
  /** Sends the player's name and totals; quietly does nothing when offline or failing. */
  submit(name: string, stats: PlayerStats): Promise<boolean>;
  /** The best players, highest score first; null when the board cannot be reached. */
  top(limit: number): Promise<LeaderboardRow[] | null>;
  /** 1-based place a score would take; null when unknown. */
  rankOf(score: number): Promise<number | null>;
}

/** No server configured yet: nothing is sent and nothing is invented. */
export class OfflineLeaderboard implements LeaderboardService {
  readonly online = false;
  readonly playerId = null;
  submit(): Promise<boolean> {
    return Promise.resolve(false);
  }
  top(): Promise<LeaderboardRow[] | null> {
    return Promise.resolve(null);
  }
  rankOf(): Promise<number | null> {
    return Promise.resolve(null);
  }
}

interface Session {
  readonly accessToken: string;
  readonly refreshToken: string;
  /** Epoch ms after which the access token is refreshed. */
  readonly expiresAt: number;
  readonly userId: string;
}

const SESSION_KEY = 'fayans-ustasi.board-session';
const TABLE = 'leaderboard';
const REQUEST_TIMEOUT_MS = 8000;
/** Refresh this long before the token runs out. */
const REFRESH_MARGIN_MS = 60_000;

interface AuthReply {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  user?: { id?: string };
}

interface BoardRecord {
  player_id: string;
  name: string;
  score: number;
  stars: number;
  levels: number;
}

/**
 * Supabase board through its REST API (no SDK, so nothing heavy is loaded). Each device signs in
 * anonymously; the table's row-level security lets a player write only their own row, so the
 * player id is the signed-in user's id and cannot be forged from the client.
 */
export class SupabaseLeaderboard implements LeaderboardService {
  readonly online = true;
  private session: Session | null = null;
  private signingIn: Promise<Session | null> | null = null;

  constructor(
    private readonly url: string,
    private readonly anonKey: string,
    private readonly storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage,
  ) {
    this.session = this.loadSession();
  }

  get playerId(): string | null {
    return this.session?.userId ?? null;
  }

  async submit(name: string, stats: PlayerStats): Promise<boolean> {
    const session = await this.ensureSession();
    if (!session) return false;
    const record: BoardRecord = {
      player_id: session.userId,
      name,
      score: stats.score,
      stars: stats.stars,
      levels: stats.levels,
    };
    const reply = await this.request(`/rest/v1/${TABLE}?on_conflict=player_id`, {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(record),
      token: session.accessToken,
    });
    return reply?.ok ?? false;
  }

  async top(limit: number): Promise<LeaderboardRow[] | null> {
    const session = await this.ensureSession();
    const reply = await this.request(
      `/rest/v1/${TABLE}?select=player_id,name,score,stars,levels&order=score.desc,updated_at.asc&limit=${limit}`,
      { token: session?.accessToken },
    );
    if (!reply?.ok) return null;
    const rows = (await reply.json().catch(() => null)) as BoardRecord[] | null;
    if (!Array.isArray(rows)) return null;
    return rows.map((r) => ({
      playerId: String(r.player_id),
      name: String(r.name),
      score: Number(r.score) || 0,
      stars: Number(r.stars) || 0,
      levels: Number(r.levels) || 0,
    }));
  }

  async rankOf(score: number): Promise<number | null> {
    const session = await this.ensureSession();
    const reply = await this.request(`/rest/v1/${TABLE}?select=player_id&score=gt.${Math.floor(score)}`, {
      method: 'HEAD',
      headers: { Prefer: 'count=exact', Range: '0-0' },
      token: session?.accessToken,
    });
    const range = reply?.headers.get('content-range');
    const total = range ? Number(range.split('/')[1]) : NaN;
    return Number.isFinite(total) ? total + 1 : null;
  }

  private async ensureSession(): Promise<Session | null> {
    if (this.session && Date.now() < this.session.expiresAt - REFRESH_MARGIN_MS) return this.session;
    this.signingIn ??= (this.session ? this.refresh(this.session) : Promise.resolve(null))
      .then((s) => s ?? this.signUp())
      .finally(() => (this.signingIn = null));
    return this.signingIn;
  }

  private signUp(): Promise<Session | null> {
    return this.auth('/auth/v1/signup', {});
  }

  private refresh(old: Session): Promise<Session | null> {
    return this.auth('/auth/v1/token?grant_type=refresh_token', { refresh_token: old.refreshToken });
  }

  private async auth(path: string, body: object): Promise<Session | null> {
    const reply = await this.request(path, { method: 'POST', body: JSON.stringify(body) });
    if (!reply?.ok) return null;
    const data = (await reply.json().catch(() => null)) as AuthReply | null;
    if (!data?.access_token || !data.refresh_token || !data.user?.id) return null;
    const session: Session = {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000,
      userId: data.user.id,
    };
    this.session = session;
    try {
      this.storage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch {
      // Storage full or blocked: the session lives for this run only.
    }
    return session;
  }

  private loadSession(): Session | null {
    try {
      const raw = JSON.parse(this.storage.getItem(SESSION_KEY) ?? 'null') as Partial<Session> | null;
      if (raw?.accessToken && raw.refreshToken && raw.userId && typeof raw.expiresAt === 'number')
        return raw as Session;
    } catch {
      // A broken entry is ignored and replaced on the next sign-in.
    }
    return null;
  }

  private async request(
    path: string,
    o: { method?: string; headers?: Record<string, string>; body?: string; token?: string },
  ): Promise<Response | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      return await fetch(`${this.url}${path}`, {
        method: o.method ?? 'GET',
        headers: {
          apikey: this.anonKey,
          Authorization: `Bearer ${o.token ?? this.anonKey}`,
          'Content-Type': 'application/json',
          ...o.headers,
        },
        body: o.body,
        signal: controller.signal,
      });
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
}

/** The board for this build: Supabase once its address and public key are set, else offline. */
export function leaderboardFromEnv(env: {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
}): LeaderboardService {
  const url = (env.VITE_SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
  const key = (env.VITE_SUPABASE_ANON_KEY ?? '').trim();
  return url.startsWith('https://') && key ? new SupabaseLeaderboard(url, key) : new OfflineLeaderboard();
}
