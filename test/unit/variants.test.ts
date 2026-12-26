import { describe, expect, it } from 'vitest';
import { ApiError } from '../../src/api';
import { productPrice } from '../../src/format';
import { errorText } from '../../src/i18n';
import type { Product, ProductImage, ProductVariant } from '../../src/types';
import { canPick, initialPicks, largestQuantity, pickedItem } from '../../src/variants';

const photo = (name: string): ProductImage => ({ thumb: name, normal: name, large: name });
const variant = (id: number, optionValues: string[], price: number, stock: number, images: ProductImage[] = []): ProductVariant => ({
  id, optionValues, price, priceSats: price * 1000, images,
  availability: { status: stock ? 'in_stock' : 'out_of_stock', quantity: null, maxQuantity: stock },
});

const simple: Product = {
  id: 7, slug: 'honey', name: 'Honey', isService: false, price: 10, priceSats: 10_000, currency: 'EUR',
  images: [photo('honey')], availability: { status: 'in_stock', quantity: null, maxQuantity: 10 },
};
const shirt: Product = {
  ...simple, id: 100, slug: 't-shirt', name: 'T-shirt', price: 20, priceSats: 20_000, images: [photo('group')],
  options: [{ name: 'Size', values: ['S', 'M'] }, { name: 'Colour', values: ['White', 'Black'] }],
  variants: [
    variant(1, ['S', 'White'], 20, 5),
    variant(2, ['S', 'Black'], 24, 2, [photo('black')]),
    variant(3, ['m', 'White'], 20, 8),
    variant(4, ['M', 'Black'], 24, 0),
  ],
};
const noVat = { charged: false, rate: 0 };

describe('a product without variants', () => {
  it.each([['from an API with variants', { ...simple, options: [], variants: [] }], ['from one before them', simple]])(
    'is ordered as it is, %s', (_, product) => {
      expect(initialPicks(product)).toEqual([]);
      expect(pickedItem(product, [])).toBe(product);
      expect(productPrice('both', product, noVat, 'en')).toBe('€10.00 · 10,000 sats');
    });
});

describe('a product with variants', () => {
  it('is never ordered itself: nothing until every option has a value', () => {
    expect(initialPicks(shirt)).toEqual(['', '']);
    expect(pickedItem(shirt, ['', ''])).toBeNull();
    expect(pickedItem(shirt, ['S', ''])).toBeNull();
  });

  it("gives the picked variant's id, price, stock and photos, and the product's photos when it has none", () => {
    expect(pickedItem(shirt, ['S', 'Black'])).toMatchObject({
      id: 2, name: 'T-shirt', price: 24, priceSats: 24_000, availability: { maxQuantity: 2 }, images: [photo('black')],
    });
    expect(pickedItem(shirt, ['S', 'White'])!.images).toEqual([photo('group')]);
  });

  it('finds a value whose case differs between variants', () => {
    expect(pickedItem(shirt, ['M', 'White'])!.id).toBe(3);
  });

  it('starts on the only variant there is', () => {
    const one = { ...shirt, options: [{ name: 'Size', values: ['S'] }], variants: [variant(1, ['S'], 20, 5)] };
    expect(initialPicks(one)).toEqual(['S']);
    expect(pickedItem(one, initialPicks(one))!.id).toBe(1);
  });

  it('starts on the only variant there is, spelled as the option lists it', () => {
    const one = { ...shirt, options: [{ name: 'Size', values: ['One Size'] }], variants: [variant(1, ['one size'], 20, 5)] };
    expect(initialPicks(one)).toEqual(['One Size']);
    expect(pickedItem(one, initialPicks(one))!.id).toBe(1);
  });

  it("picks nothing when the only variant's values don't match the options", () => {
    const short = { ...shirt, variants: [variant(1, ['S'], 20, 5)] };
    expect(pickedItem(short, initialPicks(short))).toBeNull();
    expect(initialPicks({ ...shirt, options: [{ name: 'Size', values: ['S'] }], variants: [variant(1, ['XL'], 20, 5)] })).toEqual(['']);
  });

  it('has nothing to pick, and does not throw, when the API sends options without variants', () => {
    const bare = { ...shirt, variants: undefined };
    expect(initialPicks(bare)).toEqual(['', '']);
    expect(canPick(bare, ['', ''], 0, 'S')).toBe(false);
    expect(pickedItem(bare, ['S', 'White'])).toBeNull();
  });

  it('can be ordered as many times as its most plentiful variant', () => {
    expect(largestQuantity({ ...shirt, availability: { status: 'in_stock', quantity: null, maxQuantity: 1 } })).toBe(8);
    expect(largestQuantity(simple)).toBe(10);
  });

  it('rules out what is sold out or not made with the other picks', () => {
    expect(canPick(shirt, ['', ''], 1, 'Black')).toBe(true);
    expect(canPick(shirt, ['M', ''], 1, 'Black')).toBe(false); // sold out
    expect(canPick(shirt, ['M', ''], 1, 'White')).toBe(true);
    expect(canPick(shirt, ['M', 'White'], 0, 'S')).toBe(true); // its own pick doesn't rule the others out
    const without = { ...shirt, variants: shirt.variants!.slice(0, 3) };
    expect(canPick(without, ['M', ''], 1, 'Black')).toBe(false); // not made
  });
});

describe('productPrice', () => {
  it('says "from" only while variants cost different prices and none is picked', () => {
    expect(productPrice('both', shirt, noVat, 'en')).toBe('from €20.00 · 20,000 sats');
    expect(productPrice('sats', shirt, noVat, 'bg')).toMatch(/^от 20\s000 сат\.$/);
    expect(productPrice('fiat', pickedItem(shirt, ['S', 'White'])!, noVat, 'en')).toBe('€20.00');
    expect(productPrice('fiat', { ...shirt, variants: shirt.variants!.filter(v => v.price === 20) }, noVat, 'en')).toBe('€20.00');
  });

  it('is empty, without a lone "from", when only sats are shown and there are none', () => {
    expect(productPrice('sats', { ...shirt, priceSats: null }, noVat, 'en')).toBe('');
  });

  it('is taken from the variants in stock: a sold-out cheaper one is no "from" price', () => {
    const stock = (prices: [number, number][]) =>
      ({ ...shirt, variants: prices.map(([price, n], i) => variant(i + 1, ['S', String(i)], price, n)) });
    expect(productPrice('both', stock([[20, 0], [24, 3], [26, 1]]), noVat, 'en')).toBe('from €24.00 · 24,000 sats');
    expect(productPrice('fiat', stock([[20, 0], [24, 0], [26, 1]]), noVat, 'en')).toBe('€26.00'); // only one price to have
    expect(productPrice('fiat', stock([[24, 0], [20, 0]]), noVat, 'en')).toBe('from €20.00'); // none in stock: all of them
  });

  it('adds VAT', () => {
    expect(productPrice('fiat', shirt, { charged: true, rate: 20 }, 'en')).toBe('from €24.00');
  });
});

it('variant_required has its own text', () => {
  const error = new ApiError('variant_required', 422);
  expect(errorText('en', error)).toBe('Please choose a variant first.');
  expect(errorText('bg', error)).toBe('Моля, първо изберете вариант.');
});
