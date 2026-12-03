import type { AppLanguage } from '@/lib/customerPrefs';

export interface LegalSection {
  title: string;
  body: string;
}

const TERMS_BY_LANG: Record<AppLanguage, LegalSection[]> = {
  en: [
    {
      title: '1. Marketplace & Booking Modes',
      body: 'බාස් connects homeowners and businesses across Sri Lanka with independent verified tradespeople. You can book a specific professional directly via Direct Booking or broadcast an Open Gig (Standard, Urgent, or ASAP priority) and edit or pause open gigs anytime.',
    },
    {
      title: '2. Transparent Pricing & In-Chat Approvals',
      body: 'Professionals list clear hourly rates in LKR. Partial hours worked beyond full hours are billed proportionally at 50% of the hourly rate. Any counter-offers, travel adjustments, or extra material requests appear inside job chat for your explicit approval before billing.',
    },
    {
      title: '3. Payments, Cash & Receipts',
      body: 'Approved bookings are settled via saved Card (Stripe) or Cash on Completion—offline bank transfers are not supported. When paying in Cash, settle the final LKR total directly with your pro once work finishes and both parties confirm completion. Downloadable PDF receipts are stored in Bookings and Chat.',
    },
    {
      title: '4. Cancellations & Rescheduling',
      body: 'You can cancel an upcoming booking prior to work starting from Booking Details. If a professional cancels an accepted job, you will be notified immediately with the stated reason and can rebook another verified pro right away.',
    },
    {
      title: '5. Chat Safety, Moderation & Conduct',
      body: 'Customers must provide safe access to the service area and accurate issue descriptions. For community safety, conversations may be reported using the in-chat Info (i) button; authorized බාස් moderators may inspect reported chat logs to resolve disputes or enforce safety rules against harassment, spam, or off-platform payment evasion.',
    },
  ],
  si: [
    {
      title: '1. වෙළඳපොළ සහ වෙන්කරවා ගැනීමේ ක්‍රම',
      body: 'බාස් ශ්‍රී ලංකාව පුරා සිටින නිවාස හිමියන් සහ ව්‍යාපාර සත්‍යාපිත සේවා ශිල්පීන් සමඟ සම්බන්ධ කරයි. ඔබට ශිල්පියෙකු සෘජුවම වෙන්කරවා ගැනීමට හෝ විවෘත Gig එකක් (Standard, Urgent හෝ ASAP) පළ කර ඕනෑම වේලාවක සංස්කරණය කිරීමට හෝ තාවකාලිකව අක්‍රිය කිරීමට හැකිය.',
    },
    {
      title: '2. විනිවිද පෙනෙන මිල ගණන් සහ Chat අනුමැතිය',
      body: 'ශිල්පීන් පැයක ගාස්තු LKR වලින් පැහැදිලිව දක්වයි. සම්පූර්ණ පැය ගණනට අමතරව වැඩ කළ අර්ධ පැය පැය ගාස්තුවෙන් 50% ක අනුපාතයකින් ගණනය කෙරේ. අමතර ද්‍රව්‍ය හෝ මිල වෙනස් කිරීම් බිල් කිරීමට පෙර ඔබේ අනුමැතිය සඳහා Chat තුළ පෙන්වනු ලැබේ.',
    },
    {
      title: '3. ගෙවීම්, මුදල් (Cash) සහ රිසිට්පත්',
      body: 'අනුමත රැකියා සඳහා සුරකින ලද කාඩ්පතකින් (Stripe) හෝ වැඩ අවසානයේ Cash මගින් ගෙවිය හැකිය—බැංකු හුවමාරු භාවිත නොවේ. Cash මගින් ගෙවීමේදී වැඩ අවසන් වී දෙපාර්ශවයම තහවුරු කළ පසු සම්පූර්ණ LKR මුදල ශිල්පියාට ගෙවන්න. PDF රිසිට්පත් Bookings සහ Chat තුළ ලබා ගත හැක.',
    },
    {
      title: '4. අවලංගු කිරීම් සහ නැවත වෙන්කරවා ගැනීම්',
      body: 'වැඩ ආරම්භ කිරීමට පෙර Booking Details වෙතින් ඉදිරි වෙන්කරවා ගැනීමක් අවලංගු කළ හැකිය. ශිල්පියෙකු රැකියාවක් අවලංගු කළහොත් හේතුව සමඟ ඔබට වහාම දැනුම් දෙන අතර වෙනත් සත්‍යාපිත ශිල්පියෙකු වහාම වෙන්කරවා ගත හැක.',
    },
    {
      title: '5. Chat ආරක්ෂාව, නියාමනය සහ විනය',
      body: 'පාරිභෝගිකයන් ආරක්ෂිත සේවා පරිසරයක් සහ නිවැරදි තොරතුරු සැපයිය යුතුය. ආරක්ෂාව සඳහා Chat හි Info (i) බොත්තම හරහා පණිවිඩ වාර්තා කළ හැකි අතර, වාර්තා වූ සංවාද බාස් නියාමකයන්ට පරීක්ෂා කළ හැකිය. අයථා හැසිරීම්, වංචා හෝ පද්ධතියෙන් පිටත ගෙවීම් සඳහා ගිණුම් අත්හිටුවනු ලැබේ.',
    },
  ],
  ta: [
    {
      title: '1. சந்தைப்பகுதி மற்றும் முன்பதிவு முறைகள்',
      body: 'බාස් இலங்கை முழுவதும் உள்ள வீட்டு உரிமையாளர்கள் மற்றும் வணிகங்களைச் சரிபார்க்கப்பட்ட தொழில்நுட்ப வல்லுநர்களுடன் இணைக்கிறது. நீங்கள் ஒரு பணியாளரை நேரடியாக முன்பதிவு செய்யலாம் அல்லது திறந்த Gig (Standard, Urgent அல்லது ASAP) வெளியிட்டு எப்போது வேண்டுமானாலும் திருத்தலாம் அல்லது இடைநிறுத்தலாம்.',
    },
    {
      title: '2. வெளிப்படையான கட்டணம் மற்றும் Chat ஒப்புதல்',
      body: 'பணியாளர்கள் மணிநேர கட்டணங்களை LKR இல் தெளிவாகக் காட்டுகின்றனர். முழு மணிநேரத்திற்குப் பிந்தைய பகுதி நேரத்திற்கு மணிநேரக் கட்டணத்தில் 50% வசூலிக்கப்படும். கூடுதல் பொருட்கள் அல்லது கட்டண மாற்றங்களுக்கு பில்லிங்கிற்கு முன் Chat வழியாக உங்கள் ஒப்புதல் பெறப்படும்.',
    },
    {
      title: '3. பணம் செலுத்தல், ரொக்கம் (Cash) மற்றும் ரசீதுகள்',
      body: 'அங்கீகரிக்கப்பட்ட பணிகளுக்கு சேமிக்கப்பட்ட கார்டு (Stripe) அல்லது பணி முடிந்ததும் Cash மூலம் செலுத்தலாம்—வங்கிப் பரிமாற்றங்கள் இல்லை. Cash மூலம் செலுத்தும்போது பணி முடிந்து இரு தரப்பினரும் உறுதிசெய்த பிறகு முழு LKR தொகையைப் பணியாளரிடம் செலுத்தவும். PDF ரசீதுகளை Bookings மற்றும் Chat இல் பதிவிறக்கலாம்.',
    },
    {
      title: '4. ரத்துசெய்தல் மற்றும் மறுமுன்பதிவு',
      body: 'வேலை தொடங்குவதற்கு முன் Booking Details பக்கத்திலிருந்து முன்பதிவை ரத்து செய்யலாம். ஒரு பணியாளர் ஏற்றுக்கொண்ட பணியை ரத்து செய்தால், காரணத்துடன் உடனடியாக உங்களுக்கு அறிவிக்கப்படும்; உடனே வேறு சரிபார்க்கப்பட்ட பணியாளரை முன்பதிவு செய்யலாம்.',
    },
    {
      title: '5. Chat பாதுகாப்பு, கண்காணிப்பு மற்றும் நடத்தை',
      body: 'வாடிக்கையாளர்கள் பாதுகாப்பான பணிச்சூழலையும் சரியான தகவல்களையும் வழங்க வேண்டும். பாதுகாப்பிற்காக Chat இல் உள்ள Info (i) பொத்தான் மூலம் உரையாடல்களைப் புகாரளிக்கலாம்; புகாரளிக்கப்பட்ட Chat பதிவுகளை பில்/பாதுகாப்பு சிக்கல்களுக்காக බාස් நடுவர்கள் ஆய்வு செய்யலாம்.',
    },
  ],
};

const PRIVACY_BY_LANG: Record<AppLanguage, LegalSection[]> = {
  en: [
    {
      title: '1. Information We Collect',
      body: 'බාස් collects your Clerk-authenticated email address, full name, Sri Lankan phone number (+94), optional profile photo, saved service addresses, and booking details or issue photos.',
    },
    {
      title: '2. Location & Media Access',
      body: 'Device GPS coordinates are accessed only when you tap Detect in onboarding or address management. Issue photos you upload are shared strictly with the professional assigned to that booking or gig.',
    },
    {
      title: '3. Payment & Card Security',
      body: 'Saved cards store only tokenized references, card brand, last 4 digits, expiry, and nickname—you can edit or delete saved cards anytime in Profile. Cash bookings never request bank account passwords or transfer slips.',
    },
    {
      title: '4. Chat Privacy & Reported Reviews',
      body: 'Your booking messages remain private between you and your assigned pro. If you or a pro submits a safety report via the Chat Info panel, moderators review only the reported thread context to investigate policy breaches.',
    },
    {
      title: '5. Storage, Language & Your Rights',
      body: 'Session tokens are encrypted on-device with Expo SecureStore. Language preferences (English, සිංහල, தமிழ்) and saved addresses remain synced to your profile, and you may update or sign out of your account anytime. බාස් never sells personal data.',
    },
  ],
  si: [
    {
      title: '1. අප රැස් කරන තොරතුරු',
      body: 'බාස් ඔබගේ Clerk මගින් සත්‍යාපිත විද්‍යුත් තැපෑල, සම්පූර්ණ නම, ශ්‍රී ලංකා දුරකථන අංකය (+94), පැතිකඩ ඡායාරූපය, සුරකින ලද ලිපින සහ වෙන්කරවා ගැනීම් හෝ ගැටළු ඡායාරූප රැස් කරයි.',
    },
    {
      title: '2. ස්ථානය (GPS) සහ ඡායාරූප ප්‍රවේශය',
      body: 'උපාංගයේ GPS ස්ථානය ඉල්ලා සිටින්නේ ඔබ Detect බොත්තම එබූ විට පමණි. ඔබ අමුණන ඡායාරූප එම රැකියාවට පවරා ඇති ශිල්පියා සමඟ පමණක් බෙදා ගැනේ.',
    },
    {
      title: '3. ගෙවීම් සහ කාඩ්පත් ආරක්ෂාව',
      body: 'සුරකින ලද කාඩ්පත් වල අවසන් ඉලක්කම් 4, වර්ගය සහ කල් ඉකුත් වන දිනය පමණක් ගබඩා වන අතර ඕනෑම වේලාවක Profile වෙතින් වෙනස් හෝ මැකිය හැකිය. Cash ගෙවීම් සඳහා බැංකු ගිණුම් තොරතුරු අවශ්‍ය නොවේ.',
    },
    {
      title: '4. Chat පෞද්ගලිකත්වය සහ වාර්තා පරීක්ෂාව',
      body: 'ඔබගේ පණිවිඩ ඔබ සහ අදාළ ශිල්පියා අතර පෞද්ගලිකව පවතී. Chat Info පැනලය හරහා ආරක්ෂක වාර්තාවක් ඉදිරිපත් කළහොත් පමණක් නියාමකයින් එම සංවාදය පරීක්ෂා කරයි.',
    },
    {
      title: '5. දත්ත ගබඩා කිරීම සහ ඔබගේ පාලනය',
      body: 'පිවිසුම් ටෝකන Expo SecureStore මගින් ආරක්ෂිතව උපාංගයේ ගබඩා කෙරේ. භාෂා තේරීම් (English, සිංහල, தமிழ்) සහ පැතිකඩ දත්ත ඕනෑම වේලාවක යාවත්කාලීන කිරීමට හෝ Log out වීමට හැකිය. බාස් කිසිවිටෙක පුද්ගලික දත්ත විකුණන්නේ නැත.',
    },
  ],
  ta: [
    {
      title: '1. நாம் சேகரிக்கும் தகவல்கள்',
      body: 'බාස් உங்கள் Clerk சரிபார்க்கப்பட்ட மின்னஞ்சல், முழுப் பெயர், இலங்கை தொலைபேசி எண் (+94), சுயவிவரப் படம், சேமிக்கப்பட்ட முகவரிகள் மற்றும் முன்பதிவு/புகைப்பட விவரங்களைச் சேகரிக்கிறது.',
    },
    {
      title: '2. இருப்பிடம் மற்றும் புகைப்பட அனுமதி',
      body: 'நீங்கள் Detect பொத்தானை அழுத்தும்போது மட்டுமே சாதன GPS இருப்பிடம் கோரப்படும். நீங்கள் இணைக்கும் பணி புகைப்படங்கள் அந்தப் பணிக்கு ஒதுக்கப்பட்ட பணியாளருடன் மட்டுமே பகிரப்படும்.',
    },
    {
      title: '3. பணம் மற்றும் கார்டு பாதுகாப்பு',
      body: 'சேமிக்கப்பட்ட கார்டுகளில் கார்டு வகை, கடைசி 4 இலக்கங்கள் மற்றும் காலாவதி தேதி மட்டுமே சேமிக்கப்படும்; Profile இல் எப்போது வேண்டுமானாலும் திருத்தலாம் அல்லது நீக்கலாம். Cash பணிகளுக்கு வங்கி விவரங்கள் கேட்கப்படாது.',
    },
    {
      title: '4. Chat தனியுரிமை மற்றும் புகார் ஆய்வு',
      body: 'உங்கள் உரையாடல்கள் உங்களுக்கும் ஒதுக்கப்பட்ட பணியாளருக்கும் இடையே தனிப்பட்டதாக இருக்கும். Chat Info குழு வழியாக புகார் சமர்ப்பிக்கப்பட்டால் மட்டுமே நடுவர்கள் அந்த உரையாடலைப் பார்ப்பார்கள்.',
    },
    {
      title: '5. சேமிப்பு, மொழி மற்றும் உங்கள் உரிமைகள்',
      body: 'உள்நுழைவு டோக்கன்கள் Expo SecureStore இல் பாதுகாப்பாக சேமிக்கப்படும். மொழி விருப்பங்கள் (English, සිංහල, தமிழ்) உங்கள் கணக்கில் சேமிக்கப்படும். බාස් ஒருபோதும் தனிப்பட்ட தகவல்களை விற்பனை செய்யாது.',
    },
  ],
};

export const TERMS_SECTIONS = TERMS_BY_LANG.en;
export const PRIVACY_SECTIONS = PRIVACY_BY_LANG.en;

export function getTermsSections(lang: AppLanguage): LegalSection[] {
  return TERMS_BY_LANG[lang] ?? TERMS_BY_LANG.en;
}

export function getPrivacySections(lang: AppLanguage): LegalSection[] {
  return PRIVACY_BY_LANG[lang] ?? PRIVACY_BY_LANG.en;
}
