import { createBrowserRouter } from 'react-router';
import Layout from './components/Layout';
import About from './pages/About';
import CartPage from './pages/CartPage';
import Checkout from './pages/Checkout';
import Contact from './pages/Contact';
import Home from './pages/Home';
import NotFound from './pages/NotFound';
import OrderPage from './pages/OrderPage';
import ProductPage from './pages/ProductPage';
import Shop from './pages/Shop';

export const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: '/', element: <Home /> },
      { path: '/products', element: <Shop /> },
      { path: '/product/:slug', element: <ProductPage /> },
      { path: '/cart', element: <CartPage /> },
      { path: '/checkout', element: <Checkout /> },
      { path: '/order/:publicId', element: <OrderPage /> },
      { path: '/about', element: <About /> },
      { path: '/contact', element: <Contact /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]);
