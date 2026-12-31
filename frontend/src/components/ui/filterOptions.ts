export interface SelectOption<T extends string | number> {
  value: T;
  label: string;
  hint?: string; // A second, quieter line. Searchable too.
}

/** Options that contain every word of the query, those whose label starts with it first. */
export function filterOptions<T extends string | number>(options: SelectOption<T>[], query: string): SelectOption<T>[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return options;
  const words = needle.split(/\s+/);
  const matches = options.filter(({ label, hint = '' }) => {
    const text = `${label} ${hint}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
  const startsWithNeedle = ({ label }: SelectOption<T>) => Number(label.toLowerCase().startsWith(needle));
  return matches.sort((a, b) => startsWithNeedle(b) - startsWithNeedle(a));
}
