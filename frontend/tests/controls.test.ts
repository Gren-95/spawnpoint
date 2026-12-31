import { describe, expect, test } from 'bun:test';
import { filterOptions } from '../src/components/ui/filterOptions';
import { stepNumber } from '../src/components/ui/stepNumber';

const OPTIONS = [
  { value: 'a', label: 'All the Mods 1.8.4', hint: 'Release, 1.21.1' },
  { value: 'b', label: 'Mods Galore 2.0', hint: 'Beta, 1.20.1' },
];
const search = (query: string) => filterOptions(OPTIONS, query).map(({ value }) => value);

describe('searching options', () => {
  test('should keep the order when nothing is typed', () => expect(search('  ')).toEqual(['a', 'b']));
  test('should put labels that start with the query first', () => expect(search('MODS')).toEqual(['b', 'a']));
  test('should match words in any order, hints included', () => expect(search('1.20 galore')).toEqual(['b']));
  test('should find nothing for an unknown word', () => expect(search('mods xyz')).toEqual([]));
  test('should not reorder the original list', () => {
    search('mods');
    expect(OPTIONS[0].value).toBe('a');
  });
});

describe('stepping numbers', () => {
  const memory = { min: 512, step: 512 };
  test('should move to the next multiple of the step', () => {
    expect(stepNumber(2048, 1, memory)).toBe(2560);
    expect(stepNumber(3000, 1, memory)).toBe(3072);
    expect(stepNumber(3000, -1, memory)).toBe(2560);
  });
  test('should stop at the limits', () => {
    expect(stepNumber(512, -1, memory)).toBe(512);
    expect(stepNumber(65535, 1, { min: 1, max: 65535 })).toBe(65535);
  });
});
