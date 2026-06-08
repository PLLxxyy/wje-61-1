import * as cheerio from 'cheerio';
import type { ContentNode } from './types';

export function parseHtml(html: string): ContentNode[] {
  let processedHtml = html;
  const trimmed = html.trim();
  
  if (!/<table/i.test(trimmed) && /^\s*<(tbody|thead|tfoot|tr)/i.test(trimmed)) {
    processedHtml = `<table>${trimmed}</table>`;
  }
  
  const $ = cheerio.load(processedHtml);
  const nodes: ContentNode[] = [];

  const title = $('title').text().trim();
  if (title) {
    nodes.push({
      type: 'heading',
      level: 1,
      text: title,
    });
  }

  const selectors = [
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'p', 'a', 'ul', 'ol', 'li', 'img',
    'blockquote', 'pre', 'code', 'hr',
    'table', 'tr', 'td', 'th', 'thead', 'tbody', 'tfoot',
    'article', 'section', 'main',
  ];

  const contentSelectors = 'h1, h2, h3, h4, h5, h6, p, a, ul, ol, li, img, blockquote, pre, code, hr, table, tbody, thead, tfoot, tr';

  const hasTable = $('table').length > 0;
  if (!hasTable) {
    const allTr = $('tr');
    const allTbody = $('tbody, thead, tfoot');
    
    if (allTr.length > 0) {
      const rows: ContentNode[] = [];
      
      if (allTbody.length > 0) {
        allTbody.each((_, sectionEl) => {
          $(sectionEl).find('> tr').each((_, trEl) => {
            const rowNode = parseTableRow($, trEl);
            if (rowNode) rows.push(rowNode);
          });
        });
      }
      
      if (rows.length === 0) {
        allTr.each((_, trEl) => {
          if ($(trEl).closest('tbody, thead, tfoot').length === 0) {
            const rowNode = parseTableRow($, trEl);
            if (rowNode) rows.push(rowNode);
          }
        });
      }
      
      if (rows.length > 0) {
        nodes.push({
          type: 'table',
          text: '',
          children: rows,
        });
      }
    }
  }

  $(contentSelectors).each((_, element) => {
    const tagName = element.tagName.toLowerCase();
    if (tagName === 'tbody' || tagName === 'thead' || tagName === 'tfoot' || tagName === 'tr') {
      if (!hasTable) return;
      if ($(element).closest('table').length === 0) return;
    }
    const node = parseElement($, element, tagName);
    if (node) {
      nodes.push(node);
    }
  });

  return nodes.filter(n => n && (n.text || n.children?.length));
}

function parseElement($: cheerio.CheerioAPI, element: any, tagName: string): ContentNode | null {
  const text = $(element).clone().find('script, style, nav, footer, header').remove().end().text().trim();

  switch (tagName) {
    case 'h1':
    case 'h2':
    case 'h3':
    case 'h4':
    case 'h5':
    case 'h6':
      return {
        type: 'heading',
        level: parseInt(tagName.slice(1)),
        text: text,
      };

    case 'p':
      return {
        type: 'paragraph',
        text: text,
      };

    case 'a': {
      const href = $(element).attr('href') || '';
      const linkText = text || href;
      return {
        type: 'link',
        text: linkText,
        href: href,
      };
    }

    case 'ul':
    case 'ol': {
      const children: ContentNode[] = [];
      $(element).find('> li').each((_, li) => {
        const liText = $(li).clone().find('script, style').remove().end().text().trim();
        if (liText) {
          children.push({
            type: 'listItem',
            text: liText,
          });
        }
      });
      if (children.length > 0) {
        return {
          type: 'list',
          text: '',
          ordered: tagName === 'ol',
          children,
        };
      }
      return null;
    }

    case 'img': {
      const src = $(element).attr('src') || '';
      const alt = $(element).attr('alt') || '图片';
      return {
        type: 'image',
        text: alt,
        href: src,
        alt: alt,
      };
    }

    case 'blockquote':
      return {
        type: 'block',
        text: text,
      };

    case 'pre':
    case 'code':
      return {
        type: 'code',
        text: $(element).text(),
      };

    case 'hr':
      return {
        type: 'separator',
        text: '',
      };

    case 'table': {
      const children: ContentNode[] = [];
      $(element).find('> thead > tr, > tbody > tr, > tfoot > tr, > tr').each((_, tr) => {
        const rowNode = parseTableRow($, tr);
        if (rowNode) {
          children.push(rowNode);
        }
      });
      if (children.length > 0) {
        return {
          type: 'table',
          text: '',
          children,
        };
      }
      return null;
    }

    case 'tbody':
    case 'thead':
    case 'tfoot':
    case 'tr':
      return null;

    case 'th':
    case 'td': {
      const cellText = $(element).clone().find('script, style').remove().end().text().trim();
      const colspan = parseInt($(element).attr('colspan') || '1');
      const rowspan = parseInt($(element).attr('rowspan') || '1');
      return {
        type: 'tableCell',
        text: cellText,
        isHeader: tagName === 'th',
        colspan,
        rowspan,
      };
    }

    default:
      if (text) {
        return {
          type: 'paragraph',
          text: text,
        };
      }
      return null;
  }
}

export function parseMarkdown(md: string): ContentNode[] {
  const nodes: ContentNode[] = [];
  const lines = md.split('\n');
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trimEnd();
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    if (/^#{1,6}\s+/.test(trimmed)) {
      const match = trimmed.match(/^(#{1,6})\s+(.*)$/);
      if (match) {
        nodes.push({
          type: 'heading',
          level: match[1].length,
          text: match[2].trim(),
        });
      }
      i++;
      continue;
    }

    if (/^---+$/.test(trimmed) || /^\*\*\*+$/.test(trimmed)) {
      nodes.push({
        type: 'separator',
        text: '',
      });
      i++;
      continue;
    }

    if (/^[-*+]\s+/.test(trimmed) || /^\d+\.\s+/.test(trimmed)) {
      const isOrdered = /^\d+\.\s+/.test(trimmed);
      const children: ContentNode[] = [];

      while (i < lines.length) {
        const currentLine = lines[i].trimEnd();
        const currentTrimmed = currentLine.trim();
        const isListItem = /^[-*+]\s+/.test(currentTrimmed) || /^\d+\.\s+/.test(currentTrimmed);

        if (isListItem) {
          const itemText = currentTrimmed.replace(/^[-*+]\s+/, '').replace(/^\d+\.\s+/, '');
          children.push({
            type: 'listItem',
            text: parseInlineMarkdown(itemText),
          });
          i++;
        } else if (!currentTrimmed) {
          i++;
          break;
        } else {
          break;
        }
      }

      if (children.length > 0) {
        nodes.push({
          type: 'list',
          text: '',
          ordered: isOrdered,
          children,
        });
      }
      continue;
    }

    if (/^>\s?/.test(trimmed)) {
      let blockText = '';
      while (i < lines.length && /^>\s?/.test(lines[i].trimEnd())) {
        blockText += lines[i].trimEnd().replace(/^>\s?/, '') + ' ';
        i++;
      }
      nodes.push({
        type: 'block',
        text: blockText.trim(),
      });
      continue;
    }

    if (/^```/.test(trimmed)) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i].trimEnd())) {
        codeLines.push(lines[i]);
        i++;
      }
      i++;
      nodes.push({
        type: 'code',
        text: codeLines.join('\n'),
      });
      continue;
    }

    if (/^\|.+\|$/.test(trimmed) && i + 1 < lines.length && /^\|\s*:?-+:?\s*(\|\s*:?-+:?\s*)+\|$/.test(lines[i + 1].trimEnd())) {
      const tableRows: ContentNode[] = [];
      const headerLine = lines[i].trimEnd();
      i += 2;

      const headerCells = parseMarkdownTableRow(headerLine);
      if (headerCells.length > 0) {
        tableRows.push({
          type: 'tableRow',
          text: '',
          children: headerCells.map(cell => ({ ...cell, isHeader: true })),
          isHeader: true,
        });
      }

      while (i < lines.length && /^\|.+\|$/.test(lines[i].trimEnd())) {
        const rowCells = parseMarkdownTableRow(lines[i].trimEnd());
        if (rowCells.length > 0) {
          tableRows.push({
            type: 'tableRow',
            text: '',
            children: rowCells,
            isHeader: false,
          });
        }
        i++;
      }

      if (tableRows.length > 0) {
        nodes.push({
          type: 'table',
          text: '',
          children: tableRows,
        });
      }
      continue;
    }

    let paragraphLines: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^#{1,6}\s+/.test(lines[i]) && !/^[-*+]\s+/.test(lines[i]) && !/^\d+\.\s+/.test(lines[i]) && !/^>\s?/.test(lines[i]) && !/^```/.test(lines[i]) && !/^---+$/.test(lines[i]) && !/^\*\*\*+$/.test(lines[i]) && !/^\|.+\|$/.test(lines[i])) {
      paragraphLines.push(lines[i].trimEnd());
      i++;
    }

    if (paragraphLines.length > 0) {
      nodes.push({
        type: 'paragraph',
        text: parseInlineMarkdown(paragraphLines.join(' ')),
      });
    }
  }

  return nodes;
}

function parseInlineMarkdown(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '[图片: $1]');
}

export function detectContentType(content: string): 'html' | 'markdown' | 'text' {
  const trimmed = content.trim();
  if (/^\s*<(!DOCTYPE|html|head|body|div|p|h[1-6]|a|span|table|tbody|thead|tfoot|tr|td|th)/i.test(trimmed)) {
    return 'html';
  }
  const firstLine = trimmed.split('\n')[0];
  if (/^#{1,6}\s+|\[.+\]\(.+\)|^[-*+]\s+|^```/m.test(trimmed)) {
    return 'markdown';
  }
  if (/^\|.+\|$/.test(firstLine) && /^\|\s*:?-+:?\s*(\|\s*:?-+:?\s*)+\|$/.test(trimmed.split('\n')[1] || '')) {
    return 'markdown';
  }
  return 'text';
}

function parseMarkdownTableRow(line: string): ContentNode[] {
  const cells: ContentNode[] = [];
  const parts = line.slice(1, -1).split('|');
  for (const part of parts) {
    const cellText = parseInlineMarkdown(part.trim());
    cells.push({
      type: 'tableCell',
      text: cellText,
      isHeader: false,
    });
  }
  return cells;
}

function parseTableRow($: cheerio.CheerioAPI, tr: any): ContentNode | null {
  const children: ContentNode[] = [];
  $(tr).find('> th, > td').each((_, cell) => {
    const tagName = cell.tagName.toLowerCase();
    const cellText = $(cell).clone().find('script, style').remove().end().text().trim();
    const colspan = parseInt($(cell).attr('colspan') || '1');
    const rowspan = parseInt($(cell).attr('rowspan') || '1');
    children.push({
      type: 'tableCell',
      text: cellText,
      isHeader: tagName === 'th',
      colspan,
      rowspan,
    });
  });
  if (children.length > 0) {
    const hasHeader = children.some(c => c.isHeader);
    return {
      type: 'tableRow',
      text: '',
      children,
      isHeader: hasHeader,
    };
  }
  return null;
}

export function parseContent(content: string): ContentNode[] {
  const type = detectContentType(content);
  if (type === 'html') {
    return parseHtml(content);
  } else if (type === 'markdown') {
    return parseMarkdown(content);
  } else {
    return [{
      type: 'paragraph',
      text: content,
    }];
  }
}
