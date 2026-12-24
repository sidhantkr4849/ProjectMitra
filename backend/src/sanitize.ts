export function searchValue(value: unknown) {
  return String(value ?? '').slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function csvRow(values: unknown[]) {
  return values.map(value => {
    const raw = String(value ?? '');
    const safe = /^\s*[=+\-@]/.test(raw) ? "'" + raw : raw;
    return '"' + safe.replaceAll('"', '""') + '"';
  }).join(',');
}
