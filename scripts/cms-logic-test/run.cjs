// Checks the CMS validation, pricing and role-routing logic. Run: npm run test:cms
require('./build.cjs');
require('./stubs.cjs');
const assert = require('assert');
const { DOCUMENT_CONFIGS, COLLECTION_CONFIGS } = require('./.build/fields.js');
const { sanitize, findMissing, isSafeHref } = require('./.build/validate.js');
const { normaliseDocument, STARTER_DOCS } = require('./.build/normalise.js');
const { planPrice, coursePrice } = require('./.build/pricing.js');
const { safeRedirect, homeForRole } = require('./.build/roles.js');
const starter = require('../../src/lib/cms/starter-content.json');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; console.log('PASS', m); };

for (const [key, cfg] of Object.entries(DOCUMENT_CONFIGS)) {
  const doc = normaliseDocument(key, STARTER_DOCS[key]);
  const probs = []; const clean = sanitize(cfg.fields, doc, probs);
  ok(probs.length === 0, `${key}: starter content passes validation`);
  ok(findMissing(cfg.fields, clean).length === 0, `${key}: starter content has every required field`);
  // Editing round-trip must not lose data the public site uses
  const again = normaliseDocument(key, clean);
  ok(JSON.stringify(sanitize(cfg.fields, again)) === JSON.stringify(clean), `${key}: save/load round-trip is stable`);
}
const home = normaliseDocument('homepage', STARTER_DOCS.homepage);
ok(home.sections.length === 15 && home.sections.every(s => s.key), 'homepage has all 15 sections, each keyed');
const cleanedHome = sanitize(DOCUMENT_CONFIGS.homepage.fields, home);
ok(cleanedHome.sections.every(s => s.key), 'section keys survive sanitising');
const reordered = normaliseDocument('homepage', { ...home, sections: [home.sections[3]] });
ok(reordered.sections[0].key === home.sections[3].key && reordered.sections.length === 15, 'missing sections are appended (hidden), order kept');
ok(normaliseDocument('homepage', null) !== normaliseDocument('homepage', null), 'normalise returns fresh copies');

// Required/heading check (TEST 1 form side)
const h2 = JSON.parse(JSON.stringify(cleanedHome)); h2.hero.heading = '';
ok(findMissing(DOCUMENT_CONFIGS.homepage.fields, h2).some(m => /Heading is required/.test(m)), 'empty hero heading blocks publishing');

// Unsafe links rejected
const navProbs = []; const badNav = sanitize(DOCUMENT_CONFIGS.navigation.fields, { items: [{ id: 'x', label: 'Evil', href: 'javascript:alert(1)', enabled: true, showOnMobile: true, children: [] }], signIn: { label: 'a', href: '/login', enabled: true }, register: { label: 'b', href: '//evil.com', enabled: true } }, navProbs);
ok(badNav.items[0].href === '' && badNav.register.href === '' && navProbs.length === 2, 'javascript: and protocol-relative links are stripped');
ok(isSafeHref('/courses') && isSafeHref('https://wa.me/91') && isSafeHref('mailto:a@b.c') && !isSafeHref('data:text/html,x'), 'safe link rules');
const imgProbs = []; sanitize(DOCUMENT_CONFIGS.website_settings.fields, { siteName: 'X', logoUrl: 'http://insecure/x.png' }, imgProbs);
ok(imgProbs.length === 1, 'non-https image rejected');
ok(Object.keys(sanitize(DOCUMENT_CONFIGS.website_settings.fields, { siteName: 'X', evil: 1 })).indexOf('evil') === -1, 'unknown keys dropped');

// Collections: starter rows valid, checks enforced
for (const c of starter.courses) ok(findMissing(COLLECTION_CONFIGS.courses.fields, sanitize(COLLECTION_CONFIGS.courses.fields, c)).length === 0, `starter course ${c.slug} is publishable`);
for (const s of starter.subjects) ok(findMissing(COLLECTION_CONFIGS.subjects.fields, sanitize(COLLECTION_CONFIGS.subjects.fields, s)).length === 0, `starter subject ${s.slug} is publishable`);
ok(COLLECTION_CONFIGS.courses.check({ price: 1000, discounted_price: 1200 }).length === 1, 'offer fee above fee rejected');
ok(COLLECTION_CONFIGS.pricing_plans.check({ price: 1000, discount_type: 'percent', discount_value: 120 }).length === 1, 'discount over 100% rejected');
ok(COLLECTION_CONFIGS.testimonials.check({ photo_url: 'https://x/y.png', photo_consent: false }).length === 1, 'testimonial photo needs consent');
const slugProbs = []; sanitize(COLLECTION_CONFIGS.courses.fields, { slug: 'Bad Slug!' }, slugProbs);
ok(slugProbs.some(p => /lower-case/.test(p)), 'invalid course URL name rejected');

// Pricing display honesty
ok(planPrice({ price: 1000, discount_type: 'percent', discount_value: 10, discount_starts_on: null, discount_ends_on: '2000-01-01' }).discounted === false, 'expired discount is not shown');
ok(planPrice({ price: 1000, discount_type: 'percent', discount_value: 10, discount_starts_on: null, discount_ends_on: null }, '2027-01-01').final === 900, '10% discount applied');
ok(planPrice({ price: 1000, discount_type: 'amount', discount_value: 250, discount_starts_on: '2099-01-01', discount_ends_on: null }).discounted === false, 'future discount not shown yet');
ok(coursePrice({ price: 0, discounted_price: null, fee_period: 'month' }).label === 'Contact us for fees', 'zero fee shows contact message, not a price');

// Role routing
ok(homeForRole('faculty') === '/teacher' && homeForRole('admin') === '/admin' && homeForRole('student') === '/dashboard', 'role home pages');
ok(safeRedirect('/admin/website', 'student') === '/dashboard' && safeRedirect('https://evil.com', 'admin') === '/admin' && safeRedirect('//evil.com', 'admin') === '/admin', 'redirects cannot escalate or leave the site');
// Pasted question papers and phone numbers
const { parseQuestions, questionProblem } = require('./.build/parse-questions.js');
const { isMobileNumber } = require('./.build/phone.js');
{
  const q = parseQuestions('Unit test, Class 7\n1. What is 7 x 8?\nA) 54\nB) 56\nC) 63\nD) 48\nAnswer: B\nExplanation: 7 eights are 56\n\nQ2) Capital of India (a) Mumbai\n(a) Mumbai (b) New Delhi (c) Chennai (d) Pune\nAns. (b)\n3. Which are true?\n1. The sun is a star\n2. The moon is a star\na. Only 1\n*b. Only 2\nc. Both\nd. None of\n   these');
  ok(q.length === 3 && q[0].text === 'What is 7 x 8?' && q[0].correct === 1 && q[0].explanation === '7 eights are 56', 'pasted question, options, answer and explanation are read');
  ok(q[1].options.join('|') === 'Mumbai|New Delhi|Chennai|Pune' && q[1].correct === 1, 'options on one line are separated');
  ok(q[2].text.includes('2. The moon is a star') && q[2].options.length === 4 && q[2].correct === 1 && q[2].options[3] === 'None of these', 'numbered statements inside a question do not start a new one');
  const k = parseQuestions('1. One?\nA. x\nB. y\n2. Two?\nA. x\nB. y\nAnswer key\n1-B, 2-A');
  ok(k[0].correct === 1 && k[1].correct === 0, 'an answer key at the end is used');
  ok(questionProblem(parseQuestions('1. One?\nA. x\nB. y')[0]) === 'Choose the right answer' && /option/.test(questionProblem(parseQuestions('1. Explain gravity')[0])), 'a question with no answer or options is held back');
  ok(parseQuestions('hello\nthere').length === 0 && parseQuestions('').length === 0, 'text without questions gives none');
  ok(isMobileNumber('98765 43210') && isMobileNumber('+91 98765-43210') && !isMobileNumber('') && !isMobileNumber('12345') && !isMobileNumber('98765abcde'), 'phone numbers need 10 digits');
}
// Homepage hero banners
const { normaliseBanner, activeBanners, heroSources, DEFAULT_BANNER, withBuiltInScene } = require('./.build/hero.js');
const bannerCfg = COLLECTION_CONFIGS.homepage_banners;
const junk = normaliseBanner({ background_type: 'evil', media: { desktopVideoUrl: 'javascript:alert(1)', desktopImageUrl: 'http://insecure/x.png' }, overlay: { opacity: 900, color: 'red' }, playback: { speed: 'fast' }, content: { primaryCta: { label: 'x', href: 'javascript:1' } } });
ok(junk.background_type === 'video' && junk.media.desktopVideoUrl === '' && junk.media.desktopImageUrl === '' && junk.overlay.opacity === 95 && junk.overlay.color === '#24150c' && junk.playback.speed === 1 && junk.content.primaryCta.href === '', 'a damaged banner row is made safe instead of breaking the homepage');
ok(junk.playback.autoplay && junk.playback.loop && junk.playback.muted, 'autoplay, loop and mute are on by default');
const b = (o) => ({ ...DEFAULT_BANNER, ...o });
ok(activeBanners([b({ id: '1', sort_order: 2 }), b({ id: '2', sort_order: 1 }), b({ id: '3', is_enabled: false }), b({ id: '4', starts_on: '2099-01-01' }), b({ id: '5', ends_on: '2020-01-01' })], '2026-12-28').map((x) => x.id).join() === '2,1', 'only enabled banners inside their dates show, in order');
ok(heroSources(DEFAULT_BANNER, true).videos.map((v) => v.src).join() === '/hero/book-mobile.mp4', 'phones are never given the desktop video when a mobile one exists');
ok(heroSources(normaliseBanner({}), false).image === '/hero/book-desktop.webp', 'there is always a fallback image');
const clean1 = sanitize(bannerCfg.fields, { ...bannerCfg.defaults, name: 'Test', content: { ...DEFAULT_BANNER.content } });
ok(findMissing(bannerCfg.fields, clean1).length === 0 && JSON.stringify(sanitize(bannerCfg.fields, clean1)) === JSON.stringify(clean1), 'banner editor round-trip is stable');
ok(bannerCfg.check({ background_type: 'video', media: {} }).length === 1 && bannerCfg.check({ background_type: 'gradient', media: {}, starts_on: '2027-01-02', ends_on: '2027-01-01' }).length === 1, 'a video banner needs a video, and dates must be in order');

// Colour themes
const { PALETTES, themeScript } = require('./.build/palettes.js');
const css = require('fs').readFileSync(require('path').resolve(__dirname, '../../src/components/site/palettes.css'), 'utf8');
ok(PALETTES.every((p) => p.id === 'chocolate' || css.includes(`[data-color="${p.id}"] { --h:`)), 'every colour in the list has its styles');
const paint = (stored, deviceDark, mode = 'light', color = 'chocolate') => {
  const document = { documentElement: { dataset: {} } };
  const localStorage = { getItem: (k) => { if (stored === 'blocked') throw new Error('blocked'); return stored[k] ?? null; } };
  new Function('document', 'localStorage', 'matchMedia', themeScript(mode, color))(document, localStorage, () => ({ matches: deviceDark }));
  const d = document.documentElement.dataset; return `${d.mode}/${d.theme}/${d.color ?? '-'}`;
};
ok(paint({}, true) === 'light/light/-' && paint({}, true, 'system', 'teal') === 'system/dark/teal', "a new visitor gets the admin's theme and colour");
ok(paint({ theme: 'dark', 'theme-color': 'blue' }, false, 'light', 'teal') === 'dark/dark/blue' && paint({ 'theme-color': 'chocolate' }, false, 'light', 'teal') === 'light/light/-', "a visitor's own choice wins");
ok(paint({ theme: 'x', 'theme-color': '<b>' }, false) === 'light/light/-' && paint('blocked', false, 'dark', 'blue') === 'dark/dark/blue', 'damaged or blocked storage falls back safely');

// Menu dropdowns and WhatsApp
const { withDropdowns } = require('./.build/menu.js');
const { whatsappUrl } = require('./.build/phone.js');
const content = { siteName: 'Triples Academy', home, about: normaliseDocument('about', STARTER_DOCS.about), contact: normaliseDocument('contact', STARTER_DOCS.contact), courses: starter.courses, subjects: starter.subjects, plans: [], faqs: starter.faqs, team: [], achievements: [], testimonials: [] };
const nav = normaliseDocument('navigation', STARTER_DOCS.navigation);
const drop = (n, id, extra) => withDropdowns(n, { ...content, ...extra }).items.find((i) => i.id === id).children;
ok(drop(nav, 'courses').length === starter.courses.length + 1 && drop(nav, 'courses')[1].href === `/courses/${starter.courses[0].slug}`, 'Courses lists every published course');
ok(!drop(nav, 'home').some((c) => c.href === '/#testimonials') && drop(nav, 'home', { testimonials: [{ show_on_homepage: true }] }).some((c) => c.href === '/#testimonials'), 'Home lists a section only while it is on the page');
const edited = (patch) => ({ ...nav, items: nav.items.map((i) => (i.id === 'courses' ? { ...i, ...patch } : i)) });
ok(drop(edited({ auto: false }), 'courses').length === 0, 'the automatic dropdown can be switched off');
ok(drop(edited({ children: [{ id: 'a', label: 'Mine', href: '/x', enabled: true }] }), 'courses').map((c) => c.label).join() === 'Mine', "the admin's own links are used exactly as typed");
ok(!drop(nav, 'contact').some((c) => /wa\.me/.test(c.href)) && drop(nav, 'contact', { contact: { ...content.contact, whatsapp: '98765 43210' } }).some((c) => /wa\.me\/919876543210/.test(c.href)), 'WhatsApp appears once a number is saved');
ok(whatsappUrl('+44 7700 900123', 'X').startsWith('https://wa.me/447700900123?') && whatsappUrl('098765 43210', 'X').startsWith('https://wa.me/919876543210?'), 'WhatsApp numbers with and without a country code');

// Destination lists in the editor
const { autoDropdowns, destinations } = require('./.build/menu.js');
const places = destinations(content).flatMap((g) => g.options.map((o) => o.value));
ok(new Set(places).size === places.length && ['/', '/courses', '/register', `/courses/${starter.courses[0].slug}`, '/#classes'].every((p) => places.includes(p)), 'every page, section and course can be picked, once each');
ok(Object.values(autoDropdowns(content)).flat().every((l) => places.includes(l.href)), 'every automatic dropdown link is on the list');
ok(autoDropdowns(content)['/courses'].map((l) => l.label).join() === drop(nav, 'courses').map((l) => l.label).join(), 'the editor shows the same dropdown as the website');
const pages = require('path').resolve(__dirname, '../../src/app');
ok(destinations(content)[0].options.every((o) => ['(public)', '(auth)', '(student)'].some((g) => require('fs').existsSync(`${pages}/${g}${o.value === '/' ? '' : o.value}/page.tsx`))), 'every page on the list exists');

// 3D school kids background
const kidsRow = normaliseBanner({ background_type: 'kids3d', media: { desktopVideoUrl: 'https://x.y/old.mp4' }, scene: { bookEnabled: true } });
const kids = withBuiltInScene(kidsRow);
ok(kidsRow.background_type === 'kids3d' && kids.background_type === 'video' && kids.media.desktopVideoUrl === '/hero/kids-desktop.mp4' && !kids.scene.bookEnabled && kids.overlay.opacity < 15, 'the 3D school kids background brings its own film and stays bright');
ok(bannerCfg.check({ background_type: 'kids3d', media: {} }).length === 0 && withBuiltInScene(junk) === junk, 'it needs no upload, and other banners are unchanged');

// Trust indicators
const oldHome = structuredClone(STARTER_DOCS.homepage); delete oldHome.trust; oldHome.hero.trustIndicators = [{ icon: 'star', label: 'Mine' }];
const moved = normaliseDocument('homepage', oldHome);
ok(moved.trust.show && moved.trust.items.length === 1 && moved.trust.items[0].label === 'Mine', 'trust indicators already on the website move to their own place');
const trustOff = sanitize(DOCUMENT_CONFIGS.homepage.fields, { ...moved, trust: { show: false, items: [{ icon: 'trophy', label: 'A', note: 'b', href: 'javascript:alert(1)' }] } });
ok(trustOff.trust.show === false && trustOff.trust.items[0].icon === 'trophy' && trustOff.trust.items[0].note === 'b' && trustOff.trust.items[0].href === '', 'they can be switched off, and an unsafe link is dropped');
ok(normaliseDocument('homepage', { ...oldHome, trust: { show: true, items: [] } }).trust.items.length === 0, 'an emptied list stays empty');

// Hiding subjects
const hidden = { showSubjects: false, subjects: [] };
const menuOff = withDropdowns(nav, { ...content, ...hidden });
ok(nav.items.some((i) => i.href === '/subjects') && !JSON.stringify(menuOff.items).includes('subject='), 'menu links to subjects disappear with the switch');
ok(!menuOff.items.some((i) => i.href === '/subjects') && !drop(nav, 'home', hidden).some((c) => c.href === '/#subjects'), 'so do the Subjects item and the homepage section link');
ok(!destinations({ ...content, ...hidden }).flatMap((g) => g.options).some((o) => /subject/.test(o.value)), 'and they cannot be picked as a destination');

// Registration popup
const site = normaliseDocument('website_settings', STARTER_DOCS.website_settings);
ok(site.registerPopup === true && normaliseDocument('website_settings', { ...site, registerPopup: false }).registerPopup === false, 'the registration popup is on until the admin switches it off');

// Notes & materials folders
const mat = require('./.build/materials.js');
const [book, papers] = ['chapter', 'year'].map((list_by) => ({ list_by }));
const mk = (chapter_title, title = chapter_title) => ({ chapter_title, title, created_at: '2027-01-01' });
const names = (rows, f) => mat.sortRows(rows, f).map(mat.rowName);
ok(names([mk('Chapter 10'), mk('ch-2-x'), mk('Appendix'), mk('అధ్యాయం 1')], book).join() === 'అధ్యాయం 1,ch-2-x,Chapter 10,Appendix', 'chapters follow their number, in any language');
ok(names([mk(null, '2021 - Annual Exam'), mk(null, '2025 - Annual Exam'), mk(null, 'Set 9 2024')], papers).join() === '2025 - Annual Exam,Set 9 2024,2021 - Annual Exam', 'exam papers start with the newest year');
ok(mat.FOLDER_ICONS.every((i) => require('fs').readFileSync(require('path').join(__dirname, '../../src/components/site/icons.tsx'), 'utf8').includes(`${i}:`)), 'every folder picture exists');
ok(mat.folderCount([mk('Ch 1', 'a'), mk('ch 1', 'b'), mk('Ch 2')], book) === '2 chapters' && mat.folderCount([mk('x')], papers) === '1 paper' && mat.folderCount([], book) === 'No files yet', 'a folder counts chapters, not files');
const subj = [{ id: 'a', class_levels: ['Class 8'], status: 'published' }, { id: 'b', class_levels: ['Class 9'], status: 'published' }, { id: 'c', class_levels: ['Class 9'], status: 'published' }, { id: 'd', class_levels: [], status: 'draft' }];
ok(mat.subjectsToShow(subj, ['Class 8'], new Set(['c'])).map((s) => s.id).join() === 'a,c', "students see their class's subjects and any other with files");

// Prices shown on course cards
const { classRange, accessLength } = require('./.build/pricing.js');
const pl = (course_id, price, x = {}) => ({ course_id, price, discount_type: 'none', discount_value: 0, billing_period: 'month', ...x });
const noFee = { id: 'c', price: 0, discounted_price: null, fee_period: 'month' };
const from = coursePrice(noFee, [pl('c', 3500), pl('c', 3000, { discount_type: 'percent', discount_value: 5 }), pl('other', 10)]);
ok(/2,850/.test(from.label) && from.from && from.period === '/ month', 'a course without its own fee shows its lowest plan');
ok(coursePrice(noFee, []).label === 'Contact us for fees' && coursePrice({ ...noFee, price: 999 }, [pl('c', 1)]).label.includes('999'), 'no plans: contact us; an own fee always wins');
ok(classRange(['Class 10', 'Class 8', 'Class 9']) === 'Classes 8 to 10' && classRange(['Class 6', 'Class 9']) === 'Class 6, Class 9', 'classes in a row are shortened');
ok(accessLength(pl('c', 1)) === '1 month' && accessLength({ billing_period: 'custom', duration_days: 45 }) === '45 days' && accessLength({ billing_period: 'one_time' }) === null, 'plans say how long one payment lasts');

console.log(`\n${n} checks passed`);
