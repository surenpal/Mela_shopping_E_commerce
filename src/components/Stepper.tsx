type Props = { name: string; quantity: number; max: number; onChange: (quantity: number) => void; focusOnShow?: boolean; className?: string };

export default function Stepper({ name, quantity, max, onChange, focusOnShow = false, className = '' }: Props) {
  const button = 'h-[46px] w-11 shrink-0 rounded-[13px] text-xl disabled:opacity-35';
  return (
    <div className={`inline-flex items-center justify-between rounded-[13px] bg-sun font-bold ${className}`}>
      <button type="button" className={button} aria-label={`One less ${name}`} onClick={() => onChange(quantity - 1)}>
        −
      </button>
      <span className="min-w-6 text-center" aria-live="polite">
        {quantity}
      </span>
      <button type="button" className={button} aria-label={`One more ${name}`} disabled={quantity >= max} onClick={() => onChange(quantity + 1)} autoFocus={focusOnShow}>
        +
      </button>
    </div>
  );
}
