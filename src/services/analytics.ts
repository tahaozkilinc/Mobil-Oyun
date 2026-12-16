/**
 * Typed analytics events. The shipped implementation only records them locally (mock); a real
 * SDK can implement AnalyticsService without touching game code.
 */
export type AnalyticsEvent =
  | { readonly name: 'level_start'; readonly level: number; readonly mode: 'campaign' | 'workshop' }
  | {
      readonly name: 'level_complete';
      readonly level: number;
      readonly mode: 'campaign' | 'workshop';
      readonly stars: number;
      readonly cuts: number;
      readonly duration: number;
      readonly perfect: number;
      readonly waste: number;
    }
  | {
      readonly name: 'level_fail';
      readonly level: number;
      readonly reason: 'outOfMaterial' | 'quit' | 'restart';
    }
  | {
      readonly name: 'ad_shown';
      readonly format: 'rewarded' | 'interstitial';
      readonly placement: string;
      readonly rewarded: boolean;
    }
  | { readonly name: 'purchase_attempt'; readonly product: string; readonly success: boolean }
  | { readonly name: 'hint_used'; readonly level: number }
  | { readonly name: 'tutorial_seen'; readonly id: string };

export interface AnalyticsService {
  track(event: AnalyticsEvent): void;
}

export interface RecordedEvent {
  readonly at: number;
  readonly event: AnalyticsEvent;
}

const MAX_EVENTS = 500;

export class MockAnalytics implements AnalyticsService {
  readonly events: RecordedEvent[] = [];

  constructor(private readonly log = false) {}

  track(event: AnalyticsEvent): void {
    this.events.push({ at: Date.now(), event });
    if (this.events.length > MAX_EVENTS) this.events.splice(0, this.events.length - MAX_EVENTS);
    if (this.log) console.info('[analytics]', event.name, event);
  }

  count(name: AnalyticsEvent['name']): number {
    return this.events.filter((e) => e.event.name === name).length;
  }
}
