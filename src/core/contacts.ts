export type Contact = { key: 'ambulance' | 'police' | 'fire' | 'homeFront' | 'parks' | 'any'; call: string; sms?: string };

/**
 * Voice numbers are the national ones. SMS lines: Home Front Command's is on gov.il; the other
 * three were found only on secondary sites (checked 2027-01-01). *3639 is on parks.org.il.
 */
export const EMERGENCY: Contact[] = [
  { key: 'ambulance', call: '101', sms: '052-7000101' },
  { key: 'police', call: '100', sms: '052-2020100' },
  { key: 'fire', call: '102', sms: '050-5960735' },
  { key: 'homeFront', call: '104', sms: '052-9104104' },
  { key: 'parks', call: '*3639' },
  { key: 'any', call: '112' },
];

/**
 * Army trip coordination, from idf.il's firing-zone map page (dated 26.01.22, read 2027-01-01).
 * 02-5305511 is listed there as Central Command's fax, so it is not offered as a phone number.
 * The second Central and North numbers are not on that page.
 */
export const COORDINATION: { area: 'south' | 'central' | 'north'; numbers: string[] }[] = [
  { area: 'south', numbers: ['08-9902926', '08-9902928'] },
  { area: 'central', numbers: ['02-5305042', '02-5305372'] },
  { area: 'north', numbers: ['073-348-3007', '04-6979007'] },
];

/** Digits the dialler accepts. */
export const dial = (number: string) => number.replace(/[^0-9*]/g, '').replace('*', '%2A');
