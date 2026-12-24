/** A group of toggle chips for picking several values. */
export function Choices<T extends string>(props: {
  legend: string;
  options: readonly T[];
  label: (value: T) => string;
  value: T[];
  onChange: (value: T[]) => void;
}) {
  const toggle = (option: T) =>
    props.onChange(props.value.includes(option) ? props.value.filter((v) => v !== option) : [...props.value, option]);
  return (
    <fieldset>
      <legend>{props.legend}</legend>
      <div className="chips">
        {props.options.map((option) => (
          <button type="button" key={option} aria-pressed={props.value.includes(option)} onClick={() => toggle(option)}>
            {props.label(option)}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function Pills({ items }: { items: string[] }) {
  return <span className="tags">{items.map((item) => <span key={item}>{item}</span>)}</span>;
}
