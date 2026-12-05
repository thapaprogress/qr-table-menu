import type { LanguageCode, MenuCategory, MenuItemRecord } from '../types';

export const LANGUAGE_OPTIONS: { code: LanguageCode; label: string; native: string }[] = [
  { code: 'en', label: 'English', native: 'EN' },
  { code: 'hi', label: 'Hindi', native: 'हिं' },
  { code: 'ne', label: 'Nepali', native: 'ने' },
];

export const UI_STRINGS: Record<
  LanguageCode,
  {
    menu: string;
    track: string;
    zone: string;
    pay: string;
    all: string;
    vegOnly: string;
    searchPlaceholder: string;
    add: string;
    customize: string;
    yourOrder: string;
    sendOrder: string;
    addToTab: string;
    soldOut: string;
    onlyLeft: string;
    needWaiter: string;
    noAppNoLogin: string;
    seats: string;
    waitlistTitle: string;
    joinWaitlist: string;
    categories: Record<MenuCategory, string>;
  }
> = {
  en: {
    menu: 'Menu',
    track: 'Track',
    zone: 'Zone',
    pay: 'Split & Pay',
    all: 'All',
    vegOnly: 'Veg only',
    searchPlaceholder: 'Search dishes...',
    add: 'Add',
    customize: 'Customize',
    yourOrder: 'Your order',
    sendOrder: 'Send order to kitchen',
    addToTab: 'Add to running tab',
    soldOut: 'Sold out',
    onlyLeft: 'left',
    needWaiter: 'Need a waiter?',
    noAppNoLogin: 'No app, no login',
    seats: 'seats',
    waitlistTitle: 'Live Table Waitlist',
    joinWaitlist: 'Join Waitlist',
    categories: {
      Starters: 'Starters',
      Mains: 'Mains',
      Desserts: 'Desserts',
      Drinks: 'Drinks',
    },
  },
  hi: {
    menu: 'मेनू',
    track: 'ट्रैक ऑर्डर',
    zone: 'गेस्ट ज़ोन',
    pay: 'बिल व भुगतान',
    all: 'सभी',
    vegOnly: 'केवल वेज',
    searchPlaceholder: 'डिश खोजें...',
    add: 'जोड़ें',
    customize: 'कस्टमाइज़',
    yourOrder: 'आपका ऑर्डर',
    sendOrder: 'किचन में ऑर्डर भेजें',
    addToTab: 'चलते बिल में जोड़ें',
    soldOut: 'उपलब्ध नहीं',
    onlyLeft: 'बचे',
    needWaiter: 'वेटर बुलाएँ?',
    noAppNoLogin: 'बिना ऐप, बिना लॉगिन',
    seats: 'सीटें',
    waitlistTitle: 'लाइव वेटलिस्ट',
    joinWaitlist: 'वेटलिस्ट में जुड़ें',
    categories: {
      Starters: 'स्टार्टर्स',
      Mains: 'मेन कोर्स',
      Desserts: 'मिठाइयाँ',
      Drinks: 'पेय पदार्थ',
    },
  },
  ne: {
    menu: 'मेनु',
    track: 'अर्डर ट्र्याक',
    zone: 'गेस्ट जोन',
    pay: 'बिल भुक्तानी',
    all: 'सबै',
    vegOnly: 'भेज मात्र',
    searchPlaceholder: 'परिकार खोज्नुहोस्...',
    add: 'थप्नुहोस्',
    customize: 'अनुकूलन',
    yourOrder: 'तपाईंको अर्डर',
    sendOrder: 'भान्सामा अर्डर पठाउनुहोस्',
    addToTab: 'चालु बिलमा थप्नुहोस्',
    soldOut: 'सकियो',
    onlyLeft: 'बाँकी',
    needWaiter: 'वेटर बोलाउनुहोस्?',
    noAppNoLogin: 'एप बिना, लगइन बिना',
    seats: 'सिट',
    waitlistTitle: 'लाइभ वेटलिस्ट',
    joinWaitlist: 'वेटलिस्टमा बस्नुहोस्',
    categories: {
      Starters: 'स्टार्टर्स',
      Mains: 'मुख्य परिकार',
      Desserts: 'मिठाई',
      Drinks: 'पेय पदार्थ',
    },
  },
};

export function getLocalizedDish(
  item: MenuItemRecord,
  lang: LanguageCode
): { name: string; description: string } {
  if (lang === 'en') {
    return { name: item.name, description: item.description };
  }
  const t = item.translations?.[lang];
  return {
    name: t?.name?.trim() || item.name,
    description: t?.description?.trim() || item.description,
  };
}
