import { formatDate, formatTime, type Report, type Student } from '@ekagrata/core';
/** Text a student typed must never run as a formula when the file is opened. */
export const safeText = (s: string) => (/^[=+\-@\t\r]/.test(s) ? `'${s}` : s);
export async function exportReport(r: Report, students: Student[]) {
  // The browser file: it leaves out the unzip code, which only reading needs.
  const Excel: typeof import('exceljs') = (await import('exceljs/dist/exceljs.min.js')).default;
  const book = new Excel.Workbook();
  const sheet = (name: string, head: string[], rows: (string | number)[][]) => {
    const s = book.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
    s.addRow(head).font = { bold: true };
    for (const row of rows) s.addRow(row.map((c) => (typeof c === 'string' ? safeText(c) : c)));
    s.columns.forEach((c) => { c.width = 20; });
  };
  const when = (ms: number) => `${formatDate(ms)}, ${formatTime(ms)}`;
  sheet('Payments', ['When', 'Student', 'For', 'Paid by', 'Points used', 'Amount (₹)'], r.payments.map((p) => [when(p.paidAt), p.name, p.purpose, p.method, p.discountPoints, p.amountRupees]));
  sheet('Attendance', ['Date', 'Student', 'Seat', 'First seen'], r.attendance.map((a) => [a.date, a.name, a.seatId, formatTime(a.firstAt)]));
  sheet('Students', ['Name', 'Phone', 'Email', 'Type', 'Status', 'Seat', 'Plan ends', 'Points'], students.map((s) => [s.name, s.phone, s.email, s.category, s.status, s.seatId ?? '', s.planEndsAt ? formatDate(s.planEndsAt) : '', s.category === 'reserved' ? s.earnedPoints : s.boughtPoints]));
  const url = URL.createObjectURL(new Blob([await book.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const a = document.createElement('a'); a.href = url; a.download = 'ekagrata-report.xlsx'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
