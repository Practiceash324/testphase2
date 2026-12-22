/**
 * Provisional visual directions awaiting user approval (Phase 2 Item 1).
 * Switch between these live at /preview/ without modifying component markup.
 */

export type ThemePresetId =
  | 'editorial-precision'
  | 'executive-serif'
  | 'sharp-technical';

export interface ThemeDirectionOption {
  readonly id: ThemePresetId;
  readonly code: string;
  readonly name: string;
  readonly rationale: string;
  readonly displayFont: string;
  readonly bodyFont: string;
  readonly monoFont: string;
  readonly canvasHex: string;
  readonly surfaceHex: string;
  readonly inkHex: string;
  readonly accentHex: string;
  readonly googleFontsHref: string;
}

export const DEFAULT_THEME_PRESET: ThemePresetId = 'editorial-precision';

export const DESIGN_OPTIONS: readonly ThemeDirectionOption[] = [
  {
    id: 'editorial-precision',
    code: 'Option A',
    name: 'Editorial Precision',
    rationale:
      'Crisp cool off-white canvas with slate-navy ink and focused cobalt action points. Balances performance marketing rigor with approachable educator clarity.',
    displayFont: 'Plus Jakarta Sans',
    bodyFont: 'DM Sans',
    monoFont: 'IBM Plex Mono',
    canvasHex: '#F7F8FA',
    surfaceHex: '#FFFFFF',
    inkHex: '#0F172A',
    accentHex: '#1E40AF',
    googleFontsHref:
      'https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@600;700&display=swap',
  },
  {
    id: 'executive-serif',
    code: 'Option B',
    name: 'Executive Serif',
    rationale:
      'Warm neutral paper tones paired with high-authority serif display headings and restrained forest-green accents. Ideal for senior consulting and corporate training.',
    displayFont: 'Fraunces',
    bodyFont: 'Plus Jakarta Sans',
    monoFont: 'IBM Plex Mono',
    canvasHex: '#F8F7F4',
    surfaceHex: '#FFFFFF',
    inkHex: '#1C1917',
    accentHex: '#14532D',
    googleFontsHref:
      'https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600;9..144,700&family=IBM+Plex+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap',
  },
  {
    id: 'sharp-technical',
    code: 'Option C',
    name: 'Sharp Technical',
    rationale:
      'Mist-grey architectural grid surfaces with obsidian ink and slate-teal focus accents. Appeals to analytics-minded marketers, founders, and technical learners.',
    displayFont: 'Bricolage Grotesque',
    bodyFont: 'Public Sans',
    monoFont: 'IBM Plex Mono',
    canvasHex: '#F4F6F8',
    surfaceHex: '#FFFFFF',
    inkHex: '#111827',
    accentHex: '#0F766E',
    googleFontsHref:
      'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@600;700&family=IBM+Plex+Mono:wght@400;500&family=Public+Sans:wght@400;500;600;700&display=swap',
  },
] as const;
