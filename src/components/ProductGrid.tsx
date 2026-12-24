import type { ProductCard as Product } from '../api/catalog';
import ProductCard from './ProductCard';

// Shows empty shapes of the same size while the products load, so nothing jumps.
export default function ProductGrid({ products, waiting = 8 }: { products: Product[] | undefined; waiting?: number }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(min(280px,46%),1fr))] gap-x-3.5 gap-y-7" aria-busy={!products}>
      {products
        ? products.map((product) => <ProductCard key={product.slug} product={product} />)
        : Array.from({ length: waiting }, (_, index) => (
            <div key={index} className="flex animate-pulse flex-col gap-2.5">
              <div className="aspect-[1/1.08] rounded-[20px] bg-mist" />
              <div className="h-5 w-2/3 rounded bg-mist" />
              <div className="h-11 rounded-[10px] bg-mist" />
              <div className="h-[46px] rounded-[13px] bg-mist" />
            </div>
          ))}
    </div>
  );
}
