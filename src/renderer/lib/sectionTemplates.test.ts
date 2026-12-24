// @ts-ignore Node built-in test runner executed via tsx --test
import test from 'node:test';
// @ts-ignore Node built-in assertion module executed via tsx --test
import assert from 'node:assert/strict';
import type { BookPage, BookTheme, SectionType, TextBoxElement } from '../uiTypes';
import {
  applyPageTemplateDefinition,
  DEFAULT_SECTION_TEMPLATE_IDS,
  getTemplateDefinitionById,
  hydrateSectionSmartText,
  instantiatePageTemplate,
  type SectionSmartTextContext,
} from './templateRegistry';

const TEST_THEME: BookTheme = {
  id: 'modern-gallery',
  name: 'Modern Gallery',
  description: 'Clean white gallery paper',
  pageBg: '#FFFFFF',
  coverBg: '#262422',
  coverText: '#FAF9F6',
  textPrimary: '#1C1917',
  textMuted: '#6B635B',
  accent: '#B45309',
  headingFont: 'Playfair Display',
  bodyFont: 'Lora',
  captionFont: 'Source Sans 3',
  borderDefault: '#D6D3D1',
};

const SMART_CTX: SectionSmartTextContext = {
  title: 'Pacific Light',
  subtitle: 'A Coastal Journey',
  author: 'Claire Sato',
  formatLabel: 'Standard Landscape 10×8',
  paperLabel: 'ProLine Uncoated',
  headingFont: 'Playfair Display',
  bodyFont: 'Lora',
  year: 2026,
  subsectionTitle: 'Photos',
  subsectionSubtitle: '',
};

const ALL_INTERIOR_SECTIONS: Array<Exclude<SectionType, 'cover'>> = [
  'title-page',
  'copyright',
  'dedication',
  'foreword',
  'about-author',
  'toc',
  'subsection',
  'body',
  'colophon',
  'index',
  'misc',
];

test('Every non-cover section has a valid canonical default template in DEFAULT_SECTION_TEMPLATE_IDS', () => {
  for (const section of ALL_INTERIOR_SECTIONS) {
    const tplId = DEFAULT_SECTION_TEMPLATE_IDS[section];
    assert.ok(tplId, `Missing default template ID for section "${section}"`);
    const def = getTemplateDefinitionById(tplId);
    assert.ok(def, `Template "${tplId}" for section "${section}" not found in registry`);
    if (!def) continue;
    assert.equal(def.scope, 'page');
    assert.ok(
      def.sections.includes(section),
      `Template "${tplId}" does not declare section "${section}"`
    );
  }
});

test('hydrateSectionSmartText produces accurate smart text and ghost placeholders for all 11 sections', () => {
  const buildFor = (section: Exclude<SectionType, 'cover'>): TextBoxElement[] => {
    const def = getTemplateDefinitionById(DEFAULT_SECTION_TEMPLATE_IDS[section])!;
    const inst = instantiatePageTemplate(def, 10, 8, TEST_THEME, 'right', true);
    const hydrated = hydrateSectionSmartText(inst.elements, section, SMART_CTX);
    return hydrated.filter((e): e is TextBoxElement => e.type === 'text');
  };

  // Title page: smart title, subtitle, author credit
  const titleTexts = buildFor('title-page');
  assert.equal(titleTexts.find((t) => t.role === 'title')?.content, 'Pacific Light');
  assert.equal(titleTexts.find((t) => t.role === 'subtitle')?.content, 'A Coastal Journey');
  assert.match(titleTexts.find((t) => t.role === 'body')?.content ?? '', /Claire Sato/);

  // Copyright: smart title/year edition heading & author/paper/format legal notice
  const copyTexts = buildFor('copyright');
  assert.match(copyTexts.find((t) => t.role === 'subtitle')?.content ?? '', /Pacific Light.*2026/);
  assert.match(
    copyTexts.find((t) => t.role === 'copyright')?.content ?? '',
    /Copyright © 2026 Claire Sato.*ProLine Uncoated.*Standard Landscape 10×8/s
  );

  // Dedication: empty content with non-printing ghost placeholder
  const dedTexts = buildFor('dedication');
  assert.ok(dedTexts.length >= 1);
  for (const t of dedTexts) {
    assert.equal(t.content, '');
    assert.ok((t.placeholder ?? '').length > 5);
  }

  // Foreword: heading pre-filled, essay body starts empty with ghost placeholder
  const fwdTexts = buildFor('foreword');
  assert.equal(fwdTexts.find((t) => t.role === 'title')?.content, 'Foreword');
  const fwdBody = fwdTexts.find((t) => t.role === 'body');
  assert.equal(fwdBody?.content, '');
  assert.ok((fwdBody?.placeholder ?? '').length > 5);

  // About the Author: smart "About Claire Sato" heading, empty bio with ghost placeholder
  const aboutTexts = buildFor('about-author');
  assert.equal(aboutTexts.find((t) => t.role === 'title')?.content, 'About Claire Sato');
  const aboutBody = aboutTexts.find((t) => t.role === 'body');
  assert.equal(aboutBody?.content, '');
  assert.ok((aboutBody?.placeholder ?? '').length > 10);

  // TOC: Contents heading + toc-entry slot with ghost fallback
  const tocTexts = buildFor('toc');
  assert.equal(tocTexts.find((t) => t.role === 'title')?.content, 'Contents');
  assert.ok(tocTexts.some((t) => t.role === 'toc-entry'));

  // Subsection: default "Photos" title & empty optional subtitle with ghost placeholder
  const subTexts = buildFor('subsection');
  assert.equal(subTexts.find((t) => t.role === 'title')?.content, 'Photos');
  const subSubtitle = subTexts.find((t) => t.role === 'subtitle');
  assert.equal(subSubtitle?.content, '');
  assert.ok((subSubtitle?.placeholder ?? '').length > 3);

  // Colophon: gear notes slot empty with ghost text, edition details slot smart-filled
  const colTexts = buildFor('colophon');
  assert.ok((colTexts.find((t) => t.role === 'title')?.content ?? '').length > 0);
  const colBodies = colTexts.filter((t) => t.role === 'body');
  assert.equal(colBodies[0]?.content, '');
  assert.match(colBodies[0]?.placeholder ?? '', /CAMERA/i);
  assert.match(colBodies[1]?.content ?? '', /ProLine Uncoated/);
  assert.match(colBodies[1]?.content ?? '', /Playfair Display/);

  // Index: "Index" heading + two empty column slots with ghost placeholders
  const idxTexts = buildFor('index');
  assert.equal(idxTexts.find((t) => t.role === 'title')?.content, 'Index');
  const idxBodies = idxTexts.filter((t) => t.role === 'body');
  assert.equal(idxBodies.length, 2);
  assert.equal(idxBodies[0].content, '');
  assert.equal(idxBodies[1].content, '');
  assert.ok((idxBodies[0].placeholder ?? '').length > 5);

  // Misc: empty title & body with ghost placeholders
  const miscTexts = buildFor('misc');
  assert.ok(miscTexts.length >= 2);
  for (const t of miscTexts) {
    assert.equal(t.content, '');
    assert.ok((t.placeholder ?? '').length > 3);
  }
});

test('Switching section with preserveTitle=false never leaks previous section title into new template', () => {
  const startPage: BookPage = {
    id: 'pg-test-1',
    section: 'subsection',
    templateId: 'subsection-centered',
    subsectionTitle: 'Old Chapter Name',
    background: { mode: 'theme-default' },
    pageNumber: { visible: true, pinOnTop: false },
    strips: {
      headerEnabled: false,
      headerText: '',
      footerEnabled: false,
      footerText: '',
      siderEnabled: false,
      siderText: '',
    },
    elements: [
      {
        id: 'old-title',
        type: 'text',
        role: 'title',
        rect: { x: 1, y: 3, width: 8, height: 1 },
        content: 'Old Chapter Name',
        fontFamily: 'Playfair Display',
        fontSizePt: 28,
        bold: true,
        italic: false,
        underline: false,
        align: 'center',
        color: '#1C1917',
      },
    ],
  };

  // Switch from subsection -> copyright
  const copyDef = getTemplateDefinitionById(DEFAULT_SECTION_TEMPLATE_IDS.copyright)!;
  const switchedToCopy = applyPageTemplateDefinition(
    { ...startPage, section: 'copyright' },
    copyDef,
    10,
    8,
    TEST_THEME,
    'left',
    true,
    { preserveTitle: false }
  );
  const hydratedCopy = hydrateSectionSmartText(switchedToCopy.elements, 'copyright', SMART_CTX);
  const allCopyContent = hydratedCopy
    .filter((e): e is TextBoxElement => e.type === 'text')
    .map((e) => e.content)
    .join('\n');
  assert.doesNotMatch(allCopyContent, /Old Chapter Name/);
  assert.match(allCopyContent, /Copyright © 2026 Claire Sato/);

  // Switch from subsection -> about-author
  const aboutDef = getTemplateDefinitionById(DEFAULT_SECTION_TEMPLATE_IDS['about-author'])!;
  const switchedToAbout = applyPageTemplateDefinition(
    { ...startPage, section: 'about-author' },
    aboutDef,
    10,
    8,
    TEST_THEME,
    'right',
    true,
    { preserveTitle: false }
  );
  const hydratedAbout = hydrateSectionSmartText(switchedToAbout.elements, 'about-author', SMART_CTX);
  const aboutTitle = hydratedAbout.find((e): e is TextBoxElement => e.type === 'text' && e.role === 'title');
  assert.equal(aboutTitle?.content, 'About Claire Sato');
});
