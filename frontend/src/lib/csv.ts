export function csvEscape(value: string | number | boolean | null | undefined) {
  if (value === null || value === undefined) {
    return '';
  }

  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function buildCsv(headers: string[], rows: Array<Array<string | number | boolean | null | undefined>>) {
  return [
    headers.map((header) => csvEscape(header)).join(','),
    ...rows.map((row) => row.map((value) => csvEscape(value)).join(',')),
  ].join('\r\n');
}

/** Export text as spreadsheet cells, including names that start with = or +. */
export function buildSpreadsheetCsv(headers: string[], rows: Array<Array<string | number | boolean | null | undefined>>) {
  return buildCsv(headers, rows.map((row) => row.map((value) =>
    typeof value === 'string' && (/^\s*[=+\-@]/.test(value) || /^[\t\r\n]/.test(value)) ? `'${value}` : value,
  )));
}

export function downloadTextFile(filename: string, content: string, type = 'text/csv;charset=utf-8') {
  const url = window.URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

export function downloadBlobFile(filename: string, blob: Blob) {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}
