import { describe, expect, it } from 'vitest';

import { csvCellToFormula, parseChartCsv } from './csv';

describe('parseChartCsv', () => {
  it('reads labels, series and values from a comma file', () => {
    expect(
      parseChartCsv(
        'Product,Cost,Price\nScute,160,525\n"Quill, v2",210,"1,250"\n'
      )
    ).toEqual({
      series: ['Cost', 'Price'],
      rows: [
        { label: 'Scute', values: ['160', '525'] },
        { label: 'Quill, v2', values: ['210', '1250'] },
      ],
    });
  });

  it('reads a semicolon export with decimal commas and units', () => {
    expect(parseChartCsv('Mois;Ventes\r\nJan;1 250,5 €\nFév;30 %\n')).toEqual({
      series: ['Ventes'],
      rows: [
        { label: 'Jan', values: ['1250.5'] },
        { label: 'Fév', values: ['30%'] },
      ],
    });
  });

  it('keeps formulas and text as typed, and handles an empty file', () => {
    expect(csvCellToFormula('units * price', ',')).toBe('units * price');
    expect(csvCellToFormula('1.234,5', ';')).toBe('1234.5');
    expect(parseChartCsv('\n\n')).toBeNull();
    expect(parseChartCsv('Only,header\n')).toBeNull();
  });
});
