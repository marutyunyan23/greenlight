import test from 'node:test';
import assert from 'node:assert/strict';
import { roleOf, levelOf, placeOf, tidyPlace } from '../site/roles.js';
import { scoreJob, DEFAULT_PREFS } from '../site/score.js';
import { skillsIn, skillWeights } from '../site/skills.js';
import { parseFound } from '../site/found.js';
import { peopleLinks, interviewPrompt } from '../site/prep.js';
import { payOf, toText, isoDate } from '../sweep/text.mjs';

test('real titles land in the right kind of role', () => {
  for (const [t, r] of Object.entries({
    'Senior Production Accountant': 'production', 'Manager, Film Production Finance FP&A': 'production', 'Production Accountant, 60 Minutes': 'production',
    'Financial Analyst, Participations': 'royalties', 'Royalty Auditor': 'royalties',
    'Coordinator, Business Affairs': 'deals', 'Senior Manager, Deal & Rights Management': 'deals', 'Director, FAST Licensing': 'deals',
    'Senior Financial Analyst': 'fpa', 'Associate, Content & Business Products and Delivery F&S - Studio': 'fpa', 'Associate, Corporate FP&A': 'fpa',
    'Treasury Analyst': 'accounting', 'Manager, Accounts Payable': 'accounting',
    'Analyst, DTC Subscriber Growth & Monetization': 'revenue', 'Revenue Planning Manager': 'revenue',
    'Manager, Corporate Strategy': 'strategy', 'AI & Innovation Strategy Manager': 'strategy', 'Director, Corporate Development (Mergers & Acquisitions)': 'strategy',
    'Vice President, Business Operations': 'bizops', 'Senior Business Analyst': 'analytics', 'Analyst, Theatrical': 'analytics',
  })) assert.equal(roleOf(t), r, t);
});
test('lookalikes are left out', () => {
  for (const t of ['Account Executive, Ad Sales', 'Software Engineer 5 - Ads Finance', 'Box Office Ticket Seller- Observatory North Park', 'Box Office Attendant',
    'Counsel, Business & Legal Affairs', 'Writer, Personal Finance', 'Sr Cyber Event Analyst', 'Creative Assistant', 'Senior Account Manager', 'Social Media Analyst', 'Equity Analyst Reporter, CNBC',
    'Product Manager, Ads (Billing and Finance)', 'Usher']) assert.equal(roleOf(t), null, t);
});
test('levels', () => {
  for (const [t, l] of Object.entries({ 'Finance Intern': 'intern', 'Strategy Summer 2027 Student Associate': 'intern', 'Coordinator, Business Affairs': 'entry', 'Associate, Corporate FP&A': 'entry',
    'Financial Analyst': 'mid', 'LN Concerts, Sr. Accountant I': 'mid', 'Accountant I': 'entry', 'Sr. Manager, Finance': 'manager', 'Assistant Controller': 'manager', 'Associate Director, Finance': 'director',
    'Vice President, Commercial Planning': 'exec', 'SVP, Corporate Strategy': 'exec', 'Chief of Staff': 'manager' })) assert.equal(levelOf(t), l, t);
});
test('places', () => {
  assert.deepEqual(placeOf('Burbank, CA').metros, ['la']);
  assert.equal(placeOf('Burbank, CA').us, true);
  for (const x of ['London, United Kingdom', 'Toronto, ON, Canada', 'Sao Paulo, Brazil', 'Mexico City']) assert.equal(placeOf(x).us, false, x);
  assert.equal(placeOf('Remote').remote, true);
  assert.equal(placeOf('Weybridge', 'United Kingdom').us, false);
  assert.equal(placeOf('Kansas City,MO').us, true);
  assert.equal(tidyPlace('Universal City, CALIFORNIA, United States'), 'Universal City, CA');
  assert.equal(tidyPlace('United States, New York, NY; Los Angeles,California,United States of America'), 'New York, NY; Los Angeles, CA');
  assert.equal(tidyPlace('United States'), '');
});
test('pay ranges', () => {
  const p = t => { const r = payOf(t); return r && [r.min, r.max]; };
  assert.deepEqual(p('The hiring range for this position in Florida is $92,400 to $123,800 per year.'), [92400, 123800]);
  assert.deepEqual(p('Salary range: $135,000 $170,000 (bonus eligible)'), [135000, 170000]);
  assert.deepEqual(p('$85K - $110K'), [85000, 110000]);
  assert.deepEqual(p('Pay Scale: $25.06 - $36.73'), [52125, 76398]);
  assert.equal(p('revenue greater than $1 billion is strongly preferred'), null);
  assert.equal(p('manage budgets of $5 to $10 million'), null);
  assert.equal(p('401k match and $500 stipend'), null);
});
test('text cleanup never leaves tags', () => {
  assert.equal(toText('<p>One</p><ul><li>Two &amp; three</li></ul>'), 'One\n\n• Two & three');
  assert.equal(toText('&lt;p&gt;Hi&lt;/p&gt;'), 'Hi');
  assert.equal(isoDate('nonsense'), null);
});
test('scoring', () => {
  const job = { company: 'Disney', title: 'Senior Financial Analyst', role: 'fpa', level: 'mid', metros: ['la'], remote: false, posted: new Date().toISOString().slice(0, 10), desc: 'Excel, forecasting and budgeting', pay: { min: 80000, max: 100000 } };
  const p = { ...DEFAULT_PREFS, levels: ['mid'], places: ['la'], skills: ['Excel', 'forecast', 'budget'] };
  const s = scoreJob(job, p, true);
  assert.equal(s.score, 100); assert.equal(s.band, 'strong');
  assert.equal(s.why.reduce((a, w) => a + w.pts, 0), s.score, 'reasons add up to the score');
  assert.equal(scoreJob(job, { ...p, places: ['nyc'] }, true), null, 'wrong city is hidden');
  assert.equal(scoreJob({ ...job, metros: [], remote: true }, { ...p, places: ['nyc'] }, true).score, 100, 'remote counts anywhere');
  assert.equal(scoreJob({ ...job, level: 'exec' }, p, true), null, 'far-off level is hidden');
  assert.equal(scoreJob(job, { ...p, roles: { ...p.roles, fpa: 'skip' } }, true), null);
  assert.equal(scoreJob(job, { ...p, avoid: ['senior'] }, true), null, 'avoided word in the title hides it');
  assert.equal(scoreJob(job, { ...p, minPay: 120000 }, true).score, 85);
  assert.equal(scoreJob({ ...job, posted: '2020-01-01' }, p, true).score, 90, 'old postings lose their freshness points');
  assert.ok(scoreJob(job, p, false).score < s.score);
});

test('jobs pasted back from Claude', () => {
  const answer = 'Here you go:\n```json\n' + JSON.stringify([
    { title: 'Financial Analyst', company: 'Legendary', location: 'Burbank, California', url: 'https://www.indeed.com/viewjob?jk=1', posted: '2026-12-20', payMin: 80000, payMax: 95000, description: 'Budgets' },
    { title: 'Royalty Analyst', company: 'Kobalt', location: 'Remote', url: 'https://www.indeed.com/viewjob?jk=2', posted: null, payMin: 32, payMax: 38 },
    { title: 'Bartender', company: 'Venue', location: 'LA', url: 'https://www.indeed.com/x' },
    { title: 'Financial Analyst', company: 'Bad', url: 'javascript:alert(1)' }, null]) + '\n```';
  const r = parseFound(answer, '2026-12-23');
  assert.equal(r.jobs.length, 2); assert.equal(r.skipped.length, 3);
  assert.deepEqual(r.jobs[0].metros, ['la']); assert.equal(r.jobs[0].location, 'Burbank, CA');
  assert.deepEqual(r.jobs[1].pay, { min: 66560, max: 79040, hourly: [32, 38] });
  assert.equal(parseFound('Sorry, I could not search.', '2026-12-23'), null);
});

test('résumé matching', () => {
  const jobs = [{ skills: ['Excel', 'SOX', 'Stakeholder communication'] }, { skills: ['Stakeholder communication'] }, { skills: ['Stakeholder communication', 'Excel'] }];
  const w = skillWeights(jobs); assert.ok(w('SOX') > w('Stakeholder communication'), 'rare skills weigh more');
  const text = 'Built 13-week cash flow forecasts in Excel. Prepared participation statements and cost reports. Month-end close, GAAP.';
  const have = skillsIn(text);
  for (const s of ['Excel', 'Forecasting', 'Cash flow', 'Participations', 'Cost reports', 'Month-end close', 'GAAP']) assert.ok(have.includes(s), s);
  assert.ok(skillsIn('responsible for variance\nanalysis and financial\nmodeling').includes('Financial modeling'), 'phrases split across lines still count');
  assert.ok(!skillsIn('You will excel at teamwork and thrive on workdays').includes('Excel'));
  const base = { company: 'X', title: 'Financial Analyst', role: 'fpa', level: 'mid', metros: ['la'], remote: false, posted: new Date().toISOString().slice(0, 10), desc: '' };
  const p = { ...DEFAULT_PREFS, levels: ['mid'], skills: have };
  const near = scoreJob({ ...base, skills: ['Excel', 'Forecasting', 'GAAP', 'Month-end close', 'Cash flow'] }, p, true, { weigh: w });
  const far = scoreJob({ ...base, skills: ['SAP', 'SQL', 'Python', 'Tableau', 'Excel'] }, p, true, { weigh: w });
  assert.equal(near.score, 100); assert.ok(near.score - far.score > 15); assert.deepEqual(far.fit.has, ['Excel']); assert.equal(far.fit.missing.length, 4);
  for (const m of [near, far]) assert.equal(m.why.reduce((a, x) => a + x.pts, 0), m.score);
});

test('pacing slows once per burst and honours the wait a site asks for', async () => {
  const { turn, slowDown } = await import('../sweep/sources.mjs');
  const lane = { gap: 20, next: 0 }, t0 = Date.now();
  await Promise.all([1, 2, 3, 4].map(() => turn(lane)));
  assert.ok(Date.now() - t0 >= 55, 'requests are spread out');
  const sent = Date.now() - 5; slowDown(lane, '2', sent); const g = lane.gap;
  slowDown(lane, '2', sent); assert.equal(lane.gap, g, 'a burst counts once');
  assert.ok(lane.next - Date.now() > 1800);
});

test('today page shows only new jobs, priority first, and escapes text', async () => {
  const { todayPage } = await import('../sweep/today.mjs');
  const j = (company, title, posted, x = {}) => ({ company, title, posted, firstSeen: '2026-12-01', url: 'https://x.com/1', location: 'Burbank, CA', level: 'mid', role: 'fpa', skills: ['Excel'], desc: 'Do <b>things</b>', pay: null, ...x });
  const page = todayPage({ updated: '2026-12-23T13:00:00Z', companies: [{ name: 'Disney', star: true, ok: true }, { name: 'Roku', ok: true }, { name: 'Fox', ok: false }],
    jobs: [j('Roku', 'Analyst A', '2026-12-23'), j('Disney', 'Analyst <script>', '2026-12-21'), j('Disney', 'Old one', '2026-11-01'), j('Roku', 'Late one', '2026-12-10', { late: true, firstSeen: '2026-12-22' })] });
  assert.ok(!page.includes('<script>') && !page.includes('Old one') && page.includes('Late one') && page.includes('3 new jobs'));
  assert.ok(page.indexOf('<b>Disney') < page.indexOf('<b>Roku')); assert.ok(page.includes('Not checked today: Fox'));
});

test('on GitHub, a site that keeps refusing is left alone quickly', async () => {
  const { SOURCES } = await import('../sweep/sources.mjs');
  const real = globalThis.fetch; let detail = 0; process.env.LIGHT_WORKDAY = '1';
  const urls = [1, 2, 3, 4].map(n => `<loc>https://t.wd1.myworkdayjobs.com/S/job/LA/Financial-Analyst_R${n}</loc>`).join('');
  globalThis.fetch = async u => u.endsWith('.xml') ? new Response(urls) : (detail++, new Response('', { status: 429, headers: { 'retry-after': '1' } }));
  try {
    const known = [{ title: 'Financial Analyst', url: 'https://t.wd1.myworkdayjobs.com/S/job/LA/Financial-Analyst_R1' }];
    const r = await SOURCES.workday({ tenant: 't', dc: 'wd1', site: 'S' }, () => true, known);
    assert.equal(r.listed, 4); assert.equal(r.jobs.length, 1); assert.equal(detail, 2); assert.match(r.note, /3 new left/);
  } finally { globalThis.fetch = real; delete process.env.LIGHT_WORKDAY; }
});

test('people searches and interview prep use only what is known', () => {
  const q = l => new URL(l.url).searchParams;
  const plain = peopleLinks('Disney'), full = peopleLinks('Live Nation / Ticketmaster', ' "USC" ');
  assert.equal(plain.length, 4); assert.equal(q(plain[0]).get('keywords'), '"Disney"'); assert.equal(q(plain[0]).get('network'), '["F"]'); assert.equal(q(plain[1]).get('network'), '["S"]');
  assert.equal(q(full[2]).get('keywords'), '("Live Nation" OR "Ticketmaster") "USC"'); assert.equal(q(full[2]).get('network'), null);
  assert.equal(new URL(peopleLinks('A&E #1')[0].url).searchParams.get('keywords'), '"A&E #1"');
  const p = interviewPrompt({ title: 'Analyst', company: 'Disney', desc: 'Forecasting' }, { has: ['Excel'], missing: ['SAP'], resume: 'CV TEXT', notes: 'Met Sam' });
  for (const t of ['Analyst at Disney', 'THAT I HAVE: Excel', "HAVEN'T LISTED: SAP", 'CV TEXT', 'Met Sam']) assert.ok(p.includes(t), t);
  const bare = interviewPrompt({ title: 'Analyst', company: 'Disney' });
  assert.ok(bare.includes('Ask me to paste it') && !/undefined|MY NOTES|SKILLS IT/.test(bare));
});

test('Workday reuses jobs it already has, and stops when time is up', async () => {
  const real = globalThis.fetch, asked = [];
  globalThis.fetch = async u => { asked.push(u); return Response.json(u.endsWith('/jobs')
    ? { total: 2, jobPostings: [{ title: 'Financial Analyst', externalPath: '/job/LA/Financial-Analyst_R1' }, { title: 'Accountant', externalPath: '/job/LA/Accountant_R2' }] }
    : { jobPostingInfo: { jobReqId: 'R2', title: 'Accountant', externalUrl: 'https://z.wd1.myworkdayjobs.com/S/job/LA/Accountant_R2', location: 'Los Angeles, CA', jobDescription: 'x' } }); };
  const c = { tenant: 'z', dc: 'wd1', site: 'S' }, known = [{ id: 'z:R1', title: 'Financial Analyst', url: 'https://z.wd1.myworkdayjobs.com/S/job/LA/Financial-Analyst_R1' }];
  // Another test closed the shared Workday queue, so load a fresh copy of the readers.
  const fresh = (await import('../sweep/sources.mjs?fresh')).SOURCES;
  try {
    const r = await fresh.workday(c, () => true, known);
    assert.equal(asked.length, 2); assert.equal(r.jobs[0].reuse, known[0]); assert.equal(r.jobs[1].key, 'R2');
    process.env.SWEEP_SECONDS = '0.0001';
    await assert.rejects(fresh.workday(c, () => true, known), /ran out of time/); assert.equal(asked.length, 2);
  } finally { globalThis.fetch = real; delete process.env.SWEEP_SECONDS; }
});
test('single pay figures and odd wording', () => {
  const p = t => { const r = payOf(t); return r && [r.min, r.max]; };
  assert.deepEqual(payOf('The pay rate for this remote internship is $41.40 per hour.'), { min: 86112, max: 86112, hourly: [41.4, 41.4] });
  assert.deepEqual(payOf('Compensation for this role is $19 an hour.').hourly, [19, 19]);
  assert.deepEqual(payOf('The hourly rate for this internship is USD $54.23 It’s our policy').hourly, [54.23, 54.23]);
  assert.deepEqual(p('The annual salary for this position is $172,994. Compensation packages vary'), [172994, 172994]);
  assert.deepEqual(p('Pay Scale: $160, 000 - $190,000 Bonus'), [160000, 190000]);
  assert.deepEqual(p('minimum base salary for this role is $105,000 per year; maximum base salary for this role is $160,000 per year.'), [105000, 160000]);
  for (const t of ['travel and more (up to $720/year)', 'a salary bonus of $25,000', 'Our salary budget is $40,000', 'compensation up to $150,000', 'saves clients $50 per hour', 'compensation tied to $20 million in sales'])
    assert.equal(payOf(t), null, t);
});
test('stored jobs are reopened after a week, a few at a time, and kept if that fails', async () => {
  const { dueAgain, SOURCES } = await import('../sweep/sources.mjs?reopen');
  const now = new Date('2026-12-29'), many = Array.from({ length: 15 }, (_, i) => ({ firstSeen: '2026-12-01', read: `2026-12-${String(i + 1).padStart(2, '0')}` }));
  assert.deepEqual([...dueAgain([{ firstSeen: '2026-12-28' }, ...many], now)], many.slice(0, 3));
  const c = { tenant: 'x', dc: 'wd1', site: 'S' }, job = n => ({ title: 'Finance Analyst', url: `https://x.wd1.myworkdayjobs.com/S/job/LA/A_R${n}`, firstSeen: '2020-01-01' });
  const known = [job(1), job(2), { ...job(3), read: new Date().toISOString().slice(0, 10) }], real = globalThis.fetch, opened = [];
  globalThis.fetch = async u => {
    if (u.endsWith('/jobs')) return Response.json({ total: 3, jobPostings: [1, 2, 3].map(n => ({ title: 'Finance Analyst', externalPath: `/job/LA/A_R${n}` })) });
    opened.push(u.slice(-2));
    return u.endsWith('R2') ? new Response('', { status: 404 }) : Response.json({ jobPostingInfo: { jobReqId: 'R1', title: 'Finance Analyst', jobDescription: 'new pay' } });
  };
  try {
    const { jobs } = await SOURCES.workday(c, () => true, known);
    assert.deepEqual(opened.sort(), ['R1', 'R2']);
    assert.equal(jobs[0].desc, 'new pay'); assert.equal(jobs[1].reuse, known[1]); assert.equal(jobs[2].reuse, known[2]);
  } finally { globalThis.fetch = real; }
});
test('a job can be ranked before its description arrives', () => {
  const m = scoreJob({ company: 'X', title: 'Analyst', role: 'fpa', level: 'mid', metros: [], posted: '2026-01-01' }, { ...DEFAULT_PREFS, skills: ['undefined'], avoid: ['undefined'] }, false);
  assert.ok(!m.why.some(w => /undefined/.test(w.text)));
});
test('Paylocity boards are read from their public page', async () => {
  const { SOURCES } = await import('../sweep/sources.mjs'), real = globalThis.fetch;
  const board = Jobs => new Response(`<script>window.pageData = ${JSON.stringify({ Jobs })};</script>`);
  const list = [{ JobId: 7, JobTitle: 'Staff Accountant', LocationName: 'HQ', PublishedDate: '2026-12-23T14:36:16-06:00', JobLocation: { City: 'Burbank', State: 'CA', Country: 'USA' } }, { JobId: 8, JobTitle: 'Usher' }, { JobId: 9, JobTitle: 'Accountant', IsInternal: true }];
  try {
    globalThis.fetch = async u => u.includes('/All/') ? board(list) : new Response('<div class="job-preview-details"><p>Apply</p><p>Description</p><div><p>Base Salary: $70,000 - $80,000</p></div></div><div>footer</div>');
    const r = await SOURCES.paylocity({ id: 'x' }, t => /accountant/i.test(t));
    assert.equal(r.listed, 2); assert.equal(r.empty, false); assert.equal(r.jobs.length, 1);
    assert.deepEqual([r.jobs[0].key, r.jobs[0].location, r.jobs[0].posted, r.jobs[0].desc], ['7', 'Burbank, CA', '2026-12-23', 'Base Salary: $70,000 - $80,000']);
    globalThis.fetch = async () => board([]);
    assert.equal((await SOURCES.paylocity({ id: 'x' }, () => true)).empty, true);
    globalThis.fetch = async () => new Response('<h1>Sorry</h1>');
    await assert.rejects(SOURCES.paylocity({ id: 'x' }, () => true), /unreadable/);
  } finally { globalThis.fetch = real; }
});
test('a shared careers site gives only the one company\'s jobs', async () => {
  const { SOURCES } = await import('../sweep/sources.mjs'), real = globalThis.fetch, opened = [];
  const loc = p => `<loc>https://shared.example${p}</loc>`;
  globalThis.fetch = async u => {
    if (u.endsWith('.xml')) return new Response(loc('/BMG/job/Nashville-Manager,-Royalty-Services/1/') + loc('/Other/job/Berlin-Royalty-Analyst/2/'));
    opened.push(u); return new Response('<h1 itemprop="title">Manager, Royalty Services</h1>');
  };
  try {
    const r = await SOURCES.sitemap({ url: 'https://shared.example', path: '/BMG/job/' }, () => true);
    assert.equal(r.listed, 1); assert.deepEqual(opened, ['https://shared.example/BMG/job/Nashville-Manager,-Royalty-Services/1/']);
  } finally { globalThis.fetch = real; }
});
