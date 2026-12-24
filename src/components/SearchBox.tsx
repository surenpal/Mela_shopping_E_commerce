import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useProducts } from '../api/catalog';
import { money } from '../format';
import { useDebounced } from '../useDebounced';
import Picture from './Picture';

export default function SearchBox({ words }: { words: string }) {
  const navigate = useNavigate();
  const [text, setText] = useState(words);
  const [open, setOpen] = useState(false);
  const q = useDebounced(text.trim());
  const { data } = useProducts({ q, perPage: 5 }, open && q.length > 1);
  const showing = open && text.trim().length > 1 && q.length > 1 && data;

  return (
    <form
      role="search"
      className="relative order-last flex basis-full sm:order-none sm:flex-1 sm:basis-80"
      onSubmit={(event) => {
        event.preventDefault();
        setOpen(false);
        navigate(text.trim() ? `/products?q=${encodeURIComponent(text.trim())}` : '/products');
      }}
      onKeyDown={(event) => event.key === 'Escape' && setOpen(false)}
      onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && setOpen(false)}
    >
      <input
        type="search"
        aria-label="Search the store"
        placeholder="Search for coffee, headphones, lamp"
        autoComplete="off"
        maxLength={100}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setOpen(true);
        }}
        className="h-[52px] w-full rounded-[14px] bg-white pr-[104px] pl-5 text-[17px] text-ink placeholder:text-mute"
      />
      <button type="submit" className="absolute top-[5px] right-[5px] h-[42px] rounded-[10px] bg-ink px-5 font-semibold">
        Search
      </button>
      {showing && (
        <div className="absolute inset-x-0 top-[58px] rounded-2xl bg-white p-2 text-ink shadow-[0_18px_50px_rgb(8_30_22/0.28)]">
          {data.items.map((product) => (
            <Link
              key={product.slug}
              to={`/product/${product.slug}`}
              onClick={() => setOpen(false)}
              className="grid grid-cols-[52px_1fr_auto] items-center gap-3.5 rounded-xl py-1.5 pr-3.5 pl-1.5 font-semibold hover:bg-mist"
            >
              <Picture image={product.image?.url} tint={product.tint} alt="" className="size-[52px] rounded-[10px]" />
              {product.title}
              <span className="font-normal">{money(product.priceFrom, product.currency)}</span>
            </Link>
          ))}
          {!data.items.length && <p className="p-3.5">No match for “{q}”. Try a shorter word.</p>}
        </div>
      )}
    </form>
  );
}
