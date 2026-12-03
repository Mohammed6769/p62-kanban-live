import type pg from 'pg';
import { createCard, moveCard, updateCard } from './cards.ts';
import { addComment } from './comments.ts';
import { roleFields, type User } from './permissions.ts';
import { systemWrite, type Write } from './write.ts';
import { DEMO_SLUG } from './workspaces.ts';

const PEOPLE = [
  { username: 'andrei', displayName: 'Andrei Pop (demo)' },
  { username: 'ioana', displayName: 'Ioana Marin (demo)' },
  { username: 'mihai', displayName: 'Mihai Stan (demo)' },
] as const;
type Person = (typeof PEOPLE)[number]['username'];
type Owner = Person | 'coordinator' | null;

const WMI = {
  daf: 'XLR', scania: 'YS2', volvo: 'YV2', mercedes: 'WDB', man: 'WMA', iveco: 'WJM', renault: 'VF6', krone: 'WKE', schmitz: 'WSM',
} as const;

type Truck = {
  column: number; make: keyof typeof WMI; model: string; year: number; km?: number; spec: string; price: number;
  owner: Owner; due?: number; labels: string[]; comments?: [Person, string][];
};

const TRUCKS: Truck[] = [
  { column: 0, make: 'daf', model: 'DAF XF 480', year: 2019, km: 684_000, spec: 'Super Space Cab, intarder, ZF TraXon', price: 27_900, owner: 'andrei', due: 1, labels: ['Urgent', 'Fără RAR'],
    comments: [['andrei', 'Vânzătorul ține camionul pentru noi până mâine. @ioana verifici scrisoarea de eliberare de la leasing?'], ['ioana', 'Am cerut-o, aștept răspunsul băncii.']] },
  { column: 0, make: 'renault', model: 'Renault Trucks T High 480', year: 2020, km: 571_000, spec: 'High Sleeper cab, two tanks, retarder', price: 29_500, owner: 'mihai', due: 9, labels: ['Export'] },
  { column: 0, make: 'scania', model: 'Scania R 450', year: 2018, km: 812_000, spec: 'Highline cab, retarder, Opticruise', price: 21_500, owner: 'coordinator', due: -2, labels: ['Urgent'],
    comments: [['mihai', 'Am fost la fața locului: cabina are mici urme de rugină la praguri, șasiul este curat.']] },
  { column: 0, make: 'volvo', model: 'Volvo FH 460', year: 2019, km: 745_000, spec: 'Globetrotter XL cab, I-Shift, hydraulic kit', price: 28_900, owner: 'ioana', due: 6, labels: [] },
  { column: 0, make: 'man', model: 'MAN TGX 18.510', year: 2021, km: 398_000, spec: 'GX cab, EfficientCruise, two beds', price: 41_500, owner: 'andrei', due: 14, labels: ['Leasing'] },
  { column: 0, make: 'mercedes', model: 'Mercedes-Benz Actros 1845', year: 2019, km: 690_000, spec: 'StreamSpace cab, MirrorCam, Predictive Powertrain Control', price: 26_800, owner: 'mihai', labels: ['Fără RAR'],
    comments: [['ioana', 'Nu are carte de identitate RAR, trebuie cerut duplicat din Germania.']] },
  { column: 0, make: 'krone', model: 'Krone Profi Liner SDP 27', year: 2019, spec: 'curtainsider, 3 axles SAF with disc brakes, lifting axle, Code XL', price: 14_900, owner: 'coordinator', due: 3, labels: [] },
  { column: 0, make: 'daf', model: 'DAF XG 480', year: 2022, km: 310_000, spec: 'XG cab, PACCAR MX-13, Euro 6 step E', price: 62_500, owner: 'ioana', due: 20, labels: ['Export'] },
  { column: 0, make: 'iveco', model: 'Iveco S-Way 460', year: 2021, km: 445_000, spec: 'AS440S46 T/P, Hi-Way cab, HI-TRONIX', price: 36_800, owner: 'andrei', due: 0, labels: ['Urgent'],
    comments: [['andrei', 'Prețul de achiziție s-a negociat la 34.800 EUR, mai rămâne verificarea cutiei.']] },

  { column: 1, make: 'scania', model: 'Scania R 500', year: 2020, km: 498_000, spec: 'Highline cab, retarder, parking cooler', price: 46_800, owner: 'mihai', due: 4, labels: ['Leasing'],
    comments: [['mihai', 'Atelierul confirmă anvelopele de tracțiune joi.'], ['andrei', 'Perfect, @mihai trimite-mi pozele după schimb.']] },
  { column: 1, make: 'man', model: 'MAN TGX 18.470', year: 2021, km: 402_000, spec: 'GX cab, tachograph calibrated, Euro 6', price: 44_200, owner: 'andrei', due: -2, labels: ['Urgent', 'Fără RAR'],
    comments: [['ioana', 'Programarea la RAR a fost mutată, deci întârziem cu actele.']] },
  { column: 1, make: 'volvo', model: 'Volvo FM 460', year: 2020, km: 520_000, spec: '6x2 tag axle, Globetrotter cab, I-Shift', price: 39_800, owner: 'coordinator', due: 11, labels: [] },
  { column: 1, make: 'mercedes', model: 'Mercedes-Benz Arocs 3351', year: 2019, km: 330_000, spec: '6x4 tipper, Meiller steel body, hydraulic kit', price: 54_900, owner: 'ioana', due: -5, labels: ['Urgent'],
    comments: [['ioana', 'La service am găsit joc la bucșele de la puntea spate, se schimbă.'], ['mihai', 'Piesele vin mâine dimineață.']] },
  { column: 1, make: 'schmitz', model: 'Schmitz Cargobull S.KO Cool', year: 2020, spec: 'reefer, Carrier Vector 1350, 3 BPW axles, pharma floor', price: 27_500, owner: 'mihai', due: 8, labels: ['Export'],
    comments: [['mihai', 'Agregatul frigorific a trecut testul de 24 de ore, fără alarme.']] },
  { column: 1, make: 'daf', model: 'DAF XF 450', year: 2020, km: 560_000, spec: 'Space Cab, ZF TraXon, intarder', price: 33_900, owner: 'andrei', due: 2, labels: ['Leasing', 'Verificat'],
    comments: [['andrei', 'Clientul pe leasing cere ITP proaspăt înainte de predare.']] },
  { column: 1, make: 'renault', model: 'Renault Trucks T High 520', year: 2022, km: 280_000, spec: 'High Sleeper cab, Optidriver, Euro 6 step E', price: 58_200, owner: 'coordinator', due: 17, labels: [] },
  { column: 1, make: 'scania', model: 'Scania S 450', year: 2021, km: 420_000, spec: 'S Highline cab, Next Generation, retarder', price: 47_500, owner: null, labels: ['Fără RAR'] },

  { column: 2, make: 'volvo', model: 'Volvo FH 500', year: 2020, km: 612_000, spec: 'Globetrotter XL cab, I-Shift, retarder', price: 38_500, owner: 'ioana', labels: ['Verificat', 'Leasing'],
    comments: [['andrei', 'Două apeluri azi. @ioana prețul minim rămâne cel din fișă?'], ['ioana', 'Da, sub minim nu mergem, prețul este cel din fișă.']] },
  { column: 2, make: 'mercedes', model: 'Mercedes-Benz Actros 1848', year: 2021, km: 455_000, spec: 'StreamSpace cab, MirrorCam, Euro 6', price: 47_900, owner: 'andrei', labels: ['Verificat', 'Export'],
    comments: [['andrei', 'Clientul din Bulgaria vrea să vină sâmbătă la inspecție.']] },
  { column: 2, make: 'daf', model: 'DAF XF 480', year: 2021, km: 478_000, spec: 'Super Space Cab, ZF TraXon, Euro 6', price: 41_900, owner: 'mihai', due: 12, labels: ['Verificat'] },
  { column: 2, make: 'scania', model: 'Scania R 450', year: 2019, km: 640_000, spec: 'Highline cab, retarder, Euro 6', price: 31_900, owner: 'coordinator', due: 5, labels: ['Verificat', 'Leasing'],
    comments: [['mihai', 'Oferta clientului este 30.500 EUR, noi am cerut 31.900.']] },
  { column: 2, make: 'volvo', model: 'Volvo FH 460', year: 2018, km: 880_000, spec: 'Globetrotter cab, I-Shift, Euro 6', price: 23_900, owner: 'andrei', due: -3, labels: ['Verificat', 'Urgent'],
    comments: [['ioana', 'ITP expiră luna viitoare, programăm reînnoirea odată cu vânzarea.']] },
  { column: 2, make: 'man', model: 'MAN TGX 18.510', year: 2022, km: 295_000, spec: 'GX cab, EfficientCruise, Euro 6 step E', price: 52_900, owner: null, labels: ['Verificat'] },
  { column: 2, make: 'krone', model: 'Krone Cool Liner', year: 2020, spec: 'reefer, Thermo King SLXi, 3 axles, load-bearing walls', price: 29_900, owner: 'mihai', due: 10, labels: ['Verificat', 'Export'],
    comments: [['mihai', 'Poze noi la remorcă, podeaua este în stare foarte bună.']] },
  { column: 2, make: 'iveco', model: 'Iveco S-Way 480', year: 2022, km: 340_000, spec: 'AS440S48 T/P, Hi-Way cab, HI-TRONIX', price: 49_500, owner: 'andrei', labels: ['Verificat', 'Leasing'] },
  { column: 2, make: 'scania', model: 'Scania R 540', year: 2020, km: 530_000, spec: 'V8, Highline cab, retarder, Euro 6', price: 52_500, owner: 'ioana', due: 7, labels: ['Verificat', 'Fără RAR'],
    comments: [['ioana', 'Motorul V8 are garanție extinsă transferabilă, o menționăm în anunț.']] },
  { column: 2, make: 'daf', model: 'DAF XG+ 530', year: 2023, km: 185_000, spec: 'XG+ cab, PACCAR MX-13, Euro 6 step E', price: 74_900, owner: 'coordinator', due: 25, labels: ['Verificat'] },

  { column: 3, make: 'scania', model: 'Scania S 500', year: 2021, km: 389_000, spec: 'S Highline cab, full air suspension, retarder', price: 54_000, owner: 'ioana', due: 2, labels: ['Verificat', 'Leasing'],
    comments: [['ioana', 'Clientul așteaptă răspunsul de la leasing săptămâna aceasta. @mihai îl păstrezi în hală?'], ['mihai', 'Am făcut, este în hala 2.'], ['andrei', 'Avansul de 3.000 EUR a intrat în cont.']] },
  { column: 3, make: 'daf', model: 'DAF XF 480', year: 2020, km: 520_000, spec: 'Space Cab, aerodynamic kit, Euro 6', price: 33_700, owner: 'mihai', due: 12, labels: ['Export', 'Verificat'],
    comments: [['mihai', 'Clientul din Ungaria a confirmat prețul. Urmează plăcuțele de export.'], ['ioana', 'Atenție la asigurarea RCA pentru transport.']] },
  { column: 3, make: 'volvo', model: 'Volvo FH 500', year: 2022, km: 345_000, spec: 'Globetrotter XL cab, I-Shift, Euro 6 step E', price: 56_800, owner: 'andrei', due: 1, labels: ['Verificat', 'Urgent'],
    comments: [['andrei', 'Contractul a fost trimis spre semnare, termenul este vineri.']] },
  { column: 3, make: 'mercedes', model: 'Mercedes-Benz Actros 1851', year: 2022, km: 280_000, spec: 'GigaSpace cab, MirrorCam, Euro 6 step E', price: 59_500, owner: 'coordinator', due: -1, labels: ['Verificat', 'Leasing'],
    comments: [['ioana', 'Banca cere o evaluare independentă, programată mâine.']] },
  { column: 3, make: 'schmitz', model: 'Schmitz Cargobull SCB S3B', year: 2021, spec: 'curtainsider, 3 SAF axles, lifting axle, Code XL', price: 22_400, owner: 'andrei', due: 9, labels: ['Verificat'],
    comments: [['andrei', 'Remorca pleacă luni, șoferul clientului vine cu tractorul.']] },
  { column: 3, make: 'renault', model: 'Renault Trucks T High 480', year: 2021, km: 410_000, spec: 'High Sleeper cab, Optidriver, Euro 6', price: 38_900, owner: 'mihai', due: 15, labels: ['Verificat', 'Export'],
    comments: [['mihai', 'Avans 2.500 EUR primit. Facem factura proformă.']] },

  { column: 4, make: 'volvo', model: 'Volvo FH 460', year: 2019, km: 703_000, spec: 'Globetrotter cab, winter tyres included', price: 31_200, owner: 'andrei', labels: ['Verificat'],
    comments: [['andrei', 'Livrat. Clientul întreabă de o a doua unitate luna viitoare.'], ['ioana', 'Notez pentru oferta de flotă.']] },
  { column: 4, make: 'daf', model: 'DAF XF 480', year: 2018, km: 790_000, spec: 'Space Cab, intarder, Euro 6', price: 24_500, owner: 'ioana', labels: ['Verificat', 'Leasing'],
    comments: [['ioana', 'Plata finală a intrat, actele sunt la client.']] },
  { column: 4, make: 'mercedes', model: 'Mercedes-Benz Arocs 2645', year: 2020, km: 280_000, spec: '6x2 rigid, hydraulic kit, Euro 6', price: 51_500, owner: 'mihai', labels: ['Verificat'] },
  { column: 4, make: 'man', model: 'MAN TGX 18.470', year: 2020, km: 520_000, spec: 'GX cab, retarder, Euro 6', price: 33_200, owner: 'coordinator', labels: ['Verificat', 'Export'],
    comments: [['mihai', 'Predarea a decurs fără probleme, cheia de rezervă a fost dată.']] },
  { column: 4, make: 'scania', model: 'Scania R 450', year: 2021, km: 410_000, spec: 'Highline cab, retarder, Euro 6', price: 44_900, owner: 'andrei', labels: ['Verificat'] },
  { column: 4, make: 'krone', model: 'Krone Box Liner', year: 2019, spec: 'box trailer, 3 SAF axles, aluminium floor, lifting roof', price: 17_500, owner: 'ioana', labels: ['Verificat', 'Leasing'] },
  { column: 4, make: 'iveco', model: 'Iveco S-Way 460', year: 2019, km: 560_000, spec: 'AS440S46 T/P, Hi-Way cab, Euro 6', price: 29_900, owner: 'mihai', labels: ['Verificat', 'Export'],
    comments: [['andrei', 'Camionul a plecat spre Bulgaria, documentele de export sunt complete și semnate.']] },
];

const STEPS = [
  ['Check the chassis number against the papers', 'Read fault codes and run a diagnostic scan', 'Test drive and gearbox check',
    'Confirm the service history', 'Purchase offer approved'],
  ['Oil, filters and AdBlue service', 'Brakes and tyres checked', 'Replace the worn parts from the report',
    'Book the RAR inspection', 'Registration papers ready'],
  ['Photos and ad published', 'Final wash and detailing', 'Minimum price confirmed', 'ITP valid for at least 6 months', 'Test drive slot available'],
  ['Deposit received', 'Contract draft sent', 'Payment or leasing confirmed', 'Handover date agreed', 'Transfer or export papers ready'],
  ['Final payment received', 'Papers handed over', 'Truck delivered', 'Client feedback requested'],
];
const TRAILER_STEPS = new Map([['0:2', 'Check the kingpin, landing legs and floor'], ['1:0', 'Axle and brake service']]);

const AGE_DAYS = [[2, 6], [5, 12], [8, 18], [10, 22], [20, 28]] as const;
const DAY = 86_400_000;
const VIN_CHARS = 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789';
const YEAR_CODE: Record<number, string> = { 2018: 'J', 2019: 'K', 2020: 'L', 2021: 'M', 2022: 'N', 2023: 'P', 2024: 'R' };
const TRANSLITERATION = 'ABCDEFGH JKLMN P R STUVWXYZ';
const WEIGHTS = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];

function random(seed: number) {
  let state = seed + 0x6d2b79f5;
  return () => {
    state = Math.imul(state ^ (state >>> 15), state | 1);
    state ^= state + Math.imul(state ^ (state >>> 7), state | 61);
    return ((state ^ (state >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** A made-up VIN with a valid check digit and the right year code. */
function vin(truck: Truck, index: number): string {
  const next = random(index + 1);
  const pick = (n: number, chars = VIN_CHARS) => Array.from({ length: n }, () => chars[Math.floor(next() * chars.length)]).join('');
  const body = WMI[truck.make] + pick(5) + '0' + YEAR_CODE[truck.year] + pick(1) + pick(6, '0123456789');
  const sum = [...body].reduce((total, ch, i) => {
    const value = /\d/.test(ch) ? Number(ch) : ((TRANSLITERATION.indexOf(ch) % 9) + 1);
    return total + value * WEIGHTS[i]!;
  }, 0);
  const check = sum % 11 === 10 ? 'X' : String(sum % 11);
  return body.slice(0, 8) + check + body.slice(9);
}

const money = (n: number) => n.toLocaleString('en-US').replaceAll(',', ' ');
const bucharestDay = (date: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Bucharest' }).format(date);

function description(truck: Truck, index: number, done: number, extra: number) {
  const trailer = truck.km === undefined;
  const steps = STEPS[truck.column]!.map((step, i) => TRAILER_STEPS.get(`${truck.column}:${i}`) && trailer ? TRAILER_STEPS.get(`${truck.column}:${i}`)! : step);
  return [
    `VIN ${vin(truck, index)}. ${trailer ? truck.spec : `${money(truck.km!)} km, Euro 6, ${truck.spec}`}.`,
    `Minimum price ${money(truck.price + extra)} EUR.`,
    '',
    ...steps.map((step, i) => `${i < done ? '☑' : '☐'} ${step}`),
  ].join('\n');
}

type Context = {
  people: Map<string, User>; labels: Map<string, string>; columns: string[]; coordinator: User | undefined; now: Date;
};

/** Fills the Demo Fleet workspace if it has never been used. Demo people have no password, so nobody can sign in as them. */
export async function seedDemo(pool: pg.Pool, now = new Date()) {
  const demo = (await pool.query('SELECT id FROM boards WHERE slug = $1 AND deleted_at IS NULL', [DEMO_SLUG])).rows[0];
  if (!demo) return;
  await systemWrite(pool, demo.id, async (write) => {
    const { db, boardId } = write;
    if (Number((await db.query('SELECT last_seq FROM boards WHERE id = $1', [boardId])).rows[0].last_seq) > 0) return;
    const taken = await db.query('SELECT 1 FROM users WHERE lower(username) = ANY($1)', [PEOPLE.map((p) => p.username)]);
    if (taken.rowCount) return;
    const people = new Map<string, User>();
    for (const { username, displayName } of PEOPLE) {
      const { rows } = await db.query(
        `INSERT INTO users (username, display_name) VALUES ($1, $2) RETURNING id`, [username, displayName]);
      await db.query(`INSERT INTO members (board_id, user_id, role) VALUES ($1, $2, 'member')`, [boardId, rows[0].id]);
      people.set(username, { id: rows[0].id, username, displayName, email: null, avatarUrl: null, boardId, ...roleFields('member') });
    }
    await db.query('INSERT INTO labels (board_id, name, color) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [boardId, 'Verificat', 'teal']);
    const labels = new Map<string, string>(
      (await db.query('SELECT id, name FROM labels WHERE board_id = $1', [boardId])).rows.map((l) => [l.name, l.id]));
    const columns: string[] = (await db.query(
      'SELECT id FROM columns WHERE board_id = $1 ORDER BY position_key', [boardId])).rows.map((c) => c.id);
    const row = (await db.query(
      `SELECT u.id, u.username, coalesce(u.display_name, u.username) AS "displayName" FROM members m JOIN users u ON u.id = m.user_id
       WHERE m.board_id = $1 AND m.role = 'coordinator' AND u.password_hash IS NOT NULL ORDER BY m.joined_at LIMIT 1`, [boardId])).rows[0];
    const coordinator: User | undefined = row && { ...row, email: null, boardId, ...roleFields('coordinator') };

    const context: Context = { people, labels, columns, coordinator, now };
    for (const [index, truck] of TRUCKS.entries()) await addTruck(write.as, truck, index, context);
  });
}

async function addTruck(as: Write['as'], truck: Truck, index: number, { people, labels, columns, coordinator, now }: Context) {
  const names = PEOPLE.map((p) => p.username);
  const assignee = truck.owner === 'coordinator' ? coordinator : truck.owner ? people.get(truck.owner) : undefined;
  const worker = people.get(truck.owner && truck.owner !== 'coordinator' ? truck.owner : names[index % names.length]!)!;
  const next = random(index + 100);
  const [young, old] = AGE_DAYS[truck.column]!;
  const created = now.getTime() - (young + next() * (old - young)) * DAY;
  const last = now.getTime() - (0.1 + next() * Math.min(young, 1.5)) * DAY;

  const start = truck.column === 0 ? 0 : truck.column === 4 ? 2 : Math.max(0, truck.column - 2 + (index % 2));
  const path = Array.from({ length: truck.column - start }, (_, i) => start + 1 + i);
  const stops = path.length + 1;
  const at = (step: number) => new Date(created + ((last - created) * step) / Math.max(stops, 1));

  const steps = STEPS[truck.column]!.length;
  const done = truck.column === 4 ? steps : (index * 7) % (steps + 1);
  const revised = index % 3 === 0 && truck.column < 4;
  const dueDate = truck.due === undefined ? null : bucharestDay(new Date(now.getTime() + truck.due * DAY));

  let { card } = await createCard(as(worker.id, at(0)), worker, {
    columnId: columns[start]!,
    title: `${truck.model} ${truck.year}`,
    description: description(truck, index, revised ? done - 1 : done, revised ? 1_000 : 0),
    assigneeId: assignee?.id ?? null,
    dueDate,
    labels: truck.labels.map((name) => labels.get(name)!),
  });

  for (const [i, column] of path.entries()) {
    const when = at(i + 1);
    if (revised && i === Math.max(path.length - 2, 0) && path.length > 1 || revised && path.length === 1 && i === 0) {
      card = (await updateCard(as(worker.id, when), worker, {
        cardId: card.id, version: card.version, changes: { description: description(truck, index, done, 0) },
      })).card;
    }
    const delivered = column === 4;
    const mover = delivered ? { ...worker, ...roleFields('coordinator') } : worker;
    card = (await moveCard(as(delivered ? null : worker.id, when), mover,
      { cardId: card.id, version: card.version, toColumnId: columns[column]!, afterCardId: null })).card;
    if (delivered) await as(null).db.query('UPDATE cards SET delivered_at = $2 WHERE id = $1', [card.id, when]);
  }
  if (revised && path.length === 0) {
    await updateCard(as(worker.id, at(1)), worker, {
      cardId: card.id, version: card.version, changes: { description: description(truck, index, done, 0) },
    });
  }

  const talk = truck.comments ?? [];
  const settled = at(revised && path.length === 0 ? stops : path.length).getTime();
  for (const [i, [username, body]] of talk.entries()) {
    const author = people.get(username)!;
    const createdAt = new Date(settled + ((last - settled) * (i + 1)) / (talk.length + 1));
    await addComment(as(author.id, createdAt), author, { cardId: card.id, body, createdAt });
  }
}
