import { expect, it } from 'vitest';
import { safeText } from '../src/lib/exportReport';
it('stops names from running as spreadsheet formulas', () => {
  for (const s of ['=1+1', '+91', '-2', '@SUM(A1)', '\t=1', '\r=1']) expect(safeText(s)).toBe(`'${s}`);
  expect(safeText('Asha Patil')).toBe('Asha Patil');
});
