// One list of the Learn pages. The header, sidebar, footer and home cards all read it.
import type { FooterProps, HeaderProps, LinkCardItem, NavItem, SidebarProps } from '@chirag127/oriz-astro';

export interface Page extends NavItem { description: string }

export const books: Page[] = [
  { label: 'NCERT textbooks', href: '/learn/ncert/', description: 'Official chapter PDFs for Classes 1 to 12, with reading progress saved on your device.' },
];

export const practice: Page[] = [
  { label: 'Flashcards', href: '/learn/flashcards/', description: 'Spaced-repetition NCERT chapter decks, scheduled with the SM-2 method.' },
  { label: 'Mock tests', href: '/learn/mock-tests/', description: 'Timed multiple-choice tests built from NCERT chapters, with explanations.' },
  { label: 'Chapter explainers', href: '/learn/explainers/', description: 'Short step-by-step revision notes for key chapters.' },
  { label: 'Short answer checker', href: '/learn/short-answer/', description: 'Check a written answer against its key points, with no AI.' },
  { label: 'AI study helper', href: '/learn/ai-tutor/', description: 'Optional AI help on a topic, using your own AI settings.' },
];

export const studyTools: Page[] = [
  { label: 'Study timer', href: '/learn/timer/', description: 'A Pomodoro focus timer with a daily streak.' },
  { label: 'Marks and CGPA', href: '/learn/grades/', description: 'Work out percentage, best of five, CBSE CGPA and marks needed.' },
  { label: 'Progress', href: '/learn/progress/', description: 'Your streak, chapters and test scores, with a JSON backup.' },
];

const home: NavItem = { label: 'Learn', href: '/learn/' };
const nav = (pages: Page[]): NavItem[] => pages.map(({ label, href }) => ({ label, href }));

export const sidebar: SidebarProps = {
  items: [{ label: 'Learn home', href: '/learn/' }],
  groups: [
    { label: 'Books', items: nav(books) },
    { label: 'Practice', items: nav(practice) },
    { label: 'Study tools', items: nav(studyTools) },
  ],
};

export const header: HeaderProps = {
  name: 'Oriz Learn',
  homeHref: '/learn/',
  nav: [home, ...nav(books), practice[1], practice[0]].map(({ label, href }) => ({ label, href })),
  tools: [...nav(practice), ...nav(studyTools), { label: 'All Oriz tools', href: '/tools/' }],
};

export const footer: FooterProps = {
  legal: [
      { label: 'Privacy policy', href: '/legal/privacy/' },
      { label: 'Terms of use', href: '/legal/terms/' },
      { label: 'Cookies', href: '/legal/cookies/' },
    ],
    license: 'MIT',
  name: 'Oriz Learn',
  blurb: 'Free study aids. Your progress stays on your device.',
  sectionTitle: 'Learn',
  links: [home, ...nav(books), ...nav(practice)],
  toolsTitle: 'Study tools',
  tools: nav(studyTools),
  more: [{ label: 'All Oriz tools', href: '/tools/' }],
  credit: 'Study material is for revision, not a substitute for your syllabus.',
};

export const cards: LinkCardItem[] = [...books, ...practice, ...studyTools].map((p) => ({
  title: p.label,
  href: p.href,
  description: p.description,
  arrow: true,
}));
