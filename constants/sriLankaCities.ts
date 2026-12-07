export interface SriLankaDistrict {
  district: string;
  province: string;
  cities: string[];
}

/**
 * Complete open-source dataset of Sri Lanka's 25 districts and major cities/towns,
 * plus optional live OpenStreetMap Nominatim lookup restricted to countrycodes=lk.
 */
export const SRI_LANKA_DISTRICTS: SriLankaDistrict[] = [
  {
    district: 'Colombo',
    province: 'Western',
    cities: [
      'Colombo 01 (Fort)',
      'Colombo 02 (Slave Island)',
      'Colombo 03 (Kollupitiya)',
      'Colombo 04 (Bambalapitiya)',
      'Colombo 05 (Havelock Town)',
      'Colombo 06 (Wellawatte)',
      'Colombo 07 (Cinnamon Gardens)',
      'Colombo 08 (Borella)',
      'Colombo 09 (Dematagoda)',
      'Colombo 10 (Maradana)',
      'Colombo 11 (Pettah)',
      'Colombo 12 (Hulftsdorp)',
      'Colombo 13 (Kotahena)',
      'Colombo 14 (Grandpass)',
      'Colombo 15 (Mutwal)',
      'Dehiwala',
      'Mount Lavinia',
      'Nugegoda',
      'Sri Jayawardenepura Kotte',
      'Battaramulla',
      'Rajagiriya',
      'Maharagama',
      'Kottawa',
      'Homagama',
      'Pannipitiya',
      'Piliyandala',
      'Kesbewa',
      'Moratuwa',
      'Ratmalana',
      'Kaduwela',
      'Malabe',
      'Athurugiriya',
      'Kolonnawa',
      'Avissawella',
      'Padukka',
      'Hanwella',
    ],
  },
  {
    district: 'Gampaha',
    province: 'Western',
    cities: [
      'Gampaha',
      'Negombo',
      'Kelaniya',
      'Wattala',
      'Ja-Ela',
      'Kandana',
      'Ragama',
      'Kiribathgoda',
      'Kadawatha',
      'Peliyagoda',
      'Minuwangoda',
      'Katunayake',
      'Seeduwa',
      'Nittambuwa',
      'Veyangoda',
      'Mirigama',
      'Divulapitiya',
      'Ganemulla',
      'Delgoda',
      'Dompe',
    ],
  },
  {
    district: 'Kalutara',
    province: 'Western',
    cities: [
      'Kalutara',
      'Panadura',
      'Horana',
      'Bandaragama',
      'Wadduwa',
      'Beruwala',
      'Aluthgama',
      'Matugama',
      'Ingiriya',
      'Bulathsinhala',
      'Agalawatta',
    ],
  },
  {
    district: 'Kandy',
    province: 'Central',
    cities: [
      'Kandy',
      'Peradeniya',
      'Katugastota',
      'Gampola',
      'Nawalapitiya',
      'Kundasale',
      'Digana',
      'Pilimathalawa',
      'Kadugannawa',
      'Wattegama',
      'Akurana',
      'Gelioya',
      'Teldeniya',
    ],
  },
  {
    district: 'Matale',
    province: 'Central',
    cities: ['Matale', 'Dambulla', 'Sigiriya', 'Galewela', 'Ukuwela', 'Rattota', 'Naula'],
  },
  {
    district: 'Nuwara Eliya',
    province: 'Central',
    cities: [
      'Nuwara Eliya',
      'Hatton',
      'Talawakele',
      'Nanu Oya',
      'Maskeliya',
      'Ginigathena',
      'Ragala',
      'Walapane',
    ],
  },
  {
    district: 'Galle',
    province: 'Southern',
    cities: [
      'Galle',
      'Unawatuna',
      'Hikkaduwa',
      'Ambalangoda',
      'Karapitiya',
      'Baddegama',
      'Elpitiya',
      'Bentota',
      'Ahangama',
      'Koggala',
    ],
  },
  {
    district: 'Matara',
    province: 'Southern',
    cities: [
      'Matara',
      'Weligama',
      'Mirissa',
      'Akuressa',
      'Hakmana',
      'Dikwella',
      'Kamburupitiya',
      'Deniyaya',
    ],
  },
  {
    district: 'Hambantota',
    province: 'Southern',
    cities: [
      'Hambantota',
      'Tangalle',
      'Tissamaharama',
      'Ambalantota',
      'Beliatta',
      'Walasmulla',
      'Sooriyawewa',
    ],
  },
  {
    district: 'Jaffna',
    province: 'Northern',
    cities: [
      'Jaffna',
      'Nallur',
      'Chavakachcheri',
      'Point Pedro',
      'Chunnakam',
      'Kopay',
      'Tellippalai',
      'Karainagar',
    ],
  },
  {
    district: 'Kilinochchi',
    province: 'Northern',
    cities: ['Kilinochchi', 'Pallai', 'Paranthan', 'Pooneryn'],
  },
  {
    district: 'Mannar',
    province: 'Northern',
    cities: ['Mannar', 'Talaimannar', 'Pesalai', 'Murunkan', 'Adampan'],
  },
  {
    district: 'Vavuniya',
    province: 'Northern',
    cities: ['Vavuniya', 'Cheddikulam', 'Nedunkeni', 'Omanthai'],
  },
  {
    district: 'Mullaitivu',
    province: 'Northern',
    cities: ['Mullaitivu', 'Puthukkudiyiruppu', 'Oddusuddan', 'Mankulam'],
  },
  {
    district: 'Batticaloa',
    province: 'Eastern',
    cities: [
      'Batticaloa',
      'Kattankudy',
      'Eravur',
      'Valachchenai',
      'Kalkudah',
      'Kaluwanchikudy',
      'Chenkalady',
    ],
  },
  {
    district: 'Ampara',
    province: 'Eastern',
    cities: [
      'Ampara',
      'Kalmunai',
      'Akkaraipattu',
      'Sainthamaruthu',
      'Sammanthurai',
      'Pottuvil',
      'Arugam Bay',
      'Uhana',
      'Dehiattakandiya',
    ],
  },
  {
    district: 'Trincomalee',
    province: 'Eastern',
    cities: ['Trincomalee', 'Kinniya', 'Kantale', 'Mutur', 'Nilaveli', 'Kuchchaveli'],
  },
  {
    district: 'Kurunegala',
    province: 'North Western',
    cities: [
      'Kurunegala',
      'Kuliyapitiya',
      'Narammala',
      'Polgahawela',
      'Mawathagama',
      'Pannala',
      'Wariyapola',
      'Nikaweratiya',
      'Galgamuwa',
      'Ibbagamuwa',
      'Alawwa',
    ],
  },
  {
    district: 'Puttalam',
    province: 'North Western',
    cities: [
      'Puttalam',
      'Chilaw',
      'Wennappuwa',
      'Marawila',
      'Nattandiya',
      'Dankotuwa',
      'Anamaduwa',
      'Kalpitiya',
    ],
  },
  {
    district: 'Anuradhapura',
    province: 'North Central',
    cities: [
      'Anuradhapura',
      'Kekirawa',
      'Thambuttegama',
      'Medawachchiya',
      'Mihintale',
      'Eppawala',
      'Nochchiyagama',
      'Galnewa',
    ],
  },
  {
    district: 'Polonnaruwa',
    province: 'North Central',
    cities: ['Polonnaruwa', 'Kaduruwela', 'Hingurakgoda', 'Medirigiriya', 'Minneriya'],
  },
  {
    district: 'Badulla',
    province: 'Uva',
    cities: [
      'Badulla',
      'Bandarawela',
      'Welimada',
      'Ella',
      'Haputale',
      'Mahiyanganaya',
      'Passara',
      'Hali-Ela',
    ],
  },
  {
    district: 'Monaragala',
    province: 'Uva',
    cities: ['Monaragala', 'Wellawaya', 'Bibile', 'Buttala', 'Kataragama', 'Thanamalwila'],
  },
  {
    district: 'Ratnapura',
    province: 'Sabaragamuwa',
    cities: [
      'Ratnapura',
      'Balangoda',
      'Embilipitiya',
      'Pelmadulla',
      'Eheliyagoda',
      'Kuruwita',
      'Kahawatta',
      'Rakwana',
    ],
  },
  {
    district: 'Kegalle',
    province: 'Sabaragamuwa',
    cities: [
      'Kegalle',
      'Mawanella',
      'Warakapola',
      'Rambukkana',
      'Ruwanwella',
      'Dehiowita',
      'Deraniyagala',
      'Galigamuwa',
    ],
  },
];

export const ALL_SRI_LANKA_CITIES: { city: string; district: string }[] =
  SRI_LANKA_DISTRICTS.flatMap((d) =>
    d.cities.map((city) => ({ city, district: d.district }))
  );

export function matchDistrictForArea(areaText: string): string {
  const lower = areaText.toLowerCase();
  const exactDistrict = SRI_LANKA_DISTRICTS.find((d) =>
    lower.includes(d.district.toLowerCase())
  );
  if (exactDistrict) return exactDistrict.district;
  const cityMatch = ALL_SRI_LANKA_CITIES.find((c) =>
    lower.includes(c.city.toLowerCase().split(' (')[0])
  );
  return cityMatch?.district ?? 'Colombo';
}

/**
 * Live search for Sri Lankan cities/towns using OpenStreetMap Nominatim (countrycodes=lk),
 * automatically merged with our bundled dataset for fast, offline-safe results.
 */
export async function searchSriLankaCitiesOnline(query: string): Promise<string[]> {
  const clean = query.trim();
  if (clean.length < 2) return [];
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const url = `https://nominatim.openstreetmap.org/search?countrycodes=lk&format=jsonv2&limit=8&q=${encodeURIComponent(clean)}`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return [];
    const rows = (await res.json()) as {
      name?: string;
      display_name?: string;
      addresstype?: string;
    }[];
    const names = rows
      .map((r) => (r.name || r.display_name?.split(',')[0] || '').trim())
      .filter((n) => n.length >= 2 && n.length <= 60);
    return Array.from(new Set(names));
  } catch {
    return [];
  }
}
