"""Curated synthetic multilingual & English life-insurance datasets with strict train/val/test split.

Provenance disclosure: All examples in this module are curated synthetic pipeline fixtures
(`synthetic_pipeline_only`). They verify reproducible training, evaluation, and multilingual
routing mechanics and MUST NOT be misrepresented as real-world clinical/market performance.
"""

from __future__ import annotations

from dataclasses import dataclass

SEMANTIC_TRAIN_PAIRS: list[tuple[str, str, float]] = [
    (
        "term life death benefit lump sum payout to nominee",
        "Guaranteed death benefit paid to family nominee on policyholder demise",
        0.95,
    ),
    (
        "12-month suicide exclusion waiting period clause",
        "Policy excludes suicide within first twelve months of risk commencement",
        0.94,
    ),
    (
        "primary residence real estate excluded from liquid cover offset",
        "Illiquid residential property does not offset life cover shortfall",
        0.93,
    ),
    (
        "employer group term insurance ends upon job resignation",
        "Workplace group life cover ceases when leaving the employer",
        0.95,
    ),
    (
        "human life value earning replacement horizon until retirement",
        "Present value of future net income over remaining working years",
        0.92,
    ),
    (
        "परिवार की सुरक्षा के लिए टर्म इंश्योरेंस कवर",
        "Pure term life protection cover for family income security",
        0.91,
    ),
    (
        "కుటుంబ ఆర్థిక భద్రత కోసం జీవిత బీమా అవసరం",
        "Life insurance protection gap analysis for family financial safety",
        0.90,
    ),
    (
        "policy waiting period for pre-existing condition",
        "Death benefit sum assured fixed level premium waiver",
        0.12,
    ),
    (
        "critical illness hospital reimbursement claim",
        "Pure term life mortality protection without hospitalization benefit",
        0.15,
    ),
    (
        "guaranteed investment stock market bonus",
        "Pure term protection with zero maturity return on survival",
        0.10,
    ),
    (
        "grace period for late annual premium revival",
        "Thirty-day grace window to pay overdue renewal premium",
        0.92,
    ),
    (
        "terminal illness accelerated benefit rider",
        "Early payout option upon certified terminal medical diagnosis",
        0.90,
    ),
    (
        "suicide clause payout within first policy year",
        "Eighty percent of premiums refunded during initial twelve-month suicide exclusion",
        0.93,
    ),
    (
        "spouse monthly income and household expenses budget check",
        "Assessing family recurring living costs and premium affordability capacity",
        0.91,
    ),
    (
        "accidental permanent disability waiver of premium rider",
        "Future policy premiums waived after certified accidental permanent total disability",
        0.94,
    ),
    (
        "dependent children higher education liability goal",
        "Funding child college milestone expenses inside Needs Approach cover sizing",
        0.92,
    ),
    (
        "बच्चों की शिक्षा और गृह ऋण दायित्व की सुरक्षा",
        "Covering dependent education milestones and home mortgage liabilities",
        0.91,
    ),
    (
        "తల్లిదండ్రుల వైద్య మరియు కుటుంబ అవసరాల భద్రత",
        "Household family dependency and future obligation protection planning",
        0.90,
    ),
    (
        "குடும்ப வருமான பாதுகாப்பிற்கான கால ஆயுள் காப்பீடு",
        "Pure term mortality insurance replacing breadwinner earnings",
        0.91,
    ),
    (
        "ಕುಟುಂಬದ ಜೀವ ವಿಮಾ ರಕ್ಷಣೆಯ ಕೊರತೆ ವಿಶ್ಲೇಷಣೆ",
        "Evaluating household life protection gap deterministically",
        0.90,
    ),
    (
        "കുടുംബ വരുമാന സുരക്ഷയ്ക്കായി ടേം ഇൻഷുറൻസ്",
        "Term life policy safeguarding nominee income stream",
        0.90,
    ),
    (
        "পরিবারের আর্থিক নিরাপত্তার জন্য মেয়াদী জীবন বীমা",
        "Pure term protection plan for family financial resilience",
        0.91,
    ),
    (
        "कौटुंबिक आर्थिक सुरक्षिततेसाठी शुद्ध मुदत विमा योजना",
        "Pure term life insurance policy protecting dependents",
        0.92,
    ),
    (
        "પરિવારની આવક સુરક્ષા માટે ટર્મ લાઇફ ઇન્શ્યોરન્સ",
        "Term life protection plan covering nominee financial needs",
        0.91,
    ),
    (
        "vehicle third-party motor liability claim settlement",
        "Individual life insurance death sum assured calculation",
        0.10,
    ),
    (
        "short-term equity mutual fund SIP tax saving",
        "Waiting period and policy exclusions verification audit",
        0.12,
    ),
    (
        "dental root canal outpatient hospital bill",
        "Level term life insurance nominee death benefit",
        0.09,
    ),
    (
        "travel baggage delay flight cancellation cover",
        "Human Life Value deterministic protection gap formula",
        0.11,
    ),
    (
        "home burglary fire property contents insurance",
        "Employer group term life cover portability assessment",
        0.13,
    ),
    (
        "guaranteed crypto staking high yield return",
        "Auditable suitability hard filter for pure term life protection",
        0.07,
    ),
]

SEMANTIC_VAL_PAIRS: list[tuple[str, str, float]] = [
    (
        "net protection gap after deducting liquid savings and existing term cover",
        "Remaining life cover shortfall subtracting liquid assets and active policies",
        0.94,
    ),
    (
        "hypothetical FutureShield income drop sensitivity test",
        "Simulated household cashflow stress test under hypothetical income shock",
        0.93,
    ),
    ("कुटुंब संरक्षण अंतर आकलन", "Family life protection shortfall assessment", 0.90),
    (
        "verified IRDAI registered advisor slot reservation",
        "Transactional booking with an approved life insurance advisor",
        0.91,
    ),
    (
        "auto insurance collision repair coverage",
        "Pure life insurance mortality risk protection policy",
        0.08,
    ),
    (
        "credit card reward lounge airport access benefit",
        "Policy exclusion waiting period clause verification",
        0.09,
    ),
]

SEMANTIC_TEST_PAIRS: list[tuple[str, str, float]] = [
    (
        "policy exclusion for undisclosed pre-existing hazard",
        "Coverage void or limited due to material non-disclosure exclusion",
        0.93,
    ),
    (
        "eligible deterministic suitability rules before ranking",
        "Auditable entry-age and income hard filters gate recommendations",
        0.94,
    ),
    ("தனிநபர் ஆயுள் காப்பீட்டுத் தேவைகள்", "Personal life insurance protection needs evaluation", 0.89),
    (
        "DPDP explicit consent required before sharing gap summary",
        "Customer data privacy authorization gating advisor brief sharing",
        0.92,
    ),
    ("health insurance OPD dental reimbursement", "Term life insurance death cover policy", 0.11),
    ("flight delay travel insurance baggage loss claim", "Human Life Value income horizon model", 0.08),
]

INTENT_LABELS: tuple[str, ...] = (
    "financial_discovery",
    "life_cover_affordability",
    "insurance_discovery",
    "policy_auditor",
    "customer_advisory",
    "appointment_followup",
)

INTENT_TRAIN_SAMPLES: list[tuple[str, str]] = [
    # financial_discovery (12)
    ("Update my dependents, household expenses, and outstanding home loan balance", "financial_discovery"),
    ("Save my monthly income, liquid savings, and existing employer group cover details", "financial_discovery"),
    ("Add my spouse details, child education fund target, and car EMI", "financial_discovery"),
    ("Record that my employer cover amount is unknown without converting it to zero", "financial_discovery"),
    ("How do I fill my onboarding income, liabilities, and asset details?", "financial_discovery"),
    ("मेरी वार्षिक आय और आश्रित बच्चों की जानकारी जोड़ें", "financial_discovery"),
    ("मेरे होम लोन की शेष राशि और मासिक ईएमआई अपडेट करें", "financial_discovery"),
    ("నా నెలవారీ ఖర్చులు మరియు లోన్ వివరాలు నమోదు చేయండి", "financial_discovery"),
    ("கடன் தொகை மற்றும் சேமிப்பு விவரங்களைப் புதுப்பிக்கவும்", "financial_discovery"),
    ("ನನ್ನ ಮಾಸಿಕ ಆದಾಯ, ಸಾಲ ಮತ್ತು ಆಶ್ರಿತರ ವಿವರಗಳನ್ನು ನವೀಕರಿಸಿ", "financial_discovery"),
    ("മാസ വരുമാനവും വായ്പാ വിവരങ്ങളും ഓൺബോർഡിംഗിൽ ചേർക്കുക", "financial_discovery"),
    ("আমার আয়, সঞ্চয় এবং নির্ভরশীলদের তথ্য আপডেট করুন", "financial_discovery"),
    # life_cover_affordability (12)
    ("Calculate my HLV protection gap and run FutureShield stress scenario", "life_cover_affordability"),
    ("Measure my net required life cover under Needs Approach and check premium affordability", "life_cover_affordability"),
    ("What happens to my family protection gap in FutureShield under an expense shock?", "life_cover_affordability"),
    ("Check whether a 1.5 crore cover premium fits comfortably inside my monthly budget", "life_cover_affordability"),
    ("Run deterministic protection gap calculation and check affordability band", "life_cover_affordability"),
    ("मेरे प्रीमियम बजट और फ्यूचरशील्ड तनाव परीक्षण की गणना करें", "life_cover_affordability"),
    ("मेरा ह्यूमन लाइफ वैल्यू और सुरक्षा अंतर कितना है", "life_cover_affordability"),
    ("నా రక్షణ అంతరం మరియు ప్రీమియం సామర్థ్యాన్ని లెక్కించండి", "life_cover_affordability"),
    ("என் குடும்ப பாதுகாப்பு இடைவெளி மற்றும் பிரீமியம் தகுதியை கணக்கிடுங்கள்", "life_cover_affordability"),
    ("ನನ್ನ ಪ್ರೊಟೆಕ್ಷನ್ ಗ್ಯಾಪ್ ಮತ್ತು ಫ್ಯೂಚರ್‌ಶೀಲ್ಡ್ ಒತ್ತಡ ಪರೀಕ್ಷೆ ಲೆಕ್ಕಹಾಕಿ", "life_cover_affordability"),
    ("എന്റെ പ്രൊട്ടക്ഷൻ ഗ്യാപ്പും പ്രീമിയം ശേഷിയും കണക്കാക്കുക", "life_cover_affordability"),
    ("আমার সুরক্ষা ঘাটতি এবং প্রিমিয়াম সাধ্যতা হিসাব করুন", "life_cover_affordability"),
    # insurance_discovery (12)
    ("Compare pure term plans I am eligible for based on income", "insurance_discovery"),
    ("Show suitable life insurance products that pass eligibility hard filters", "insurance_discovery"),
    ("Which term life insurance policies offer higher sum assured for my age?", "insurance_discovery"),
    ("Compare plan features, riders, and entry age eligibility across synthetic products", "insurance_discovery"),
    ("Recommend pure protection plans matching my profile without failed eligibility", "insurance_discovery"),
    ("मेरी आयु और आय के लिए उपयुक्त जीवन बीमा योजनाएं दिखाएं", "insurance_discovery"),
    ("शुद्ध टर्म इंश्योरेंस प्लान की तुलना और पात्रता जांच दिखाएं", "insurance_discovery"),
    ("నా వయసు మరియు ఆదాయానికి సరిపోయే టర్మ్ ఇన్సూరెన్స్ ప్లాన్లు చూపండి", "insurance_discovery"),
    ("என் வயதுக்கு ஏற்ற தகுதியான ஆயுள் காப்பீட்டுத் திட்டங்களை ஒப்பிடுங்கள்", "insurance_discovery"),
    ("माझ्या कुटुंबासाठी योग्य मुदत विमा योजना सुचवा", "insurance_discovery"),
    ("મારી આવક મુજબ યોગ્ય ટર્મ ઇન્શ્યોરન્સ પ્લાનની તુલના કરો", "insurance_discovery"),
    ("আমার জন্য উপযুক্ত মেয়াদী জীবন বীমা পরিকল্পনাগুলি তুলনা করুন", "insurance_discovery"),
    # policy_auditor (12)
    ("Verify the waiting period and suicide exclusion clause in my uploaded PDF", "policy_auditor"),
    ("Audit the exclusions, grace period, and riders inside my policy document", "policy_auditor"),
    ("Check whether claim payout is restricted during the first twelve months of this policy", "policy_auditor"),
    ("Find exact page and section evidence for pre-existing illness exclusions in PolicyLens", "policy_auditor"),
    ("Read my uploaded policy schedule and verify the revival clause wording", "policy_auditor"),
    ("मेरी पॉलिसी दस्तावेज़ में बहिष्करण खंड की जांच करें", "policy_auditor"),
    ("पॉलिसी पीडीएफ में प्रतीक्षा अवधि और शर्तें सत्यापित करें", "policy_auditor"),
    ("నా పాలసీ డాక్యుమెంట్లోని మినహాయింపు నిబంధనను తనిఖీ చేయండి", "policy_auditor"),
    ("என் பாலிசி ஆவணத்தில் காத்திருப்பு கால விதியை சரிபார்க்கவும்", "policy_auditor"),
    ("আমার পলিসি নথির শর্তাবলী ও অপেক্ষার সময় যাচাই করুন", "policy_auditor"),
    ("माझ्या पॉलिसी दस्तऐवजातील अटी आणि अपवाद तपासा", "policy_auditor"),
    ("મારા પોલિસી દસ્તાવેજમાં વેઇટિંગ પિરિયડ અને શરતો ચકાસો", "policy_auditor"),
    # customer_advisory (12)
    ("Explain in simple words how term insurance protects my family", "customer_advisory"),
    ("Clarify the difference between life insurance protection and health hospitalization cover", "customer_advisory"),
    ("Explain how DPDP consent controls my privacy on this advisory platform", "customer_advisory"),
    ("Why is primary home value kept separate from liquid cover offsets?", "customer_advisory"),
    ("Explain clearly what Unknown versus Explicitly Zero means for my analysis", "customer_advisory"),
    ("टर्म प्लान कैसे काम करता है यह सरल भाषा में समझाएं", "customer_advisory"),
    ("जीवन बीमा और स्वास्थ्य बीमा के बीच का अंतर सरल शब्दों में बताएं", "customer_advisory"),
    ("టర్మ్ ఇన్సూరెన్స్ కుటుంబానికి ఎలా భద్రత ఇస్తుందో సులభంగా వివరించండి", "customer_advisory"),
    ("ஆயுள் காப்பீடு எவ்வாறு செயல்படுகிறது என்பதை எளிமையாக விளக்கவும்", "customer_advisory"),
    ("ಜೀವ ವಿಮೆ ಮತ್ತು ಡೇಟಾ ಗೌಪ್ಯತೆ ಹಕ್ಕುಗಳನ್ನು ಸರಳವಾಗಿ ವಿವರಿಸಿ", "customer_advisory"),
    ("टर्म इन्शुरन्सचे फायदे सोप्या भाषेत समजावून सांगा", "customer_advisory"),
    ("টার্ম ইন্স্যুরেন্স কীভাবে পরিবারকে সুরক্ষিত রাখে তা সহজ ভাষায় বোঝান", "customer_advisory"),
    # appointment_followup (12)
    ("Book a slot with a verified advisor for next Tuesday morning", "appointment_followup"),
    ("View available consultation slots and reschedule my upcoming advisor appointment", "appointment_followup"),
    ("Cancel or manage my scheduled video call booking with an insurance specialist", "appointment_followup"),
    ("Connect me with a verified human advisor who speaks Hindi or Telugu", "appointment_followup"),
    ("Review my follow-up notes and advisor callback request status", "appointment_followup"),
    ("सत्यापित सलाहकार के साथ अपॉइंटमेंट स्लॉट बुक करें", "appointment_followup"),
    ("मेरी सलाहकार मीटिंग का समय बदलें या रद्द करें", "appointment_followup"),
    ("ధృవీకరించబడిన సలహాదారుతో అపాయింట్‌మెంట్ బుక్ చేయండి", "appointment_followup"),
    ("சரிபார்க்கப்பட்ட ஆலோசகருடன் சந்திப்பு முன்பதிவு செய்யுங்கள்", "appointment_followup"),
    ("सल्लागारासोबत भेट बुक करा किंवा वेळ बदला", "appointment_followup"),
    ("સલાહકાર સાથે એપોઇન્ટમેન્ટ બુક કરવી છે", "appointment_followup"),
    ("যাচাইকৃত পরামর্শদাতার সাথে অ্যাপয়েন্টমেন্ট নির্ধারণ করুন", "appointment_followup"),
]

INTENT_VAL_SAMPLES: list[tuple[str, str]] = [
    ("Check my liquid savings and liabilities in onboarding", "financial_discovery"),
    ("Update household expenses and dependent spouse information", "financial_discovery"),
    ("What is my net required cover and FutureShield shortfall?", "life_cover_affordability"),
    ("Evaluate monthly premium affordability against my household budget", "life_cover_affordability"),
    ("Which life insurance products pass suitability hard filters?", "insurance_discovery"),
    ("Find eligible pure term products with minimum sum assured match", "insurance_discovery"),
    ("Check exclusions on page 3 of my policy schedule", "policy_auditor"),
    ("Verify claim wording against PolicyLens uploaded clauses", "policy_auditor"),
    ("टर्म इन्शुरन्सचे फायदे साध्या भाषेत सांगा", "customer_advisory"),
    ("Explain how NaviSuRe protects user consent and privacy rights", "customer_advisory"),
    ("Reschedule my video call appointment with advisor", "appointment_followup"),
    ("Find open tomorrow slots for a verified human advisor consultation", "appointment_followup"),
]

INTENT_TEST_SAMPLES: list[tuple[str, str]] = [
    ("Record unknown employer group life cover without assuming zero", "financial_discovery"),
    ("Enter my dependents count and annual household loan EMI", "financial_discovery"),
    ("Can I afford a 2 crore 25-year term cover under income drop stress?", "life_cover_affordability"),
    ("Calculate HLV and Needs Approach protection shortfall", "life_cover_affordability"),
    ("Rank eligible pure term plans with transparent exclusions", "insurance_discovery"),
    ("Show filtered life protection products for my age bracket", "insurance_discovery"),
    ("Does this uploaded policy wording exclude hazardous adventure sports?", "policy_auditor"),
    ("Check suicide clause and grace period inside uploaded policy PDF", "policy_auditor"),
    ("பூஜ்ஜியம் அல்லாத தெரியாத மதிப்புகள் பற்றி எளிமையாக விளக்கவும்", "customer_advisory"),
    ("Clarify why FutureShield sensitivity is hypothetical and not guaranteed", "customer_advisory"),
    ("Show available afternoon appointment slots with verified advisors", "appointment_followup"),
    ("Book a human advisor review call with consent summary", "appointment_followup"),
]


@dataclass(frozen=True, slots=True)
class PolicyRetrievalCase:
    query: str
    positive_clause: str
    negative_clause: str
