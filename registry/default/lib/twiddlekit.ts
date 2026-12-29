/** A text with values in it: a string with their names in braces, such as "{taken} of {total} seats", or a function that gets them. */
export type Label<Values = object> = string | ((values: Values) => string);

/** Extra class names for elements inside a part, by the end of their `data-slot`. */
export type ClassNames<Slot extends string> = Partial<Record<Slot, string>>;

/** The texts a component writes by itself, with yours in front. */
export function withLabels<Labels extends object>(defaults: Labels, theirs: Partial<Labels> | undefined): Labels {
  const labels = { ...defaults };
  for (const key in theirs) if (theirs[key] !== undefined) labels[key] = theirs[key] as Labels[typeof key];
  return labels;
}

/** Puts the values into a label. `format` writes the numbers. */
export function write<Values extends object>(label: Label<Values>, values: Values, format: (value: number) => string = String) {
  if (typeof label === "function") return label(values);
  return label.replace(/\{(\w+)\}/g, (all, name: string) => {
    const value = (values as Record<string, unknown>)[name];
    return typeof value === "number" ? format(value) : value === undefined ? all : `${value}`;
  });
}
