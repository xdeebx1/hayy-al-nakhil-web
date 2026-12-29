// ملف بيانات واحد للأحياء والأنواع — أي تعديل هنا يظهر في المخطط واللعبة معًا
// الإحداثيات عالمية بالمتر على خريطة الجزيرة: x من -4860 إلى 4860، z من 5265 إلى -5265 (شمال = +z)

export const ISLAND = {
  width: 9720, depth: 10530,
  x0: -4860, z0: 5265,
  seaLevel: 0.05,
  peak: { x: 780, z: -855, h: 47.12 },
  spawn: { x: -1110, z: 2715 },
};

// أنواع المباني: مسقط تقريبي وارتفاع ودور في النسيج
export const TYPES = [
  { id: 'court',   ar: 'بيت فناء',    en: 'Courtyard house', w: [10, 14], d: [10, 14], h: [4, 7],   floors: [1, 2], note: '٦٠–٧٠٪ من السكني' },
  { id: 'street',  ar: 'بيت شارع',    en: 'Street house',    w: [8, 11],  d: [9, 13],  h: [10, 14], floors: [3, 4], note: 'واجهة الشوارع الرئيسية' },
  { id: 'arcade',  ar: 'بلوك بأروقة', en: 'Arcade block',    w: [8, 11],  d: [9, 13],  h: [12, 15], floors: [3, 4], note: 'السوق والشوارع التجارية' },
  { id: 'workshop',ar: 'ورشة / مخزن', en: 'Workshop',        w: [18, 30], d: [12, 20], h: [6, 9],   floors: [1, 2], note: 'الصناعة والميناء' },
  { id: 'civic',   ar: 'مبنى حكومي',  en: 'Civic',           w: [20, 26], d: [14, 18], h: [12, 16], floors: [3, 4], note: 'المركز — مبنى المساحة' },
  { id: 'mosque',  ar: 'جامع / مقام', en: 'Mosque',          w: [14, 18], d: [14, 18], h: [9, 12],  floors: [1, 2], note: 'كل حي واحد' },
  { id: 'market',  ar: 'قاعة سوق',    en: 'Market hall',     w: [24, 30], d: [16, 20], h: [8, 10],  floors: [1, 1], note: 'السوق' },
  { id: 'tower',   ar: 'برج ماء / فنار', en: 'Water tower',  w: [4, 6],   d: [4, 6],   h: [8, 30],  floors: [1, 1], note: 'الساحل والميناء' },
];

export const DISTRICTS = [
  {
    id: 'harbour', ar: 'المينا القديم', en: 'Old Harbour', color: '#c8763f',
    poly: [[-2150, 1300], [-820, 1280], [-760, 2020], [-1180, 2160], [-2050, 2080]],
    note: 'حول لسان البحيرة الغربي — أرصفة، مخازن، بيوت صيادين',
    mix: { court: 0.42, street: 0.22, workshop: 0.16, market: 0.08, civic: 0.06, mosque: 0.04, tower: 0.02 },
    heights: [1, 3],
  },
  {
    id: 'souk', ar: 'السوق والمركز', en: 'Souk & Centre', color: '#b8892f',
    poly: [[-2050, 2080], [-1180, 2160], [-760, 2020], [-620, 2560], [-1900, 2620]],
    note: 'شارع واحد طويل، أروقة، حوانيت، مبنى المساحة',
    mix: { arcade: 0.34, street: 0.26, market: 0.14, civic: 0.12, court: 0.08, mosque: 0.06 },
    heights: [2, 4],
  },
  {
    id: 'nakheel', ar: 'حيّ النخيل', en: 'Palm Quarter', color: '#3f7a52',
    poly: [[-1900, 2620], [-620, 2560], [-60, 2600], [-40, 3520], [-1860, 3560]],
    note: 'الحي السكني الأساسي — هنا نقطة البداية',
    mix: { court: 0.46, street: 0.28, arcade: 0.10, mosque: 0.06, civic: 0.04, market: 0.06 },
    heights: [2, 4],
  },
  {
    id: 'east', ar: 'الحيّ الشرقي', en: 'East Quarter', color: '#4a6f86',
    poly: [[-60, 2600], [980, 2560], [1780, 2640], [1720, 3480], [-40, 3520]],
    note: 'بيوت فناء ومساكن العاملين في المزارع',
    mix: { court: 0.58, street: 0.20, workshop: 0.10, mosque: 0.06, civic: 0.06 },
    heights: [1, 3],
  },
  {
    id: 'farms', ar: 'المزارع', en: 'Farmland', color: '#7d8c45',
    poly: [[-1500, 900], [400, 780], [1400, 900], [1500, -1400], [-200, -1500], [-1450, -900]],
    note: 'بساتين نخيل ومحاصيل على الهضبة الخضراء',
    mix: { court: 0.62, workshop: 0.18, market: 0.10, mosque: 0.06, tower: 0.04 },
    heights: [1, 2],
  },
  {
    id: 'hills', ar: 'التلال', en: 'The Hills', color: '#8a6f52',
    poly: [[-100, -1500], [1500, -1400], [2200, -700], [1900, 300], [700, 500], [-150, 100]],
    note: 'أعلى نقطة ٤٧٫١ م عند (٧٨٠، −٨٥٥)',
    mix: { court: 0.50, street: 0.18, workshop: 0.14, mosque: 0.08, civic: 0.06, tower: 0.04 },
    heights: [1, 3],
  },
  {
    id: 'port', ar: 'الميناء والصناعة', en: 'Port & Industry', color: '#7a5b7d',
    poly: [[-700, -2900], [900, -2850], [1300, -3700], [400, -4300], [-600, -4000]],
    note: 'رصيف عميق، ورش، مخازن، محطة تحلية',
    mix: { workshop: 0.54, civic: 0.14, street: 0.12, tower: 0.10, court: 0.06, market: 0.04 },
    heights: [1, 2],
  },
  {
    id: 'coast', ar: 'الشريط الساحلي', en: 'Coast Strip', color: '#4d8f92',
    poly: [[-2900, 1200], [-2200, 900], [-1900, -200], [-2100, -1500], [-2800, -1300], [-3100, 100]],
    note: 'شط رملي، عرايش، نخيل بحري',
    mix: { court: 0.66, market: 0.12, mosque: 0.08, workshop: 0.08, tower: 0.06 },
    heights: [1, 2],
  },
];

// شرايين وطرق فرعية (مقترحة)
export const ARTERIALS = [
  { name: 'شريان الساحل', pts: [[-2450, 1500], [-1500, 1500], [-1100, 1900], [-900, 2300], [-950, 2900], [-900, 3400]] },
  { name: 'شريان الجنوب', pts: [[-950, 2900], [-800, 1500], [-700, 700], [-500, -400], [300, -900], [900, -1600], [700, -2900]] },
  { name: 'شريان الشرق', pts: [[-900, 2950], [200, 2950], [1200, 2950], [1600, 2700]] },
];

export const SECONDARY = [
  [[-1800, 2400], [-1000, 2350], [-300, 2400]],
  [[-1750, 3050], [-950, 3050], [-300, 3080]],
  [[-1700, 1750], [-1000, 1750], [-880, 2000]],
  [[200, 2650], [900, 2650], [1500, 2700]],
  [[-1300, 700], [-400, 600], [600, 700], [1350, 850]],
  [[-1200, -400], [-300, -500], [800, -600], [1600, -600]],
  [[-500, -2900], [-500, -3700]],
  [[400, -2900], [500, -3800]],
];

// مساعدة: أي حي تقع فيه نقطة
export function districtAt(x, z) {
  for (const d of DISTRICTS) {
    let inside = false;
    const p = d.poly;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const [xi, zi] = p[i], [xj, zj] = p[j];
      if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
    }
    if (inside) return d;
  }
  return null;
}

// مساعدة: اختيار نوع بناء حسب مزيج الحي
export function pickType(district, r) {
  if (!district) return 'court';
  let acc = 0;
  for (const [k, w] of Object.entries(district.mix)) {
    acc += w;
    if (r <= acc) return k;
  }
  return Object.keys(district.mix)[0];
}
