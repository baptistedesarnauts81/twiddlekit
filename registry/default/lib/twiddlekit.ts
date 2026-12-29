/** What all twiddlekit components share: how you change their words and their classes. */

/**
 * A text you can change. Put its values in braces, such as "{value} of {total}", or pass a function
 * that gets them and returns the text, which helps with plurals. A server component can only pass the first.
 */
export type Label<Values extends object = object> = string | ((values: Values) => string);

/** Classes for the elements inside a part, by name. */
export type ClassNames<Name extends string> = Partial<Record<Name, string>>;

/** Your labels on top of ours. Any you leave out keep our text. */
export function withLabels<Labels extends object>(ours: Labels, yours?: Partial<Labels>): Labels {
  return { ...ours, ...Object.fromEntries(Object.entries(yours ?? {}).filter(([, label]) => label !== undefined)) };
}

/** Fills the values into a label. */
export function write<Values extends object>(label: Label<Values>, values: Values): string {
  if (typeof label === "function") return label(values);
  return label.replace(/\{(\w+)\}/g, (all, name) => String((values as Record<string, unknown>)[name] ?? all));
}
