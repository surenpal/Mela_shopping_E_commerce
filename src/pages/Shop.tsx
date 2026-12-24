import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useCategories, useProducts } from '../api/catalog';
import Problem from '../components/Problem';
import ProductGrid from '../components/ProductGrid';
import { useDebounced } from '../useDebounced';

const TOP_PRICE = 700;
const PER_PAGE = 24;

function PriceFilter({ max, onChange }: { max: number; onChange: (max: number) => void }) {
  const [value, setValue] = useState(max);
  const settled = useDebounced(value);
  useEffect(() => {
    if (settled !== max) onChange(settled);
    // Only a finished movement of the slider may change the address.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settled]);

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor="max" className="text-[15px] font-semibold">
        {value < TOP_PRICE ? `Up to $${value}` : 'Any price'}
      </label>
      <input id="max" type="range" min={20} max={TOP_PRICE} step={10} value={value} onChange={(event) => setValue(Number(event.target.value))} className="h-8 w-full accent-forest" />
    </div>
  );
}

// Every filter lives in the address, so a link or the back button brings the same list back.
export default function Shop() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const category = params.get('category') ?? '';
  const max = Number(params.get('max')) || TOP_PRICE;
  const inStock = params.get('stock') === '1';
  const sort = params.get('sort') ?? '';
  const page = Number(params.get('page')) || 1;

  const change = (key: string, value: string, replace = false) =>
    setParams(
      (now) => {
        const next = new URLSearchParams(now);
        if (value) next.set(key, value);
        else next.delete(key);
        // Page 3 of the old list means nothing in the new one.
        if (key !== 'page') next.delete('page');
        return next;
      },
      { replace, preventScrollReset: key !== 'page' },
    );

  const { data: categories } = useCategories();
  const { data, error, isPlaceholderData, refetch } = useProducts({
    q,
    category,
    maxPrice: max < TOP_PRICE ? max * 100 : undefined,
    inStock,
    sort,
    page,
    perPage: PER_PAGE,
  });

  const department = categories?.find((item) => item.slug === category)?.name;
  const heading = q ? `Results for “${q}”` : (department ?? 'All products');
  const pages = data ? Math.ceil(data.total / PER_PAGE) : 1;
  const everything = categories?.reduce((sum, item) => sum + item.products, 0);

  return (
    <div className="wrap grid items-start gap-9 pt-4 pb-[clamp(40px,5vw,72px)] lg:grid-cols-[250px_minmax(0,1fr)]">
      <title>{`${heading} | Mela`}</title>
      <aside aria-label="Filters" className="flex flex-col gap-6">
        <div className="flex flex-wrap gap-0.5 max-lg:gap-1.5 lg:flex-col">
          {[{ slug: '', name: 'All', products: everything }, ...(categories ?? [])].map((item) => (
            <button
              key={item.slug}
              type="button"
              aria-pressed={item.slug === category}
              onClick={() => change('category', item.slug)}
              className="flex min-h-11 items-center justify-between gap-2 rounded-[11px] px-3.5 font-semibold hover:bg-mist aria-pressed:bg-forest aria-pressed:text-white max-lg:bg-mist"
            >
              {item.name}
              <span>{item.products}</span>
            </button>
          ))}
        </div>
        <PriceFilter key={max} max={max} onChange={(value) => change('max', value < TOP_PRICE ? String(value) : '', true)} />
        <label className="flex min-h-11 items-center gap-2.5 font-semibold">
          <input type="checkbox" checked={inStock} onChange={(event) => change('stock', event.target.checked ? '1' : '')} className="size-[22px] accent-forest" />
          In stock only
        </label>
      </aside>

      <div>
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <h1 className="title break-words">{heading}</h1>
          <div className="flex items-center gap-4.5">
            <span aria-live="polite" className="text-mute">
              {data && `${data.total} ${data.total === 1 ? 'product' : 'products'}`}
            </span>
            <select aria-label="Sort by" value={sort} onChange={(event) => change('sort', event.target.value)} className="input w-auto">
              <option value="">{q ? 'Best match' : 'Newest'}</option>
              <option value="price-asc">Lowest price</option>
              <option value="price-desc">Highest price</option>
              <option value="name">Name</option>
            </select>
          </div>
        </div>

        {error && !data ? (
          <Problem error={error} onRetry={() => void refetch()} />
        ) : data?.items.length === 0 ? (
          <div className="flex flex-col items-start gap-4 py-7">
            <p className="text-[22px] font-semibold">Nothing matches all of that.</p>
            <Link to="/products" className="btn">
              Clear the filters
            </Link>
          </div>
        ) : (
          <div className={`transition-opacity ${isPlaceholderData ? 'opacity-50' : ''}`}>
            <ProductGrid products={data?.items} />
          </div>
        )}

        {pages > 1 && (
          <nav aria-label="Pages" className="mt-10 flex items-center justify-center gap-5">
            <button type="button" className="btn" disabled={page <= 1} onClick={() => change('page', page > 2 ? String(page - 1) : '')}>
              Previous
            </button>
            <span>
              Page {page} of {pages}
            </span>
            <button type="button" className="btn" disabled={page >= pages} onClick={() => change('page', String(page + 1))}>
              Next
            </button>
          </nav>
        )}
      </div>
    </div>
  );
}
