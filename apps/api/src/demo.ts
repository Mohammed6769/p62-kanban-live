import type pg from 'pg';
import { createCard, moveCard } from './cards.ts';
import { addComment } from './comments.ts';
import type { User } from './permissions.ts';
import { systemWrite, type Write } from './write.ts';

const PEOPLE = [
  { username: 'andrei', displayName: 'Andrei Pop (demo)' },
  { username: 'ioana', displayName: 'Ioana Marin (demo)' },
  { username: 'mihai', displayName: 'Mihai Stan (demo)' },
] as const;
type Person = (typeof PEOPLE)[number]['username'];

type Truck = {
  column: number; title: string; owner: Person; due?: number; labels: string[];
  specs: string; price: string; checklist: [done: boolean, task: string][]; comments?: [Person, string][];
};

const TRUCKS: Truck[] = [
  {
    column: 0, title: 'DAF XF 480 2019, tractor unit 4x2', owner: 'andrei', due: 1, labels: ['Urgent', 'Fără RAR'],
    specs: 'VIN XLRTEH4300G987654. 684 000 km, Euro 6, Super Space Cab, intarder.', price: '27 900 EUR',
    checklist: [[true, 'Chassis number matches the documents'], [false, 'Cold start and diagnostic scan'], [false, 'Book RAR inspection']],
    comments: [['andrei', 'Seller keeps it for us until tomorrow. @ioana can you check the leasing release letter?'], ['ioana', 'Asked for it, waiting for the scan.']],
  },
  {
    column: 0, title: 'Renault Trucks T 480 2020, High Sleeper', owner: 'mihai', due: 9, labels: ['Export'],
    specs: 'VIN VF611A164LD001122. 571 000 km, Euro 6, retarder, two tanks.', price: '29 500 EUR',
    checklist: [[false, 'Inspect on site in Arad'], [false, 'Request service history']],
  },
  {
    column: 1, title: 'Scania R500 2020, Highline', owner: 'mihai', due: 4, labels: ['Leasing'],
    specs: 'VIN YS2R4X20005612345. 498 000 km, Euro 6, retarder, parking cooler.', price: '46 800 EUR',
    checklist: [[true, 'Oil and filters changed'], [true, 'New front brake pads'], [false, 'Replace two drive-axle tyres'], [false, 'Detailing and photos']],
    comments: [['mihai', 'Workshop confirms the tyres on Thursday.']],
  },
  {
    column: 1, title: 'MAN TGX 18.470 2021', owner: 'andrei', due: -2, labels: ['Urgent', 'Fără RAR'],
    specs: 'VIN WMA06XZZ9MM456789. 402 000 km, Euro 6, GX cab.', price: '44 200 EUR',
    checklist: [[true, 'Tachograph calibration'], [false, 'RAR inspection'], [false, 'Registration papers']],
    comments: [['ioana', 'RAR slot was moved, so we are late on this one.']],
  },
  {
    column: 2, title: 'Volvo FH 500 2020, Globetrotter XL', owner: 'ioana', labels: ['Verificat', 'Leasing'],
    specs: 'VIN YV2RT40A1LB123456. 612 000 km, Euro 6, I-Shift, retarder.', price: '38 500 EUR',
    checklist: [[true, 'Workshop check passed'], [true, 'Photos published'], [true, 'Leasing offer prepared']],
    comments: [['andrei', 'Two calls today. @ioana the minimum price stays as listed?'], ['ioana', 'Yes, nothing below the minimum.']],
  },
  {
    column: 2, title: 'Mercedes-Benz Actros 1848 2021, StreamSpace', owner: 'andrei', labels: ['Verificat', 'Export'],
    specs: 'VIN W1T96340310654321. 455 000 km, Euro 6, mirror cameras.', price: '47 900 EUR',
    checklist: [[true, 'Export documents translated'], [true, 'Technical report attached'], [false, 'Quote transport to the border']],
  },
  {
    column: 3, title: 'Scania S500 2021, tractor unit', owner: 'ioana', due: 2, labels: ['Verificat', 'Leasing'],
    specs: 'VIN YS2S4X20005698712. 389 000 km, Euro 6, full air suspension.', price: '54 000 EUR',
    checklist: [[true, 'Deposit received'], [false, 'Leasing approval'], [false, 'Handover protocol']],
    comments: [['ioana', 'Client expects the leasing answer this week. @mihai please keep it parked inside.'], ['mihai', 'Done, it is in hall 2.']],
  },
  {
    column: 3, title: 'DAF XF 480 2020, Space Cab', owner: 'mihai', due: 12, labels: ['Export'],
    specs: 'VIN XLRTEH4300G112358. 520 000 km, Euro 6, aerodynamic kit.', price: '33 700 EUR',
    checklist: [[true, 'Price agreed'], [false, 'Export plates'], [false, 'Final payment']],
  },
  {
    column: 4, title: 'Volvo FH 460 2019, Globetrotter', owner: 'andrei', labels: ['Verificat'],
    specs: 'VIN YV2RT40A5KB889900. 703 000 km, Euro 6, delivered with winter tyres.', price: '31 200 EUR',
    checklist: [[true, 'Payment confirmed'], [true, 'Papers handed over'], [true, 'Truck delivered']],
    comments: [['andrei', 'Delivered. The client asked about a second unit next month.']],
  },
];

const EXTRA_LABEL = { name: 'Verificat', color: 'teal' };

/** Fills a board that has never been used. Demo people have no password, so nobody can sign in as them. */
export async function seedDemo(pool: pg.Pool, now = new Date()) {
  await systemWrite(pool, async (write) => {
    const { db, boardId } = write;
    if (Number((await db.query('SELECT last_seq FROM boards')).rows[0].last_seq) > 0) return;
    const people = new Map<string, User>();
    for (const { username, displayName } of PEOPLE) {
      const { rows } = await db.query(
        `INSERT INTO users (username, display_name, role) VALUES ($1, $2, 'member') ON CONFLICT DO NOTHING RETURNING id`,
        [username, displayName]);
      if (!rows[0]) return;
      people.set(username, { id: rows[0].id, username, displayName, email: null, role: 'member' });
    }
    await db.query(
      'INSERT INTO labels (board_id, name, color) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
      [boardId, EXTRA_LABEL.name, EXTRA_LABEL.color]);
    const labels = new Map<string, string>(
      (await db.query('SELECT id, name FROM labels')).rows.map((l) => [l.name, l.id]));
    const columns: string[] = (await db.query('SELECT id FROM columns ORDER BY position_key')).rows.map((c) => c.id);

    for (const truck of TRUCKS) await addTruck(write.as, truck, { people, labels, columns, now });
  });
}

type Context = { people: Map<string, User>; labels: Map<string, string>; columns: string[]; now: Date };

async function addTruck(as: Write['as'], truck: Truck, { people, labels, columns, now }: Context) {
  const owner = people.get(truck.owner)!;
  const delivered = truck.column === 4;
  const { card } = await createCard(as(owner.id), owner, {
    columnId: columns[delivered ? 3 : truck.column]!,
    title: truck.title,
    description: [
      truck.specs,
      `Minimum price ${truck.price}.`,
      '',
      ...truck.checklist.map(([done, task]) => `${done ? '☑' : '☐'} ${task}`),
    ].join('\n'),
    assigneeId: owner.id,
    dueDate: truck.due === undefined ? null : new Date(now.getTime() + truck.due * 86_400_000).toISOString().slice(0, 10),
    labels: truck.labels.map((name) => labels.get(name)!),
  });
  for (const [username, body] of truck.comments ?? []) {
    const author = people.get(username)!;
    await addComment(as(author.id), author, { cardId: card.id, body });
  }
  if (delivered) {
    await moveCard(as(null), { ...owner, role: 'coordinator' },
      { cardId: card.id, version: card.version, toColumnId: columns[4]!, afterCardId: null });
  }
}
