import type { Product, ProductVariant } from './types';

/**
 * A product with variants (a T-shirt in sizes) is a group: it can't be ordered itself, only one of its variants. The
 * picks are the value chosen for each of its options, in their order, '' where none is yet; [] without variants.
 */
export type Picks = string[];

/** The API lists values that differ only in case ("M", "m") once. */
export const sameValue = (a: string, b?: string) => a.toLowerCase() === b?.toLowerCase();

const fits = (variant: ProductVariant, picks: Picks) => picks.every((pick, i) => !pick || sameValue(pick, variant.optionValues[i]));

/**
 * Nothing picked, unless there is only one variant to have: its values, spelled as the options list them. An API from
 * before variants sends no options at all.
 */
export function initialPicks({ options = [], variants = [] }: Product): Picks {
  const only = variants.length === 1 ? variants[0].optionValues : [];
  return options.map(({ values }, i) => values.find(v => sameValue(v, only[i])) ?? '');
}

/** What the buyer orders: the product itself, or the picked variant as a product; null while an option is open. */
export function pickedItem(product: Product, picks: Picks): Product | null {
  if (!picks.length) return product;
  const variant = picks.includes('') ? null : product.variants?.find(v => fits(v, picks));
  return variant ? { ...product, ...variant, images: variant.images.length ? variant.images : product.images, variants: [] } : null;
}

/** Whether a variant in stock has this value of one option together with what is picked in the others. */
export function canPick(product: Product, picks: Picks, option: number, value: string): boolean {
  const wanted = picks.map((pick, i) => (i === option ? value : pick));
  return !!product.variants?.some(v => v.availability.status !== 'out_of_stock' && fits(v, wanted));
}

/** The most of it that can be ordered at once: for a group, the most of any one variant. */
export const largestQuantity = ({ availability, variants = [] }: Product) =>
  Math.max(availability.maxQuantity, ...variants.map(v => v.availability.maxQuantity));
