import defaultPackJson from '../../assets/theme-packs/default-pack.json';

export type TemplateFamilyId =
  | 'basic'
  | 'modern'
  | 'rounded'
  | 'cute'
  | 'text-heavy'
  | 'no-text'
  | (string & {});

export interface FontPack {
  id: string;
  name: string;
  description: string;
  headingFont: string;
  bodyFont: string;
  captionFont: string;
}

export interface ColorPalette {
  id: string;
  name: string;
  pageBg: string;
  coverBg: string;
  coverText: string;
  textPrimary: string;
  textMuted: string;
  accent: string;
  borderDefault: string;
}

export interface TemplateFamily {
  id: TemplateFamilyId;
  name: string;
  description: string;
  defaultCornerRadiusIn: number;
  defaultBorderWidthIn: number;
  defaultIncludeCaptions: boolean;
  recommendedTemplateIds: string[];
}

export interface ThemePackManifest {
  packId: string;
  packName: string;
  packVersion: string;
  fontPacks: FontPack[];
  colorPalettes: ColorPalette[];
  templateFamilies: TemplateFamily[];
}

export interface BookThemeSelection {
  fontPackId: string;
  colorPaletteId: string;
  templateFamilyId: TemplateFamilyId;
  customFonts?: {
    headingFont?: string;
    bodyFont?: string;
    captionFont?: string;
  };
  customColors?: {
    pageBg?: string;
    coverBg?: string;
    coverText?: string;
    textPrimary?: string;
    textMuted?: string;
    accent?: string;
    borderDefault?: string;
  };
}

export interface ResolvedBookTheme {
  fontPackId: string;
  colorPaletteId: string;
  templateFamilyId: TemplateFamilyId;
  headingFont: string;
  bodyFont: string;
  captionFont: string;
  pageBg: string;
  coverBg: string;
  coverText: string;
  textPrimary: string;
  textMuted: string;
  accent: string;
  borderDefault: string;
  defaultCornerRadiusIn: number;
  defaultBorderWidthIn: number;
  defaultIncludeCaptions: boolean;
  recommendedTemplateIds: string[];
}

const registeredPacks: ThemePackManifest[] = [defaultPackJson as ThemePackManifest];

export function registerThemePack(pack: ThemePackManifest): void {
  const idx = registeredPacks.findIndex((p) => p.packId === pack.packId);
  if (idx >= 0) {
    registeredPacks[idx] = pack;
  } else {
    registeredPacks.push(pack);
  }
}

export function getLoadedThemePacks(): ThemePackManifest[] {
  return [...registeredPacks];
}

export function getAllFontPacks(): FontPack[] {
  const byId = new Map<string, FontPack>();
  for (const pack of registeredPacks) {
    for (const fp of pack.fontPacks) byId.set(fp.id, fp);
  }
  return Array.from(byId.values());
}

export function getAllColorPalettes(): ColorPalette[] {
  const byId = new Map<string, ColorPalette>();
  for (const pack of registeredPacks) {
    for (const cp of pack.colorPalettes) byId.set(cp.id, cp);
  }
  return Array.from(byId.values());
}

export function getAllTemplateFamilies(): TemplateFamily[] {
  const byId = new Map<string, TemplateFamily>();
  for (const pack of registeredPacks) {
    for (const tf of pack.templateFamilies) byId.set(tf.id, tf);
  }
  return Array.from(byId.values());
}

/**
 * Maps legacy single themeId values cleanly to the new 3-axis BookThemeSelection.
 */
export function legacyThemeIdToSelection(themeId?: string): BookThemeSelection {
  switch (themeId) {
    case 'warm-heirloom':
      return { fontPackId: 'classic-heirloom', colorPaletteId: 'warm-ivory', templateFamilyId: 'modern' };
    case 'nordic-minimal':
      return { fontPackId: 'nordic-sans', colorPaletteId: 'nordic-slate', templateFamilyId: 'no-text' };
    case 'travel-journal':
      return { fontPackId: 'handcrafted-journal', colorPaletteId: 'terracotta-sun', templateFamilyId: 'text-heavy' };
    case 'midnight-studio':
      return { fontPackId: 'monograph-gallery', colorPaletteId: 'midnight-charcoal', templateFamilyId: 'modern' };
    case 'modern-gallery':
    default:
      return { fontPackId: 'editorial-serif', colorPaletteId: 'gallery-white', templateFamilyId: 'modern' };
  }
}

export function resolveBookTheme(
  selection?: BookThemeSelection,
  legacyThemeId?: string
): ResolvedBookTheme {
  const sel = selection ?? legacyThemeIdToSelection(legacyThemeId);
  const fonts = getAllFontPacks();
  const palettes = getAllColorPalettes();
  const families = getAllTemplateFamilies();

  const fontPack = fonts.find((f) => f.id === sel.fontPackId) ?? fonts[0];
  const palette = palettes.find((c) => c.id === sel.colorPaletteId) ?? palettes[0];
  const family = families.find((t) => t.id === sel.templateFamilyId) ?? families[0];
  const resolvedStyleId = sel.templateFamilyId || 'basic';

  const defaultBorderWidthIn =
    resolvedStyleId === 'basic'
      ? 0
      : resolvedStyleId === 'modern'
      ? 0.1
      : family.defaultBorderWidthIn;
  const defaultCornerRadiusIn =
    resolvedStyleId === 'basic' || resolvedStyleId === 'modern'
      ? 0
      : family.defaultCornerRadiusIn;

  return {
    fontPackId: fontPack.id,
    colorPaletteId: palette.id,
    templateFamilyId: resolvedStyleId,
    headingFont: sel.customFonts?.headingFont || fontPack.headingFont,
    bodyFont: sel.customFonts?.bodyFont || fontPack.bodyFont,
    captionFont: sel.customFonts?.captionFont || fontPack.captionFont,
    pageBg: sel.customColors?.pageBg || palette.pageBg,
    coverBg: sel.customColors?.coverBg || palette.coverBg,
    coverText: sel.customColors?.coverText || palette.coverText,
    textPrimary: sel.customColors?.textPrimary || palette.textPrimary,
    textMuted: sel.customColors?.textMuted || palette.textMuted,
    accent: sel.customColors?.accent || palette.accent,
    borderDefault: sel.customColors?.borderDefault || palette.borderDefault,
    defaultCornerRadiusIn,
    defaultBorderWidthIn,
    defaultIncludeCaptions: family.defaultIncludeCaptions,
    recommendedTemplateIds: family.recommendedTemplateIds,
  };
}

/** Suggested Blurb Photo Book page cutoffs (even counts aligned to Blurb binding tiers) */
export const BLURB_PAGE_CUTOFFS = [20, 40, 60, 80, 100, 120, 160, 200, 240] as const;
