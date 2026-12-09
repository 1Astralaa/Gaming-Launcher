import { describe, expect, it } from 'vitest';
import { cartTotals, cheapestPerGame, offerTag } from './offers';
import { createProviders } from './providers/registry';
import { STORE_IDS, type Offer } from './types';

const providers = createProviders();
const allOffers = async () => (await Promise.all(STORE_IDS.map((id) => providers[id].getCatalog()))).flat();

describe('cheapestPerGame', () => {
  it('keeps one offer per game, the cheapest', async () => {
    const offers = cheapestPerGame(await allOffers());
    const ember = offers.filter((o) => o.canonicalId === 'ember-atlas');
    expect(ember).toHaveLength(1);
    expect(ember[0]?.store).toBe('steam');
    // 12 games on sale; several are sold on more than one store.
    expect(offers).toHaveLength(12);
    expect(offers.find((o) => o.canonicalId === 'glass-harbor')?.store).toBe('epic');
  });
});

describe('offerTag', () => {
  it('labels subscription, free and discounted offers', async () => {
    const offers = await allOffers();
    const tag = (title: string, store: string) =>
      offerTag(offers.find((o) => o.title === title && o.store === store) as Offer);
    expect(tag('Northline', 'xbox')).toBe('Game Pass');
    expect(tag('Vector Saints', 'epic')).toBe('Free');
    expect(tag('Ember Atlas', 'steam')).toBe('-30%');
    expect(tag('Saltmarch', 'gog')).toBe('-50%');
    expect(tag('Glass Harbor', 'gog')).toBeNull();
  });
});

describe('cartTotals', () => {
  const offer = (amountMinor: number, currency = 'GBP') => ({ price: { amountMinor, currency } }) as Offer;

  it('sums prices in minor units', () => {
    expect(cartTotals([offer(2849), offer(1499), offer(0)])).toEqual([
      { amountMinor: 4348, currency: 'GBP' },
    ]);
  });

  it('keeps currencies apart', () => {
    expect(cartTotals([offer(100), offer(200, 'USD'), offer(50)])).toEqual([
      { amountMinor: 150, currency: 'GBP' },
      { amountMinor: 200, currency: 'USD' },
    ]);
  });

  it('is zero for an empty cart', () => {
    expect(cartTotals([])).toEqual([{ amountMinor: 0, currency: 'GBP' }]);
  });
});
