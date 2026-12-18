import type { AnalyticsService } from './analytics';

export type ProductId = 'removeAds' | 'starterPack' | 'packAnatolia' | 'packModern';

export interface Product {
  readonly id: ProductId;
  /** Display price; a real store adapter replaces this with the localised store price. */
  readonly price: string;
  readonly kind: 'nonConsumable' | 'bundle';
}

/** Only fixed, clearly described items: no loot boxes, no random rewards for money. */
export const PRODUCTS: readonly Product[] = [
  { id: 'removeAds', price: '$2.99', kind: 'nonConsumable' },
  { id: 'starterPack', price: '$1.99', kind: 'bundle' },
  { id: 'packAnatolia', price: '$0.99', kind: 'nonConsumable' },
  { id: 'packModern', price: '$0.99', kind: 'nonConsumable' },
];

export type PurchaseOutcome =
  { readonly ok: true } | { readonly ok: false; readonly reason: 'cancelled' | 'failed' };

export interface PurchaseService {
  /** False when the build has no store billing: callers hide every paid item. */
  readonly available: boolean;
  purchase(id: ProductId): Promise<PurchaseOutcome>;
  /** Product ids the store says the player owns. */
  restore(): Promise<ProductId[]>;
}

export interface PurchaseConfirmer {
  confirm(product: Product): Promise<boolean>;
}

/** Mock store: asks for confirmation in a test dialog and remembers ownership in memory. */
export class MockPurchaseService implements PurchaseService {
  readonly available = true;
  private readonly owned = new Set<ProductId>();

  constructor(
    private readonly confirmer: PurchaseConfirmer,
    private readonly analytics: AnalyticsService,
  ) {}

  async purchase(id: ProductId): Promise<PurchaseOutcome> {
    const product = PRODUCTS.find((p) => p.id === id);
    if (!product) return { ok: false, reason: 'failed' };
    const ok = await this.confirmer.confirm(product);
    this.analytics.track({ name: 'purchase_attempt', product: id, success: ok });
    if (!ok) return { ok: false, reason: 'cancelled' };
    if (product.kind === 'nonConsumable' || product.kind === 'bundle') this.owned.add(id);
    return { ok: true };
  }

  restore(): Promise<ProductId[]> {
    return Promise.resolve([...this.owned]);
  }
}

/** Store builds without billing: nothing can be bought, nothing is owned. */
export class NoPurchaseService implements PurchaseService {
  readonly available = false;

  purchase(_id: ProductId): Promise<PurchaseOutcome> {
    return Promise.resolve({ ok: false, reason: 'failed' });
  }

  restore(): Promise<ProductId[]> {
    return Promise.resolve([]);
  }
}
