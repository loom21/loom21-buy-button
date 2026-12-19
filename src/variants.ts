import type { Product, ProductVariant } from './types';

/**
 * A product with variants (a T-shirt in sizes) is a group: it can't be ordered itself, only one of its variants. The
 * picks are the value chosen for each of its options, in their order, '' where none is yet; [] without variants.
 */
export type Picks = string[];

/** The API lists values that differ only in case ("M", "m") once. */
const fits = (variant: ProductVariant, picks: Picks) =>
  picks.every((pick, i) => !pick || pick.toLowerCase() === variant.optionValues[i].toLowerCase());

/** Nothing picked, unless there is only one variant to have. An API from before variants sends no options at all. */
export function initialPicks({ options = [], variants = [] }: Product): Picks {
  return variants.length === 1 ? [...variants[0].optionValues] : options.map(() => '');
}

/** What the buyer orders: the product itself, or the picked variant as a product; null while an option is open. */
export function pickedItem(product: Product, picks: Picks): Product | null {
  if (!picks.length) return product;
  const variant = picks.includes('') ? null : product.variants!.find(v => fits(v, picks));
  return variant ? { ...product, ...variant, images: variant.images.length ? variant.images : product.images, variants: [] } : null;
}

/** Whether a variant in stock has this value of one option together with what is picked in the others. */
export function canPick(product: Product, picks: Picks, option: number, value: string): boolean {
  const wanted = picks.map((pick, i) => (i === option ? value : pick));
  return product.variants!.some(v => v.availability.status !== 'out_of_stock' && fits(v, wanted));
}
