// Sample catalog. Prices are in cents.
export const sampleCategories = ['Beauty', 'Home', 'Kitchen', 'Tech', 'Wear', 'Ride'];

type SampleProduct = {
  slug: string;
  category: string;
  title: string;
  description: string;
  image: string;
  alt: string;
  price: number;
  option: string;
  variants: [name: string, stock: number][];
};

export const sampleProducts: SampleProduct[] = [
  {
    slug: 'night-rose-perfume',
    category: 'beauty',
    title: 'Night Rose perfume',
    description: 'Rose, black pepper and warm amber. It stays on skin and on scarves.',
    image: '/products/rose.jpg',
    alt: 'Red glass perfume bottle with a black cap',
    price: 4800,
    option: 'size',
    variants: [['30 ml', 14], ['50 ml', 3], ['100 ml', 0]],
  },
  {
    slug: 'slow-burn-lipstick',
    category: 'beauty',
    title: 'Slow Burn lipstick',
    description: 'One pass of full color with a soft satin finish.',
    image: '/products/lip.jpg',
    alt: 'Red lipstick with a black and gold case',
    price: 2400,
    option: 'shade',
    variants: [['Lacquer', 22], ['Cherry', 9], ['Nude', 2]],
  },
  {
    slug: 'embrace-lounge-chair',
    category: 'home',
    title: 'Embrace lounge chair',
    description: 'A deep velvet curve that holds two people who like each other.',
    image: '/products/chair.jpg',
    alt: 'Curved red velvet lounge chair on a gold base',
    price: 64000,
    option: 'velvet',
    variants: [['Rouge', 5], ['Black', 4], ['Blush', 0]],
  },
  {
    slug: 'moonlight-lamp',
    category: 'home',
    title: 'Moonlight lamp',
    description: 'A glass moon on a lacquer foot. It makes any room look better at night.',
    image: '/products/lamp.jpg',
    alt: 'Glowing round glass lamp on a red base',
    price: 11800,
    option: 'glow',
    variants: [['Candle', 18], ['Dusk', 11]],
  },
  {
    slug: 'midnight-moka-pot',
    category: 'kitchen',
    title: 'Midnight moka pot',
    description: 'Eight mirror-polished sides and very strong coffee.',
    image: '/products/moka.jpg',
    alt: 'Polished moka pot with a black handle',
    price: 5800,
    option: 'cups',
    variants: [['3 cup', 16], ['6 cup', 7]],
  },
  {
    slug: 'coupe-glasses-pair',
    category: 'kitchen',
    title: 'Coupe glasses, pair',
    description: 'Wide, thin and made for a slow toast.',
    image: '/products/coupe.jpg',
    alt: 'Two coupe glasses with gold rims and a red drink',
    price: 4600,
    option: 'rim',
    variants: [['Gold', 12], ['Clear', 20]],
  },
  {
    slug: 'monolith-speaker',
    category: 'tech',
    title: 'Monolith speaker',
    description: 'Piano-black lacquer with bass you feel before you hear it.',
    image: '/products/speaker.jpg',
    alt: 'Glossy black speaker with red-lit cones',
    price: 42000,
    option: 'finish',
    variants: [['Black', 6], ['Rouge', 2]],
  },
  {
    slug: 'velvet-headphones',
    category: 'tech',
    title: 'Velvet headphones',
    description: 'Closed back, velvet band, thirty hours between charges.',
    image: '/products/buds.jpg',
    alt: 'Red and chrome headphones with a velvet band',
    price: 22900,
    option: 'color',
    variants: [['Rouge', 12], ['Black', 8]],
  },
  {
    slug: 'cat-eye-sunglasses',
    category: 'wear',
    title: 'Cat-eye sunglasses',
    description: 'Sharp corners, dark wine lenses, no small talk.',
    image: '/products/shades.jpg',
    alt: 'Black cat-eye sunglasses with wine lenses',
    price: 9800,
    option: 'lens',
    variants: [['Wine', 7], ['Smoke', 0]],
  },
  {
    slug: 'heavy-gold-hoops',
    category: 'wear',
    title: 'Heavy gold hoops',
    description: 'Thick, hollow and light enough to forget you have them on.',
    image: '/products/hoops.jpg',
    alt: 'Two gold hoops on a red block',
    price: 7200,
    option: 'size',
    variants: [['Small', 5], ['Large', 9]],
  },
  {
    slug: 'after-eight-watch',
    category: 'wear',
    title: 'After Eight watch',
    description: 'A black dial, twelve gold marks and a soft oxblood strap.',
    image: '/products/watch.jpg',
    alt: 'Gold watch with a black dial and a red strap',
    price: 21000,
    option: 'strap',
    variants: [['Oxblood', 6], ['Black', 10]],
  },
  {
    slug: 'mirror-visor-helmet',
    category: 'ride',
    title: 'Mirror visor helmet',
    description: 'Gloss black shell, red mirror visor, washable lining.',
    image: '/products/helmet.jpg',
    alt: 'Black helmet with a red mirror visor',
    price: 34000,
    option: 'size',
    variants: [['M', 4], ['L', 1], ['XL', 6]],
  },
];
