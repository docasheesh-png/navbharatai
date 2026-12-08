/**
 * GHSA-2756-j7rr-9464 (2026-12-08): unzipper <= 0.12.3 has a Zip Slip path-validation bypass, and exceljs 4.4.0 pins
 * unzipper 0.10.x — `audit:gate` turned every run red. package.json overrides unzipper to ^0.12.5. exceljs calls exactly
 * one unzipper API (`Parse({ forceStream: true })`, in its streaming reader), so this proves both readers still work
 * on a real workbook after the override — the in-memory one users' uploads go through, and the streaming one.
 */
import { describe, it, expect } from 'vitest';
import { Readable } from 'node:stream';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

async function workbookBuffer(): Promise<Buffer> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Sales');
  ws.addRow(['City', 'Total']);
  ws.addRow(['Pune', 1200]);
  ws.addRow(['Indore', 950]);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

describe('exceljs after the unzipper override', () => {
  it('the in-memory reader reads a workbook back', async () => {
    const ExcelJS = (await import('exceljs')).default;
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await workbookBuffer());
    expect(wb.getWorksheet('Sales')?.getRow(2).values).toEqual([undefined, 'Pune', 1200]);
  });

  it('the streaming reader (the one that calls unzipper.Parse) reads every row', async () => {
    const ExcelJS = (await import('exceljs')).default;
    const reader = new ExcelJS.stream.xlsx.WorkbookReader(Readable.from(await workbookBuffer()), {});
    const rows: unknown[] = [];
    for await (const sheet of reader) for await (const row of sheet) rows.push((row as { values: unknown[] }).values.slice(1));
    expect(rows).toEqual([['City', 'Total'], ['Pune', 1200], ['Indore', 950]]);
  });

  it('🔒 the override pins a fixed unzipper (> 0.12.3)', () => {
    const pkg = JSON.parse(readFileSync(join(__dirname, '../package.json'), 'utf8'));
    expect(pkg.overrides.unzipper).toMatch(/^\^0\.12\.(?:[5-9]|\d{2,})$/);
    const lock = JSON.parse(readFileSync(join(__dirname, '../package-lock.json'), 'utf8'));
    const v = lock.packages['node_modules/unzipper']?.version ?? lock.packages['node_modules/exceljs/node_modules/unzipper']?.version;
    expect(v).toMatch(/^0\.12\.(?:[4-9]|\d{2,})$/);
  });
});
