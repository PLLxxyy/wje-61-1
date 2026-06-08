import { LINE_WIDTH } from '../engines/types';

export function makeAsciiBox(title: string, width: number = LINE_WIDTH): string[] {
  const lines: string[] = [];
  const innerWidth = width - 2;
  const paddedTitle = ` ${title} `.padEnd(innerWidth, '═');

  lines.push(`╔${'═'.repeat(innerWidth)}╗`);
  lines.push(`║${paddedTitle}║`);
  lines.push(`╠${'═'.repeat(innerWidth)}╣`);
  return lines;
}

export function makeAsciiBoxEnd(width: number = LINE_WIDTH): string {
  const innerWidth = width - 2;
  return `╚${'═'.repeat(innerWidth)}╝`;
}

export function makeSeparator(style: 'double' | 'single' = 'single', width: number = LINE_WIDTH): string {
  const char = style === 'double' ? '═' : '─';
  return char.repeat(width);
}

export function wrapText(text: string, width: number = LINE_WIDTH, indent: number = 0): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ');
  const lines: string[] = [];
  let currentLine = '';
  const indentStr = ' '.repeat(indent);

  for (const word of words) {
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    if (testLine.length <= width - indent) {
      currentLine = testLine;
    } else {
      if (currentLine) {
        lines.push(indentStr + currentLine);
      }
      if (word.length > width - indent) {
        let remaining = word;
        while (remaining.length > 0) {
          const chunk = remaining.slice(0, width - indent);
          lines.push(indentStr + chunk);
          remaining = remaining.slice(width - indent);
        }
        currentLine = '';
      } else {
        currentLine = word;
      }
    }
  }

  if (currentLine) {
    lines.push(indentStr + currentLine);
  }

  return lines.length > 0 ? lines : [indentStr];
}

export function centerText(text: string, width: number = LINE_WIDTH): string {
  const padding = Math.max(0, Math.floor((width - text.length) / 2));
  return ' '.repeat(padding) + text;
}

export function padLine(text: string, width: number = LINE_WIDTH, char: string = ' '): string {
  if (text.length >= width) return text.slice(0, width);
  return text + char.repeat(width - text.length);
}

export function padLineWithBorders(text: string, width: number = LINE_WIDTH): string {
  const contentWidth = width - 4;
  let padded: string;
  if (text.length > contentWidth) {
    padded = text.slice(0, contentWidth - 1) + '…';
  } else {
    padded = text.padEnd(contentWidth, ' ');
  }
  return `║ ${padded} ║`;
}

export function generateFigletTitle(text: string): string[] {
  const lines: string[] = [];
  const upper = text.toUpperCase();
  
  lines.push(centerText(`╔══════════════════════════════════════════════════════════════════════════╗`));
  lines.push(centerText(`║  ${upper.padEnd(70, ' ')}║`));
  lines.push(centerText(`╚══════════════════════════════════════════════════════════════════════════╝`));
  lines.push('');
  
  return lines;
}

export function createErrorBox(title: string, messages: string[], width: number = LINE_WIDTH): string {
  const lines: string[] = [];
  lines.push(...makeAsciiBox(title, width));
  
  for (const msg of messages) {
    const wrapped = wrapText(msg, width - 4, 0);
    for (const line of wrapped) {
      lines.push(padLineWithBorders(line, width));
    }
  }
  
  lines.push(makeAsciiBoxEnd(width));
  return lines.join('\n');
}

export interface TableCell {
  text: string;
  isHeader?: boolean;
  colspan?: number;
  rowspan?: number;
}

export interface TableRow {
  cells: TableCell[];
  isHeader?: boolean;
}

export function renderAsciiTable(rows: TableRow[], maxWidth: number = LINE_WIDTH): string[] {
  if (rows.length === 0) return [];

  const numCols = Math.max(...rows.map(row => 
    row.cells.reduce((sum, cell) => sum + (cell.colspan || 1), 0)
  ));

  const colWidths = calculateColumnWidths(rows, numCols, maxWidth);

  const result: string[] = [];
  result.push(makeTableBorder(colWidths, 'top'));

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const cellLines: string[][] = [];
    let maxLines = 1;

    for (let j = 0; j < row.cells.length; j++) {
      const cell = row.cells[j];
      const colSpan = cell.colspan || 1;
      let availableWidth = colWidths.slice(j, j + colSpan).reduce((a, b) => a + b, 0) + (colSpan - 1) * 3;
      availableWidth = Math.max(1, availableWidth - 2);
      const wrapped = wrapText(cell.text || ' ', availableWidth, 0);
      cellLines.push(wrapped);
      maxLines = Math.max(maxLines, wrapped.length);
    }

    for (let lineIdx = 0; lineIdx < maxLines; lineIdx++) {
      let line = '║';
      let colIdx = 0;
      for (let j = 0; j < row.cells.length; j++) {
        const cell = row.cells[j];
        const colSpan = cell.colspan || 1;
        const cellWidth = colWidths.slice(colIdx, colIdx + colSpan).reduce((a, b) => a + b, 0) + (colSpan - 1) * 3;
        const cellLine = cellLines[j][lineIdx] || '';
        const padded = cell.isHeader 
          ? padLine(cellLine, cellWidth, ' ')
          : padLine(cellLine, cellWidth, ' ');
        line += ` ${padded} ║`;
        colIdx += colSpan;
      }
      result.push(line);
    }

    if (i === 0 && row.isHeader) {
      result.push(makeTableBorder(colWidths, 'header'));
    } else if (i < rows.length - 1) {
      result.push(makeTableBorder(colWidths, 'middle'));
    }
  }

  result.push(makeTableBorder(colWidths, 'bottom'));
  return result;
}

function calculateColumnWidths(rows: TableRow[], numCols: number, maxWidth: number): number[] {
  const minWidths: number[] = new Array(numCols).fill(1);

  for (const row of rows) {
    let colIdx = 0;
    for (const cell of row.cells) {
      const colSpan = cell.colspan || 1;
      const cellText = cell.text || '';
      const cellMinWidth = Math.max(1, Math.min(20, cellText.length));
      const perColWidth = Math.ceil(cellMinWidth / colSpan);
      for (let k = 0; k < colSpan && colIdx + k < numCols; k++) {
        minWidths[colIdx + k] = Math.max(minWidths[colIdx + k], perColWidth);
      }
      colIdx += colSpan;
    }
  }

  const totalMinWidth = minWidths.reduce((a, b) => a + b, 0) + (numCols + 1) * 3;
  if (totalMinWidth <= maxWidth) {
    return minWidths;
  }

  const availableWidth = maxWidth - (numCols + 1) * 3;
  const scale = availableWidth / minWidths.reduce((a, b) => a + b, 0);
  return minWidths.map(w => Math.max(1, Math.floor(w * scale)));
}

function makeTableBorder(colWidths: number[], position: 'top' | 'middle' | 'bottom' | 'header'): string {
  let left = '╟';
  let middle = '┼';
  let right = '╢';
  let hChar = '─';

  if (position === 'top') {
    left = '╔';
    middle = '╤';
    right = '╗';
  } else if (position === 'bottom') {
    left = '╚';
    middle = '╧';
    right = '╝';
  } else if (position === 'header') {
    left = '╠';
    middle = '╪';
    right = '╣';
    hChar = '═';
  }

  let result = left;
  for (let i = 0; i < colWidths.length; i++) {
    result += hChar.repeat(colWidths[i] + 2);
    if (i < colWidths.length - 1) {
      result += middle;
    }
  }
  result += right;
  return result;
}
