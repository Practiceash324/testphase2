/**
 * Section-level control contract (Master Prompt Section 7 & Phase 2 Item 5).
 * Separates content, configuration (visibility, order, variant, locks), and code.
 * Phase 4/5 Admin Dashboard will read/write these exact shapes from D1.
 */

export type ApprovedVariant = 'default' | 'compact' | 'split' | 'editorial';

export interface SectionControlMeta {
  /** Stable section identifier for ordering and admin control */
  readonly id: string;
  /** Human-readable section name shown in preview/admin controls */
  readonly label: string;
  /** Display sequence position */
  readonly order: number;
  /** Whether the section renders on the public page */
  readonly visible: boolean;
  /** Approved visual variant controlled by developers */
  readonly variant: ApprovedVariant;
  /** When true, layout/variant changes are blocked; content edits remain allowed */
  readonly designLocked: boolean;
  /** When true, text/media edits are blocked independently of designLocked */
  readonly contentLocked: boolean;
}

export interface SectionConfig<TContent> extends SectionControlMeta {
  readonly content: TContent;
}

export interface LinkAction {
  readonly label: string;
  readonly href: string;
}

export interface EditablePlaceholder {
  readonly isPlaceholder: true;
  readonly note: string;
}

export function sortVisibleSections<T extends SectionControlMeta>(
  sections: readonly T[],
): T[] {
  return sections
    .filter((section) => section.visible)
    .slice()
    .sort((a, b) => a.order - b.order);
}
