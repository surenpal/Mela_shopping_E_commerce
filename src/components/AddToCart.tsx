import { useState } from 'react';
import { useCart, useSetQuantity } from '../api/cart';
import type { Variant } from '../api/catalog';
import Stepper from './Stepper';

type Props = {
  product: { slug: string; title: string; tint: string };
  image: string | null | undefined;
  variant: Variant | undefined;
  label?: string;
  className?: string;
};

// An Add button that turns into a counter once the item is in the cart.
export default function AddToCart({ product, image, variant, label = 'Add', className = '' }: Props) {
  const { data: cart } = useCart();
  const setQuantity = useSetQuantity();
  const [pressed, setPressed] = useState(false);

  if (!variant) {
    return (
      <button type="button" disabled className={`btn ${className}`}>
        Sold out
      </button>
    );
  }

  const quantity = cart?.items.find((item) => item.variantId === variant.id)?.quantity ?? 0;
  const change = (next: number) => {
    setPressed(next > 0);
    setQuantity.mutate({
      slug: product.slug,
      title: product.title,
      tint: product.tint,
      image: image ?? null,
      variantId: variant.id,
      options: variant.options,
      price: variant.price,
      available: variant.available,
      quantity: next,
    });
  };

  return (
    <>
      {quantity > 0 ? (
        <Stepper name={product.title} quantity={quantity} max={Math.min(variant.available, 99)} onChange={change} focusOnShow={pressed} className={className} />
      ) : (
        <button type="button" className={`btn ${className}`} disabled={!cart} aria-label={`${label}: ${product.title}`} onClick={() => change(1)}>
          {label}
        </button>
      )}
      {setQuantity.isError && (
        <p role="alert" className="basis-full text-sm font-semibold text-alert">
          {setQuantity.error.message}
        </p>
      )}
    </>
  );
}
