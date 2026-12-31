import { expect, test } from 'bun:test';
import { parseMarkdownChangelog } from '../src/utils/parseChangelog';

test('should read headings, nested lists and text', () => {
  expect(parseMarkdownChangelog('## Added\n- **Sodium** 0.6\n  - for `1.21`\n\n---\nSee [the wiki](https://example.com).')).toEqual([
    { kind: 'heading', depth: 0, text: 'Added' },
    { kind: 'item', depth: 0, text: 'Sodium 0.6' },
    { kind: 'item', depth: 1, text: 'for 1.21' },
    { kind: 'text', depth: 0, text: 'See the wiki.' },
  ]);
});
test('should keep underscores inside names and drop HTML', () => {
  expect(parseMarkdownChangelog('* my_mod_name.jar *new* <img src=x onerror=alert(1)>')).toEqual([{ kind: 'item', depth: 0, text: 'my_mod_name.jar new' }]);
});
test('should have nothing for an empty changelog', () => {
  expect(parseMarkdownChangelog(' \n\n')).toEqual([]);
});
