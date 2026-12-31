import { blankLedger, checkLedger, shift, localDay } from './records.mjs';
import { parcels, scenario } from './walkthrough.mjs';

const attempt = (
  courier,
  parcel,
  zone,
  delivered,
  due,
  gross,
  fee = 1500,
  outcome = 'delivered',
) => ({ courier, parcel, zone, delivered, due, gross, fee, outcome });
const line = (d, ref, fee = d.fee) => ({
  courier: d.courier,
  ref,
  parcel: d.parcel,
  gross: d.gross,
  fee,
});
const credit = (courier, ref, date, amount, status = 'posted') => ({
  courier,
  ref,
  date,
  amount,
  status,
});

export function example(today = localDay(), state = scenario(2)) {
  const book = blankLedger();
  const date = (n) => shift(today, n);
  const courier = 'Cedar';
  const start = state.stage < 2 ? 0 : -1;
  for (const p of parcels) {
    const d = attempt(
      courier,
      p.code,
      'Amman',
      date(start),
      date(start + p.day - 1),
      p.gross,
      p.fee,
    );
    book.deliveries.push(d);
    if (state.stage >= 1 && p.day === 1) {
      if (p.code === state.carry)
        book.promises.push({ courier, parcel: p.code, promised: date(start + 1) });
      else book.statements.push(line(d, 'P-081'));
    }
    if (state.stage >= 2) {
      if (p.day === 2 || (p.code === state.carry && state.choice !== 'short'))
        book.statements.push(line(d, 'P-082'));
      if (p.code === state.carry && state.choice === 'short' && state.stage === 3)
        book.statements.push(line(d, 'P-083'));
    }
  }
  for (const t of state.transfers)
    book.credits.push(
      credit(
        courier,
        t.ref,
        t.ref === 'P-081' ? date(start) : today,
        t.amount,
        t.posted ? 'posted' : 'pending',
      ),
    );

  // Comparable, fictional history. Prices and outcomes are illustrative, not published tariffs.
  for (const [i, name] of ['Cedar', 'Sunbird', 'Olive'].entries()) {
    for (const [j, zone] of ['Amman', 'Irbid'].entries()) {
      for (let n = 0; n < 10; n++) {
        const id = 'H' + i + j + '-' + (n + 1),
          ref = 'T-' + i + j + (n + 10);
        const fee = [1250, 1950, 1550][i] + j * 650 + (n % 2) * 100;
        const offset = -68 + n * 5 + j;
        const outcome =
          n === (i === 0 ? 5 : 8) && i !== 1
            ? 'returned'
            : n === 0 && i === 0
              ? 'failed'
              : 'delivered';
        const ok = outcome === 'delivered';
        const extra = [
          [0, 0, 0, 0, 1, 0, 1, 0, 1, 0],
          [1, 1, 2, 1, 0, 2, 1, 0, 1, 1],
          [2, 0, 3, 2, 2, 3, 0, 1, 1, 0],
        ][i][n];
        const d = attempt(
          name,
          id,
          zone,
          date(offset),
          date(offset + 1 + j),
          ok ? 10000 + (i + n) * 1250 : 0,
          ok ? fee : 0,
          outcome,
        );
        book.deliveries.push(d);
        if (ok) {
          book.statements.push(line(d, ref));
          book.credits.push(credit(name, ref, shift(d.due, extra), d.gross - d.fee));
        }
      }
    }
  }
  for (const [i, n] of [1, 1, 2, 3, 4, 5, 6, 7, 8].entries()) {
    book.deliveries.push(
      attempt(
        ['Cedar', 'Sunbird', 'Olive'][i % 3],
        'F-' + (101 + i),
        i % 2 ? 'Irbid' : 'Amman',
        today,
        date(n),
        [14000, 23500, 37900, 12500, 25750, 18750, 9000, 31500, 40000][i],
        i % 2 ? 2500 : 1500,
      ),
    );
  }
  const fee = attempt('Sunbird', 'SB-203', 'Amman', date(-2), today, 27500);
  const repeat = attempt('Olive', 'OL-206', 'Amman', date(-1), today, 18000);
  const late = attempt('Cedar', 'CD-208', 'Irbid', date(-3), date(-1), 24500);
  const pending = attempt('Olive', 'OL-301', 'Irbid', date(-1), today, 15000);
  book.deliveries.push(fee, repeat, late, pending);
  book.statements.push(
    line(fee, 'SB-82', 2000),
    line(repeat, 'OL-91'),
    line(repeat, 'OL-91'),
    line(pending, 'OL-93'),
  );
  book.credits.push(
    credit(fee.courier, 'SB-82', today, 25500),
    credit(repeat.courier, 'OL-91', today, 16500),
    credit(pending.courier, 'OL-93', today, 13500, 'pending'),
  );
  return checkLedger(book);
}

export function samples(today = localDay()) {
  return {
    deliveries: [
      'courier,parcel,zone,delivered,due,gross,fee,outcome\nAtlas,PK-21,Amman,' +
        shift(today, -2) +
        ',' +
        today +
        ',19.5,1.50,delivered\nAtlas,PK-22,Amman,' +
        shift(today, -1) +
        ',' +
        shift(today, 1) +
        ',31,2,delivered',
      'شركة التوصيل،رقم الطرد،المنطقة،تاريخ التسليم،تاريخ الاستحقاق،التحصيل،الرسوم،النتيجة\nAtlas،PK-21،عمان،' +
        shift(today, -2) +
        '،' +
        today +
        '،١٩٫٥،١٫٥،تم التسليم\nAtlas،PK-22،عمان،' +
        shift(today, -1) +
        '،' +
        shift(today, 1) +
        '،٣١،٢،تم التسليم',
    ],
    statements: [
      'Courier: Atlas\nPayout: AT-701\nParcel: PK-21\nCollected: 19.500 JD\nFee: 1.50 JD\nNet: 18 JD',
      'شركة التوصيل: Atlas\nرقم الحوالة: AT-701\nرقم الطرد: PK-21\nالتحصيل: ١٩٫٥٠٠ د.أ\nالرسوم: ١٫٥٠ د.أ\nالصافي: ١٨ د.أ',
    ],
    credits: [
      'Courier: Atlas\nReference: AT-701\nCredit date: ' +
        today +
        '\nAmount: 18 JD\nStatus: posted',
      'شركة التوصيل: Atlas\nرقم الحوالة: AT-701\nتاريخ القيد: ' +
        today +
        '\nالمبلغ: ١٨ د.أ\nالحالة: مكتمل',
    ],
    promises: [
      'Courier: Atlas\nParcel: PK-22\nNew due date: ' + shift(today, 2),
      'شركة التوصيل: Atlas\nرقم الطرد: PK-22\nتاريخ الدفع الجديد: ' + shift(today, 2),
    ],
  };
}
