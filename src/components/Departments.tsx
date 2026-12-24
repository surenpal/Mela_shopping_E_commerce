import { NavLink, useSearchParams } from 'react-router';
import { useCategories, useProducts } from '../api/catalog';
import Picture from './Picture';

export default function Departments() {
  const [params] = useSearchParams();
  const { data: categories } = useCategories();
  const { data: products } = useProducts({ perPage: 48 });

  return (
    <nav aria-label="Departments" className="wrap flex min-h-[92px] gap-2 overflow-x-auto py-4 [scrollbar-width:none]">
      {categories?.map(({ slug, name }) => {
        // The last product of a department stands for it.
        const face = products?.items.findLast((product) => product.category === name);
        return (
          <NavLink
            key={slug}
            to={`/products?category=${slug}`}
            aria-current={params.get('category') === slug ? 'page' : undefined}
            className="flex min-h-[60px] shrink-0 items-center gap-2.5 rounded-2xl bg-mist py-1.5 pr-5 pl-1.5 font-semibold transition-colors hover:bg-line"
          >
            <Picture image={face?.image?.url} tint={face?.tint ?? '#DCE2DD'} alt="" className="size-12 rounded-xl" />
            {name}
          </NavLink>
        );
      })}
    </nav>
  );
}
