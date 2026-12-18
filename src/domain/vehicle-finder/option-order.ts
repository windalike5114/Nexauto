import type {VehicleOption} from '../vehicle';

export const POPULAR_FINDER_MAKES:readonly string[] = [
  'Toyota', 'Mazda', 'Ford', 'Mitsubishi', 'Honda', 'Suzuki', 'Holden', 'Nissan', 'Subaru',
];
export type FinderPopularOrder = 'alphabetical'|'listed';

const POPULAR_MODELS:Record<string,readonly string[]> = {
  AUDI: ['A3', 'A4', 'Q3', 'Q5', 'Q7'],
  BMW: ['1', '3', '5', 'X3', 'X5'],
  FORD: ['Everest', 'Focus', 'Mondeo', 'Ranger'],
  HOLDEN: ['Barina', 'Captiva 5', 'Captiva 7', 'Colorado', 'Commodore', 'Cruze'],
  HONDA: ['Civic', 'CR-V', 'Fit / Jazz', 'Odyssey'],
  HYUNDAI: ['i30', 'Kona', 'Santa Fe', 'Tucson'],
  ISUZU: ['Bighorn', 'D-Max', 'MU-X'],
  JEEP: ['Compass', 'Grand Cherokee', 'Wrangler'],
  KIA: ['Rio', 'Seltos', 'Sorento', 'Sportage', 'Stonic'],
  LANDROVER: ['Discovery', 'Discovery Sport', 'Freelander 2', 'Range Rover Sport'],
  LEXUS: ['CT', 'IS', 'NX', 'RX'],
  MAZDA: ['Axela / Mazda3', 'CX-5', 'Demio / Mazda2', 'Atenza / Mazda6'],
  MERCEDESBENZ: ['A-Class', 'C-Class', 'E-Class', 'GLC'],
  MG: ['MG 3', 'MG 4', 'HS', 'ZS'],
  MINI: ['Mini', 'Mini Clubman', 'Mini Cooper', 'Mini Countryman'],
  MITSUBISHI: ['ASX', 'Lancer', 'Outlander', 'Pajero', 'Triton'],
  NISSAN: ['Leaf', 'Note', 'Qashqai / Dualis', 'Tiida', 'X-Trail'],
  PEUGEOT: ['208', '308', '3008', '508'],
  RENAULT: ['Captur', 'Clio', 'Koleos', 'Megane'],
  SKODA: ['Fabia', 'Kodiaq', 'Octavia', 'Superb'],
  SSANGYONG: ['Actyon Sports', 'Korando', 'Musso', 'Rexton'],
  SUBARU: ['Forester', 'Impreza', 'Legacy', 'Outback', 'XV'],
  SUZUKI: ['Jimny', 'Swift', 'SX4', 'Vitara'],
  TESLA: ['Model 3', 'Model Y'],
  TOYOTA: ['Aqua', 'Corolla / Auris', 'Hilux', 'Prius', 'RAV4'],
  VOLKSWAGEN: ['Golf', 'Polo', 'Tiguan'],
  VOLVO: ['V40', 'V60', 'XC60', 'XC90'],
};

const ALPHABETICAL_ORDER = new Intl.Collator('en-NZ', {sensitivity:'base', numeric:true});
const optionKey = (value:string) => value.toUpperCase().replace(/[^A-Z0-9]/g, '');

export function popularFinderModels(makeName:string):readonly string[] {
  return POPULAR_MODELS[optionKey(makeName)] ?? [];
}

function isPopularOption(name:string, popularNames:readonly string[]) {
  const names = name.split('/').map(optionKey);
  return popularNames.some(popular => popular.split('/').some(alias => names.includes(optionKey(alias))));
}

export function groupFinderOptions(options:readonly VehicleOption[], popularNames:readonly string[] = [], sortAlphabetically=true,
  popularOrder:FinderPopularOrder='alphabetical') {
  const ordered = [...options];
  if (sortAlphabetically) {
    ordered.sort((left,right) => ALPHABETICAL_ORDER.compare(left.name,right.name) || ALPHABETICAL_ORDER.compare(left.id,right.id));
  }
  const popular=ordered.filter(option => isPopularOption(option.name,popularNames));
  if(popularOrder==='listed') {
    const rank=(option:VehicleOption)=>popularNames.findIndex(name=>isPopularOption(option.name,[name]));
    popular.sort((left,right)=>rank(left)-rank(right));
  }
  return {
    popular,
    other: ordered.filter(option => !isPopularOption(option.name,popularNames)),
  };
}
