/**
 * DemoData.gs — fictional people, sites and risks.
 * All companies, people and e-mail addresses are invented (example.com).
 *
 * Dates are RELATIVE to the day setup runs, so the demo always looks
 * "live": one project in hypercare, one at SAT, one late on installation,
 * one in early build, one not started yet.
 */

const DEMO_PEOPLE = [
  ['Anna Kowalska',       'Project Manager',      'anna.kowalska@example.com',       '+48 600 100 201', 'Warszawa', 'PL, EN',     'No',      '',          true],
  ['Tomasz Nowak',        'Project Manager',      'tomasz.nowak@example.com',        '+48 600 100 202', 'Kraków',   'PL, EN, DE', 'No',      '',          true],
  ['Marek Wiśniewski',    'Site Lead',            'marek.wisniewski@example.com',    '+48 600 100 203', 'Poznań',   'PL, EN',     'G1 E',    'PO 4K21A',  true],
  ['Katarzyna Zielińska', 'Site Lead',            'katarzyna.zielinska@example.com', '+48 600 100 204', 'Łódź',     'PL, EN',     'G1 E',    'EL 7H302',  true],
  ['Michał Wójcik',       'Site Lead',            'michal.wojcik@example.com',       '+48 600 100 210', 'Warszawa', 'PL, EN',     'G1 E',    'WA 5R660',  true],
  ['Agnieszka Kamińska',  'Site Lead',            'agnieszka.kaminska@example.com',  '+48 600 100 211', 'Gdańsk',   'PL, EN, DE', 'G1 E',    'GD 8T413',  true],
  ['Krzysztof Woźniak',   'Site Lead',            'krzysztof.wozniak@example.com',   '+48 600 100 212', 'Wrocław',  'PL, EN',     'G1 E+D',  'DW 3L907',  true],
  ['Magdalena Szymańska', 'Site Lead',            'magdalena.szymanska@example.com', '+48 600 100 213', 'Kraków',   'PL, EN',     'G1 E',    'KR 6N250',  true],
  ['Paweł Kozłowski',     'Site Lead',            'pawel.kozlowski@example.com',     '+48 600 100 214', 'Lublin',   'PL, EN, UA', 'G1 E',    'LU 1K338',  true],
  ['Piotr Lewandowski',   'Field Engineer',       'piotr.lewandowski@example.com',   '+48 600 100 205', 'Wrocław',  'PL, EN',     'G1 E+D',  'DW 2M884',  true],
  ['Ola Mazur',           'Field Engineer',       'ola.mazur@example.com',           '+48 600 100 206', 'Kraków',   'PL, EN, UA', 'G1 E',    'KR 9P115',  true],
  ['Jan de Vries',        'Integration Engineer', 'jan.devries@example.com',         '+31 6 1000 2070', 'Utrecht',  'NL, EN, DE', 'No',      '',          true],
  ['Ewa Dąbrowska',       'On-site Coordinator',  'ewa.dabrowska@example.com',       '+48 600 100 208', 'Warszawa', 'PL, EN',     'No',      '',          true],
  ['Lucas Meyer',         'Customer Success',     'lucas.meyer@example.com',         '+49 151 1000 209', 'Berlin',  'DE, EN',     'No',      '',          true],
];

const DEMO_PROJECTS = [
  { client: 'Nordwave Fashion', city: 'Poznań', solution: 'Shelf-to-Person', amr: 50,
    pm: 'Anna Kowalska', lead: 'Marek Wiśniewski', startOffset: -160 },
  { client: 'Polmed Pharma Distribution', city: 'Stryków', solution: 'Tote-to-Person', amr: 50,
    pm: 'Tomasz Nowak', lead: 'Katarzyna Zielińska', startOffset: -138 },
  { client: 'Kraft & Kabel Electronics', city: 'Wrocław', solution: 'Shelf-to-Person', amr: 50,
    pm: 'Anna Kowalska', lead: 'Piotr Lewandowski', startOffset: -100,
    // Injected slippage: installation still running although its planned end has passed.
    override: { phase: 'Hardware Delivery & Installation', pct: 0.7,
      note: 'Shelving supplier delivered 2 of 3 trucks; 3rd truck re-planned.' } },
  { client: 'Silesia Auto Parts', city: 'Gliwice', solution: 'Pallet-to-Person', amr: 50,
    pm: 'Tomasz Nowak', lead: 'Ola Mazur', startOffset: -40 },
  { client: 'Mosaic Home & Living', city: 'Łódź', solution: 'Robotic Sorting', amr: 50,
    pm: 'Anna Kowalska', lead: 'Katarzyna Zielińska', startOffset: 12 },
];

/** Risks reference DEMO_PROJECTS by index (0-based); dueOffset is days from today. */
const DEMO_RISKS = [
  { p: 1, type: 'Risk',  title: 'WMS interface timeouts at peak order download during SIT', cat: 'Technical', prob: 4, imp: 3,
    owner: 'Jan de Vries', dueOffset: -2, status: 'In progress', mit: 'Batch order download in 500-line pages; load test with client IT before SAT.' },
  { p: 1, type: 'Risk',  title: 'Client operators not fully trained before SAT', cat: 'Customer', prob: 3, imp: 3,
    owner: 'Katarzyna Zielińska', dueOffset: 3, status: 'Open', mit: 'Extra train-the-trainer session on night shift.' },
  { p: 2, type: 'Issue', title: 'Shelving delivery 10 days late (3rd truck)', cat: 'Supplier', prob: 5, imp: 3,
    owner: 'Anna Kowalska', dueOffset: 4, status: 'In progress', mit: 'Daily call with supplier; re-sequence install to zones A/B first.' },
  { p: 2, type: 'Risk',  title: 'Floor flatness out of tolerance in zone C', cat: 'Site / Facility', prob: 3, imp: 4,
    owner: 'Piotr Lewandowski', dueOffset: 7, status: 'Open', mit: 'Client to grind/level zone C; re-survey before mapping.' },
  { p: 0, type: 'Risk',  title: 'Charger circuit breaker trips during night charging peak', cat: 'Safety', prob: 2, imp: 3,
    owner: 'Marek Wiśniewski', dueOffset: 10, status: 'In progress', mit: 'Load calculation done; stagger charging schedule, client electrician to upsize breaker.' },
  { p: 0, type: 'Issue', title: 'Navigation codes damaged by forklift traffic at dock', cat: 'Site / Facility', prob: 3, imp: 2,
    owner: 'Marek Wiśniewski', dueOffset: -20, status: 'Closed', mit: 'Codes replaced; forklift crossing marked and protected.' },
  { p: 3, type: 'Risk',  title: 'Wi-Fi coverage gaps near dock doors (site survey)', cat: 'Technical', prob: 3, imp: 3,
    owner: 'Ola Mazur', dueOffset: 9, status: 'Open', mit: 'Client IT to add 2 access points; repeat heat-map survey.' },
  { p: 3, type: 'Risk',  title: 'Fire-safety approval for robot zone pending', cat: 'Customer', prob: 2, imp: 4,
    owner: 'Tomasz Nowak', dueOffset: 14, status: 'Open', mit: 'Submit layout to client fire officer this week.' },
  { p: 4, type: 'Risk',  title: 'Landlord building handover may slip', cat: 'Schedule', prob: 2, imp: 3,
    owner: 'Anna Kowalska', dueOffset: 20, status: 'Open', mit: 'Weekly check with client facilities; keep survey date flexible.' },
];

/** Demo support requests in different workflow states (no emails sent). */
function seedDemoRequests_(projects) {
  const t = today_();
  const P = i => projects[i]['Project ID'];
  const reqs = [
    { p: 0, who: 'Marek Wiśniewski', type: 'Hypercare / go-live', s: -9, e: -5, status: 'Completed', urg: 'Normal', notes: 'Night-shift go-live support, fleet tuning.' },
    { p: 0, who: 'Ola Mazur', type: 'Maintenance / repair', s: -2, e: 1, status: 'Briefing sent', urg: 'Normal', notes: 'Replace 2 drive units, check charger breaker after load change.' },
    { p: 1, who: 'Jan de Vries', type: 'SAT support', s: 1, e: 4, status: 'Registered', urg: 'Urgent', notes: 'WMS interface load test with client IT before SAT sign-off.' },
    { p: 2, who: 'Piotr Lewandowski', type: 'Installation support', s: 3, e: 8, status: 'Registration requested', urg: 'Urgent', notes: 'Shelving install zone C once 3rd truck arrives.' },
    { p: 3, who: 'Katarzyna Zielińska', type: 'Site survey', s: 9, e: 10, status: 'Registration requested', urg: 'Normal', notes: 'Repeat Wi-Fi heat-map survey near dock doors.' },
  ];
  reqs.forEach((r, i) => {
    const start = nextWorkingDay_(addDays_(t, r.s));
    const project = projects[r.p];
    processSupportRequest_({
      projectId: P(r.p), requester: project['Project Manager'], type: r.type, delegate: r.who,
      start: start, end: addDays_(start, r.e - r.s), urgency: r.urg === 'Urgent' ? 'Urgent (< 48 h)' : 'Normal', notes: r.notes,
    }, {
      silent: true, status: r.status, id: 'SR-' + String(i + 1).padStart(4, '0'),
      submitted: addDays_(start, -6), briefingSent: r.status === 'Briefing sent' || r.status === 'Completed' ? addDays_(start, -2) : '',
    });
  });
}

/** Builds demo project + milestone objects with statuses derived from today's date. */
function buildDemoPortfolio_() {
  const t = today_();
  const yy = fmt_(t, 'yy');
  const projects = [];
  const milestones = [];

  DEMO_PROJECTS.forEach((d, i) => {
    const project = {
      'Project ID': `PRJ-${yy}${String(i + 1).padStart(2, '0')}`,
      'Project Name': `${d.client} ${d.city} – ${shortSolution_(d.solution)}`,
      'Client': d.client,
      'Site City': d.city,
      'Solution': d.solution,
      'AMR Count': d.amr,
      'Project Manager': d.pm,
      'Site Lead': d.lead,
      'Start Date': nextWorkingDay_(addDays_(t, d.startOffset)),
      'Created': addDays_(t, d.startOffset - 7),
    };
    const ms = buildSchedule_(project);
    project['Planned Go-Live'] = goLiveOf_(ms);

    let overridden = false;
    ms.forEach(m => {
      const ps = m['Planned Start'], pe = m['Planned End'];
      if (d.override && m.Phase === d.override.phase) overridden = true;
      if (overridden) {
        const isTarget = m.Phase === d.override.phase;
        m.Status = isTarget ? 'In progress' : 'Not started';
        m['% Complete'] = isTarget ? d.override.pct : 0;
        m.Notes = isTarget ? d.override.note : '';
        return;
      }
      if (pe < t) {
        m.Status = 'Done'; m['% Complete'] = 1; m['Actual End'] = pe;
      } else if (ps <= t) {
        m.Status = 'In progress';
        const pct = countWorkingDays_(ps, t) / Math.max(1, countWorkingDays_(ps, pe));
        m['% Complete'] = Math.round(pct * 20) / 20; // nearest 5%
      }
    });

    projects.push(project);
    milestones.push.apply(milestones, ms);
  });

  const risks = DEMO_RISKS.map((r, i) => {
    const score = r.prob * r.imp;
    return {
      'Risk ID': 'R-' + String(i + 1).padStart(3, '0'),
      'Project ID': projects[r.p]['Project ID'],
      'Type': r.type, 'Title': r.title, 'Category': r.cat,
      'Probability': r.prob, 'Impact': r.imp, 'Score': score, 'Level': riskLevel_(score),
      'Owner': r.owner, 'Due Date': addDays_(t, r.dueOffset), 'Status': r.status,
      'Mitigation / Next Action': r.mit, 'Raised': addDays_(t, r.dueOffset - 21), 'Last Escalated': '',
    };
  });

  return { projects: projects, milestones: milestones, risks: risks };
}
