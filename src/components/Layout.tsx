import { useState } from 'react';
import { Outlet, ScrollRestoration, useLocation } from 'react-router';
import CartDrawer from './CartDrawer';
import Departments from './Departments';
import Footer from './Footer';
import Header from './Header';

export default function Layout() {
  const { key } = useLocation();
  // The cart is open for one page only, so following a link closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#content" className="absolute top-2 left-2 z-20 -translate-y-20 rounded-xl bg-sun px-4 py-3 font-semibold focus:translate-y-0">
        Skip to the content
      </a>
      <Header onOpenCart={() => setOpenOn(key)} />
      <Departments />
      <main id="content" className="flex-1">
        <Outlet />
      </main>
      <Footer />
      <CartDrawer open={openOn === key} onClose={() => setOpenOn(null)} />
      <ScrollRestoration getKey={({ pathname, search }) => pathname + search} />
    </div>
  );
}
