import type { Vec2 } from '../geometry/vec';
import type { ToolId } from '../levels/types';
import { LevelScreen } from '../ui/screens/LevelScreen';
import type { App } from './App';

export interface TestStep {
  readonly pieceId: string;
  readonly slotId: string;
  readonly tapped: boolean;
  readonly tool: string | null;
  readonly samples: readonly Vec2[];
}

/**
 * A small, read-mostly window hook used by the Playwright smoke test to play levels with real
 * pointer gestures. Installed only in development builds or with ?autotest in the URL.
 */
export function installTestHook(app: App): void {
  const enabled = import.meta.env.DEV || new URLSearchParams(location.search).has('autotest');
  if (!enabled) return;
  const level = (): LevelScreen | null =>
    app.currentScreen instanceof LevelScreen ? app.currentScreen : null;
  const hook = {
    screen: (): string => (level() ? 'level' : 'home'),
    levelIndex: (): number | null => level()?.options.level.index ?? null,
    busy: (): boolean => level()?.game.isBusy ?? true,
    finished: (): boolean => level()?.game.isFinished ?? false,
    activePiece: (): string | null => level()?.game.activePieceId ?? null,
    bench: (): string[] => level()?.game.session.bench.map((p) => p.id) ?? [],
    frame: () => app.view.frameRect(),
    nextStep: (): TestStep | null => {
      const step = level()?.game.nextStep();
      if (!step) return null;
      const first = step.cuts[0];
      return {
        pieceId: first?.pieceId ?? step.pieceId,
        slotId: step.slotId,
        tapped: step.tapped && !first,
        tool: first?.tool ?? null,
        samples: first?.samples ?? [],
      };
    },
    hint: (): Promise<boolean> => level()?.game.hint() ?? Promise.resolve(false),
    hintActive: (): boolean => level()?.game.hintActive ?? false,
    game: () => level()?.game ?? null,
    // GameController.setTool ignores tools the level does not offer.
    setTool: (tool: string): void => level()?.game.setTool(tool as ToolId),
    localToClient: (pieceId: string, p: Vec2): { x: number; y: number } | null =>
      level()?.game.localToClient(pieceId, p) ?? null,
    pieceCenter: (pieceId: string): { x: number; y: number } | null =>
      level()?.game.pieceCenterClient(pieceId) ?? null,
    stats: () => app.view.stats,
    analytics: () => app.analytics.events.map((e) => e.event.name),
    save: () => app.save.data,
    play: (index: number): void => app.nav.campaign(index),
    workshop: (): void => app.nav.workshop(),
  };
  (window as unknown as { __fayans: typeof hook }).__fayans = hook;
}
