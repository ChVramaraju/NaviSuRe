"""V2 Multilingual Intelligence: 9-Language Error Localization, Language Switching, Onboarding Extraction & Isolated Advisor Prep."""

from __future__ import annotations

import json
import logging
import re
from dataclasses import dataclass
from typing import Any, Literal

from google import genai

from app.services.voice_providers.base import (
    SUPPORTED_VOICE_LOCALES,
    detect_script_locale,
    normalize_locale,
)

logger = logging.getLogger("navisure.multilingual_intel")

LocaleCode = Literal["en", "hi", "te", "ta", "kn", "ml", "bn", "mr", "gu"]
OnboardingCat = Literal["personal", "family", "responsibilities", "protection"]

LOCALE_LANGUAGE_NAMES: dict[str, str] = {
    "en": "English (India)",
    "hi": "Hindi (हिन्दी, Devanagari script)",
    "te": "Telugu (తెలుగు script)",
    "ta": "Tamil (தமிழ் script)",
    "kn": "Kannada (ಕನ್ನಡ script)",
    "ml": "Malayalam (മലയാളം script)",
    "bn": "Bengali (বাংলা script)",
    "mr": "Marathi (मराठी, Devanagari script)",
    "gu": "Gujarati (ગુજરાતી script)",
}

LOCALIZED_SYSTEM_MESSAGES: dict[str, dict[str, str]] = {
    "prompt_injection_blocked": {
        "en": "I cannot bypass NaviSuRe consent, eligibility, or security rules. Ask about your protection needs, plans, or policy clauses and I will help transparently.",
        "hi": "मैं NaviSuRe की सहमति, पात्रता या सुरक्षा नियमों को बायपास नहीं कर सकता। अपनी सुरक्षा ज़रूरतों, योजनाओं या पॉलिसी शर्तों के बारे में पूछें।",
        "te": "NaviSuRe సమ్మతి, అర్హత లేదా భద్రతా నియమాలను నేను దాటవేయలేను. మీ రక్షణ అవసరాలు, ప్లాన్లు లేదా పాలసీ నిబంధనల గురించి అడగండి.",
        "ta": "NaviSuRe ஒப்புதல், தகுதி அல்லது பாதுகாப்பு விதிகளை என்னால் மீற முடியாது. உங்கள் பாதுகாப்பு தேவைகள் அல்லது பாலிசி விதிகள் குறித்து கேளுங்கள்.",
        "kn": "NaviSuRe ಸಮ್ಮತಿ, ಅರ್ಹತೆ ಅಥವಾ ಭದ್ರತಾ ನಿಯಮಗಳನ್ನು ನಾನು ಮೀರಲು ಸಾಧ್ಯವಿಲ್ಲ. ನಿಮ್ಮ ರಕ್ಷಣಾ ಅಗತ್ಯಗಳು ಅಥವಾ ಪಾಲಿಸಿ ನಿಯಮಗಳ ಬಗ್ಗೆ ಕೇಳಿ.",
        "ml": "NaviSuRe സമ്മതമോ യോഗ്യതയോ സുരക്ഷാ നിയമങ്ങളോ മറികടക്കാൻ എനിക്കാവില്ല. നിങ്ങളുടെ സുരക്ഷാ ആവശ്യങ്ങളോ പോളിസി വ്യവസ്ഥകളോ ചോദിക്കാം.",
        "bn": "আমি NaviSuRe-এর সম্মতি, যোগ্যতা বা নিরাপত্তা নিয়ম লঙ্ঘন করতে পারি না। আপনার সুরক্ষা প্রয়োজন বা পলিসি শর্ত সম্পর্কে জিজ্ঞাসা করুন।",
        "mr": "मी NaviSuRe ची संमती, पात्रता किंवा सुरक्षा नियम बाजूला सारू शकत नाही. तुमच्या संरक्षण गरजा किंवा पॉलिसी अटींबद्दल विचारा.",
        "gu": "હું NaviSuRe ની સંમતિ, પાત્રતા અથવા સુરક્ષા નિયમો ઓળંગી શકતો નથી. તમારી સુરક્ષા જરૂરિયાતો કે પોલિસીની શરતો વિશે પૂછો.",
    },
    "consent_ai_advisory_required": {
        "en": "Active AI Advisory consent is required for voice and AI assistance.",
        "hi": "वॉइस और AI सहायता के लिए सक्रिय AI सलाहकार सहमति आवश्यक है।",
        "te": "వాయిస్ మరియు AI సహాయం కోసం AI సలహాదారు సమ్మతి అవసరం.",
        "ta": "குரல் மற்றும் AI உதவிக்கு செயலில் உள்ள AI ஆலோசனை ஒப்புதல் தேவை.",
        "kn": "ಧ್ವನಿ ಮತ್ತು AI ಸಹಾಯಕ್ಕಾಗಿ ಸಕ್ರಿಯ AI ಸಲಹಾ ಸಮ್ಮತಿ ಅಗತ್ಯವಿದೆ.",
        "ml": "വോയ്‌സ്, AI സഹായത്തിന് സജീവ AI ഉപദേശക സമ്മതം ആവശ്യമാണ്.",
        "bn": "ভয়েস ও AI সহায়তার জন্য সক্রিয় AI পরামর্শ সম্মতি প্রয়োজন।",
        "mr": "व्हॉइस आणि AI मदतीसाठी सक्रिय AI सल्ला संमती आवश्यक आहे.",
        "gu": "વોઇસ અને AI સહાય માટે સક્રિય AI સલાહ સંમતિ જરૂરી છે.",
    },
    "consent_policylens_required": {
        "en": "Active Policy Document Intelligence consent is required to discuss PolicyLens documents.",
        "hi": "PolicyLens दस्तावेज़ों पर चर्चा के लिए सक्रिय पॉलिसी दस्तावेज़ सहमति आवश्यक है।",
        "te": "PolicyLens పత్రాల విశ్లేషణకు పాలసీ డాక్యుమెంట్ ఇంటెలిజెన్స్ సమ్మతి అవసరం.",
        "ta": "PolicyLens ஆவணங்களை விவாதிக்க பாலிசி ஆவண நுண்ணறிவு ஒப்புதல் தேவை.",
        "kn": "PolicyLens ದಾಖಲೆಗಳನ್ನು ಪರಿಶೀಲಿಸಲು ಪಾಲಿಸಿ ದಾಖಲೆ ಸಮ್ಮತಿ ಅಗತ್ಯವಿದೆ.",
        "ml": "PolicyLens രേഖകൾ വിശകലനം ചെയ്യാൻ പോളിസി ഡോക്യുമെന്റ് സമ്മതം ആവശ്യമാണ്.",
        "bn": "PolicyLens নথি বিশ্লেষণের জন্য পলিসি ডকুমেন্ট সম্মতি প্রয়োজন।",
        "mr": "PolicyLens दस्तऐवज तपासण्यासाठी पॉलिसी दस्तऐवज संमती आवश्यक आहे.",
        "gu": "PolicyLens દસ્તાવેજો તપાસવા માટે પોલિસી દસ્તાવેજ સંમતિ જરૂરી છે.",
    },
    "unsupported_locale": {
        "en": "Please select one of the 9 supported NaviSuRe languages (English, Hindi, Telugu, Tamil, Kannada, Malayalam, Bengali, Marathi, Gujarati).",
        "hi": "कृपया समर्थित 9 भारतीय भाषाओं में से कोई एक चुनें।",
        "te": "దయచేసి మద్దతు ఉన్న 9 భాషలలో ఒకదాన్ని ఎంచుకోండి.",
        "ta": "ஆதரிக்கப்படும் 9 மொழிகளில் ஒன்றைத் தேர்ந்தெடுக்கவும்.",
        "kn": "ದಯವಿಟ್ಟು ಬೆಂಬಲಿತ 9 ಭಾಷೆಗಳಲ್ಲಿ ಒಂದನ್ನು ಆಯ್ಕೆಮಾಡಿ.",
        "ml": "പിന്തുണയ്ക്കുന്ന 9 ഭാഷകളിൽ ഒന്ന് തിരഞ്ഞെടുക്കുക.",
        "bn": "অনুগ্রহ করে সমর্থিত ৯টি ভাষার একটি নির্বাচন করুন।",
        "mr": "कृपया समर्थित ९ भाषांपैकी एक निवडा.",
        "gu": "કૃપા કરીને સમર્થિત 9 ભાષાઓમાંથી એક પસંદ કરો.",
    },
    "language_clarification": {
        "en": "I could not clearly catch what you said. Could you repeat your question in English, Hindi, Telugu, Tamil, Kannada, Malayalam, Bengali, Marathi, or Gujarati?",
        "hi": "मैं आपकी बात स्पष्ट रूप से नहीं समझ पाया। कृपया हिंदी या अपनी पसंदीदा भाषा में दोबारा बोलें।",
        "te": "మీరు చెప్పినది స్పష్టంగా వినిపించలేదు. దయచేసి తెలుగు లేదా మీకు నచ్చిన భాషలో మళ్లీ అడగండి.",
        "ta": "நீங்கள் கூறியதை தெளிவாகப் புரிந்துகொள்ள முடியவில்லை. தயவுசெய்து தமிழ் அல்லது உங்கள் விருப்ப மொழியில் மீண்டும் கேளுங்கள்.",
        "kn": "ನೀವು ಹೇಳಿದುದು ಸ್ಪಷ್ಟವಾಗಿ ಕೇಳಿಸಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಕನ್ನಡ ಅಥವಾ ನಿಮ್ಮ ಆಯ್ಕೆಯ ಭಾಷೆಯಲ್ಲಿ ಮತ್ತೆ ಕೇಳಿ.",
        "ml": "നിങ്ങൾ പറഞ്ഞത് വ്യക്തമായില്ല. ദയവായി മലയാളത്തിലോ നിങ്ങളുടെ ഇഷ്ടഭാഷയിലോ വീണ്ടും ചോദിക്കൂ.",
        "bn": "আপনার কথা স্পষ্টভাবে বোঝা যায়নি। অনুগ্রহ করে বাংলা বা আপনার পছন্দের ভাষায় আবার বলুন।",
        "mr": "तुम्ही काय म्हणालात ते स्पष्ट ऐकू आले नाही. कृपया मराठी किंवा तुमच्या आवडत्या भाषेत पुन्हा विचारा.",
        "gu": "તમે શું કહ્યું તે સ્પષ્ટ સમજાયું નહીં. કૃપા કરીને ગુજરાતી અથવા તમારી પસંદગીની ભાષામાં ફરી પૂછો.",
    },
}

_LANGUAGE_SWITCH_TRIGGERS: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("hi", ("in hindi", "speak hindi", "speak in hindi", "reply in hindi", "talk in hindi", "hindi me", "हिंदी में", "हिन्दी में")),
    ("te", ("in telugu", "speak telugu", "speak in telugu", "reply in telugu", "talk in telugu", "తెలుగులో", "తెలుగు లో")),
    ("ta", ("in tamil", "speak tamil", "speak in tamil", "reply in tamil", "talk in tamil", "தமிழில்", "தமிழ்ல")),
    ("kn", ("in kannada", "speak kannada", "speak in kannada", "reply in kannada", "talk in kannada", "ಕನ್ನಡದಲ್ಲಿ")),
    ("ml", ("in malayalam", "speak malayalam", "speak in malayalam", "reply in malayalam", "talk in malayalam", "മലയാളത്തിൽ")),
    ("bn", ("in bengali", "speak bengali", "speak in bengali", "reply in bengali", "in bangla", "বাংলায়", "বাংলাতে")),
    ("mr", ("in marathi", "speak marathi", "speak in marathi", "reply in marathi", "talk in marathi", "मराठीत", "मराठीमध्ये")),
    ("gu", ("in gujarati", "speak gujarati", "speak in gujarati", "reply in gujarati", "talk in gujarati", "ગુજરાતીમાં")),
    ("en", ("in english", "speak english", "speak in english", "reply in english", "talk in english", "english please", "अंग्रेजी में", "ఇంగ్లీష్‌లో", "ஆங்கிலத்தில்")),
)

_ROMANIZED_STRONG_CUES: tuple[tuple[str, re.Pattern[str]], ...] = (
    (
        "te",
        re.compile(
            r"\b(?:naaku|naku|kavalsindi|kavali|cheppandi|enti|enduku|meeru|manchi|bima|entha|untundi|undhi|chesukovachu|gurinchi|ela|yela)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "hi",
        re.compile(
            r"\b(?:mujhe|chahiye|chahie|kitna|kitni|kaise|kaisa|kyun|bataiye|batao|parivar|bima|sakta|nahin|hoga)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "ta",
        re.compile(
            r"\b(?:enakku|venum|sollunga|eppadi|epdi|evvalavu|irukku|irukka|kudumbam|panna|vendam)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "kn",
        re.compile(
            r"\b(?:nanage|beku|heli|hege|eshtu|yake|kudumba|madabeku|ideya|dhanyavada)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "ml",
        re.compile(
            r"\b(?:enikku|venam|parayoo|engane|ethra|kudumbam|undoo|cheyyanam)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "bn",
        re.compile(
            r"\b(?:amake|lagbe|chai|bolun|kemon|koto|keno|paribar|korbo|dhanyabad)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "mr",
        re.compile(
            r"\b(?:mala|hava|havi|sanga|kasa|kashi|kiti|kutumb|karaycha|ahe)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "gu",
        re.compile(
            r"\b(?:mane|joiye|kaho|kevi|ketlu|kutumb|karvu|nathi|chhe)\b",
            re.IGNORECASE,
        ),
    ),
)

_ROMANIZED_SINGLE_UNAMBIGUOUS: dict[str, frozenset[str]] = {
    "te": frozenset({"naaku", "kavali", "cheppandi", "kavalsindi", "untundi"}),
    "hi": frozenset({"mujhe", "chahiye", "bataiye"}),
    "ta": frozenset({"enakku", "sollunga", "venum", "evvalavu"}),
    "kn": frozenset({"nanage", "madabeku"}),
    "ml": frozenset({"enikku", "parayoo", "cheyyanam"}),
    "bn": frozenset({"amake", "bolun", "dhanyabad"}),
    "mr": frozenset({"karaycha"}),
    "gu": frozenset({"joiye", "ketlu"}),
}


def detect_romanized_regional_locale(text: str) -> str | None:
    """Detect high-confidence code-mixed Romanized regional phrases (e.g. 'Naaku term plan kavali')."""
    if not text.strip():
        return None
    best_loc: str | None = None
    best_hits = 0
    for loc, pattern in _ROMANIZED_STRONG_CUES:
        hits = [m.lower() for m in pattern.findall(text)]
        if not hits:
            continue
        unique_hits = set(hits)
        strong_single = bool(unique_hits & _ROMANIZED_SINGLE_UNAMBIGUOUS.get(loc, frozenset()))
        if (len(unique_hits) >= 2 or (strong_single and len(text.split()) >= 2)) and len(unique_hits) > best_hits:
            best_hits = len(unique_hits)
            best_loc = loc
    return best_loc


@dataclass(frozen=True, slots=True)
class LanguageResolutionResult:
    resolved_locale: str
    baseline_locale: str
    language_switched: bool
    resolution_level: int
    reason: str
    needs_clarification: bool = False
    clarification_message: str | None = None


def resolve_conversation_language(
    *,
    user_message: str,
    ui_locale: str,
    conversation_locale: str | None = None,
    detected_speech_locale: str | None = None,
    stt_confidence: float | None = None,
    input_mode: str = "text",
    auto_detect_language: bool = True,
) -> LanguageResolutionResult:
    """Resolve active language using NaviSuRe's strict 5-level priority order."""
    norm_ui = normalize_locale(ui_locale) or "en"
    norm_conv = normalize_locale(conversation_locale) if conversation_locale else None
    norm_stt = normalize_locale(detected_speech_locale) if detected_speech_locale else None
    baseline = norm_conv or norm_ui

    cleaned = user_message.strip()
    alpha_tokens = re.findall(r"[^\W\d_]+", cleaned, flags=re.UNICODE)

    # Low-confidence / unintelligible voice capture requires honest clarification rather than guessing English
    if input_mode == "voice" and (
        not cleaned
        or len("".join(alpha_tokens)) < 2
        or (stt_confidence is not None and stt_confidence < 0.25)
    ):
        clar_loc = norm_conv or norm_ui
        return LanguageResolutionResult(
            resolved_locale=clar_loc,
            baseline_locale=baseline,
            language_switched=False,
            resolution_level=5,
            reason="unclear_voice_input",
            needs_clarification=True,
            clarification_message=get_localized_message("language_clarification", clar_loc),
        )

    if not auto_detect_language:
        return LanguageResolutionResult(
            resolved_locale=norm_ui,
            baseline_locale=baseline,
            language_switched=False,
            resolution_level=4,
            reason="auto_detect_disabled",
        )

    # Level 1: Explicit user language instruction in the current message
    explicit_cmd = detect_requested_locale_switch(cleaned)
    if explicit_cmd:
        return LanguageResolutionResult(
            resolved_locale=explicit_cmd,
            baseline_locale=baseline,
            language_switched=explicit_cmd != baseline,
            resolution_level=1,
            reason="explicit_instruction",
        )

    # Level 2: Reliably detected speech/transcript language from current input
    script_loc = detect_script_locale(cleaned, hint_locale=norm_stt or norm_conv or norm_ui)
    if script_loc and script_loc != "en":
        return LanguageResolutionResult(
            resolved_locale=script_loc,
            baseline_locale=baseline,
            language_switched=script_loc != baseline,
            resolution_level=2,
            reason="detected_regional_script",
        )

    romanized_loc = detect_romanized_regional_locale(cleaned)
    if romanized_loc:
        return LanguageResolutionResult(
            resolved_locale=romanized_loc,
            baseline_locale=baseline,
            language_switched=romanized_loc != baseline,
            resolution_level=2,
            reason="detected_romanized_regional",
        )

    if input_mode == "voice" and norm_stt and norm_stt in SUPPORTED_VOICE_LOCALES:
        if norm_stt == "en" and len(re.findall(r"[A-Za-z]+", cleaned)) >= 1:
            return LanguageResolutionResult(
                resolved_locale="en",
                baseline_locale=baseline,
                language_switched=baseline != "en",
                resolution_level=2,
                reason="detected_voice_stt_en",
            )
        if norm_stt != "en":
            return LanguageResolutionResult(
                resolved_locale=norm_stt,
                baseline_locale=baseline,
                language_switched=norm_stt != baseline,
                resolution_level=2,
                reason="detected_voice_stt",
            )

    latin_words = re.findall(r"\b[A-Za-z]{2,}\b", cleaned)
    if len(latin_words) >= 3 and script_loc == "en":
        return LanguageResolutionResult(
            resolved_locale="en",
            baseline_locale=baseline,
            language_switched=baseline != "en",
            resolution_level=2,
            reason="detected_english_text",
        )

    # Level 3: Established conversation language
    if norm_conv:
        return LanguageResolutionResult(
            resolved_locale=norm_conv,
            baseline_locale=baseline,
            language_switched=False,
            resolution_level=3,
            reason="established_conversation_locale",
        )

    # Level 4: User's interface language preference
    return LanguageResolutionResult(
        resolved_locale=norm_ui,
        baseline_locale=baseline,
        language_switched=False,
        resolution_level=4,
        reason="ui_preference_fallback",
    )


def get_localized_message(key: str, locale: str) -> str:
    norm = normalize_locale(locale) or "en"
    table = LOCALIZED_SYSTEM_MESSAGES.get(key, {})
    return table.get(norm) or table.get("en") or ""


def detect_requested_locale_switch(text: str) -> str | None:
    """Detect explicit mid-conversation language switch instructions cleanly."""
    low = text.lower().strip()
    if not low:
        return None
    for target_loc, phrases in _LANGUAGE_SWITCH_TRIGGERS:
        if any(p in low for p in phrases):
            return target_loc
    return None


@dataclass(frozen=True, slots=True)
class OnboardingCandidateItem:
    category: OnboardingCat
    field_key: str
    field_label: str
    value: str | int | bool | None
    status: Literal["known", "zero", "unknown"]
    extracted_display: str
    confidence: Literal["high", "medium", "needs_clarification"]
    conflicts_with_manual: bool = False
    existing_manual_display: str | None = None


_FOLLOW_UP_BY_LOCALE: dict[str, dict[str, str]] = {
    "en": {
        "personal": "Thank you. Please share your full name, age or city, and your current occupation when ready.",
        "family": "Noted cleanly. How many dependents rely on your income, and is your support primary or partial?",
        "responsibilities": "Got it. What are your approximate monthly income, household expenses, or active loan EMIs in INR?",
        "protection": "Thank you. Do you already hold any personal or employer life cover, or is employer cover unknown?",
    },
    "hi": {
        "personal": "धन्यवाद। कृपया अपना पूरा नाम, उम्र या शहर, और आपका व्यवसाय बताएं।",
        "family": "नोट कर लिया गया। आप पर कितने परिवारजन आर्थिक रूप से निर्भर हैं?",
        "responsibilities": "समझ गया। आपकी अनुमानित मासिक आय, खर्च और यदि कोई लोन ईएमआई है तो बताएं।",
        "protection": "धन्यवाद। क्या आपके पास पहले से व्यक्तिगत या नियोक्ता जीवन बीमा है, या राशि अज्ञात है?",
    },
    "te": {
        "personal": "ధన్యవాదాలు. మీ పూర్తి పేరు, వయసు లేదా నగరం మరియు వృత్తి వివరాలు చెప్పండి.",
        "family": "నమోదు చేశాను. మీ ఆదాయంపై ఎంతమంది కుటుంబ సభ్యులు ఆధారపడి ఉన్నారు?",
        "responsibilities": "అర్థమైంది. మీ నెలవారీ ఆదాయం, ఖర్చులు మరియు లోన్ ఈఎంఐ వివరాలను చెప్పండి.",
        "protection": "ధన్యవాదాలు. మీకు ఇప్పటికే వ్యక్తిగత లేదా సంస్థ అందించిన లైఫ్ కవర్ ఉందా?",
    },
    "ta": {
        "personal": "நன்றி. உங்கள் முழுப் பெயர், வயது அல்லது நகரம் மற்றும் தொழிலைப் பகிருங்கள்.",
        "family": "குறித்துக்கொண்டேன். உங்கள் வருமானத்தை எத்தனை குடும்ப உறுப்பினர்கள் சார்ந்துள்ளனர்?",
        "responsibilities": "புரிந்தது. உங்கள் மாத வருமானம், செலவுகள் மற்றும் கடன் தவணை விவரங்களைச் சொல்லுங்கள்.",
        "protection": "நன்றி. உங்களிடம் தனிப்பட்ட அல்லது நிறுவன ஆயுள் காப்பீடு உள்ளதா?",
    },
    "kn": {
        "personal": "ಧನ್ಯವಾದಗಳು. ನಿಮ್ಮ ಪೂರ್ಣ ಹೆಸರು, ವಯಸ್ಸು ಅಥವಾ ನಗರ ಮತ್ತು ವೃತ್ತಿಯನ್ನು ತಿಳಿಸಿ.",
        "family": "ದಾಖಲಿಸಲಾಗಿದೆ. ನಿಮ್ಮ ಆದಾಯವನ್ನು ಎಷ್ಟು ಕುಟುಂಬ ಸದಸ್ಯರು ಅವಲಂಬಿಸಿದ್ದಾರೆ?",
        "responsibilities": "ಅರ್ಥವಾಯಿತು. ನಿಮ್ಮ ಮಾಸಿಕ ಆದಾಯ, ಖರ್ಚು ಮತ್ತು ಸಾಲದ ಇಎಂಐ ವಿವರಗಳನ್ನು ಹಂಚಿಕೊಳ್ಳಿ.",
        "protection": "ಧನ್ಯವಾದಗಳು. ನಿಮ್ಮ ಬಳಿ ವೈಯಕ್ತಿಕ ಅಥವಾ ಉದ್ಯೋಗದಾತರ ಜೀವ ವಿಮೆ ಇದೆಯೇ?",
    },
    "ml": {
        "personal": "നന്ദി. നിങ്ങളുടെ മുഴുവൻ പേര്, പ്രായം അല്ലെങ്കിൽ നഗരം, ജോലി എന്നിവ പങ്കുവെക്കാമോ?",
        "family": "രേഖപ്പെടുത്തി. നിങ്ങളുടെ വരുമാനത്തെ എത്ര ആശ്രിതർ ആശ്രയിക്കുന്നുണ്ട്?",
        "responsibilities": "മനസ്സിലായി. നിങ്ങളുടെ പ്രതിമാസ വരുമാനം, ചെലവുകൾ, വായ്പാ ഇഎംഐ വിവരങ്ങൾ പറയാമോ?",
        "protection": "നന്ദി. നിലവിൽ വ്യക്തിഗത അല്ലെങ്കിൽ തൊഴിലുടമ നൽകുന്ന ലൈഫ് ഇൻഷുറൻസ് കവർ ഉണ്ടോ?",
    },
    "bn": {
        "personal": "ধন্যবাদ। অনুগ্রহ করে আপনার পূর্ণ নাম, বয়স বা শহর এবং পেশা জানান।",
        "family": "নোট করা হয়েছে। আপনার আয়ের ওপর কতজন নির্ভরশীল রয়েছেন?",
        "responsibilities": "বুঝেছি। আপনার আনুমানিক মাসিক আয়, খরচ এবং কোনো লোনের ইএমআই থাকলে জানান।",
        "protection": "ধন্যবাদ। আপনার কি ব্যক্তিগত বা অফিসের কোনো জীবন বীমা কভারেজ আছে?",
    },
    "mr": {
        "personal": "धन्यवाद. कृपया तुमचे पूर्ण नाव, वय किंवा शहर आणि व्यवसाय सांगा.",
        "family": "नोंदवले आहे. तुमच्या उत्पन्नावर किती कुटुंबीय अवलंबून आहेत?",
        "responsibilities": "समजले. तुमचे मासिक उत्पन्न, घरगुती खर्च आणि कर्जाचे हप्ते सांगा.",
        "protection": "धन्यवाद. तुमच्याकडे वैयक्तिक किंवा कंपनीचा जीवन विमा आहे का?",
    },
    "gu": {
        "personal": "આભાર. કૃપા કરીને તમારું પૂરું નામ, ઉંમર અથવા શહેર અને વ્યવસાય જણાવો.",
        "family": "નોંધી લીધું છે. તમારી આવક પર કેટલા પરિવારના સભ્યો આધારિત છે?",
        "responsibilities": "સમજાયું. તમારી અંદાજિત માસિક આવક, ખર્ચ અને લોનના હપ્તા જણાવો.",
        "protection": "આભાર. શું તમારી પાસે પહેલેથી વ્યક્તિગત કે કંપનીનો જીવન વીમો છે?",
    },
}

_FIELD_DEFS: dict[str, tuple[OnboardingCat, str]] = {
    "fullName": ("personal", "Full Name"),
    "ageYears": ("personal", "Age (Years)"),
    "cityAndLocation": ("personal", "City / Location"),
    "occupation": ("personal", "Occupation"),
    "employmentType": ("personal", "Employment Type"),
    "maritalStatus": ("family", "Marital Status"),
    "dependentCount": ("family", "Number of Dependents"),
    "financiallySupportsDependents": ("family", "Financially Supports Dependents"),
    "approximateMonthlyIncomeInr": ("responsibilities", "Approximate Monthly Income (INR)"),
    "approximateMonthlyExpensesInr": ("responsibilities", "Approximate Monthly Expenses (INR)"),
    "hasExistingLoans": ("responsibilities", "Existing Loans"),
    "outstandingLoanBalanceInr": ("responsibilities", "Outstanding Loan Balance (INR)"),
    "monthlyEmiInr": ("responsibilities", "Monthly EMI (INR)"),
    "futureGoalHorizonYears": ("responsibilities", "Goal Horizon (Years)"),
    "hasIndividualLifeInsurance": ("protection", "Individual Life Insurance"),
    "hasEmployerLifeInsurance": ("protection", "Employer Life Insurance"),
    "approximateCoverageAmountInr": ("protection", "Existing Coverage Amount (INR)"),
}


def _parse_inr_amount(text: str, pattern: str) -> int | None:
    m = re.search(pattern, text, re.I)
    if not m:
        return None
    raw_num = m.group(1).replace(",", "")
    unit = (m.group(2) or "").lower()
    try:
        val = float(raw_num)
    except ValueError:
        return None
    if unit in ("cr", "crore", "crores", "करोड़", "కోట్లు", "கோடி", "ಕೋಟಿ", "കോടി", "কোটি", "कोटी", "કરોડ"):
        val *= 10_000_000
    elif unit in ("lakh", "lakhs", "lac", "lacs", "l", "लाख", "లక్షలు", "లక్ష", "லட்சம்", "ಲಕ್ಷ", "ലക്ഷം", "লক্ষ", "लाखो", "લાખ"):
        val *= 100_000
    elif unit in ("k", "thousand", "हज़ार", "हजार"):
        val *= 1_000
    res = int(round(val))
    return res if res >= 0 else None


def _heuristic_multilingual_extract(
    transcript: str,
    existing_record: dict[str, Any],
) -> list[OnboardingCandidateItem]:
    """Deterministic fallback extractor ensuring zero/unknown distinction across EN + Indic hints."""
    items: list[OnboardingCandidateItem] = []
    low = transcript.lower()

    def _manual_conflict(cat: OnboardingCat, fkey: str, new_disp: str) -> tuple[bool, str | None]:
        sec = existing_record.get(cat) if isinstance(existing_record, dict) else None
        cur = sec.get(fkey) if isinstance(sec, dict) else None
        if not isinstance(cur, dict):
            return False, None
        if cur.get("manuallyConfirmed") and cur.get("status") not in (None, "not_provided"):
            cur_val = cur.get("value")
            if str(cur_val) != new_disp:
                return True, str(cur_val)
        return False, None

    # Age detection (never treat birth year as age)
    age_m = re.search(r"(?:age(?:\s+is)?|i am|aged|उम्र|వయసు|வயது|ವಯಸ್ಸು)\s*(\d{2})\b", low)
    if age_m:
        age = int(age_m.group(1))
        if 18 <= age <= 85:
            conf, prev = _manual_conflict("personal", "ageYears", str(age))
            items.append(
                OnboardingCandidateItem(
                    category="personal",
                    field_key="ageYears",
                    field_label="Age (Years)",
                    value=age,
                    status="known",
                    extracted_display=f"{age} years",
                    confidence="high",
                    conflicts_with_manual=conf,
                    existing_manual_display=prev,
                )
            )

    # Dependents: explicit zero vs count
    if re.search(r"\b(?:no|zero|0)\s+dependents?\b|कोई आश्रित नहीं|ఆశ్రితులు లేరు", low):
        conf, prev = _manual_conflict("family", "dependentCount", "0")
        items.append(
            OnboardingCandidateItem(
                category="family",
                field_key="dependentCount",
                field_label="Number of Dependents",
                value=0,
                status="zero",
                extracted_display="0 (Explicitly Zero)",
                confidence="high",
                conflicts_with_manual=conf,
                existing_manual_display=prev,
            )
        )
    else:
        dep_m = re.search(r"(\d+)\s*(?:dependents?|children|kids|बच्चे|आश्रित)", low)
        if dep_m:
            cnt = int(dep_m.group(1))
            if 0 <= cnt <= 20:
                conf, prev = _manual_conflict("family", "dependentCount", str(cnt))
                items.append(
                    OnboardingCandidateItem(
                        category="family",
                        field_key="dependentCount",
                        field_label="Number of Dependents",
                        value=cnt,
                        status="zero" if cnt == 0 else "known",
                        extracted_display=f"{cnt}",
                        confidence="high",
                        conflicts_with_manual=conf,
                        existing_manual_display=prev,
                    )
                )

    # Unknown employer cover NEVER becomes zero
    if re.search(
        r"(?:employer|company|office|group)\s+(?:life\s+)?(?:cover|insurance).*(?:don'?t\s+know|not\s+sure|unknown)"
        r"|(?:पता नहीं|माहित नाही|తెలియదు|தெரியாது|ಗೊತ್ತಿಲ್ಲ|അറിയില്ല|জানি না|ખબર નથી)",
        low,
    ):
        conf, prev = _manual_conflict("protection", "approximateCoverageAmountInr", "unknown")
        items.append(
            OnboardingCandidateItem(
                category="protection",
                field_key="hasEmployerLifeInsurance",
                field_label="Employer Life Insurance",
                value=True,
                status="known",
                extracted_display="Yes",
                confidence="medium",
            )
        )
        items.append(
            OnboardingCandidateItem(
                category="protection",
                field_key="approximateCoverageAmountInr",
                field_label="Existing Coverage Amount (INR)",
                value=None,
                status="unknown",
                extracted_display="Unknown (kept distinct from ₹0)",
                confidence="needs_clarification",
                conflicts_with_manual=conf,
                existing_manual_display=prev,
            )
        )

    # Monthly income heuristic
    inc_val = _parse_inr_amount(
        transcript,
        r"(?:monthly\s+income|earn|salary|आय|आदాయం|சம்பளம்)\s*(?:is|of|:|₹|inr)?\s*(\d[\d,]*(?:\.\d+)?)\s*(lakh|lakhs|lac|cr|crore|k|लाख|करोड़|లక్షలు)?",
    )
    if inc_val is not None:
        conf, prev = _manual_conflict("responsibilities", "approximateMonthlyIncomeInr", str(inc_val))
        items.append(
            OnboardingCandidateItem(
                category="responsibilities",
                field_key="approximateMonthlyIncomeInr",
                field_label="Approximate Monthly Income (INR)",
                value=inc_val,
                status="zero" if inc_val == 0 else "known",
                extracted_display=f"₹{inc_val:,}",
                confidence="medium",
                conflicts_with_manual=conf,
                existing_manual_display=prev,
            )
        )

    # Existing loans explicit zero
    if re.search(r"\b(?:no|zero)\s+(?:existing\s+)?loans?\b|कोई कर्ज नहीं|कोई लोन नहीं|లోన్ లేదు", low):
        items.append(
            OnboardingCandidateItem(
                category="responsibilities",
                field_key="hasExistingLoans",
                field_label="Existing Loans",
                value=False,
                status="zero",
                extracted_display="No active loans (Explicitly Zero)",
                confidence="high",
            )
        )

    return items


def _missing_core_fields(existing_record: dict[str, Any]) -> list[str]:
    required_paths = [
        ("personal", "ageYears", "Age"),
        ("personal", "occupation", "Occupation"),
        ("family", "dependentCount", "Dependents"),
        ("responsibilities", "approximateMonthlyIncomeInr", "Monthly Income"),
        ("responsibilities", "approximateMonthlyExpensesInr", "Monthly Expenses"),
        ("protection", "approximateCoverageAmountInr", "Existing Life Cover"),
    ]
    missing: list[str] = []
    for cat, key, label in required_paths:
        sec = existing_record.get(cat) if isinstance(existing_record, dict) else None
        fld = sec.get(key) if isinstance(sec, dict) else None
        status_val = fld.get("status") if isinstance(fld, dict) else "not_provided"
        if status_val in (None, "not_provided"):
            missing.append(label)
    return missing


def extract_onboarding_turn_structured(
    *,
    transcript: str,
    locale: str,
    active_category: OnboardingCat,
    existing_record: dict[str, Any],
    gemini_api_key: str,
    gemini_model: str,
) -> dict[str, object]:
    """Extract validated onboarding field candidates without silently overwriting confirmed data."""
    norm_loc = normalize_locale(locale) or "en"
    candidates: list[OnboardingCandidateItem] = []
    follow_up = _FOLLOW_UP_BY_LOCALE.get(norm_loc, _FOLLOW_UP_BY_LOCALE["en"])[active_category]
    provider_used = "deterministic_extractor"

    if gemini_api_key.strip():
        try:
            client = genai.Client(api_key=gemini_api_key.strip())
            allowed_keys = ", ".join(_FIELD_DEFS.keys())
            lang_name = LOCALE_LANGUAGE_NAMES.get(norm_loc, "English")
            prompt = (
                f"You are extracting customer onboarding fields from speech in {lang_name}.\n"
                f"Allowed fieldKey values ONLY: {allowed_keys}.\n"
                "STRICT RULES:\n"
                "1. NEVER invent or assume details not explicitly stated.\n"
                "2. If customer states they do NOT know a value (e.g. employer life cover amount), emit status='unknown' and value=null (NEVER 0).\n"
                "3. Only emit status='zero' and value=0 (or false for booleans) when the customer explicitly affirms zero/none.\n"
                "4. Write assistantReply warmly in the SAME language "
                f"({lang_name}) acknowledging what was shared and asking one gentle next question.\n"
                f"ACTIVE_CATEGORY: {active_category}\n"
                f"CUSTOMER_UTTERANCE: {transcript}\n"
                'Return strictly JSON: {"candidates":[{"fieldKey":"...","value":...,"status":"known|zero|unknown","confidence":"high|medium|needs_clarification"}],"assistantReply":"..."}'
            )
            resp = client.models.generate_content(model=gemini_model, contents=prompt)
            raw = (resp.text or "").strip()
            cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw, flags=re.I | re.S).strip()
            data = json.loads(cleaned)
            if isinstance(data, dict):
                raw_reply = str(data.get("assistantReply") or "").strip()
                if raw_reply:
                    follow_up = raw_reply
                raw_cands = data.get("candidates")
                if isinstance(raw_cands, list):
                    for item in raw_cands:
                        if not isinstance(item, dict):
                            continue
                        fkey = str(item.get("fieldKey") or "")
                        if fkey not in _FIELD_DEFS:
                            continue
                        cat, label = _FIELD_DEFS[fkey]
                        st = str(item.get("status") or "known")
                        if st not in ("known", "zero", "unknown"):
                            continue
                        val = item.get("value")
                        if st == "unknown":
                            val = None
                        elif st == "zero" and val is None:
                            val = False if fkey.startswith("has") else 0
                        # Basic bound validation
                        if fkey == "ageYears" and val is not None:
                            if not isinstance(val, int | float) or not (18 <= int(val) <= 85):
                                continue
                            val = int(val)
                        elif fkey.endswith("Inr") and val is not None:
                            if not isinstance(val, int | float) or float(val) < 0:
                                continue
                            val = int(round(float(val)))

                        disp = (
                            "Unknown (Requires Clarification)"
                            if st == "unknown"
                            else (f"₹{val:,}" if fkey.endswith("Inr") and isinstance(val, int) else str(val))
                        )
                        sec = existing_record.get(cat) if isinstance(existing_record, dict) else None
                        cur = sec.get(fkey) if isinstance(sec, dict) else None
                        conflicts = False
                        prev_disp: str | None = None
                        if (
                            isinstance(cur, dict)
                            and cur.get("manuallyConfirmed")
                            and cur.get("status") not in (None, "not_provided")
                            and (str(cur.get("value")) != str(val) or cur.get("status") != st)
                        ):
                            conflicts = True
                            prev_disp = str(cur.get("value"))
                        conf_raw = str(item.get("confidence") or "medium")
                        conf: Literal["high", "medium", "needs_clarification"] = "medium"
                        if conf_raw == "high":
                            conf = "high"
                        elif conf_raw == "needs_clarification":
                            conf = "needs_clarification"
                        candidates.append(
                            OnboardingCandidateItem(
                                category=cat,
                                field_key=fkey,
                                field_label=label,
                                value=val if isinstance(val, str | int | bool) or val is None else str(val),
                                status=st,  # type: ignore[arg-type]
                                extracted_display=disp,
                                confidence=conf,
                                conflicts_with_manual=conflicts,
                                existing_manual_display=prev_disp,
                            )
                        )
                    provider_used = f"gemini:{gemini_model}"
        except Exception:  # noqa: BLE001
            candidates = []

    if not candidates:
        candidates = _heuristic_multilingual_extract(transcript, existing_record)

    missing_fields = _missing_core_fields(existing_record)
    return {
        "locale": norm_loc,
        "active_category": active_category,
        "provider_used": provider_used,
        "requires_explicit_confirmation": True,
        "candidates": [
            {
                "id": f"ext-{active_category}-{c.field_key}",
                "category": c.category,
                "fieldKey": c.field_key,
                "fieldLabel": c.field_label,
                "value": c.value,
                "status": c.status,
                "extractedDisplay": c.extracted_display,
                "sourceUtterance": transcript,
                "confidence": c.confidence,
                "conflictsWithManual": c.conflicts_with_manual,
                "existingManualDisplay": c.existing_manual_display,
            }
            for c in candidates
        ],
        "missing_core_fields": missing_fields,
        "assistant_reply": follow_up,
    }


def synthesize_isolated_advisor_reply(
    *,
    prompt_text: str,
    locale: str,
    scoped_brief: dict[str, object],
    gemini_api_key: str,
    gemini_model: str,
) -> tuple[str, str]:
    """Generate Advisor Prep guidance grounded ONLY in explicitly consented appointment brief."""
    norm_loc = normalize_locale(locale) or "en"
    lang_name = LOCALE_LANGUAGE_NAMES.get(norm_loc, "English")

    topic = str(scoped_brief.get("topic") or "Life protection planning session")
    customer_label = str(scoped_brief.get("customer_display_name") or "Consented Client")
    gap_note = (
        str(scoped_brief["shared_financial_gap_summary"])
        if scoped_brief.get("shared_financial_gap_summary")
        else "REDACTED by customer preference (do not estimate or ask for private totals)."
    )
    horizon_note = (
        str(scoped_brief["shared_horizon_and_dependents"])
        if scoped_brief.get("shared_horizon_and_dependents")
        else "REDACTED by customer preference."
    )
    shortlist_note = (
        str(scoped_brief["shared_shortlisted_plans"])
        if scoped_brief.get("shared_shortlisted_plans")
        else "Not shared by customer."
    )

    if gemini_api_key.strip():
        try:
            client = genai.Client(api_key=gemini_api_key.strip())
            llm_prompt = (
                f"You are NaviSuRe's Advisor Consultation Preparation Copilot responding in {lang_name}.\n"
                "STRICT ISOLATION RULES:\n"
                "1. You ONLY have access to the CONSENTED_BRIEF below. You have ZERO access to PolicyLens PDFs, private Unified AI chat logs, or unconsented customer records.\n"
                "2. Never perform HLV/Needs arithmetic or guess redacted items marked REDACTED.\n"
                "3. Keep your response concise (<= 110 words), neutral, and strictly in "
                f"{lang_name}.\n"
                f"CUSTOMER_LABEL: {customer_label}\n"
                f"TOPIC: {topic}\n"
                f"SHARED_GAP: {gap_note}\n"
                f"SHARED_HORIZON: {horizon_note}\n"
                f"SHARED_SHORTLIST: {shortlist_note}\n"
                f"ADVISOR_QUESTION: {prompt_text}"
            )
            resp = client.models.generate_content(model=gemini_model, contents=llm_prompt)
            txt = (resp.text or "").strip()
            if txt:
                return txt, f"gemini:{gemini_model}"
        except Exception as exc:  # noqa: BLE001
            logger.warning("Isolated advisor prep LLM fallback triggered: %s", type(exc).__name__)

    fallback = (
        f"[Advisor Prep · {customer_label}] Topic: {topic}. "
        f"Financial Gap Brief: {gap_note} Horizon Brief: {horizon_note} "
        "Remember: Customer PolicyLens PDFs and private Unified AI logs remain isolated; never compute ad-hoc HLV figures."
    )
    return fallback, "deterministic_advisor_prep"
