import { Link } from 'react-router';
import { useCart } from '../api/cart';
import { useProducts, type ProductCard } from '../api/catalog';
import AddToCart from '../components/AddToCart';
import Problem from '../components/Problem';
import ProductGrid from '../components/ProductGrid';
import { money } from '../format';

type Shape = 'big' | 'tall' | 'small';

// The tiles at the top of the page. To feature another product, change its slug and its words.
const first: [slug: string, words: string, shape: Shape][] = [
  ['embrace-lounge-chair', 'Sit down. Stay a while.', 'big'],
  ['clear-day-helmet', 'Clear Day helmet', 'small'],
  ['after-eight-watch', 'Nothing to charge', 'tall'],
  ['first-light-moka-pot', 'Strong coffee, slowly', 'small'],
];
const second: typeof first = [
  ['long-haul-headphones', '30 hours of quiet', 'small'],
  ['big-talk-lipstick', 'Big Talk lipstick', 'small'],
  ['monolith-speaker', 'Bass you can feel', 'small'],
];

const shapes: Record<Shape, { tile: string; image: string; words: string }> = {
  big: {
    tile: 'col-span-2 min-h-[350px] sm:row-span-2',
    image: 'right-0 bottom-[-13%] w-full',
    words: 'max-w-[9ch] text-[clamp(30px,3.6vw,54px)] leading-none font-bold tracking-[-0.04em]',
  },
  tall: {
    tile: 'row-span-2',
    image: 'bottom-[-2%] left-[-14%] w-[128%] max-w-none',
    words: 'max-w-[11ch] text-[21px] leading-[1.15] font-semibold tracking-[-0.02em]',
  },
  small: {
    tile: '',
    image: 'right-[-22%] bottom-[-14%] h-[96%] max-w-none lg:right-[-16%] lg:h-[112%]',
    words: 'max-w-[11ch] text-[21px] leading-[1.15] font-semibold tracking-[-0.02em]',
  },
};

function Tile({ product, words, shape }: { product: ProductCard; words: string; shape: Shape }) {
  const look = shapes[shape];
  return (
    <article
      className={`group relative isolate flex flex-col justify-between overflow-hidden rounded-3xl p-3.5 sm:p-[22px] ${look.tile}`}
      style={{ backgroundColor: product.tint }}
    >
      <img
        src={product.image?.url}
        alt=""
        className={`absolute -z-10 transition-transform duration-500 ease-settle group-hover:-translate-y-2 group-hover:scale-[1.03] ${look.image}`}
      />
      <h2 className={look.words}>
        {/* The link covers the whole tile. The Add button sits above it. */}
        <Link to={`/product/${product.slug}`} className="after:absolute after:inset-0 after:rounded-3xl" aria-label={`${words}: ${product.title}`}>
          {words}
        </Link>
      </h2>
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <span className="rounded-[11px] bg-white px-2.5 py-1.5 text-[17px] font-bold tracking-tight sm:px-3 sm:text-xl">
          {money(product.priceFrom, product.currency)}
        </span>
        <span className="relative z-1">
          <AddToCart
            product={product}
            image={product.image?.url}
            variant={product.variants.find((variant) => variant.available > 0)}
            className="max-sm:px-3.5"
          />
        </span>
      </div>
    </article>
  );
}

export default function Home() {
  const { data, error, refetch } = useProducts({ perPage: 48 });
  const { data: cart } = useCart();

  const tiles = (list: typeof first) =>
    list.map(([slug, words, shape]) => {
      const product = data?.items.find((item) => item.slug === slug);
      if (product) return <Tile key={slug} product={product} words={words} shape={shape} />;
      return data ? null : <div key={slug} className={`animate-pulse rounded-3xl bg-mist ${shapes[shape].tile}`} />;
    });

  if (error && !data) {
    return (
      <div className="wrap py-10">
        <Problem error={error} onRetry={() => void refetch()} />
      </div>
    );
  }

  return (
    <>
      <title>Mela: home, kitchen, beauty, clothing, tech and riding gear</title>
      <h1 className="sr-only">Mela</h1>
      <section aria-label="Featured" className="wrap grid auto-rows-[minmax(240px,auto)] grid-cols-2 gap-3.5 lg:auto-rows-[300px] lg:grid-cols-4">
        {tiles(first)}
        <article className="flex flex-col justify-between rounded-3xl bg-forest p-3.5 text-white sm:p-[22px]">
          <p>Free shipping</p>
          <p className="text-[clamp(46px,5.4vw,80px)] leading-[0.9] font-extrabold tracking-[-0.06em]">{cart && `${money(cart.freeShippingFrom, cart.currency)}+`}</p>
          <Link to="/products?max=60" className="textlink text-sun">
            Shop small things
          </Link>
        </article>
        {tiles(second)}
      </section>
      <section className="wrap py-[clamp(40px,5vw,72px)]">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <h2 className="title">Everything in the store</h2>
          <Link to="/products" className="textlink">
            Filter and sort
          </Link>
        </div>
        <ProductGrid products={data?.items} />
      </section>
    </>
  );
}
