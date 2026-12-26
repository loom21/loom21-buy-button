# Changelog

## 1.1.0

- **Products with variants** (sizes, colours, materials). When `product` is a product with variants, the checkout shows a drop-down for each option, and the order takes the variant the buyer picked, at its own price, stock and photo. A combination that is sold out or not made is disabled and marked "Sold out". The price reads "from …" while variants at different prices are still open, and starts at the cheapest variant in stock.
- A variant's own id in `product` sells that one variant without a picker, as in 1.0.x. Products without variants work as before.
- New text for the API's `variant_required`, in English and Bulgarian.
- The npm package exports the types `ProductOption` and `ProductVariant`; `Product` has `options` and `variants`.

Needs a Loom21 API with product variants to show the picker. With an older API, the button works as 1.0.1 did.

Upgrading: with 1.0.x, a button pointing at a product with variants can't sell it. Use 1.1.0, or put a variant's id in `product`.

## 1.0.1 (2026-11-18)

- Released through npm trusted publishing. The button itself is the same as 1.0.0.

## 1.0.0 (2026-11-18)

- First release: `<loom21-buy-button>` with Lightning, on-chain Bitcoin and card checkout on the public Storefront API.
