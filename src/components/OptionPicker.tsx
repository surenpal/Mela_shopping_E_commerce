import type { Variant } from '../api/catalog';
import { optionName } from '../format';

type Props = { variants: Variant[]; picked: Variant | undefined; onPick: (variant: Variant) => void; showLabel?: boolean };

export default function OptionPicker({ variants, picked, onPick, showLabel = false }: Props) {
  const label = Object.keys(variants[0]?.options ?? {}).join(', ');
  if (!label) return null;
  return (
    <fieldset>
      <legend className={showLabel ? 'mb-1.5 text-[15px] font-semibold text-mute capitalize' : 'sr-only'}>{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {variants.map((variant) => (
          <button
            key={variant.id}
            type="button"
            aria-pressed={variant.id === picked?.id}
            disabled={variant.available < 1}
            onClick={() => onPick(variant)}
            className="min-h-11 rounded-[10px] border-[1.5px] border-line px-2.5 text-sm font-semibold transition-colors hover:border-forest disabled:border-line disabled:bg-mist disabled:text-mute disabled:line-through aria-pressed:border-forest aria-pressed:bg-leaf aria-pressed:text-forest"
          >
            {optionName(variant.options)}
            {variant.available < 1 && <span className="sr-only">, sold out</span>}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
