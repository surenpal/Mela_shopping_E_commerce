import { useMutation } from '@tanstack/react-query';
import { Link } from 'react-router';
import { api } from '../api/client';

export default function Footer() {
  const subscribe = useMutation({ mutationFn: (email: string) => api('/subscribers', 'POST', { email }) });

  return (
    <footer className="mt-5 bg-mist py-9">
      <div className="wrap flex flex-wrap items-start justify-between gap-x-14 gap-y-8">
        <div className="flex flex-col gap-1">
          <b className="text-2xl tracking-[-0.05em]">mela</b>
          <span>Umejima, Adachi-ku, Tokyo 121-0823</span>
          <a href="mailto:support@mela.com" className="underline underline-offset-4">
            support@mela.com
          </a>
        </div>
        <nav aria-label="More pages" className="flex flex-col">
          {[
            ['/products', 'All products'],
            ['/about', 'About Mela'],
            ['/contact', 'Contact'],
          ].map(([to, name]) => (
            <Link key={to} to={to!} className="flex min-h-11 items-center font-semibold hover:underline">
              {name}
            </Link>
          ))}
        </nav>
        <form
          className="flex w-full max-w-[420px] flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            subscribe.mutate(String(new FormData(event.currentTarget).get('email')));
          }}
        >
          <label htmlFor="news" className="font-semibold">
            New products by email
          </label>
          <div className="flex gap-2">
            <input id="news" name="email" type="email" required autoComplete="email" className="input" />
            <button type="submit" className="btn" disabled={subscribe.isPending}>
              Sign up
            </button>
          </div>
          <p role="status" className={`min-h-6 ${subscribe.isError ? 'text-alert' : ''}`}>
            {subscribe.isSuccess && 'You are on the list.'}
            {subscribe.isError && subscribe.error.message}
          </p>
        </form>
      </div>
    </footer>
  );
}
