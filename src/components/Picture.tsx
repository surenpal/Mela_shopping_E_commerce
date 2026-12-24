type Props = { image: string | null | undefined; tint: string; alt: string; className?: string; imageClass?: string };

// A cut-out product picture on its own soft color.
export default function Picture({ image, tint, alt, className = '', imageClass = '' }: Props) {
  return (
    <span className={`block overflow-hidden ${className}`} style={{ backgroundColor: tint }}>
      {image && <img src={image} alt={alt} className={`size-full object-cover ${imageClass}`} />}
    </span>
  );
}
