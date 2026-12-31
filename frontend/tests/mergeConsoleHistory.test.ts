import { expect, test } from 'bun:test';
import { mergeConsoleHistory, type ConsoleLine } from '../src/utils/mergeConsoleHistory';

const line = (text: string, sent?: boolean): ConsoleLine => ({ text, ts: 1, ...(sent && { sent }) });
const merge = (lines: ConsoleLine[], history: string[]) => mergeConsoleHistory(lines, history, 2).map(({ text }) => text);

test('should show the whole history in an empty console', () => {
  expect(merge([], ['a', 'b'])).toEqual(['a', 'b']);
});
test('should add only the missed lines', () => {
  expect(merge([line('a'), line('b')], ['a', 'b', 'c', 'd'])).toEqual(['a', 'b', 'c', 'd']);
  expect(merge([line('a'), line('b')], ['a', 'b'])).toEqual(['a', 'b']);
});
test('should keep commands typed here in their place', () => {
  expect(merge([line('a'), line('> list', true), line('b')], ['a', 'b', 'c'])).toEqual(['a', '> list', 'b', 'c']);
});
test('should keep older lines the server has already dropped', () => {
  expect(merge([line('a'), line('b'), line('c')], ['b', 'c', 'd'])).toEqual(['a', 'b', 'c', 'd']);
});
test('should not be fooled by a repeated line', () => {
  expect(merge([line('x'), line('tick')], ['x', 'tick', 'y', 'tick'])).toEqual(['x', 'tick', 'y', 'tick']);
});
test('should replace the lines of an earlier run', () => {
  expect(merge([line('old')], ['new 1', 'new 2'])).toEqual(['new 1', 'new 2']);
});
test('should keep at most 1000 lines', () => {
  const history = Array.from({ length: 1000 }, (_, i) => `line ${i + 5}`);
  const merged = merge(Array.from({ length: 10 }, (_, i) => line(`line ${i}`)), history);
  expect([merged.length, merged[0], merged.at(-1)]).toEqual([1000, 'line 5', 'line 1004']);
});
test('should keep the lines when the server has no history', () => {
  expect(merge([line('a')], [])).toEqual(['a']);
});
