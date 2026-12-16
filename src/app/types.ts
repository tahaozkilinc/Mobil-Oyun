import type { AudioEngine } from '../audio/AudioEngine';
import type { SaveManager } from '../meta/save';
import type { SceneView } from '../render/SceneView';
import type { AdService } from '../services/ads';
import type { MockAnalytics } from '../services/analytics';
import type { HapticsService } from '../services/haptics';
import type { PurchaseService } from '../services/purchases';

/** Everything a screen may use; the App owns these and passes them down. */
export interface AppServices {
  readonly view: SceneView;
  readonly audio: AudioEngine;
  readonly haptics: HapticsService;
  readonly analytics: MockAnalytics;
  readonly ads: AdService;
  readonly purchases: PurchaseService;
  readonly save: SaveManager;
  /** Layer for screen DOM (HUD, menus). */
  readonly ui: HTMLElement;
  readonly nav: Navigator;
  applySettings(): void;
}

export interface Navigator {
  home(): void;
  campaign(index: number): void;
  workshop(): void;
}

export interface Screen {
  dispose(): void;
}
