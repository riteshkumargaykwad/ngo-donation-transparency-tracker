export function formatINR(amount) {
  const num = Number(amount || 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function calcPercent(part, total) {
  if (!total || total <= 0) return 0;
  return Math.min(100, Math.round((Number(part || 0) / Number(total)) * 100));
}

export function categoryLabel(cat) {
  const map = {
    health: 'Healthcare',
    education: 'Education',
    animal_welfare: 'Animal Welfare',
    other: 'Community Impact',
  };
  return map[cat] || cat;
}

export function maskPhoneDisplay(phone) {
  if (!phone) return 'Not linked';
  const clean = String(phone).trim();
  if (clean.length < 7) return clean;
  return `${clean.slice(0, 3)} ••••••${clean.slice(-4)}`;
}

export function exportToCSV(filename, rows) {
  if (!rows || rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const csvLines = [
    headers.join(','),
    ...rows.map((row) =>
      headers
        .map((h) => {
          const val = row[h] == null ? '' : String(row[h]).replace(/"/g, '""');
          return `"${val}"`;
        })
        .join(',')
    ),
  ];
  const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
