#!/usr/bin/env node
// Writes the Reverun playbook catalogue from reverun/playbooks/catalog.json into the pages that show it:
// the cards and filters of reverun/playbooks/index.html and the few marked "featured" on the home page.
// Only the regions between <!-- generated: NAME --> and <!-- /generated: NAME --> are rewritten.
//
//   node tools/playbooks.mjs                 rewrite the pages
//   node tools/playbooks.mjs --check         fail if the pages are not what the catalogue makes
//   node tools/playbooks.mjs --icons <file>  also refresh reverun/playbooks/icons.json from the app's
//                                            src/design/playbookIcons.ts (the icons the catalogue uses)
//
// An entry in catalog.json is either a "link" shared from Reverun (Share playbook > Copy link, or the
// embed code's href), kept exactly as it is, or a "playbook" written out in the share format
// (src/domain/sharing.ts in the app), which is packed here: JSON, raw DEFLATE, base64url.
// Plain Node, no packages.
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateRawSync, inflateRawSync, constants } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CATALOG = join(ROOT, 'reverun/playbooks/catalog.json');
const ICONS = join(ROOT, 'reverun/playbooks/icons.json');
const PAGES = { catalog: join(ROOT, 'reverun/playbooks/index.html'), home: join(ROOT, 'index.html') };
const FORMAT = 1;
const MAX_PAYLOAD = 60000;
const ADD = '/reverun/add/#';

const args = process.argv.slice(2);
const check = args.includes('--check');
const iconSource = args.includes('--icons') ? args[args.indexOf('--icons') + 1] : null;

const fail = (message) => { console.error(`playbooks: ${message}`); process.exit(1); };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const pack = (playbook) => deflateRawSync(Buffer.from(JSON.stringify(playbook)), { level: constants.Z_BEST_COMPRESSION }).toString('base64url');
const unpack = (payload) => JSON.parse(inflateRawSync(Buffer.from(payload, 'base64url')).toString('utf8'));

// The rule of a schedule in words, as the add page says it but shorter, without the time of day.
const UNITS = { day: ['day', 'Daily'], week: ['week', 'Weekly'], month: ['month', 'Monthly'], year: ['year', 'Yearly'] };
const DAYS = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
function rule(s) {
  if (!s) return 'When needed';
  if (s.once) return 'Once';
  const unit = UNITS[s.every][0];
  if (s.afterDone) return `${s.interval > 1 ? `Every ${s.interval} ${unit}s` : UNITS[s.every][1]}, from the last run`;
  if (s.every === 'week' && s.interval === 1 && s.days?.join() === '1,2,3,4,5') return 'Weekdays';
  if (s.every === 'week' && s.interval === 1 && s.days?.length === 1) return DAYS[s.days[0]];
  return s.interval > 1 ? `Every ${s.interval} ${unit}s` : UNITS[s.every][1];
}
// The "How often" filter: four plain groups. Weekdays count as daily; yearly goes with monthly.
const OFTEN = { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly', needed: 'When needed' };
function often(s) {
  if (!s || s.once) return 'needed';
  if (s.every === 'day' || (s.every === 'week' && s.interval === 1 && (s.days?.length ?? 0) >= 5)) return 'daily';
  return s.every === 'week' ? 'weekly' : 'monthly';
}

// --- Reading the catalogue -------------------------------------------------------------------------

const catalog = JSON.parse(readFileSync(CATALOG, 'utf8'));
const topics = catalog.topics ?? {};
const entries = catalog.playbooks.map((entry, i) => {
  const where = `entry ${i + 1}`;
  if (!topics[entry.topic]) fail(`${where}: topic "${entry.topic}" is not one of ${Object.keys(topics).join(', ')}`);
  if (!entry.blurb) fail(`${where}: no blurb`);
  let payload, playbook;
  if (entry.link) {
    const at = entry.link.indexOf('#');
    if (at < 0) fail(`${where}: the link has no # and so no playbook`);
    payload = entry.link.slice(at + 1);
    if (!/^[A-Za-z0-9_-]+$/.test(payload)) fail(`${where}: the link is not base64url after the #`);
    try { playbook = unpack(payload); } catch { fail(`${where}: the link holds no playbook (cut short?)`); }
  } else if (entry.playbook) {
    playbook = entry.playbook;
    payload = pack(playbook);
    if (JSON.stringify(unpack(payload)) !== JSON.stringify(playbook)) fail(`${where}: packing changed the playbook`);
  } else fail(`${where}: needs a "link" or a "playbook"`);

  const name = `${where} (${playbook.title})`;
  if (playbook.v !== FORMAT) fail(`${name}: share format ${playbook.v}, this tool knows ${FORMAT}`);
  if (typeof playbook.title !== 'string' || !playbook.title.trim()) fail(`${name}: no title`);
  if (!Array.isArray(playbook.sections) || !playbook.sections.length) fail(`${name}: no sections`);
  const steps = playbook.sections.reduce((n, s) => n + (Array.isArray(s.steps) ? s.steps.length : NaN), 0);
  if (!(steps > 0)) fail(`${name}: no steps, or a section without a steps list`);
  for (const s of playbook.sections) for (const step of s.steps) if (typeof step.title !== 'string') fail(`${name}: a step without a title`);
  const s = playbook.schedule;
  if (s && (!UNITS[s.every] || !(s.interval >= 1) || !/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(s.anchor ?? ''))) fail(`${name}: a damaged schedule`);
  if (payload.length > MAX_PAYLOAD) fail(`${name}: the link is longer than Reverun reads (${payload.length} > ${MAX_PAYLOAD})`);
  return { ...entry, playbook, payload, steps, rule: rule(s), often: often(s) };
});
const titles = entries.map((e) => e.playbook.title);
const twice = titles.find((t, i) => titles.indexOf(t) !== i);
if (twice) fail(`"${twice}" is in the catalogue twice`);

// --- Icons -------------------------------------------------------------------------------------------

let icons = {};
try { icons = JSON.parse(readFileSync(ICONS, 'utf8')).icons ?? {}; } catch { /* none yet */ }
const wanted = [...new Set(entries.map((e) => e.playbook.icon).filter(Boolean))].sort();
if (iconSource) {
  const source = readFileSync(iconSource, 'utf8');
  icons = {};
  for (const name of wanted) {
    const m = new RegExp(`^\\s*"${name}": (\\[.*\\]),$`, 'm').exec(source);
    if (!m) fail(`icon "${name}" is not in ${iconSource}`);
    icons[name] = JSON.parse(m[1]);
  }
  const file = {
    about: 'The playbook icons the catalogue shows, taken from the Reverun app (src/design/playbookIcons.ts) by tools/playbooks.mjs --icons. Phosphor Icons (Light), MIT licence, Copyright (c) 2020 Phosphor Icons. Paths on a 256-unit square.',
    icons,
  };
  const text = JSON.stringify(file, null, 1) + '\n';
  if (check) { if (readFileSync(ICONS, 'utf8') !== text) fail('icons.json is out of date'); }
  else writeFileSync(ICONS, text);
}
for (const e of entries) {
  if (e.playbook.icon && !icons[e.playbook.icon]) {
    fail(`no icon "${e.playbook.icon}" in reverun/playbooks/icons.json: run with --icons ../playbooks/src/design/playbookIcons.ts`);
  }
}
const iconId = (name) => `pb-${name}`;
const iconDefs = (list) =>
  list.filter((name) => icons[name]).map((name) =>
    `    <symbol id="${iconId(name)}" viewBox="0 0 256 256">${icons[name].map((d) => `<path d="${d}"/>`).join('')}</symbol>`).join('\n');

// --- Markup ------------------------------------------------------------------------------------------

function card(e, heading) {
  const p = e.playbook;
  const sections = p.sections.map((s) => s.title).filter(Boolean);
  const facts = [`${e.steps} ${e.steps === 1 ? 'step' : 'steps'}`, ...(sections.length > 1 ? [sections.join(', ')] : [])];
  const icon = p.icon && icons[p.icon]
    ? `<svg class="pb-icon" aria-hidden="true"><use href="#${iconId(p.icon)}"/></svg>`
    : '<span class="pb-icon" aria-hidden="true"></span>';
  return [
    `  <li class="pb" data-topic="${esc(e.topic)}" data-often="${e.often}">`,
    `    ${icon}`,
    `    <p class="label">${esc(topics[e.topic])} &middot; ${esc(e.rule)}</p>`,
    `    <${heading} class="pb-title"><a href="${ADD}${e.payload}">${esc(p.title)}</a></${heading}>`,
    `    <p class="pb-blurb">${esc(e.blurb)}</p>`,
    `    <p class="pb-facts">${facts.map(esc).join(' &middot; ')}</p>`,
    `    <span class="pb-add" aria-hidden="true">Add to Reverun <span class="arrow">&rarr;</span></span>`,
    '  </li>',
  ].join('\n');
}

function chips(name, legend, options) {
  return [
    `  <fieldset class="chips">`,
    `    <legend class="label">${legend}</legend>`,
    `    <label><input type="radio" name="${name}" value="" checked><span>All</span></label>`,
    ...options.map(([value, text]) => `    <label><input type="radio" name="${name}" value="${esc(value)}"><span>${esc(text)}</span></label>`),
    '  </fieldset>',
  ].join('\n');
}

const usedTopics = Object.entries(topics).filter(([key]) => entries.some((e) => e.topic === key));
const usedOften = Object.entries(OFTEN).filter(([key]) => entries.some((e) => e.often === key));
const featured = entries.filter((e) => e.featured);

const regions = {
  catalog: {
    'playbook-icons': iconDefs(wanted),
    'playbook-filters': [chips('topic', 'Topic', usedTopics), chips('often', 'How often', usedOften)].join('\n'),
    'playbook-list': entries.map((e) => card(e, 'h2')).join('\n'),
  },
  home: {
    'playbook-icons': iconDefs([...new Set(featured.map((e) => e.playbook.icon).filter(Boolean))].sort()),
    'playbook-featured': featured.map((e) => card(e, 'h4')).join('\n'),
  },
};

// --- Writing -----------------------------------------------------------------------------------------

let stale = false;
for (const [page, parts] of Object.entries(regions)) {
  const file = PAGES[page];
  const before = readFileSync(file, 'utf8');
  let after = before;
  for (const [name, content] of Object.entries(parts)) {
    const re = new RegExp(`(<!-- generated: ${name} -->)[\\s\\S]*?\\n?([ \\t]*<!-- /generated: ${name} -->)`);
    if (!re.test(after)) fail(`${file} has no region "${name}"`);
    after = after.replace(re, (_, open, close) => `${open}\n${content}\n${close}`);
  }
  if (after === before) continue;
  if (check) { console.error(`playbooks: ${file} is out of date`); stale = true; }
  else { writeFileSync(file, after); console.log(`wrote ${file.slice(ROOT.length + 1)}`); }
}
if (stale) fail('run node tools/playbooks.mjs');
console.log(`${entries.length} playbooks, ${featured.length} featured on the home page`);
