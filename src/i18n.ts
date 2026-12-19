import type { ApiError } from './api';

export type Locale = 'en' | 'bg';

/** Every text as [English, Bulgarian]: one table, so a key is in the script once and no translation can be missing. */
const texts = {
  buy: ['Buy now', 'Купи'],
  soldOut: ['Sold out', 'Изчерпан'],
  unavailable: ['Currently unavailable', 'В момента не е наличен'],
  close: ['Close', 'Затвори'],
  selectOption: ['Choose {option}', 'Изберете {option}'],
  from: ['from {price}', 'от {price}'],
  quantity: ['Quantity', 'Количество'],
  less: ['Fewer', 'По-малко'],
  more: ['More', 'Повече'],
  email: ['Email', 'Имейл'],
  emailHint: ['For your receipt', 'За касовата бележка'],
  name: ['Name', 'Име'],
  shipping: ['Delivery', 'Доставка'],
  address: ['Address', 'Адрес'],
  line2: ['Address line 2', 'Адрес, ред 2'],
  city: ['City', 'Град'],
  postcode: ['Postcode', 'Пощенски код'],
  country: ['Country', 'Държава'],
  payWith: ['Pay with', 'Плащане с'],
  lightning: ['Lightning', 'Lightning'],
  onchain: ['Bitcoin (on-chain)', 'Биткойн (on-chain)'],
  card: ['Card', 'Карта'],
  subtotal: ['Subtotal', 'Междинна сума'],
  vat: ['VAT {n}%', 'ДДС {n}%'],
  total: ['Total', 'Общо'],
  pay: ['Pay {amount}', 'Плати {amount}'],
  scan: ['Scan with a Lightning wallet', 'Сканирайте с Lightning портфейл'],
  scanOnchain: ['Send exactly {amount} to this address', 'Изпратете точно {amount} на този адрес'],
  qr: ['Lightning invoice QR code', 'QR код на Lightning фактурата'],
  qrOnchain: ['Bitcoin address QR code', 'QR код на биткойн адреса'],
  openWallet: ['Open in wallet', 'Отвори в портфейла'],
  copy: ['Copy invoice', 'Копирай фактурата'],
  copyAddress: ['Copy address', 'Копирай адреса'],
  copied: ['Copied', 'Копирано'],
  expiresIn: ['Expires in {time}', 'Изтича след {time}'],
  minutesLeft: ['{n} minutes left to pay', 'Остават {n} минути за плащане'],
  waiting: ['Waiting for payment…', 'Изчакване на плащането…'],
  newTab: [
    'Complete payment in the new tab. This window updates automatically.',
    'Завършете плащането в новия раздел. Този прозорец се обновява сам.',
  ],
  openPage: ['Open payment page', 'Отвори страницата за плащане'],
  otherWay: ['Pay another way', 'Плати по друг начин'],
  paidTitle: ['Thank you!', 'Благодарим ви!'],
  paid: ['Payment received. Order {order}.', 'Плащането е получено. Поръчка {order}.'],
  receiptTo: ['Receipt sent to {email}', 'Касовата бележка е изпратена на {email}'],
  receipt: ['View receipt', 'Виж касовата бележка'],
  done: ['Done', 'Готово'],
  expiredTitle: ['Checkout expired', 'Поръчката изтече'],
  startAgain: ['Start again', 'Започни отново'],
  cancelTitle: ['Cancel this order?', 'Да се откаже ли поръчката?'],
  cancelText: [
    'If you have already paid, keep the order: it updates as soon as the payment arrives.',
    'Ако вече сте платили, запазете поръчката: тя се обновява веднага щом плащането пристигне.',
  ],
  cancelYes: ['Cancel order', 'Откажи поръчката'],
  cancelNo: ['Keep order', 'Запази поръчката'],
  powered: ['Powered by Loom21', 'Powered by Loom21'],
  // Errors (API codes)
  insufficient_stock: ["Only {n} left. We've updated your quantity.", 'Остават само {n}. Обновихме количеството.'],
  storefront_unavailable: [
    'This item is temporarily unavailable. Please contact the seller.',
    'Този продукт временно не е достъпен. Моля, свържете се с търговеца.',
  ],
  checkout_expired: [
    'This checkout expired. Start again to get a fresh price.',
    'Поръчката изтече. Започнете отново, за да получите актуална цена.',
  ],
  checkout_paid: ['This order is already paid.', 'Тази поръчка вече е платена.'],
  rate_limited: [
    'Too many attempts. Please wait a moment and try again.',
    'Твърде много опити. Моля, изчакайте малко и опитайте отново.',
  ],
  validation_failed: ['Please check the highlighted fields.', 'Моля, проверете маркираните полета.'],
  not_available_here: ['Checkout is not available on this site.', 'Плащането не е достъпно на този сайт.'],
  not_found: ['This item is no longer available.', 'Този продукт вече не е наличен.'],
  variant_required: ['Please choose a variant first.', 'Моля, първо изберете вариант.'],
  too_many_open_checkouts: [
    'You have unfinished orders. Finish or cancel one, or try again in a few minutes.',
    'Имате незавършени поръчки. Завършете или откажете някоя, или опитайте след няколко минути.',
  ],
  reservation_limit: [
    'Too many orders are waiting for payment right now. Please try again in a few minutes.',
    'В момента твърде много поръчки чакат плащане. Моля, опитайте след няколко минути.',
  ],
  too_many_payment_attempts: [
    'Too many payment attempts for this order. Please start again.',
    'Твърде много опити за плащане на тази поръчка. Моля, започнете отново.',
  ],
  payment_method_unavailable: [
    'This payment method is not available. Please choose another.',
    'Този начин на плащане не е достъпен. Моля, изберете друг.',
  ],
  payment_provider_error: [
    "The payment couldn't be started. Please try another way or try again.",
    'Плащането не можа да започне. Опитайте по друг начин или отново.',
  ],
  network: [
    'Connection problem. Check your internet and try again.',
    'Проблем с връзката. Проверете интернета си и опитайте отново.',
  ],
  unknown: ['Something went wrong. Please try again.', 'Нещо се обърка. Моля, опитайте отново.'],
} satisfies Record<string, [en: string, bg: string]>;

export type TextKey = keyof typeof texts;

/** The `locale` attribute, else the page's `<html lang>`, else English. */
export function resolveLocale(attribute: string | null, pageLang = document.documentElement.lang): Locale {
  for (const value of [attribute, pageLang]) {
    const lang = (value || '').slice(0, 2).toLowerCase();
    if (lang === 'en' || lang === 'bg') return lang;
  }
  return 'en';
}

export function t(locale: Locale, key: TextKey, params: Record<string, string | number> = {}): string {
  return texts[key][locale === 'bg' ? 1 : 0].replace(/\{(\w+)\}/g, (_, name) => String(params[name] ?? ''));
}

/** What the buyer reads for a failed call. Never the raw code or the API's English detail. */
export function errorText(locale: Locale, error: ApiError): string {
  const code = error.code;
  if (code === 'invalid_key' || code === 'origin_not_allowed') return t(locale, 'not_available_here');
  if (code === 'insufficient_stock') return t(locale, code, { n: error.problem?.lines?.[0]?.available ?? 0 });
  if (code in texts && code !== 'unknown') return t(locale, code as TextKey);
  return t(locale, 'unknown');
}

/** What the site's developer reads in the console, for the setup mistakes the buyer can't fix. */
export function developerHint(error: ApiError, origin: string, product: string): string | null {
  switch (error.code) {
    case 'origin_not_allowed':
      return `Loom21: add ${origin} to Allowed websites in Settings → Storefronts → Developer.`;
    case 'invalid_key':
      return 'Loom21: the publishable key is missing, revoked or for a disabled storefront. Copy the current key from Settings → Storefronts → Developer.';
    case 'not_found':
      return `Loom21: product "${product}" isn't published on this storefront. Publish it in Products → Storefront, and check its slug.`;
    default:
      return null;
  }
}
