/* ===========================================================================
 * THE CASE — one source of truth for the story every room tells.
 *
 * Twenty years ago Captain Daniel Hayes (USCG cutter HALCYON) closed in on a
 * trafficking network that moved people up the coast in the hold of the
 * MARIS NOVA. The night of the storm, his own Coast Guard liaison —
 * Cmdr. Luis REYES — called every patrol off. The MARIS NOVA rammed the
 * HALCYON. Reyes signed the death certificate: lost at sea, no body.
 * Daniel survived, took the dead keeper's post at this lighthouse, hid his
 * proof in four records, and called his child "Lantern". Now Reyes has found
 * the Lantern frequency — so Daniel sent the message: "I failed. Finish what
 * I started."
 * ==========================================================================*/
import { Journal } from './journal';

export type Mark = 'ANCHOR' | 'WAVE' | 'SHELL' | 'STAR';
export const MARK_LABEL: Record<Mark, string> = { ANCHOR: '⚓ Anchor', WAVE: '≈ Wave', SHELL: '🐚 Shell', STAR: '★ Star' };

export type Conspirator = { key: string; name: string; role: string; part: string };
/** the four Daniel marked — in the order a shipment passes through their hands */
export const NETWORK: Conspirator[] = [
  { key: 'VOROS', name: 'V. Vöros', role: 'shipping magnate — 14 shell firms', part: 'owns the MARIS NOVA; loads the cargo' },
  { key: 'OKONKWO', name: 'Dir. A. Okonkwo', role: 'port authority', part: 'signs the night manifests unread' },
  { key: 'HALE', name: 'Judge R. Hale', role: 'federal bench', part: 'buries the cases; blocked three extraditions' },
  { key: 'DELACROIX', name: 'Sen. M. Delacroix', role: 'appropriations committee', part: 'moves the money; keeps the patrol budget cut' },
];
export const INSIDER = { key: 'REYES', name: 'Cmdr. L. Reyes', role: 'Coast Guard liaison', part: 'calls the patrols off. No mark — he IS the Coast Guard.' };

/** the ledger marks: dealt once per run (Room 1), read back by Room 2 */
export function ledgerMarks(): Record<string, Mark> {
  const have = Journal.fact<Record<string, Mark>>('marks');
  if (have) return have;
  const pool: Mark[] = ['ANCHOR', 'WAVE', 'SHELL', 'STAR'];
  for (let i = pool.length - 1; i > 0; i--) { const k = (Math.random() * (i + 1)) | 0; const t = pool[i]!; pool[i] = pool[k]!; pool[k] = t; }
  const m: Record<string, Mark> = {};
  NETWORK.forEach((c, i) => (m[c.key] = pool[i]!));
  return m;
}

/* ------------------------------------------------------------ questions --- */
export const Q = {
  storm: 'What really happened to Dad the night of the storm?',
  message: 'Who sent the message — "I failed. Finish what I started."?',
  who: 'Who ran the network Dad was hunting?',
  how: 'How did they move their cargo without the Coast Guard seeing it?',
  inside: 'Why did Dad give four names a mark — but not Reyes?',
  alive: 'Is Dad still alive — and who is "Lantern"?',
};

/* ---------------------------------------------------------- audio logs --- */
export const TAPES = {
  pier: {
    id: 'tape:pier', title: 'Tape 1 — "Lantern"',
    lines: [
      '(a man\'s voice, close to the microphone, tired) If this is playing, Lantern, you followed the coordinates. Good.',
      'I can\'t say it over the air. They listen to every channel on this coast.',
      'Everything I found is below this lighthouse, in four records. I sealed each one so only you would push through.',
      'Start with the names. You can\'t fight what you can\'t name. The service lift still runs — take it down.',
    ],
  },
  archive: {
    id: 'tape:archive', title: 'Tape 2 — the Black Ledger',
    lines: [
      'Field log, Captain D. Hayes. The night before the storm.',
      'The ledger is in the archive, in one of four evidence cupboards. I locked it with the archive\'s own scanner — the rules are on its screen.',
      'Inside: every name. I gave four of them a mark — anchor, wave, shell, star — the same marks I cut into the sluice gates in the tide room.',
      'The fifth name gets no mark. He doesn\'t need one. He wears the same uniform I do.',
    ],
  },
  caves: {
    id: 'tape:caves', title: 'Tape 3 — the tide room',
    lines: [
      'This is where they bring them in. The MARIS NOVA runs dark up the coast on the 2nd of every month and empties her hold into these caves.',
      'My chart doesn\'t show the marks — it shows the NAMES, in the order a shipment passes through their hands. Who loads it, who signs it, who buries it, who pays.',
      'Match each name to its mark from the ledger. Open the gates in that order and the harbour drains. Get it wrong and the sea takes it all back.',
      'The charts are in the chest. Then follow the cargo up — the pumps lift it straight into the Operations Wing.',
    ],
  },
  radio: {
    id: 'tape:radio', title: 'Radio log — the night of the storm',
    lines: [
      '02:41 · HALCYON (Capt. Hayes): Group, HALCYON. Visual on MARIS NOVA, running dark, two miles off the light. Requesting backup.',
      '02:43 · LIAISON (Cmdr. Reyes): Negative, HALCYON. All units stand down. Weather.',
      '02:49 · HALCYON: She\'s turning on me — Reyes, you called them off, you —',
      '02:51 · (signal lost)',
      'APPENDED, 19 DAYS AGO · 2182 kHz, origin: the lighthouse · "Keeper to Lantern. Still here."',
    ],
  },
};

/* ------------------------------------------------------- record rewards --- */
export function ledgerText(marks: Record<string, Mark>): string {
  return NETWORK.map((c) => `${c.name} — ${c.role}. ${c.part}. Mark: ${MARK_LABEL[marks[c.key]!]}`).join('\n') +
    `\n${INSIDER.name} — ${INSIDER.role}. ${INSIDER.part}`;
}
