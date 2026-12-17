import type { AudioEngine } from '../audio/AudioEngine';
import type { RoomKind } from '../levels/types';
import type { SaveManager } from '../meta/save';
import type { SceneView } from '../render/SceneView';
import type { AdService } from '../services/ads';
import type { MockAnalytics } from '../services/analytics';
import type { HapticsService } from '../services/haptics';
import type { LeaderboardService } from '../services/leaderboard';
import type { PurchaseService } from '../services/purchases';

/** Everything a screen may use; the App owns these and passes them down. */
export interface AppServices {
  readonly view: SceneView;
  readonly audio: AudioEngine;
  readonly haptics: HapticsService;
  readonly analytics: MockAnalytics;
  readonly ads: AdService;
  readonly purchases: PurchaseService;
  readonly leaderboard: LeaderboardService;
  /** Sends the player's latest totals to the leaderboard (no-op offline or without a name). */
  syncLeaderboard(): void;
  readonly save: SaveManager;
  /** Layer for screen DOM (HUD, menus). */
  readonly ui: HTMLElement;
  readonly nav: Navigator;
  readonly campaign: CampaignInfo;
  applySettings(): void;
}

export interface CampaignInfo {
  readonly length: number;
  roomKind(index: number): RoomKind;
}

export interface Navigator {
  home(): void;
  campaign(index: number): void;
  workshop(): void;
  myHome(): void;
}

export interface Screen {
  dispose(): void;
  /** Called after the window or the interface scale changed size. */
  relayout?(): void;
}
