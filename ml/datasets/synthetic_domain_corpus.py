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
        "auto insurance collision repair coverage",
        "Pure life insurance mortality risk protection policy",
        0.08,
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
    ("health insurance OPD dental reimbursement", "Term life insurance death cover policy", 0.11),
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
    (
        "Update my dependents, household expenses, and outstanding home loan balance",
        "financial_discovery",
    ),
    ("मेरी वार्षिक आय और आश्रित बच्चों की जानकारी जोड़ें", "financial_discovery"),
    ("నా నెలవారీ ఖర్చులు మరియు లోన్ వివరాలు నమోదు చేయండి", "financial_discovery"),
    (
        "Calculate my HLV protection gap and run FutureShield stress scenario",
        "life_cover_affordability",
    ),
    ("मेरे प्रीमियम बजट और फ्यूचरशील्ड तनाव परीक्षण की गणना करें", "life_cover_affordability"),
    ("Compare pure term plans I am eligible for based on income", "insurance_discovery"),
    ("मेरी आयु और आय के लिए उपयुक्त जीवन बीमा योजनाएं दिखाएं", "insurance_discovery"),
    ("Verify the waiting period and suicide exclusion clause in my uploaded PDF", "policy_auditor"),
    ("मेरी पॉलिसी दस्तावेज़ में बहिष्करण खंड की जांच करें", "policy_auditor"),
    ("Explain in simple words how term insurance protects my family", "customer_advisory"),
    ("टर्म प्लान कैसे काम करता है यह सरल भाषा में समझाएं", "customer_advisory"),
    ("Book a slot with a verified advisor for next Tuesday morning", "appointment_followup"),
    ("சரிபார்க்கப்பட்ட ஆலோசகருடன் சந்திப்பு முன்பதிவு செய்யுங்கள்", "appointment_followup"),
    ("கடன் தொகை மற்றும் சேமிப்பு விவரங்களைப் புதுப்பிக்கவும்", "financial_discovery"),
    ("എന്റെ പ്രൊട്ടക്ഷൻ ഗ്യാപ്പും പ്രീമിയം ശേഷിയും കണക്കാക്കുക", "life_cover_affordability"),
    ("আমার পলিসি নথির শর্তাবলী ও অপেক্ষার সময় যাচাই করুন", "policy_auditor"),
    ("माझ्या कुटुंबासाठी योग्य मुदत विमा योजना सुचवा", "insurance_discovery"),
    ("સલાહકાર સાથે એપોઇન્ટમેન્ટ બુક કરવી છે", "appointment_followup"),
]

INTENT_VAL_SAMPLES: list[tuple[str, str]] = [
    ("Check my liquid savings and liabilities in onboarding", "financial_discovery"),
    ("What is my net required cover and FutureShield shortfall?", "life_cover_affordability"),
    ("Which life insurance products pass suitability hard filters?", "insurance_discovery"),
    ("Check exclusions on page 3 of my policy schedule", "policy_auditor"),
    ("टर्म इन्शुरन्सचे फायदे साध्या भाषेत सांगा", "customer_advisory"),
    ("Reschedule my video call appointment with advisor", "appointment_followup"),
]

INTENT_TEST_SAMPLES: list[tuple[str, str]] = [
    ("Record unknown employer group life cover without assuming zero", "financial_discovery"),
    (
        "Can I afford a 2 crore 25-year term cover under income drop stress?",
        "life_cover_affordability",
    ),
    ("Rank eligible pure term plans with transparent exclusions", "insurance_discovery"),
    ("Does this uploaded policy wording exclude hazardous adventure sports?", "policy_auditor"),
    ("பூஜ்ஜியம் அல்லாத தெரியாத மதிப்புகள் பற்றி எளிமையாக விளக்கவும்", "customer_advisory"),
    ("Show available afternoon appointment slots with verified advisors", "appointment_followup"),
]


@dataclass(frozen=True, slots=True)
class PolicyRetrievalCase:
    query: str
    positive_clause: str
    negative_clause: str
