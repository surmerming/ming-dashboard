import type { ReactNode } from 'react';

export function ImgField({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="img-field">
      <div className="img-field-head">
        <label>{label}</label>
        {hint && <em>{hint}</em>}
      </div>
      {children}
    </div>
  );
}

export function ImgSegmented<T extends string>({
  value,
  options,
  onChange,
  disabled,
}: {
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <div className="img-seg" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          disabled={disabled}
          className={value === option.value ? 'on' : ''}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function ImgSwitch({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <button className="img-switch" type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}>
      <span>
        <b>{label}</b>
        {hint && <small>{hint}</small>}
      </span>
      <i className={checked ? 'on' : ''}>
        <span />
      </i>
    </button>
  );
}
