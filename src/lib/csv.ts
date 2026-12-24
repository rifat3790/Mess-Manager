/** Saves rows as a file that Excel and Google Sheets open directly. */
export function downloadCsv(name: string, rows: (string | number)[][]) {
  const cell = (value: string | number) => {
    // A leading = + - or @ would run as a formula in Excel.
    const text = typeof value === 'string' && /^[=+\-@\t]/.test(value) ? `'${value}` : String(value);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  // The first character tells Excel that the file is UTF-8, so Bangla stays readable.
  const blob = new Blob([`\uFEFF${rows.map((row) => row.map(cell).join(',')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `${name}.csv` });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
