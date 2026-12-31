export interface ChangelogBlock {
  kind: 'heading' | 'item' | 'text';
  depth: number; // How far a list item is indented.
  text: string;
}

const LIST_TAGS = ['UL', 'OL'];
const HEADING = /^H[1-6]$/;
const BLOCK_TAGS = 'p,div,ul,ol,li,h1,h2,h3,h4,h5,h6,br,table,tr,blockquote,pre,details,summary';

const cleanMarkdown = (text: string) => text
  .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1') // Links and images keep their words.
  .replace(/<[^>]+>/g, '')
  .replace(/(\*\*|__|~~|`)/g, '')
  .replace(/(^|\s)[*_](\S(?:.*?\S)?)[*_](?=\s|$|[.,:;!?])/g, '$1$2')
  .trim();

function parseMarkdownLine(line: string): ChangelogBlock {
  const heading = /^\s*#{1,6}\s+(.*)$/.exec(line);
  if (heading) return { kind: 'heading', depth: 0, text: cleanMarkdown(heading[1]) };
  const item = /^(\s*)(?:[-*+]|\d+[.)])\s+(.*)$/.exec(line);
  if (item) return { kind: 'item', depth: Math.floor(item[1].replace(/\t/g, '  ').length / 2), text: cleanMarkdown(item[2]) };
  return { kind: 'text', depth: 0, text: cleanMarkdown(line) };
}

export const parseMarkdownChangelog = (markdown: string): ChangelogBlock[] =>
  markdown.split(/\r?\n/).map(parseMarkdownLine).filter(({ text }) => /[\p{L}\p{N}]/u.test(text));

/** Reads the text out of the HTML. DOMParser runs no scripts and loads nothing. */
export function parseHtmlChangelog(html: string): ChangelogBlock[] {
  const blocks: ChangelogBlock[] = [];

  function walk(parent: Element, kind: ChangelogBlock['kind'], depth: number) {
    let words = '';
    const flush = () => {
      const text = words.replace(/\s+/g, ' ').trim();
      if (text) blocks.push({ kind, depth, text });
      words = '';
    };
    for (const node of parent.childNodes) {
      if (!(node instanceof Element)) { words += node.nodeType === Node.TEXT_NODE ? node.textContent : ''; continue; }
      if (['SCRIPT', 'STYLE'].includes(node.tagName)) continue;
      if (!node.matches(BLOCK_TAGS) && !node.querySelector(BLOCK_TAGS)) { words += node.textContent; continue; }
      flush();
      if (node.tagName === 'LI') walk(node, 'item', depth);
      else if (LIST_TAGS.includes(node.tagName)) walk(node, 'item', kind === 'item' ? depth + 1 : 0);
      else walk(node, HEADING.test(node.tagName) ? 'heading' : kind, depth);
    }
    flush();
  }

  walk(new DOMParser().parseFromString(html, 'text/html').body, 'text', 0);
  return blocks;
}
