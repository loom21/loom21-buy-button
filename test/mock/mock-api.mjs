// A small in-memory Storefront API (storefront/v1) for the demo page and the e2e tests. Options pick a scenario.
// Not a reference implementation: just enough of the real API's shapes and codes (docs/STOREFRONT_API.md).

export const MOCK_KEY = 'l21_pk_test_demo';

/**
 * @param {{
 *   checkoutAvailable?: boolean, showPoweredBy?: boolean, paymentMethods?: string[], shippingMethods?: object[],
 *   bitcoinOnly?: boolean, hidePrices?: boolean, maxQuantity?: number,
 *   insufficientStockOnce?: number, error?: [number, string], payAfterPolls?: number, expireAfterPolls?: number,
 *   noBolt11?: boolean, failFirst?: number, paymentSeconds?: number, rateLimitPolls?: number,
 *   hostedUrl?: string, receiptUrl?: string,
 * }} options
 *
 * failFirst: that many requests are answered 503 first. paymentSeconds: how long a payment (invoice) lives, 15 minutes
 * when not set. rateLimitPolls: that many status polls are answered 429 with Retry-After: 5. hostedUrl / receiptUrl:
 * given instead of the demo pages' addresses.
 *
 * The T-shirt is a group with variants: M / Black is sold out, L / Black isn't made, and only a variant can be ordered.
 * The mug is a group without a photo of its own: only its blue variant has one.
 */
export function createMockApi(options = {}) {
  const o = { payAfterPolls: Infinity, expireAfterPolls: Infinity, ...options };
  const state = { requests: [], checkouts: new Map(), idempotency: new Map(), stockErrorSent: false, next: 1, failed: 0, limited: 0 };

  const store = {
    name: 'Honey & Co',
    logoUrl: null,
    supportEmail: 'shop@example.com',
    currency: 'EUR',
    paymentMethods: o.paymentMethods ?? ['lightning', 'onchain', 'card'],
    shippingMethods: o.shippingMethods ?? [
      { id: 1, name: 'Pickup in Sofia', price: 0, requiresAddress: false },
      { id: 2, name: 'Courier', price: 5, requiresAddress: true },
    ],
    bitcoin: { hidePrices: !!o.hidePrices, bitcoinOnly: !!o.bitcoinOnly },
    vat: { charged: true, rate: 20 },
    stockDisplay: 'bucket',
    checkoutAvailable: o.checkoutAvailable ?? true,
    showPoweredBy: o.showPoweredBy ?? true,
  };
  const image = name => ({ thumb: `/demo/${name}.svg`, normal: `/demo/${name}.svg`, large: `/demo/${name}.svg` });
  const max = o.maxQuantity ?? 10;
  const products = [
    { id: 7, slug: 'raw-honey-500g', name: 'Raw honey 500 g', isService: false, price: 10, priceSats: 11000, images: [image('honey')], status: 'in_stock' },
    { id: 8, slug: 'beeswax-candle', name: 'Beeswax candle', isService: false, price: 6.5, priceSats: 7150, images: [image('candle')], status: 'out_of_stock' },
    { id: 9, slug: 'tasting-session', name: 'Honey tasting (1 hour)', isService: true, price: 25, priceSats: 27500, images: [], status: 'available' },
  ].map(p => ({
    id: p.id, slug: p.slug, name: p.name, isService: p.isService, price: p.price, priceSats: p.priceSats, currency: 'EUR',
    images: p.images, availability: { status: p.status, quantity: null, maxQuantity: p.status === 'out_of_stock' ? 0 : max },
  }));
  const SATS_PER_EUR = 1100;

  const variant = (id, optionValues, price, quantity, images = []) => ({
    id, optionValues, code: `TS-${id}`, price, priceSats: price * SATS_PER_EUR, priceTiers: [], images,
    availability: { status: quantity ? 'in_stock' : 'out_of_stock', quantity: null, maxQuantity: Math.min(quantity, max) },
  });
  const group = (id, slug, name, options, variants, images = [image('honey')]) => ({
    id, slug, name, isService: false, price: Math.min(...variants.map(v => v.price)), priceSats: Math.min(...variants.map(v => v.priceSats)),
    currency: 'EUR', images, availability: variants.map(v => v.availability).sort((a, b) => b.maxQuantity - a.maxQuantity)[0],
    options, variants, selectedVariantId: null,
  });
  const groups = [
    group(100, 't-shirt', 'T-shirt', [{ name: 'Size', values: ['S', 'M', 'L'] }, { name: 'Colour', values: ['White', 'Black'] }], [
      variant(101, ['S', 'White'], 20, 10),
      variant(102, ['S', 'Black'], 25, 3, [image('candle')]),
      variant(103, ['M', 'White'], 20, 10),
      variant(104, ['M', 'Black'], 25, 0),
      variant(105, ['L', 'White'], 20, 10),
    ]),
    group(110, 'one-size-cap', 'Cap', [{ name: 'Size', values: ['One size'] }], [variant(111, ['One size'], 15, 5)]),
    group(120, 'mug', 'Mug', [{ name: 'Colour', values: ['Blue', 'Red'] }], [
      variant(121, ['Blue'], 12, 1, [image('candle')]),
      variant(122, ['Red'], 12, 1),
    ], []),
  ];
  // By its own id a variant is a product without variants, under its full name and its group's slug.
  const variants = groups.flatMap(g => g.variants.map(({ optionValues, ...v }) => ({
    ...g, ...v, name: `${g.name} — ${optionValues.join(' / ')}`, images: v.images.length ? v.images : g.images, options: [], variants: [],
  })));
  products.push(...variants);

  const json = (status, body, headers = {}) => ({ status, headers: { 'Content-Type': 'application/json', ...headers }, body });
  const problem = (status, code, extra = {}) => ({
    status,
    headers: { 'Content-Type': 'application/problem+json' },
    body: { type: `https://loom21.com/docs/storefront-api/errors#${code}`, title: 'Error', status, detail: code, code, ...extra },
  });

  function price(items, shippingMethodId) {
    const lines = [];
    const warnings = [];
    for (const item of items ?? []) {
      if (groups.some(g => g.id === item.productId)) {
        warnings.push({ code: 'variant_required', productId: item.productId, message: 'Choose an option for this product first.' });
        continue;
      }
      const p = products.find(x => x.id === item.productId);
      if (!p || p.availability.status === 'out_of_stock') {
        warnings.push({ code: 'product_unavailable', productId: item.productId, message: 'Not available.' });
        continue;
      }
      let quantity = item.quantity;
      if (quantity > p.availability.maxQuantity) {
        quantity = p.availability.maxQuantity;
        warnings.push({ code: 'quantity_over_max', productId: p.id, message: `At most ${quantity}.` });
      }
      lines.push({ productId: p.id, name: p.name, quantity, unitPrice: p.price, lineTotal: p.price * quantity, priceSource: 'base', availability: p.availability.status, maxQuantity: p.availability.maxQuantity });
    }
    const shipping = store.shippingMethods.find(m => m.id === shippingMethodId)?.price ?? 0;
    const subtotal = lines.reduce((a, l) => a + l.lineTotal, 0);
    const vat = Math.round((subtotal + shipping) * 20) / 100;
    const total = subtotal + shipping + vat;
    return { currency: 'EUR', lines, subtotal, shipping, vat: { rate: 20, amount: vat }, total, totalSats: Math.floor(total * SATS_PER_EUR), btcRate: null, warnings };
  }

  function statusOf(c) {
    return {
      status: c.status, orderNumber: c.status === 'paid' ? '0000000042' : null, expiresAt: c.expiresAt,
      paidAt: c.status === 'paid' ? new Date().toISOString() : null, method: c.method ?? null, total: c.total, currency: 'EUR',
      buyerEmail: c.email.replace(/^(.).*(@.*)$/, '$1***$2'), receiptUrl: c.status === 'paid' ? o.receiptUrl ?? '/demo/receipt.html' : null,
      hostedPaymentUrl: c.hosted ?? null,
    };
  }

  /** @param {{ method: string, path: string, headers: Record<string, string>, body?: any }} request */
  function handle({ method, path, headers, body }) {
    path = path.replace(/^.*?\/storefront\/v1/, '').split('?')[0];
    state.requests.push({ method, path, headers, body });
    if (o.error) return problem(o.error[0], o.error[1]);
    if (state.failed < (o.failFirst ?? 0)) return state.failed++, problem(503, 'unknown');
    if (headers['loom21-publishable-key'] !== MOCK_KEY) return problem(401, 'invalid_key');

    if (method === 'GET' && path === '/store') return json(200, store, { 'Cache-Control': 'public, max-age=60' });

    let m = path.match(/^\/products\/([^/]+)$/);
    if (method === 'GET' && m) {
      const p = [...groups, ...products].find(x => x.slug === decodeURIComponent(m[1]) || String(x.id) === m[1]);
      return p ? json(200, p) : problem(404, 'not_found');
    }

    if (method === 'POST' && path === '/quotes') return json(200, price(body.items, body.shippingMethodId));

    if (method === 'POST' && path === '/checkouts') {
      const key = headers['idempotency-key'];
      if (!key) return problem(422, 'validation_failed', { errors: { 'Idempotency-Key': ['Required.'] } });
      const known = state.idempotency.get(key);
      if (known) return json(201, known);
      if (o.insufficientStockOnce != null && !state.stockErrorSent) {
        state.stockErrorSent = true;
        const item = body.items[0];
        return problem(409, 'insufficient_stock', { lines: [{ productId: item.productId, requested: item.quantity, available: o.insufficientStockOnce }] });
      }
      if (!body.buyer?.email?.includes('@')) return problem(422, 'validation_failed', { errors: { 'buyer.Email': ['The Email field is not a valid e-mail address.'] } });
      const quote = price(body.items, body.shippingMethodId);
      if (quote.warnings.some(w => w.code === 'variant_required')) return problem(422, 'variant_required');
      const token = `chk_mock${state.next++}`;
      const checkout = {
        checkoutToken: token, checkoutId: crypto.randomUUID(), status: 'awaiting_payment', orderNumber: null,
        expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(), total: quote.total, currency: 'EUR', paymentMethods: store.paymentMethods,
      };
      state.checkouts.set(token, { ...checkout, email: body.buyer.email, polls: 0, payments: 0 });
      state.idempotency.set(key, checkout);
      return json(201, checkout);
    }

    m = path.match(/^\/checkouts\/([^/]+)(\/payments|\/cancel)?$/);
    const c = m && state.checkouts.get(m[1]);
    if (m && !c) return problem(404, 'not_found');
    if (m && method === 'POST' && m[2] === '/payments') {
      if (c.status === 'paid') return problem(409, 'checkout_paid');
      if (c.status !== 'awaiting_payment') return problem(409, 'checkout_expired');
      if (++c.payments > 5) return problem(409, 'too_many_payment_attempts');
      if (!store.paymentMethods.includes(body.method)) return problem(409, 'payment_method_unavailable');
      c.method = body.method;
      const sats = Math.floor(c.total * SATS_PER_EUR);
      const expiresAt = new Date(Date.now() + (o.paymentSeconds ?? 15 * 60) * 1000).toISOString();
      const hosted = o.hostedUrl ?? `/demo/hosted-pay.html?checkout=${c.checkoutToken}`;
      c.hosted = hosted;
      const payment = { paymentId: `pay_${c.payments}`, method: body.method, processor: 'mock', amountSats: null, bolt11: null, onchainAddress: null, bip21: null, expiresAt, hostedPaymentUrl: hosted };
      if (body.method === 'lightning' && !o.noBolt11)
        Object.assign(payment, { amountSats: sats, bolt11: 'lnbc' + sats + 'n1pjmockpp5qqqsyqcyq5rqwzqfqqqsyqcyq5rqwzqfqqqsyqcyq5rqwzqfqypqdqqcqzzsxqyz5vqsp5mock' });
      if (body.method === 'onchain') {
        const address = 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq';
        Object.assign(payment, { amountSats: sats, onchainAddress: address, bip21: `bitcoin:${address}?amount=${(sats / 1e8).toFixed(8)}` });
      }
      return json(201, payment);
    }
    if (m && method === 'POST' && m[2] === '/cancel') {
      if (c.status === 'paid') return problem(409, 'checkout_paid');
      c.status = 'cancelled';
      return json(200, statusOf(c));
    }
    if (m && method === 'GET' && !m[2]) {
      if (state.limited < (o.rateLimitPolls ?? 0)) {
        state.limited++;
        const limited = problem(429, 'rate_limited');
        limited.headers['Retry-After'] = '5';
        return limited;
      }
      if (c.status === 'awaiting_payment' && c.method) {
        c.polls++;
        if (c.polls >= o.payAfterPolls) c.status = 'paid';
        else if (c.polls >= o.expireAfterPolls) c.status = 'expired';
      }
      const etag = `"${c.status}-${c.method ?? ''}"`;
      if (headers['if-none-match'] === etag) return { status: 304, headers: { ETag: etag }, body: null };
      return json(200, statusOf(c), { ETag: etag, 'Cache-Control': 'no-cache' });
    }
    return problem(404, 'not_found');
  }

  /** Marks a checkout paid now (the demo's "simulate payment"). */
  function payAll() {
    for (const c of state.checkouts.values()) if (c.status === 'awaiting_payment') c.status = 'paid';
  }

  return { handle, state, payAll, options: o };
}
