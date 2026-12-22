import { useEffect, useState } from 'react';
import {
  DEFAULT_THEME_PRESET,
  DESIGN_OPTIONS,
  type ThemePresetId,
} from '../../data/design-options';

interface WireframeRow {
  id: string;
  label: string;
  order: number;
  visible: boolean;
  designLocked: boolean;
  contentLocked: boolean;
}

const INITIAL_WIREFRAME: WireframeRow[] = [
  { id: 'hero', label: 'Hero + Verified Metrics Strip', order: 10, visible: true, designLocked: false, contentLocked: false },
  { id: 'about', label: 'About Ashish Mishra', order: 20, visible: true, designLocked: false, contentLocked: false },
  { id: 'expertise', label: 'Areas of Expertise (16 skills)', order: 30, visible: true, designLocked: false, contentLocked: false },
  { id: 'services', label: 'Services (Asymmetric Bento)', order: 40, visible: true, designLocked: false, contentLocked: false },
  { id: 'training', label: 'Training & Workshops', order: 50, visible: true, designLocked: false, contentLocked: false },
  { id: 'tracking', label: 'Measurement Layers (01–04)', order: 60, visible: true, designLocked: false, contentLocked: false },
  { id: 'case-studies', label: 'Case Studies (Placeholder slots)', order: 70, visible: true, designLocked: false, contentLocked: false },
  { id: 'testimonials', label: 'Testimonials (Placeholder slots)', order: 80, visible: true, designLocked: false, contentLocked: false },
  { id: 'blog-previews', label: 'Blog Previews (Hybrid MDX / D1)', order: 90, visible: true, designLocked: false, contentLocked: false },
  { id: 'cta', label: 'Primary Call to Action', order: 100, visible: true, designLocked: false, contentLocked: false },
];

export default function DesignPreviewControls() {
  const [activePreset, setActivePreset] = useState<ThemePresetId>(DEFAULT_THEME_PRESET);
  const [sections, setSections] = useState<WireframeRow[]>(INITIAL_WIREFRAME);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('am_provisional_theme') as ThemePresetId | null;
      if (saved && DESIGN_OPTIONS.some((o) => o.id === saved)) {
        setActivePreset(saved);
      }
    } catch {
      /* Ignore storage access errors */
    }
  }, []);

  const applyPreset = (id: ThemePresetId) => {
    setActivePreset(id);
    document.documentElement.setAttribute('data-theme-preset', id);
    const chosen = DESIGN_OPTIONS.find((opt) => opt.id === id);
    const linkEl = document.getElementById('provisional-theme-fonts');
    if (chosen && linkEl) {
      linkEl.setAttribute('href', chosen.googleFontsHref);
    }
    try {
      localStorage.setItem('am_provisional_theme', id);
    } catch {
      /* Ignore storage errors */
    }
  };

  const toggleSectionField = (
    id: string,
    field: 'visible' | 'designLocked' | 'contentLocked',
  ) => {
    setSections((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [field]: !row[field] } : row)),
    );
  };

  return (
    <div className="space-y-12">
      <section aria-labelledby="theme-picker-heading">
        <h2 id="theme-picker-heading" className="text-xl font-bold text-[var(--color-text)]">
          1. Compare Provisional Typography &amp; Colour Options
        </h2>
        <p className="mt-2 max-w-2xl text-sm text-[var(--color-text-muted)]">
          Select an option below to preview it live across this page and all 20
          public routes. Selection saves in your browser only — no code is
          finalized until you approve a direction.
        </p>

        <div className="mt-6 grid gap-5 lg:grid-cols-3">
          {DESIGN_OPTIONS.map((option) => {
            const isSelected = activePreset === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => applyPreset(option.id)}
                aria-pressed={isSelected}
                className="surface-card flex flex-col justify-between p-6 text-left transition-colors"
                style={{
                  borderColor: isSelected ? 'var(--color-accent)' : 'var(--color-border)',
                  backgroundColor: isSelected ? 'var(--color-accent-soft)' : 'var(--color-surface)',
                }}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-[var(--color-text-subtle)]">
                    <span>{option.code}</span>
                    <span className="font-semibold text-[var(--color-accent)]">
                      {isSelected ? 'Active preview' : 'Preview'}
                    </span>
                  </div>
                  <h3 className="mt-2 text-lg font-bold text-[var(--color-text)]">
                    {option.name}
                  </h3>
                  <p className="mt-2 text-sm text-[var(--color-text-muted)]">
                    {option.rationale}
                  </p>
                </div>

                <div className="mt-5 space-y-3 border-t border-[var(--color-border)] pt-4">
                  <div className="text-xs text-[var(--color-text-subtle)]">
                    Display: <strong className="text-[var(--color-text)]">{option.displayFont}</strong>
                    {' · '}
                    Body: <strong className="text-[var(--color-text)]">{option.bodyFont}</strong>
                  </div>
                  <div className="flex items-center gap-2" aria-label={`${option.name} colour swatches`}>
                    {[option.canvasHex, option.surfaceHex, option.inkHex, option.accentHex].map((hex) => (
                      <span
                        key={hex}
                        title={hex}
                        className="h-6 w-6 rounded-[var(--radius-sm)] border border-[var(--color-border-strong)]"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="wireframe-heading">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="wireframe-heading" className="text-xl font-bold text-[var(--color-text)]">
              2. Section Hierarchy &amp; Admin Control Contract Preview
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-[var(--color-text-muted)]">
              Interactive simulator showing how Phase 4/5 admin controls manage
              visibility, design locks, and content locks independently without
              allowing arbitrary code edits.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSections(INITIAL_WIREFRAME)}
            className="btn-secondary"
          >
            Reset Defaults
          </button>
        </div>

        <div className="surface-card mt-5 overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead className="border-b border-[var(--color-border)] bg-[var(--color-surface-subtle)] text-xs text-[var(--color-text-subtle)]">
              <tr>
                <th className="px-4 py-3 font-semibold">Order</th>
                <th className="px-4 py-3 font-semibold">Section</th>
                <th className="px-4 py-3 font-semibold">Visibility</th>
                <th className="px-4 py-3 font-semibold">Design Lock</th>
                <th className="px-4 py-3 font-semibold">Content Lock</th>
                <th className="px-4 py-3 font-semibold">Edit Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {sections.map((row) => {
                const editStatus = !row.visible
                  ? 'Hidden on site'
                  : row.contentLocked
                    ? 'Content blocked'
                    : row.designLocked
                      ? 'Content editable · Layout locked'
                      : 'Fully editable';
                return (
                  <tr key={row.id}>
                    <td className="px-4 py-3 font-mono text-xs text-[var(--color-text-subtle)] tabular-nums">
                      {row.order}
                    </td>
                    <td className="px-4 py-3 font-medium text-[var(--color-text)]">
                      {row.label}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleSectionField(row.id, 'visible')}
                        className="rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] px-2.5 py-1 text-xs font-medium text-[var(--color-text)] hover:bg-[var(--color-surface-subtle)]"
                      >
                        {row.visible ? 'Visible' : 'Hidden'}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleSectionField(row.id, 'designLocked')}
                        className="rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] px-2.5 py-1 text-xs font-medium text-[var(--color-text)] hover:bg-[var(--color-surface-subtle)]"
                      >
                        {row.designLocked ? 'Locked' : 'Unlocked'}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleSectionField(row.id, 'contentLocked')}
                        className="rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] px-2.5 py-1 text-xs font-medium text-[var(--color-text)] hover:bg-[var(--color-surface-subtle)]"
                      >
                        {row.contentLocked ? 'Locked' : 'Unlocked'}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--color-text-muted)]">
                      {editStatus}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
