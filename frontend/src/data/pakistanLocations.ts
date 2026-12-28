export interface PakistanCityPreset {
  name: string;
  latitude: number;
  longitude: number;
}

export interface PakistanProvinceGroup {
  id: string;
  name: string;
  cities: PakistanCityPreset[];
}

/** Geographic center of Pakistan used for initial country-wide map overview. */
export const PAKISTAN_OVERVIEW_CENTER: [number, number] = [30.3753, 69.3451];
export const PAKISTAN_OVERVIEW_ZOOM = 5;

export const PAKISTAN_PROVINCES: PakistanProvinceGroup[] = [
  {
    id: 'punjab',
    name: 'Punjab',
    cities: [
      { name: 'Lahore', latitude: 31.5204, longitude: 74.3587 },
      { name: 'Rawalpindi', latitude: 33.5651, longitude: 73.0169 },
      { name: 'Faisalabad', latitude: 31.4504, longitude: 73.135 },
      { name: 'Multan', latitude: 30.1575, longitude: 71.5249 },
      { name: 'Gujranwala', latitude: 32.1877, longitude: 74.1945 },
      { name: 'Sargodha', latitude: 32.0836, longitude: 72.6711 },
      { name: 'Sialkot', latitude: 32.4945, longitude: 74.5229 },
      { name: 'Bahawalpur', latitude: 29.3956, longitude: 71.6836 },
      { name: 'Rahim Yar Khan', latitude: 28.4212, longitude: 70.2989 },
    ],
  },
  {
    id: 'sindh',
    name: 'Sindh',
    cities: [
      { name: 'Karachi', latitude: 24.8607, longitude: 67.0011 },
      { name: 'Hyderabad', latitude: 25.396, longitude: 68.3578 },
      { name: 'Sukkur', latitude: 27.7052, longitude: 68.8574 },
      { name: 'Larkana', latitude: 27.559, longitude: 68.212 },
      { name: 'Nawabshah', latitude: 26.2442, longitude: 68.41 },
    ],
  },
  {
    id: 'kp',
    name: 'Khyber Pakhtunkhwa',
    cities: [
      { name: 'Peshawar', latitude: 34.0151, longitude: 71.5249 },
      { name: 'Mardan', latitude: 34.1986, longitude: 72.0404 },
      { name: 'Abbottabad', latitude: 34.1688, longitude: 73.2215 },
      { name: 'Mingora (Swat)', latitude: 34.7717, longitude: 72.3602 },
      { name: 'Dera Ismail Khan', latitude: 31.8326, longitude: 70.9024 },
    ],
  },
  {
    id: 'balochistan',
    name: 'Balochistan',
    cities: [
      { name: 'Quetta', latitude: 30.1798, longitude: 66.975 },
      { name: 'Gwadar', latitude: 25.1264, longitude: 62.3225 },
      { name: 'Turbat', latitude: 26.0082, longitude: 63.0383 },
      { name: 'Khuzdar', latitude: 27.812, longitude: 66.6177 },
    ],
  },
  {
    id: 'ict',
    name: 'Islamabad Capital Territory',
    cities: [{ name: 'Islamabad', latitude: 33.6844, longitude: 73.0479 }],
  },
  {
    id: 'gb',
    name: 'Gilgit-Baltistan',
    cities: [
      { name: 'Gilgit', latitude: 35.9208, longitude: 74.3144 },
      { name: 'Skardu', latitude: 35.2979, longitude: 75.6337 },
    ],
  },
  {
    id: 'ajk',
    name: 'Azad Jammu & Kashmir',
    cities: [
      { name: 'Muzaffarabad', latitude: 34.37, longitude: 73.4711 },
      { name: 'Mirpur', latitude: 33.1484, longitude: 73.7518 },
    ],
  },
];
