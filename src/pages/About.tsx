import { Link } from 'react-router';

export default function About() {
  return (
    <div className="wrap flex flex-col items-start gap-7 pt-9 pb-20">
      <title>About | Mela</title>
      <h1 className="max-w-[14ch] text-[clamp(40px,7vw,104px)] leading-[0.92] font-extrabold tracking-[-0.06em] text-forest">One store for the whole day</h1>
      <p className="max-w-[60ch] text-xl">
        Mela brings together good things for your home, kitchen and bathroom, clothes and jewelry, music and tech, and gear for the ride. We choose each product
        for its quality, keep the prices clear and make it quick to find what you need.
      </p>
      <p className="max-w-[60ch] text-xl">You will find us near Umejima station in Adachi-ku, Tokyo.</p>
      <Link to="/products" className="btn">
        See all products
      </Link>
    </div>
  );
}
