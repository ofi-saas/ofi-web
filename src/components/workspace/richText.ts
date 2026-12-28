// Lightweight, safe inline HTML utilities for Ofi Workspace rich-text blocks.
// Only allows semantic inline formatting: <b>, <u>, <i>, <s>, <mark>, <br>.

const escapeHtmlText = (text: string): string =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

const isTransparentColor = (color: string): boolean => {
  const c = color.trim().toLowerCase();
  return !c || c === 'transparent' || c === 'rgba(0, 0, 0, 0)' || c === 'inherit' || c === 'initial' || c === 'none';
};

function serializeNode(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return escapeHtmlText(node.textContent || '');
  }

  if (node.nodeType !== Node.ELEMENT_NODE) {
    return '';
  }

  const el = node as HTMLElement;
  const tag = el.tagName.toUpperCase();

  if (tag === 'BR') {
    return '<br>';
  }

  // Strip dangerous / non-text containers entirely
  if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'IFRAME' || tag === 'OBJECT' || tag === 'EMBED') {
    return '';
  }

  const childrenHtml = Array.from(el.childNodes).map(serializeNode).join('');

  // Collect inline styles that browsers inject via execCommand (e.g., Chrome <span style="...">)
  const style = el.style;
  const wraps: string[] = [];

  if (tag === 'B' || tag === 'STRONG') {
    wraps.push('b');
  } else if (style.fontWeight === 'bold' || style.fontWeight === '700' || parseInt(style.fontWeight, 10) >= 600) {
    wraps.push('b');
  }

  if (tag === 'U') {
    wraps.push('u');
  } else if (style.textDecoration?.includes('underline') || style.textDecorationLine?.includes('underline')) {
    wraps.push('u');
  }

  if (tag === 'I' || tag === 'EM') {
    wraps.push('i');
  } else if (style.fontStyle === 'italic') {
    wraps.push('i');
  }

  if (tag === 'S' || tag === 'STRIKE' || tag === 'DEL') {
    wraps.push('s');
  } else if (style.textDecoration?.includes('line-through') || style.textDecorationLine?.includes('line-through')) {
    wraps.push('s');
  }

  if (tag === 'MARK') {
    wraps.push('mark');
  } else if (style.backgroundColor && !isTransparentColor(style.backgroundColor)) {
    wraps.push('mark');
  }

  // Preserve line breaks if browser wrapped lines in DIV / P inside contentEditable
  if (tag === 'DIV' || tag === 'P') {
    const inner = wraps.reduceRight((acc, w) => `<${w}>${acc}</${w}>`, childrenHtml);
    return inner ? `<br>${inner}` : '';
  }

  if (!childrenHtml) return '';

  return wraps.reduceRight((acc, w) => `<${w}>${acc}</${w}>`, childrenHtml);
}

/**
 * Sanitizes an HTML string from contentEditable into minimal, safe inline HTML.
 * Also safely preserves legacy plain text (including characters like > or <).
 */
export function sanitizeInlineHtml(raw: string): string {
  if (!raw) return '';

  // Fast path for plain text without any HTML tags or entities
  if (!/[<&]/.test(raw)) {
    return raw.replace(/\n/g, '<br>');
  }

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(`<div>${raw}</div>`, 'text/html');
    const container = doc.body.firstElementChild;
    if (!container) return escapeHtmlText(raw);

    let out = Array.from(container.childNodes).map(serializeNode).join('');

    // Remove a leading <br> produced when first child was a <div>
    if (out.startsWith('<br>')) {
      out = out.slice(4);
    }

    // If the content only has empty <br> or zero-width whitespace, treat as empty
    const plain = stripHtmlTags(out);
    if (plain.trim() === '' && !plain.includes(' ')) {
      return '';
    }

    return out;
  } catch {
    return escapeHtmlText(raw);
  }
}

/**
 * Extracts plain text from an inline HTML block string.
 */
export function stripHtmlTags(raw: string): string {
  if (!raw) return '';
  if (!/[<&]/.test(raw)) return raw;

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(`<div>${raw}</div>`, 'text/html');
    return doc.body.textContent || '';
  } catch {
    return raw.replace(/<[^>]*>/g, '');
  }
}

/**
 * Converts basic inline Markdown (**bold**, __underline__, *italic*, ~~strike~~)
 * produced by SecretarIA into clean inline HTML tags.
 */
export function markdownInlineToHtml(raw: string): string {
  if (!raw) return '';
  let out = escapeHtmlText(raw);
  out = out.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  out = out.replace(/__(.+?)__/g, '<u>$1</u>');
  out = out.replace(/~~(.+?)~~/g, '<s>$1</s>');
  out = out.replace(/(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)/g, '<i>$1</i>');
  return out;
}
