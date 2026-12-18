import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

export type HapticKind = 'cut' | 'place' | 'perfect' | 'reject' | 'select' | 'success';

/** Fallback vibration lengths (ms) for browsers that only know navigator.vibrate. */
const WEB_PATTERN: Readonly<Record<HapticKind, number | number[]>> = {
  cut: 12,
  place: 18,
  perfect: [14, 40, 22],
  reject: [30, 30, 30],
  select: 6,
  success: [20, 60, 30, 60, 40],
};

/**
 * Haptics with graceful fallback: Capacitor's native engine on devices, navigator.vibrate on the
 * web, silence elsewhere. Failures never reach the game.
 */
export class HapticsService {
  enabled = true;
  private readonly native = Capacitor.isNativePlatform();

  play(kind: HapticKind): void {
    if (!this.enabled) return;
    try {
      if (this.native) void this.playNative(kind).catch(() => undefined);
      else if (typeof navigator !== 'undefined' && 'vibrate' in navigator)
        navigator.vibrate(WEB_PATTERN[kind]);
    } catch {
      // Vibration is a nicety; ignore platforms that refuse it.
    }
  }

  private async playNative(kind: HapticKind): Promise<void> {
    switch (kind) {
      case 'cut':
        return Haptics.impact({ style: ImpactStyle.Medium });
      case 'place':
        return Haptics.impact({ style: ImpactStyle.Light });
      case 'perfect':
        return Haptics.impact({ style: ImpactStyle.Heavy });
      case 'reject':
        return Haptics.notification({ type: NotificationType.Warning });
      case 'select':
        return Haptics.selectionChanged();
      case 'success':
        return Haptics.notification({ type: NotificationType.Success });
    }
  }
}
