import { createHash } from 'node:crypto';
import { toString } from 'hast-util-to-string';
import GithubSlugger from 'github-slugger';
import type { Root, Element } from 'hast';
import type { Plugin } from 'unified';

const BLOCK_ELEMENTS = new Set(['p', 'ul', 'ol', 'pre', 'blockquote']);
const HEADING_ELEMENTS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);

function contentHash(text: string): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  return createHash('sha256').update(normalized).digest('hex').slice(0, 8);
}

const rehypeBlockIds: Plugin<[], Root> = () => {
  return (tree: Root) => {
    const slugger = new GithubSlugger();
    let currentHeadingSlug = 'top';
    let blockIndex = 0;

    function visit(node: any) {
      if (node.type !== 'element') {
        if (node.children) {
          for (const child of node.children) {
            visit(child);
          }
        }
        return;
      }

      const element = node as Element;
      const tagName = element.tagName;

      if (HEADING_ELEMENTS.has(tagName)) {
        const text = toString(element);
        currentHeadingSlug = slugger.slug(text);
        blockIndex = 0;
      } else if (BLOCK_ELEMENTS.has(tagName)) {
        blockIndex++;
        const text = toString(element);
        const hash = contentHash(text);
        const quote = text.slice(0, 80);

        if (!element.properties) {
          element.properties = {};
        }

        element.properties['data-block-id'] = `${currentHeadingSlug}-p${blockIndex}`;
        element.properties['data-content-hash'] = hash;
        element.properties['data-quote'] = quote;
      }

      if (element.children) {
        for (const child of element.children) {
          visit(child);
        }
      }
    }

    visit(tree);
  };
};

export default rehypeBlockIds;
