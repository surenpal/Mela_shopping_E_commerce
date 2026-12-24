import { useState } from 'react';
import { Link } from 'react-router';
import type { ProductCard as Product } from '../api/catalog';
import { money } from '../format';
import AddToCart from './AddToCart';
import OptionPicker from './OptionPicker';
import Picture from './Picture';

export default function ProductCard({ product }: { product: Product }) {
  const [pickedId, setPickedId] = useState<number>();
  const picked = product.variants.find((variant) => variant.id === pickedId) ?? product.variants.find((variant) => variant.available > 0);

  return (
    <article className="flex min-w-0 flex-col gap-2.5">
      <Link to={`/product/${product.slug}`} className="group flex flex-col gap-2.5">
        <span className="relative block">
          <Picture
            image={product.image?.url}
            alt={product.image?.alt ?? ''}
            tint={product.tint}
            className="aspect-[1/1.08] rounded-[20px]"
            imageClass="transition-transform duration-500 ease-settle group-hover:scale-[1.07]"
          />
          {picked && picked.available <= 3 && (
            <span className="absolute top-2.5 left-2.5 rounded-[9px] bg-white px-2.5 py-1 text-[13px] font-semibold text-alert">Only {picked.available} left</span>
          )}
        </span>
        <h3 className="leading-tight font-semibold group-hover:underline">{product.title}</h3>
      </Link>
      <OptionPicker variants={product.variants} picked={picked} onPick={(variant) => setPickedId(variant.id)} />
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2.5">
        <span className="text-xl font-bold tracking-tight">{money(picked?.price ?? product.priceFrom, product.currency)}</span>
        <AddToCart product={product} image={product.image?.url} variant={picked} className="max-sm:w-full" />
      </div>
    </article>
  );
}
