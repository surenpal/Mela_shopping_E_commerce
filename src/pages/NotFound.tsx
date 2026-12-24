import { Link } from 'react-router';

export default function NotFound() {
  return (
    <div className="wrap flex flex-col items-start gap-5 py-14">
      <title>Not found | Mela</title>
      <h1 className="title">This page does not exist</h1>
      <p className="text-lg">The link may be old. Search above, or look through the whole store.</p>
      <Link to="/products" className="btn">
        See all products
      </Link>
    </div>
  );
}
