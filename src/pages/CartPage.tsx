import CartPanel from '../components/CartPanel';

export default function CartPage() {
  return (
    <div className="wrap max-w-[760px] py-9">
      <title>Cart | Mela</title>
      <h1 className="title mb-6 px-6">Cart</h1>
      <CartPanel />
    </div>
  );
}
