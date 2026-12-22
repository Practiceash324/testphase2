export type SectionId = 'hero'|'about'|'expertise'|'services'|'training'|'tracking'|'caseStudies'|'testimonials'|'blog'|'cta';
export interface SectionSettings { id: SectionId; visible: boolean; order: number; variant: 'default'|'tinted'; designLocked: boolean; contentLocked: boolean }

const ids: SectionId[] = ['hero','about','expertise','services','training','tracking','caseStudies','testimonials','blog','cta'];
const tinted: SectionId[] = ['expertise','training','caseStudies','blog'];
export const homeSections: SectionSettings[] = ids.map((id, n) => ({
  id, order: n * 10, visible: true, variant: tinted.includes(id) ? 'tinted' : 'default', designLocked: false, contentLocked: false,
}));
export const visibleSections = (all: SectionSettings[]) => all.filter((s) => s.visible).sort((a, b) => a.order - b.order);
export const indexable = false; // set true at launch
