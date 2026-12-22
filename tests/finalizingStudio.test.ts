import { describe, expect, it } from 'vitest';
import {
  collectProofreadEntries,
  collectUnifiedAlerts,
  isPlaceholderText,
  summarizePageInspection,
} from '../src/renderer/lib/finalizingHelpers';
import type { BookProject } from '../src/renderer/uiTypes';

function makeSampleBook(): BookProject {
  return {
    id: 'bk-final-1',
    title: 'Japan 2007',
    subtitle: 'Winter Travels',
    author: 'Mom',
    formatId: '10x8',
    coverType: 'hardcover-dust-jacket',
    paperType: 'proline-uncoated',
    themeId: 'modern-gallery',
    createdAt: '2026-12-19T00:00:00Z',
    updatedAt: '2026-12-20T00:00:00Z',
    photos: [
      {
        id: 'p1',
        filename: 'broken_photo.jpg',
        src: 'photos/p1.jpg',
        thumbnailSrc: 'thumbnails/p1.webp',
        widthPx: 3000,
        heightPx: 2000,
        takenAt: '2007-12-21T00:00:00Z',
        fileHash: 'h1',
        broken: true,
      },
      {
        id: 'p2',
        filename: 'tokyo_tower.jpg',
        src: 'photos/p2.jpg',
        thumbnailSrc: 'thumbnails/p2.webp',
        widthPx: 3000,
        heightPx: 2000,
        takenAt: '2007-12-22T00:00:00Z',
        fileHash: 'h2',
      },
    ],
    cover: {
      frontPhotoId: 'p2',
      frontZoom: 1,
      frontPanX: 0,
      frontPanY: 0,
      backPhotoId: null,
      backBlurb: 'Memories from Oita and Tokyo.',
      frontFlapText: 'Front flap bio.',
      backFlapText: 'Back flap notes.',
      spineText: 'Japan 2007',
    },
    coverOverride: { enabled: false },
    pages: [
      {
        id: 'pg1',
        section: 'body',
        templateId: 'body-2-side-by-side',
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
            id: 'ph1',
            type: 'photo',
            rect: { x: 0.5, y: 0.5, width: 4, height: 3 },
            photoId: 'p1',
            zoom: 1,
            panX: 0,
            panY: 0,
            rotation: 0,
            borderWidthIn: 0,
            borderColor: '#ffffff',
          },
          {
            id: 'ph2',
            type: 'photo',
            rect: { x: 5, y: 0.5, width: 4, height: 3 },
            photoId: 'p2',
            zoom: 1,
            panX: 0,
            panY: 0,
            rotation: 0,
            borderWidthIn: 0,
            borderColor: '#ffffff',
          },
          {
            id: 'tx1',
            type: 'text',
            rect: { x: 0.5, y: 4, width: 4, height: 0.8 },
            content: 'Click to write your story or caption…',
            fontFamily: 'Inter',
            fontSizePt: 11,
            bold: false,
            italic: false,
            underline: false,
            align: 'left',
            color: '#222222',
            role: 'caption',
          },
        ],
      },
      {
        id: 'pg2',
        section: 'body',
        templateId: 'body-1-full',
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
            id: 'ph3',
            type: 'photo',
            rect: { x: 0.5, y: 0.5, width: 5, height: 4 },
            photoId: 'p2', // Duplicate placement of p2!
            zoom: 1,
            panX: 0,
            panY: 0,
            rotation: 0,
            borderWidthIn: 0,
            borderColor: '#ffffff',
          },
        ],
      },
    ],
    spannedPhotos: [],
    customLayouts: [],
    customFonts: [],
  };
}

describe('Milestone D — Finalizing & Checkout Studio Helpers', () => {
  it('collects cover fields (including dust jacket flaps) and interior text boxes in reading order', () => {
    const book = makeSampleBook();
    const entries = collectProofreadEntries(book);

    // 4 cover fields (spine, back, front flap, back flap) + 1 interior textbox = 5
    expect(entries).toHaveLength(5);
    expect(entries[0].coverField).toBe('spineText');
    expect(entries[4].elementId).toBe('tx1');
    expect(entries[4].isPlaceholder).toBe(true);
    expect(isPlaceholderText('Memories from Tokyo')).toBe(false);
  });

  it('collects unified alerts for broken photos, duplicate placements, and placeholder text sorted by severity', () => {
    const book = makeSampleBook();
    const alerts = collectUnifiedAlerts(book);

    expect(alerts.some((a) => a.category === 'broken-photo' && a.severity === 'error')).toBe(true);
    expect(alerts.some((a) => a.category === 'duplicate-placement')).toBe(true);
    expect(alerts.some((a) => a.category === 'placeholder-text')).toBe(true);
    // Errors must precede warnings
    const firstWarningIdx = alerts.findIndex((a) => a.severity === 'warning');
    const lastErrorIdx = alerts.map((a) => a.severity).lastIndexOf('error');
    if (firstWarningIdx >= 0 && lastErrorIdx >= 0) {
      expect(lastErrorIdx).toBeLessThan(firstWarningIdx);
    }
  });

  it('summarizes page inspection stats accurately', () => {
    const book = makeSampleBook();
    const alerts = collectUnifiedAlerts(book);
    const summary = summarizePageInspection(book, book.pages[0], alerts);

    expect(summary.photoCount).toBe(2);
    expect(summary.filledPhotoCount).toBe(2);
    expect(summary.emptyPhotoCount).toBe(0);
    expect(summary.textCount).toBe(1);
    expect(summary.brokenCount).toBe(1);
    expect(summary.minDpi).toBeGreaterThanOrEqual(600);
    expect(summary.issueCount).toBeGreaterThanOrEqual(2);
  });

  it('flags copyright page edition, paper stock, cover type, and book size mismatches', () => {
    const book = makeSampleBook();
    book.latestEditionNumber = 1; // Next export target is Edition 2
    book.formatId = '10x8';
    book.paperType = 'proline-pearl';
    book.coverType = 'hardcover-imagewrap';
    book.pages.unshift({
      id: 'pg-copy',
      section: 'copyright',
      templateId: 'copyright-classic',
      background: { mode: 'theme-default' },
      pageNumber: { visible: false, pinOnTop: false },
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
          id: 'tx-copy',
          type: 'text',
          rect: { x: 1, y: 5, width: 7, height: 1.5 },
          content:
            'First Edition · Printed on ProLine Uncoated 148 gsm · 8x10 Softcover via Blurb.',
          fontFamily: 'Plus Jakarta Sans',
          fontSizePt: 10,
          bold: false,
          italic: false,
          underline: false,
          align: 'left',
          color: '#444444',
          role: 'copyright',
        },
      ],
    });

    const alerts = collectUnifiedAlerts(book, { targetEditionNumber: 2 });
    const copyrightAlerts = alerts.filter((a) => a.category === 'copyright-mismatch');

    expect(copyrightAlerts).toHaveLength(4);
    expect(copyrightAlerts.some((a) => a.title.includes('First Edition'))).toBe(true);
    expect(copyrightAlerts.some((a) => a.title.includes('paper stock mismatch'))).toBe(true);
    expect(copyrightAlerts.some((a) => a.title.includes('cover type mismatch'))).toBe(true);
    expect(copyrightAlerts.some((a) => a.title.includes('book size mismatch'))).toBe(true);

    // Updating the copyright text to match current specs clears all copyright warnings
    const copyEl = book.pages[0].elements[0];
    if (copyEl.type === 'text') {
      copyEl.content =
        'Second Edition · Printed on ProLine Pearl · 10×8 ImageWrap via Blurb.';
    }
    const cleanAlerts = collectUnifiedAlerts(book, { targetEditionNumber: 2 });
    expect(cleanAlerts.filter((a) => a.category === 'copyright-mismatch')).toHaveLength(0);
  });

  it('includes spanned photos in page inspection DPI and flags low-DPI spans on both pages', () => {
    const book = makeSampleBook();
    book.photos.push({
      id: 'p-low-span',
      filename: 'low_res_panoramic.jpg',
      src: 'photos/low_res_panoramic.jpg',
      thumbnailSrc: 'thumbnails/low_res_panoramic.webp',
      widthPx: 1800,
      heightPx: 900,
      takenAt: '2007-12-23T00:00:00Z',
      fileHash: 'h-low-span',
    });
    book.pages.push({
      id: 'pg3',
      section: 'body',
      templateId: 'body-blank',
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
      elements: [],
    });
    book.spannedPhotos.push({
      id: 'span-low-1',
      type: 'spanned-photo',
      leftPageId: 'pg2',
      rightPageId: 'pg3',
      rect: { x: 0, y: 0, width: 20, height: 8 },
      photoId: 'p-low-span',
      zoom: 1,
      panX: 0,
      panY: 0,
      rotation: 0,
      borderWidthIn: 0,
      borderColor: '#ffffff',
    });

    const alerts = collectUnifiedAlerts(book);
    const spanDpiAlert = alerts.find((a) => a.id === 'dpi-span-span-low-1');
    expect(spanDpiAlert).toBeDefined();
    expect(spanDpiAlert?.pageId).toBe('pg2');
    expect(spanDpiAlert?.secondaryPageId).toBe('pg3');

    // Right page of the span (pg3) has no single-page elements, but MUST report the spanned photo's 90 DPI!
    const pg3Summary = summarizePageInspection(book, book.pages[2], alerts);
    expect(pg3Summary.photoCount).toBe(1);
    expect(pg3Summary.filledPhotoCount).toBe(1);
    expect(pg3Summary.minDpi).toBe(90);
    expect(pg3Summary.issueCount).toBeGreaterThanOrEqual(1);
  });
});
