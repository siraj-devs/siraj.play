/**
 * Small blocklist for guest nicknames. Extend by adding normalized tokens
 * (lowercase Latin, or Arabic with diacritics/variants already collapsed).
 */
export const PROFANITY_WORDS: readonly string[] = [
  // English
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'bastard',
  'dick',
  'cunt',
  'nigger',
  'nigga',
  'faggot',
  'retard',
  'whore',
  'slut',
  // Arabic (normalized forms: no diacritics, ا for أ/إ/آ, ه for ة, ي for ى)
  'كس',
  'كسك',
  'شرموط',
  'شرموطة',
  'قحبة',
  'زب',
  'زبي',
  'طيز',
  'خول',
  'منيوك',
  'عرص',
  'ابن الكلب',
  'يا كلب',
];
