import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useCart } from '../api/cart';
import { useProduct, useProducts, type ProductPage as Product } from '../api/catalog';
import { ApiError } from '../api/client';
import AddToCart from '../components/AddToCart';
import OptionPicker from '../components/OptionPicker';
import Picture from '../components/Picture';
import Problem from '../components/Problem';
import ProductGrid from '../components/ProductGrid';
import { money } from '../format';
import NotFound from './NotFound';

function Buy({ product }: { product: Product }) {
  const [pickedId, setPickedId] = useState<number>();
  const { data: cart } = useCart();
  const picked = product.variants.find((variant) => variant.id === pickedId) ?? product.variants.find((variant) => variant.available > 0);
  const price = picked?.price ?? Math.min(...product.variants.map((variant) => variant.price));
  const inCart = cart?.items.some((item) => item.variantId === picked?.id);
  const free = cart && price >= cart.freeShippingFrom;

  const facts = [
    ['Delivery', cart && (free ? 'Free shipping on this one' : `Free from ${money(cart.freeShippingFrom, cart.currency)}`)],
    ['Returns', '30 days'],
    ...product.details.map(({ label, value }) => [label, value]),
  ];

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-[clamp(34px,4.2vw,60px)] leading-[0.98] font-bold tracking-[-0.05em]">{product.title}</h1>
      <p className="text-lg">{product.description}</p>
      <span className="text-[34px] leading-none font-bold tracking-tight">{money(price, product.variants[0]?.currency)}</span>
      <OptionPicker variants={product.variants} picked={picked} onPick={(variant) => setPickedId(variant.id)} showLabel />
      <p aria-live="polite" className="font-semibold text-forest">
        {!picked ? 'Sold out' : picked.available <= 3 ? `Only ${picked.available} left` : 'In stock, ready to ship'}
      </p>
      <div className="flex flex-wrap items-center gap-4">
        <AddToCart product={product} image={product.images[0]?.url} variant={picked} label="Add to cart" className={inCart ? 'h-[62px] w-44' : 'min-h-[62px] w-full rounded-[17px] text-lg'} />
        {inCart && (
          <Link to="/checkout" className="btn min-h-[62px] flex-1 rounded-[17px] text-lg">
            Go to checkout
          </Link>
        )}
      </div>
      <dl className="rounded-[18px] border-[1.5px] border-line px-4.5 py-1">
        {facts.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-5 border-line py-3 not-first:border-t-[1.5px]">
            <dt>{label}</dt>
            <dd className="text-right font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export default function ProductPage() {
  const { slug = '' } = useParams();
  const { data: product, error, refetch } = useProduct(slug);
  const { data: others } = useProducts({ perPage: 48 });

  if (error instanceof ApiError && error.status === 404) return <NotFound />;
  if (error && !product) {
    return (
      <div className="wrap py-10">
        <Problem error={error} onRetry={() => void refetch()} />
      </div>
    );
  }

  // The same department first, then things that are easy to add.
  const goesWith = others?.items
    .filter((item) => item.slug !== slug && (item.category === product?.category.name || item.priceFrom < 12000))
    .sort((a, b) => Number(b.category === product?.category.name) - Number(a.category === product?.category.name))
    .slice(0, 4);
  const [main, ...more] = product?.images ?? [];

  return (
    <div className="wrap">
      <title>{product ? `${product.title} | Mela` : 'Mela'}</title>
      <div className="grid items-start gap-[clamp(24px,4vw,64px)] pt-6 pb-[60px] lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        {product ? (
          <div className="grid grid-cols-2 gap-3">
            <Picture image={main?.url} alt={main?.alt ?? ''} tint={product.tint} className="col-span-2 aspect-[1.18] rounded-3xl" imageClass="object-contain" />
            {more.length ? (
              more.map((image) => <Picture key={image.url} image={image.url} alt={image.alt} tint={product.tint} className="aspect-square rounded-3xl" />)
            ) : (
              <>
                <Picture image={main?.url} alt="Close view" tint={product.tint} className="aspect-square rounded-3xl" imageClass="translate-y-[4%] scale-[2.1]" />
                <Picture image={main?.url} alt="Close view of the base" tint={product.tint} className="aspect-square rounded-3xl" imageClass="-translate-y-[10%] scale-[1.7]" />
              </>
            )}
          </div>
        ) : (
          <div className="aspect-[1.18] animate-pulse rounded-3xl bg-mist" />
        )}
        {product ? <Buy key={slug} product={product} /> : <div className="h-96 animate-pulse rounded-3xl bg-mist" />}
      </div>
      <section className="pb-[60px]">
        <h2 className="title mb-6">Goes well with</h2>
        <ProductGrid products={goesWith} waiting={4} />
      </section>
    </div>
  );
}
