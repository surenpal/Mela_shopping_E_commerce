import { SignedIn, SignedOut, SignInButton, UserButton } from '@clerk/clerk-react';
import { Link, useSearchParams } from 'react-router';
import { useCart } from '../api/cart';
import SearchBox from './SearchBox';

export default function Header({ onOpenCart }: { onOpenCart: () => void }) {
  const [params] = useSearchParams();
  const { data: cart } = useCart();
  const count = cart?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0;
  const words = params.get('q') ?? '';

  return (
    <header className="sticky top-0 z-10 bg-forest text-white">
      <div className="wrap flex flex-wrap items-center gap-x-3 gap-y-3 py-3.5 sm:gap-x-6">
        <Link to="/" aria-label="Mela home" className="mr-auto text-[34px] leading-none font-extrabold tracking-[-0.05em] sm:mr-0">
          mela
        </Link>
        {/* A new search in the address starts the box again with those words. */}
        <SearchBox key={words} words={words} />
        <SignedOut>
          <SignInButton mode="modal">
            <button type="button" className="min-h-11 rounded-xl px-2 font-semibold hover:underline">
              Sign in
            </button>
          </SignInButton>
        </SignedOut>
        <SignedIn>
          <UserButton />
        </SignedIn>
        <button type="button" onClick={onOpenCart} className="flex h-[52px] items-center gap-2.5 rounded-[14px] bg-sun px-5 font-bold text-ink">
          Cart
          <span key={count} aria-live="polite" className="min-w-7 rounded-[9px] bg-ink px-1.5 py-0.5 text-center text-white transition-transform duration-300 starting:scale-140">
            {count}
          </span>
        </button>
      </div>
    </header>
  );
}
