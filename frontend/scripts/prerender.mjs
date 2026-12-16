/**
 * Runs after `vite build`. Writes text into the built pages so they can be read before (or
 * without) JavaScript:
 *
 *   dist/index.html          the homepage's text
 *   dist/about/index.html    the About page, with its own title and description
 *   dist/contact/index.html  the Contact page, likewise
 *   dist/app.html            the untouched shell, served for every other address
 *
 * The words come from the same translation files the app uses (src/i18n), in Arabic then English,
 * so there is one copy of every sentence. The app replaces the text as soon as it starts.
 *
 * Posts, profiles and tags change all the time, so the API writes those into the same shell on
 * request (backend/app/services/page_service.py). On Vercel only backend/ ships with the API, so
 * the untouched shell is copied there for it to use.
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { SITE_URL, SOURCE_URL, HELLO_EMAIL, SUPPORT_EMAIL } from '../src/siteLinks.js';
import { team } from '../src/features/home/team.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(root, 'dist');
const SITE_NAME = 'ArabDev';
const OPEN = '<!--prerender-->';
const CLOSE = '<!--/prerender-->';

const read = (file) => JSON.parse(readFileSync(resolve(root, 'src/i18n', file), 'utf8'));
const languages = [
  { code: 'ar', dir: 'rtl', t: read('ar.json') },
  { code: 'en', dir: 'ltr', t: read('en.json') },
];

const esc = (text) =>
  String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const p = (text) => `<p>${esc(text)}</p>`;
const h2 = (text) => `<h2>${esc(text)}</h2>`;
const list = (items) => `<ul>${items.map((item) => `<li>${item}</li>`).join('')}</ul>`;
const pair = (title, body) => `<strong>${esc(title)}</strong>: ${esc(body)}`;
const link = (href, label) => `<a href="${esc(href)}">${esc(label)}</a>`;
const mail = (address) => `<a href="mailto:${address}" dir="ltr">${address}</a>`;
const sections = (items) => items.map((s) => `<section>${h2(s.title)}${s.body.map(p).join('')}</section>`).join('');

/** Wraps one language's text so readers and crawlers know which language and direction it is. */
const inLanguage = (language, html) => `<div lang="${language.code}" dir="${language.dir}">${html}</div>`;
const everyLanguage = (build) => languages.map((language) => inLanguage(language, build(language.t))).join('<hr />');

function home(t) {
  const h = t.home;
  return [
    `<h1>${esc(h.title)}</h1>`,
    p(h.lead),
    p(h.note),
    `<p>${[
      link('/explore', h.browse),
      link('/register', t.common.signUp),
      link('/about', t.nav.about),
      link('/contact', t.nav.contact),
    ].join(' · ')}</p>`,
    h2(h.aboutTitle),
    ...h.aboutText.map(p),
    h2(h.teamTitle),
    ...team.map((member) => {
      const { name, role, description } = h.team[member.id];
      const contacts = [
        member.profile && link(member.profile, h.profile),
        member.website && link(member.website, h.website),
        member.github && link(member.github, h.github),
        mail(member.email),
      ].filter(Boolean);
      return `<section><h3>${esc(name)} <bdi dir="ltr">(${esc(member.alias)})</bdi></h3>${p(role)}${p(description)}<p>${contacts.join(' · ')}</p></section>`;
    }),
    h2(h.sourceTitle),
    p(h.sourceBody),
    `<p>${[
      link(SOURCE_URL, h.sourceLink),
      link(SOURCE_URL + '/issues', t.footer.report),
      link(SOURCE_URL + '/blob/main/CONTRIBUTING.md', t.footer.contribute),
      link(SOURCE_URL + '/blob/main/LICENSE', h.license),
    ].join(' · ')}</p>`,
    `<p>${esc(t.contact.supportTitle)}: ${mail(SUPPORT_EMAIL)} · ${esc(t.contact.helloTitle)}: ${mail(HELLO_EMAIL)}</p>`,
  ].join('');
}

function bidi(t) {
  const b = t.bidi;
  return [
    `<h1>${esc(b.title)}</h1>`,
    p(b.lead),
    p(b.local),
    p(b.enable),
    sections(b.sections),
    `<p>${link('/explore', t.nav.explore)} · ${link('/', SITE_NAME)}</p>`,
  ].join('');
}

function about(t) {
  const a = t.about;
  return [
    `<h1>${esc(a.title)}</h1>`,
    p(a.lead),
    sections(a.sections),
    `<p>${[link('/explore', a.browse), link('/contact', a.linkContact), link('/', SITE_NAME)].join(' · ')}</p>`,
  ].join('');
}

function contact(t) {
  const c = t.contact;
  return [
    `<h1>${esc(c.title)}</h1>`,
    p(c.lead),
    list([
      `${pair(c.supportTitle, c.supportBody)} ${mail(SUPPORT_EMAIL)}`,
      `${pair(c.helloTitle, c.helloBody)} ${mail(HELLO_EMAIL)}`,
    ]),
    h2(c.tipsTitle),
    list(c.tips.map(esc)),
    sections(c.sections),
    h2(c.responseTitle),
    p(c.response),
    `<p>${[link('/about', t.nav.about), link('/explore', t.nav.explore), link('/', SITE_NAME)].join(' · ')}</p>`,
  ].join('');
}

function withBody(shell, body) {
  const start = shell.indexOf(OPEN);
  const end = shell.indexOf(CLOSE);
  if (start === -1 || end < start) throw new Error('index.html has lost its <!--prerender--> markers');
  return shell.slice(0, start + OPEN.length) + body + shell.slice(end);
}

function setMeta(html, attribute, key, content) {
  const pattern = new RegExp(`(<meta\\s+${attribute}="${key}"\\s+content=")[^"]*(")`);
  if (!pattern.test(html)) throw new Error(`index.html has no ${attribute}="${key}" meta tag`);
  return html.replace(pattern, (_, before, after) => before + esc(content) + after);
}

/** A page of its own: the shell with this page's title, description, address and text. */
function page(shell, path, title, description, body) {
  const fullTitle = `${title} · ${SITE_NAME}`;
  const url = SITE_URL + path;
  let html = shell.replace(/<title>[\s\S]*?<\/title>/, () => `<title>${esc(fullTitle)}</title>`);
  html = setMeta(html, 'name', 'description', description);
  html = setMeta(html, 'property', 'og:title', fullTitle);
  html = setMeta(html, 'property', 'og:description', description);
  html = setMeta(html, 'name', 'twitter:title', fullTitle);
  html = setMeta(html, 'name', 'twitter:description', description);
  return withBody(withAddress(html, url), body);
}

/** Names the page's own address, which the shared shell deliberately leaves out. */
function withAddress(html, url) {
  return html.replace(
    '</head>',
    () => `  <link rel="canonical" href="${url}" />\n    <meta property="og:url" content="${url}" />\n  </head>`,
  );
}

const shell = readFileSync(resolve(dist, 'index.html'), 'utf8');
const [arabic] = languages;

// Every address without a page of its own gets this untouched shell (see vercel.json and
// nginx.conf), so only the homepage carries the homepage's text.
writeFileSync(resolve(dist, 'app.html'), shell);
writeFileSync(
  resolve(dist, 'index.html'),
  page(shell, '/', arabic.t.home.metaTitle, arabic.t.home.lead, everyLanguage(home)),
);

for (const [name, build, key = name] of [
  ['tools/bidi', bidi, 'bidi'],
  ['about', about],
  ['contact', contact],
]) {
  const text = arabic.t[key];
  mkdirSync(resolve(dist, name), { recursive: true });
  writeFileSync(
    resolve(dist, name, 'index.html'),
    page(shell, `/${name}`, text.metaTitle, text.metaDescription, everyLanguage(build)),
  );
}

// The same untouched shell, for the API to write posts, profiles and tags into.
if (process.env.VERCEL) writeFileSync(resolve(root, '..', 'backend', 'spa_shell.html'), shell);

console.log('prerender: wrote the homepage, /about, /contact, /tools/bidi and the app shell');
