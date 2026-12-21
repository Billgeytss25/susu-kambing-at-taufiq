/**
 * Susu Kambing At-Taufiq - Single Source of Truth (SSOT) Data Produk
 * Seluruh varian menggunakan kemasan botol higienis 200 ml dengan harga seragam Rp 13.000.
 */

export const PRODUCT_VOLUME = '200 ml';
export const PRODUCT_PRICE = 13000;
export const PRODUCT_FALLBACK_IMAGE = './assets/keyframes-v2/06-finale-end.png';

export function formatRupiah(amount) {
  return `Rp ${Number(amount).toLocaleString('id-ID')}`;
}

export const PRODUCTS = [
  {
    id: 'original',
    name: 'Original',
    volume: PRODUCT_VOLUME,
    price: PRODUCT_PRICE,
    image: './assets/products/original.jpeg',
    alt: 'Susu Kambing Etawa Murni At-Taufiq varian Original 200 ml',
    accentClass: 'product-card__visual--original',
    description:
      'Rasa murni susu kambing etawa yang gurih, creamy, dan tidak bau prengus.',
  },
  {
    id: 'cokelat',
    name: 'Cokelat',
    volume: PRODUCT_VOLUME,
    price: PRODUCT_PRICE,
    image: './assets/products/cokelat.jpeg',
    alt: 'Susu Kambing Etawa Murni At-Taufiq varian Cokelat 200 ml',
    accentClass: 'product-card__visual--cokelat',
    description:
      'Perpaduan susu kambing segar dengan cokelat yang nikmat dan lembut.',
  },
  {
    id: 'matcha',
    name: 'Matcha',
    volume: PRODUCT_VOLUME,
    price: PRODUCT_PRICE,
    image: './assets/products/matcha.jpeg',
    alt: 'Susu Kambing Etawa Murni At-Taufiq varian Matcha 200 ml',
    accentClass: 'product-card__visual--matcha',
    description:
      'Aroma teh hijau matcha yang lembut dan menyegarkan.',
  },
  {
    id: 'strawberry',
    name: 'Strawberry',
    volume: PRODUCT_VOLUME,
    price: PRODUCT_PRICE,
    image: './assets/products/strawberry.jpeg',
    alt: 'Susu Kambing Etawa Murni At-Taufiq varian Strawberry 200 ml',
    accentClass: 'product-card__visual--strawberry',
    description:
      'Rasa stroberi manis segar favorit keluarga dan anak-anak.',
  },
];
