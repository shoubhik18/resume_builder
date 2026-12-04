import type { BuilderResume, SectionKey } from '@/types/resume';

/** Internal custom section. Never shown in the editor, preview, or PDF. */
export const BUILDER_LAYOUT_SECTION_ID = '__builder-layout__';

const STRUCTURAL_KEYS = new Set<string>([
  'personal',
  'summary',
  'experience',
  'internships',
  'education',
  'projects',
  'skills',
  'certifications',
  'languages',
  'achievements',
  'interests',
  'references',
]);

export interface BuilderLayoutRecord {
  source: 'builder';
  sectionOrder: string[];
  hiddenSections: string[];
  sectionTitles: Record<string, string>;
}

export function isBuilderLayoutSection(section: { id?: string } | null | undefined): boolean {
  return section?.id === BUILDER_LAYOUT_SECTION_ID;
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
}

function titleMap(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const titles: Record<string, string> = {};
  for (const [key, title] of Object.entries(value as Record<string, unknown>)) {
    if (typeof title === 'string' && title.trim()) titles[key] = title;
  }
  return titles;
}

export function parseBuilderLayoutContent(content: unknown): BuilderLayoutRecord | null {
  if (typeof content !== 'string' || !content.trim()) return null;
  try {
    const parsed = JSON.parse(content) as Partial<BuilderLayoutRecord>;
    if (parsed?.source !== 'builder') return null;
    const sectionOrder = stringList(parsed.sectionOrder);
    if (sectionOrder.length === 0) return null;
    return {
      source: 'builder',
      sectionOrder,
      hiddenSections: stringList(parsed.hiddenSections),
      sectionTitles: titleMap(parsed.sectionTitles),
    };
  } catch {
    return null;
  }
}

/**
 * Keep a user-saved order. Do not reinsert default sections the user removed.
 * Append custom section ids that exist on the resume but are missing from the saved order.
 */
export function sanitizeSectionOrder(candidate: string[], customIds: string[]): SectionKey[] {
  const extras = new Set(customIds.filter((id) => id && id !== BUILDER_LAYOUT_SECTION_ID));
  const seen = new Set<string>();
  const order: string[] = [];
  for (const key of candidate) {
    if (!key || key === BUILDER_LAYOUT_SECTION_ID || seen.has(key)) continue;
    const customLike =
      key.startsWith('custom-') || key === 'leadership' || key === 'volunteer' || key === 'publications';
    if (!STRUCTURAL_KEYS.has(key) && !extras.has(key) && !customLike) continue;
    seen.add(key);
    order.push(key);
  }
  for (const id of extras) {
    if (!seen.has(id)) {
      seen.add(id);
      order.push(id);
    }
  }
  if (!seen.has('personal')) order.unshift('personal');
  return order;
}

export function resolveSectionOrder(
  layout: BuilderLayoutRecord | null | undefined,
  fallback: SectionKey[],
  customIds: string[],
  detectedOrder?: string[] | null
): SectionKey[] {
  const candidate =
    (layout?.sectionOrder && layout.sectionOrder.length > 0)
      ? layout.sectionOrder
      : (Array.isArray(detectedOrder) && detectedOrder.length > 0)
        ? detectedOrder
        : null;
  if (!candidate) return fallback;
  const order = sanitizeSectionOrder(candidate, customIds);
  return order.length > 0 ? order : fallback;
}

export function builderLayoutSection(resume: Pick<BuilderResume, 'sectionOrder' | 'hiddenSections' | 'sectionTitles'>): {
  id: string;
  title: string;
  content: string;
  items: string[];
} {
  const record: BuilderLayoutRecord = {
    source: 'builder',
    sectionOrder: resume.sectionOrder || [],
    hiddenSections: resume.hiddenSections || [],
    sectionTitles: resume.sectionTitles || {},
  };
  return {
    id: BUILDER_LAYOUT_SECTION_ID,
    title: 'Builder layout',
    content: JSON.stringify(record),
    items: [],
  };
}

/** Keep the editor's section layout when a collection reload rebuilds the resume. */
export function mergeBuilderLayout<T extends Pick<BuilderResume, 'sectionOrder' | 'hiddenSections' | 'sectionTitles'>>(
  server: T,
  snapshot: T
): T {
  return {
    ...server,
    sectionOrder: snapshot.sectionOrder?.length ? snapshot.sectionOrder : server.sectionOrder,
    hiddenSections: snapshot.hiddenSections ?? server.hiddenSections,
    sectionTitles: snapshot.sectionTitles ?? server.sectionTitles,
  };
}
