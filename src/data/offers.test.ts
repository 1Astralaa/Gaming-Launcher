import { describe, expect, it } from 'vitest';
import { createFixtureCatalog } from '@/test/fixtures';
import { cartTotalText, cartTotals, cheapestPerGame, offerTag } from './offers';
import type { Offer } from './types';

const allOffers = async () => (await createFixtureCatalog().featured()).items;

describe('cheapestPerGame', () => {
  it('keeps one offer per game, the cheapest', async () => {
    const offers = cheapestPerGame(await allOffers());
    const ember = offers.filter((o) => o.canonicalId === 'ember-atlas');
    expect(ember).toHaveLength(1);
    expect(ember[0]?.store).toBe('steam');
    expect(offers.find((o) => o.canonicalId === 'saltmarch')?.store).toBe('gog');
  });
});

describe('offerTag', () => {
  it('labels subscription, free and discounted offers', async () => {
    const offers = await allOffers();
    const tag = (title: string, store: string) =>
      offerTag(offers.find((o) => o.title === title && o.store === store) as Offer);
    expect(tag('Ember Atlas', 'steam')).toBe('-30%');
    expect(tag('Saltmarch', 'gog')).toBe('-50%');
    expect(tag('Glass Harbor', 'gog')).toBeNull();
    const sub = { price: { amountMinor: 0, currency: 'GBP' }, inSubscription: true } as Offer;
    expect(offerTag(sub)).toBe('Game Pass');
    const free = {
      price: { amountMinor: 0, currency: '' },
      regularPrice: { amountMinor: 999, currency: 'GBP' },
    };
    expect(offerTag({ ...sub, ...free, inSubscription: false })).toBe('Free');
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

  it('leaves out free games, which may carry no currency', () => {
    expect(cartTotals([])).toEqual([]);
    expect(cartTotals([offer(0, '')])).toEqual([]);
    expect(cartTotalText([offer(0, '')])).toBe('Free');
    expect(cartTotalText([offer(999), offer(0, '')])).toBe('£9.99');
  });
});
