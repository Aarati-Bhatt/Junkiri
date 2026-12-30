import { useId, useState, type ButtonHTMLAttributes, type CSSProperties, type InputHTMLAttributes, type ReactNode } from "react";
import { translate, formatNumber } from "@junkiri/i18n";
import { Mark } from "./Mark";
import s from "./ui.module.css";

const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(" ");

export type FireflyStatus = "received" | "token" | "nothing" | "removed" | "unlit";

export function Firefly({ status, size = "m", pulse = false, className, delayMs }: { status: FireflyStatus; size?: "s" | "m" | "l"; pulse?: boolean; className?: string; delayMs?: number }) {
  return <span aria-hidden="true" style={delayMs ? { transitionDelay: `${delayMs}ms` } : undefined} className={cx(s.fly, s[size], s[status], pulse && status === "received" && s.pulse, className)} />;
}

type LinkProps = { size?: "large" | "small"; children: ReactNode; href?: string; onClick?: () => void; disabled?: boolean };

// The only action style on the public site: an unlit ring that lights on hover or focus.
export function Link({ size = "small", children, href, onClick, disabled }: LinkProps) {
  const className = cx(s.link, size === "large" ? s.linkLarge : s.linkSmall);
  const inner = (
    <>
      <span className={s.linkDot} aria-hidden="true" />
      <span className={s.linkText}>{children}</span>
    </>
  );
  return href ? (
    <a className={className} href={href}>{inner}</a>
  ) : (
    <button type="button" className={className} onClick={onClick} disabled={disabled}>{inner}</button>
  );
}

const STATUS_KEY = {
  received: "family.status.received",
  token: "family.status.token",
  nothing: "family.status.nothing",
  removed: "family.status.removed",
} as const;

// One family as a firefly. Shows ward and status in both languages, never a name.
export function Family({ status, ward, size, delayMs, style }: { status: keyof typeof STATUS_KEY; ward: number; size?: "s" | "m" | "l"; delayMs?: number; style?: CSSProperties }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const en = translate("en", STATUS_KEY[status]);
  const ne = translate("ne", STATUS_KEY[status]);
  return (
    <button
      type="button"
      className={s.family}
      style={style}
      aria-expanded={open}
      aria-describedby={id}
      aria-label={`${translate("en", "ward.label", { n: ward })}: ${en}`}
      onClick={() => setOpen((o) => !o)}
      onBlur={() => setOpen(false)}
    >
      <Firefly status={status} size={size ?? (status === "received" ? "l" : "m")} delayMs={delayMs} />
      <span className={s.note} id={id} role="tooltip">
        <span className={s.noteWard}>
          {translate("ne", "ward.label", { n: formatNumber("ne", ward) })}
          <span className="mono" style={{ fontSize: 12, opacity: 0.7 }}>WARD {ward}</span>
        </span>
        <span className={cx(s.noteEn, status === "nothing" && s.noteNothing)}>{en}</span>
        <span className={s.noteNe}>{ne}</span>
      </span>
    </button>
  );
}

export function Wordmark({ href }: { href?: string }) {
  const body = (
    <>
      <Mark size={40} className={s.wordmarkMark} />
      <span className={s.wordmarkNe}>जुनकिरी</span>
      <span className={s.wordmarkEn}>Junkiri</span>
    </>
  );
  return href ? <a className={s.wordmark} href={href}>{body}</a> : <span className={s.wordmark}>{body}</span>;
}

type ActionProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "quiet"; block?: boolean; glow?: boolean };

// App button: square, large target. `glow` marks the one next step to take.
export function Action({ variant = "primary", block, glow, children, className, ...rest }: ActionProps) {
  return (
    <button type="button" className={cx(s.action, s[variant], block && s.block, className)} {...rest}>
      <span>{children}</span>
      {glow && <Firefly status="received" size="s" />}
    </button>
  );
}

type FieldProps = InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string };

export function Field({ label, hint, error, id, ...rest }: FieldProps) {
  const auto = useId();
  const fieldId = id ?? auto;
  return (
    <div className={s.field}>
      <label className={s.fieldLabel} htmlFor={fieldId}>{label}</label>
      <input id={fieldId} className={s.input} aria-invalid={!!error} {...rest} />
      {error ? <span className={s.fieldError}>{error}</span> : hint ? <span className={s.fieldHint}>{hint}</span> : null}
    </div>
  );
}

type ChoiceProps = { type: "checkbox" | "radio"; name?: string; checked: boolean; onChange: () => void; children: ReactNode; aside?: ReactNode };

export function Choice({ type, name, checked, onChange, children, aside }: ChoiceProps) {
  return (
    <label className={s.choice}>
      <input type={type} name={name} checked={checked} onChange={onChange} />
      <span className={s.box} aria-hidden="true" />
      <span className={s.choiceLabel}>{children}</span>
      {aside !== undefined && <span className={s.choiceAside}>{aside}</span>}
    </label>
  );
}

// Number input with large − and + targets, for counts on a phone.
export function Stepper({ label, value, onChange, min = 0, max = 40 }: { label: string; value: number; onChange: (n: number) => void; min?: number; max?: number }) {
  const id = useId();
  return (
    <div className={s.stepper}>
      <span className={s.stepperLabel} id={id}>{label}</span>
      <div className={s.stepperControls} role="group" aria-labelledby={id}>
        <button type="button" className={s.stepperBtn} aria-label={`${label} −`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))}>−</button>
        <output className={s.stepperValue} aria-live="polite">{value}</output>
        <button type="button" className={s.stepperBtn} aria-label={`${label} +`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))}>+</button>
      </div>
    </div>
  );
}
