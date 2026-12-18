import type { ConnectorGuideMapping, InstallationGuideRepository } from '../../domain/installation-guides';

// User confirmed on 2026-11-08: front_connector and supplied photo/guide numbers use the same numbering.
// 16B is guide 16; the twin-piece photo is guide 09. Rear tutorials are not published.
const FRONT_CODES = [
  ['1', '01'], ['2', '02'], ['3', '03'], ['4', '04'], ['5', '05'], ['6', '06'],
  ['7', '07'], ['8', '08'], ['9', '09'], ['10'], ['11'], ['12'], ['13'],
  ['14', '014'], ['15'], ['16', '16B'], ['17', '017'],
];
const mappings: ConnectorGuideMapping[] = FRONT_CODES.map((codes, index) => ({
  topic: { id: `wipers/adapter-${String(index + 1).padStart(2, '0')}`, category: 'wipers', position: 'front' }, codes,
}));

export function makeInstallationGuideRepository(): InstallationGuideRepository {
  return {
    async mappings(category, position) {
      return mappings.filter(mapping => mapping.topic.category === category && mapping.topic.position === position)
        .map(mapping => ({ topic: { ...mapping.topic }, codes: [...mapping.codes] }));
    },
  };
}
