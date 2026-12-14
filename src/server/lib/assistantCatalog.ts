// PUBLIC PAGES FOR NAVBHARATAI'S SPECIALIST ASSISTANTS (owner 2026-12-14: "indian user jo jo search kar
// sakte hai, woh sab banao").
//
// WHY. The app has dozens of working specialist assistants (Kisan, CA / Tax, Sarkari Yojana, Resume …) and
// no page a search engine could read for any of them, so a person searching "kisan ai" or a Hindi phrase
// for a government-scheme helper could never land on the assistant that answers it. Each entry below is
// ONE real assistant, and its page opens that assistant.
//
// 🔒 NOT DOORWAY PAGES. One page per assistant that exists and is switched on, never one per keyword.
// `label` and `about` are the assistant's own card text from ProfessionalsView.tsx, and
// tests/everyAssistantHasAPublicPage.test.ts fails when they drift, when an active card has neither a
// page nor a reason in ASSISTANT_PAGE_EXCLUDED, or when a page names an assistant that is gone.
//
// 🔒 HINDI LIVES HERE, ON THE SERVER. The UI language rule keeps client code English; these are public
// search pages, like the use-case pages in useCaseCatalog.ts, written for people who search in Hindi.
//
// White-label: no AI vendor or model is named. Nothing here promises a result, a rating or a price.

export const ASSISTANT_INDEX_PATH = '/ai';

export interface AssistantPage {
  /** The assistant's id: its ViewType in the app and its id in the professionals registry. */
  id: string;
  slug: string;
  /** The card's label, verbatim. */
  label: string;
  /** The card's description, verbatim: what it does and where it stops. */
  about: string;
  hiName: string;
  /** Meta description, English. */
  description: string;
  /** What it is, in Hindi. */
  hi: string;
  /** Three things a person might type. Examples only. */
  asks: readonly string[];
}

export interface AssistantGroup { key: string; hi: string; en: string; pages: readonly AssistantPage[] }

/**
 * Active cards that deliberately have NO public page, each with its reason. A card that is in neither
 * this map nor the catalogue fails the census test.
 */
export const ASSISTANT_PAGE_EXCLUDED: Readonly<Record<string, string>> = {
  sda_chat: 'Medical (MEDICAL_PROFESSIONAL_IDS): hidden in the phone app for Play policy; no public health landing page.',
  pharmacist_ai: 'Medical (MEDICAL_PROFESSIONAL_IDS): medicine information is not offered to search traffic.',
  firstaid_ai: 'Medical (MEDICAL_PROFESSIONAL_IDS): an emergency is a phone call, not a search landing page.',
  maternity_ai: 'Medical (MEDICAL_PROFESSIONAL_IDS): pregnancy guidance is not offered to search traffic.',
  nbi_pro_chat: 'The app builder has its own pages: /ai-app-builder, /how-it-works and /apps.',
  repo_analyst: 'A developer tool with its own backend; not a specialist assistant.',
};

export const ASSISTANT_GROUPS: readonly AssistantGroup[] = [
  {
    key: "study", hi: "पढ़ाई और परीक्षा", en: "Study and exams",
    pages: [
      {
        id: "teacher_ai", slug: "teacher-ai", label: "Teacher AI", hiName: "टीचर AI",
        about: "Explains concepts, solves doubts step by step, lesson plans, quizzes & exam study plans.",
        description: "Teacher AI in Hindi and English: concepts explained simply, doubts solved step by step, quizzes and exam study plans.",
        hi: "टीचर AI एक ऐसा शिक्षक है जो आपकी भाषा में पढ़ाता है। कोई भी टॉपिक आसान शब्दों और उदाहरण से समझाता है, सवाल को एक-एक कदम में हल करता है, और परीक्षा के लिए पढ़ाई की योजना बनाता है। आप चाहें तो यह आपसे क्विज़ भी ले सकता है।",
        asks: ["प्रकाश संश्लेषण आसान भाषा में समझाओ", "Class 10 maths ka 1 hafte ka study plan bana do", "इस सवाल को step by step हल करो"],
      },
      {
        id: "mathscience_ai", slug: "maths-science-solver", label: "Maths & Science Solver", hiName: "गणित और विज्ञान सॉल्वर AI",
        about: "Step-by-step solutions & concepts for maths (algebra/trig/calculus) & science (physics/chemistry/biology), school to NEET/JEE — learn the method (hints first, not just answers).",
        description: "Maths and science solver: step-by-step solutions and concepts for school, NEET and JEE, with hints before answers.",
        hi: "गणित या विज्ञान का सवाल अटक गया हो तो यह AI उसे कदम-दर-कदम समझाता है। बीजगणित, त्रिकोणमिति, कैलकुलस, भौतिकी, रसायन और जीव विज्ञान — स्कूल से लेकर NEET और JEE तक। यह पहले इशारा देता है ताकि तरीका आपको खुद समझ आए, सिर्फ़ उत्तर नहीं।",
        asks: ["x² − 5x + 6 = 0 को हल करके समझाओ", "Newton ka doosra niyam example ke saath samjhao", "मोल कॉन्सेप्ट के 3 सवाल हल करवाओ"],
      },
      {
        id: "gk_ai", slug: "gk-current-affairs-ai", label: "General Knowledge & Current Affairs", hiName: "सामान्य ज्ञान और करेंट अफेयर्स AI",
        about: "Static GK (history/geography/polity/economy/science) with context, current-affairs concepts, exam study strategy & MCQ practice for UPSC/SSC/banking — accurate, verify latest facts.",
        description: "General knowledge and current affairs AI for UPSC, SSC and banking: static GK with context, strategy and MCQ practice.",
        hi: "इतिहास, भूगोल, राजव्यवस्था, अर्थव्यवस्था और विज्ञान का सामान्य ज्ञान यह AI संदर्भ के साथ समझाता है। UPSC, SSC और बैंकिंग जैसी परीक्षाओं के लिए पढ़ाई की रणनीति बताता है और MCQ का अभ्यास कराता है। ताज़ा घटनाओं की जानकारी आधिकारिक स्रोत से ज़रूर मिलाएँ।",
        asks: ["भारत के संविधान की प्रस्तावना समझाओ", "SSC ke liye history ke 10 MCQ pucho", "मौलिक अधिकार कौन-कौन से हैं?"],
      },
      {
        id: "sarkari_ai", slug: "sarkari-naukri-exam-guide", label: "Sarkari / Govt-Job Exam Guide", hiName: "सरकारी नौकरी परीक्षा गाइड AI",
        about: "Which exam for which job (UPSC/SSC/banking/railway/defence/PSC), eligibility & selection process, prep strategy & motivation — verify official notifications; never pay for a job.",
        description: "Sarkari naukri exam guide: which exam for which job (UPSC, SSC, banking, railway, defence), eligibility and prep strategy.",
        hi: "कौन-सी सरकारी नौकरी के लिए कौन-सी परीक्षा देनी होती है, उसकी योग्यता क्या है और चयन कैसे होता है — यह AI साफ़ बताता है। UPSC, SSC, बैंकिंग, रेलवे, रक्षा और राज्य PSC की तैयारी की रणनीति भी देता है। आधिकारिक नोटिफ़िकेशन ज़रूर देखें, और नौकरी के नाम पर किसी को पैसा कभी न दें।",
        asks: ["12वीं के बाद कौन-सी सरकारी परीक्षा दे सकता हूँ?", "SSC CGL ka selection process kya hai?", "रेलवे की तैयारी 6 महीने में कैसे करूँ?"],
      },
      {
        id: "aptitude_ai", slug: "mental-maths-aptitude-ai", label: "Mental Maths & Aptitude", hiName: "मेंटल मैथ्स और एप्टीट्यूड AI",
        about: "Mental-maths & Vedic tricks, quantitative aptitude, logical/verbal reasoning & speed-accuracy strategy for exams & placements — learn the WHY, then practise (accuracy-first).",
        description: "Mental maths and aptitude AI: Vedic tricks, quantitative aptitude and reasoning for exams and placements.",
        hi: "तेज़ गणना के तरीके, वैदिक गणित की ट्रिक, क्वांटिटेटिव एप्टीट्यूड और रीज़निंग — यह AI पहले बताता है कि तरीका क्यों काम करता है, फिर अभ्यास कराता है। प्रतियोगी परीक्षा और प्लेसमेंट की तैयारी के लिए, जहाँ गति के साथ सटीकता भी चाहिए।",
        asks: ["प्रतिशत के सवाल जल्दी हल करने की ट्रिक बताओ", "Time and work ke 5 sawaal practice karao", "दो अंकों का गुणा मन में कैसे करें?"],
      },
      {
        id: "english_ai", slug: "spoken-english-ai", label: "Spoken English / Tutor", hiName: "स्पोकन इंग्लिश AI ट्यूटर",
        about: "Conversation practice, gentle grammar & vocab fixes, writing (emails/essays), interview & IELTS-style prep — a patient tutor for every level. Practice builds fluency.",
        description: "Spoken English AI tutor: conversation practice, gentle grammar and vocabulary fixes, emails, interview and IELTS-style prep.",
        hi: "अंग्रेज़ी बोलने में झिझक हो तो यह AI धैर्य से अभ्यास कराता है। आप बातचीत करते हैं, यह आपकी ग्रामर और शब्दों की गलती प्यार से सुधारता है। ईमेल और निबंध लिखना, इंटरव्यू और IELTS जैसी तैयारी भी इसमें है। यह हर स्तर के सीखने वाले के लिए है।",
        asks: ["Mujhse English me roz ki baatcheet practice karao", "मेरा यह वाक्य सही है या नहीं, बताओ", "Interview me 'tell me about yourself' ka jawab banao"],
      },
      {
        id: "coding_ai", slug: "coding-sikho-ai", label: "Coding & Programming Tutor", hiName: "कोडिंग सिखाने वाला AI",
        about: "Learn to code (Python/JS), core concepts, debugging, data structures & algorithms (placements) & projects — teaches for understanding (hints first). To build apps, use Engineer AI.",
        description: "Coding tutor AI: learn Python and JavaScript, debugging, data structures and algorithms, with hints before answers.",
        hi: "प्रोग्रामिंग शुरू से सीखनी हो तो यह AI Python और JavaScript समझ के साथ सिखाता है। कोड की गलती ढूँढना, डेटा स्ट्रक्चर, एल्गोरिदम और प्रोजेक्ट — यह पहले इशारा देता है ताकि आप खुद सोचें। अगर आपको पूरा ऐप बनवाना है तो उसके लिए NavBharatAI का ऐप बिल्डर है।",
        asks: ["Python me loop kya hota hai, example do", "मेरे कोड में यह error क्यों आ रहा है?", "Placement ke liye DSA kahan se shuru karun?"],
      },
      {
        id: "thesis_ai", slug: "thesis-research-ai", label: "Thesis / Research Writer", hiName: "थीसिस और रिसर्च AI",
        about: "Research question, thesis structure, literature review, methodology, citations & draft editing.",
        description: "Thesis and research writing AI: research question, structure, literature review, methodology, citations and draft editing.",
        hi: "थीसिस या रिसर्च पेपर लिख रहे छात्रों के लिए यह AI शोध-प्रश्न को धार देता है, अध्यायों का ढाँचा बनाता है, लिटरेचर रिव्यू और मेथडोलॉजी में मदद करता है और संदर्भ सही फ़ॉर्मैट में लगाता है। यह कोई स्रोत या आँकड़ा खुद से नहीं गढ़ता — शोध आपका ही रहता है।",
        asks: ["मेरे रिसर्च टॉपिक को छोटा और साफ़ करो", "Thesis ke chapters ka structure bana do", "इन references को APA format में लगाओ"],
      },
      {
        id: "studyabroad_ai", slug: "study-abroad-ai", label: "Study-Abroad & Education", hiName: "विदेश में पढ़ाई गाइड AI",
        about: "Course/country/university choice, exams (IELTS/GRE/GMAT), applications & SOPs, scholarships & loans, student-visa process — honest guidance (verify officially; beware agent scams).",
        description: "Study abroad AI: choosing course, country and university, IELTS/GRE, applications and SOPs, scholarships, loans and student visas.",
        hi: "विदेश में पढ़ने का मन हो तो यह AI कोर्स, देश और यूनिवर्सिटी चुनने में मदद करता है। IELTS, GRE और GMAT, आवेदन और SOP, स्कॉलरशिप, एजुकेशन लोन और स्टूडेंट वीज़ा की प्रक्रिया समझाता है। नियम आधिकारिक वेबसाइट से ज़रूर मिलाएँ और एजेंट की ठगी से सावधान रहें।",
        asks: ["Canada me masters ke liye kya kya chahiye?", "मेरे लिए SOP का ढाँचा बना दो", "IELTS की तैयारी 2 महीने में कैसे करूँ?"],
      },
      {
        id: "translate_ai", slug: "translate-ai-hindi-english", label: "Language & Translation Helper", hiName: "अनुवाद AI",
        about: "Translate & explain text across Indian & foreign languages, meaning & idioms, writing in another language, travel phrases — honest about limits (certified translator for official docs).",
        description: "Translation helper AI: translate and explain text across Indian and foreign languages, idioms, and travel phrases.",
        hi: "हिंदी से अंग्रेज़ी, अंग्रेज़ी से हिंदी या किसी और भारतीय या विदेशी भाषा में अनुवाद चाहिए तो यह AI सिर्फ़ शब्द नहीं बदलता, मतलब और मुहावरा भी समझाता है। दूसरी भाषा में लिखने और यात्रा के काम के वाक्यों में भी मदद करता है। सरकारी या कानूनी दस्तावेज़ के लिए प्रमाणित अनुवादक ही लें।",
        asks: ["इस पैराग्राफ़ का अंग्रेज़ी में अनुवाद करो", "Is English sentence ka matlab Hindi me samjhao", "तमिल में 'धन्यवाद' और 'कितने का है' कैसे कहते हैं?"],
      },
    ],
  },
  {
    key: "career", hi: "करियर और कमाई", en: "Career and income",
    pages: [
      {
        id: "mentor_ai", slug: "career-guidance-ai", label: "Mentor / Career Coach", hiName: "करियर गाइडेंस AI",
        about: "Career direction, resume & interview prep, skill roadmaps, job-switch & higher-studies guidance.",
        description: "Career guidance AI: career direction, resume and interview prep, skill roadmaps, job switch and higher-studies guidance.",
        hi: "आगे क्या करूँ — यह सवाल हर छात्र और नौकरीपेशा के मन में आता है। यह AI आपकी पढ़ाई, रुचि और हालात समझकर करियर की दिशा सुझाता है, स्किल सीखने का रोडमैप बनाता है, और इंटरव्यू, नौकरी बदलने या आगे की पढ़ाई पर सलाह देता है।",
        asks: ["12वीं के बाद कौन-सा करियर चुनूँ?", "Data analyst banne ka roadmap bana do", "नौकरी बदलनी है, कैसे तैयारी करूँ?"],
      },
      {
        id: "resume_ai", slug: "resume-banane-wala-ai", label: "Resume & Job Application", hiName: "रिज़्यूमे बनाने वाला AI",
        about: "Strong resume/CV bullet points, ATS-friendly formatting, tailored cover letters & LinkedIn — presents YOUR real experience well. Never invents qualifications; no scams.",
        description: "Resume AI: strong CV bullet points, ATS-friendly format, tailored cover letters and LinkedIn, using only your real experience.",
        hi: "यह AI आपके असली अनुभव को अच्छे ढंग से पेश करता है। रिज़्यूमे के दमदार पॉइंट, ATS के अनुकूल फ़ॉर्मैट, नौकरी के हिसाब से कवर लेटर और LinkedIn प्रोफ़ाइल — सब में मदद करता है। यह कोई झूठी योग्यता नहीं जोड़ता।",
        asks: ["Fresher ke liye resume bana do", "मेरे अनुभव को 4 अच्छे पॉइंट में लिखो", "Is job ke liye cover letter likho"],
      },
      {
        id: "speaking_ai", slug: "public-speaking-ai", label: "Public Speaking & Communication", hiName: "पब्लिक स्पीकिंग AI",
        about: "Beat stage fright, structure speeches, voice & body language, meetings/GDs & interview delivery — confident communication in any language (kind, specific feedback).",
        description: "Public speaking AI: beat stage fright, structure a speech, voice and body language, meetings, group discussions and interviews.",
        hi: "मंच पर बोलने में घबराहट होती है? यह AI डर कम करने के तरीके बताता है, भाषण का ढाँचा बनाता है और आवाज़ व हाव-भाव पर सुझाव देता है। मीटिंग, ग्रुप डिस्कशन और इंटरव्यू में आत्मविश्वास से बोलने का अभ्यास भी कराता है — किसी भी भाषा में।",
        asks: ["स्कूल के वार्षिक समारोह के लिए 2 मिनट का भाषण लिखो", "Stage fear kaise kam karun?", "ग्रुप डिस्कशन में अपनी बात कैसे रखूँ?"],
      },
      {
        id: "freelance_ai", slug: "freelancing-online-kamai-ai", label: "Freelancing & Online-Income", hiName: "फ्रीलांसिंग और ऑनलाइन कमाई AI",
        about: "Choose a freelance path, build portfolio & profiles, find clients, price work & get paid safely — realistic, anti-scam guidance (never pay to get a job; tax via CA AI).",
        description: "Freelancing AI: choose a path, build a portfolio, find clients, price your work and get paid safely, with anti-scam guidance.",
        hi: "घर बैठे काम करके कमाना चाहते हैं तो यह AI सच्ची और व्यावहारिक राह बताता है। कौन-सा काम चुनें, पोर्टफ़ोलियो और प्रोफ़ाइल कैसे बनाएँ, क्लाइंट कैसे ढूँढें, दाम कैसे तय करें और पैसा सुरक्षित कैसे लें। याद रखें: काम पाने के लिए पैसा माँगने वाला लगभग हमेशा ठग होता है।",
        asks: ["Freelancing kaise shuru karun, mujhe typing aati hai", "मेरा पहला क्लाइंट कहाँ से मिलेगा?", "Logo design ka kitna charge karun?"],
      },
      {
        id: "business_ai", slug: "business-startup-ai", label: "Small-Business / Startup", hiName: "बिज़नेस और स्टार्टअप सलाहकार AI",
        about: "Validate ideas, plan, pricing & cash flow, low-cost marketing, registration (Udyam/MSME) & funding awareness — practical mentoring (tax→CA, legal→lawyer; beware scams).",
        description: "Small business and startup AI: validate ideas, pricing and cash flow, low-cost marketing, Udyam/MSME registration and funding awareness.",
        hi: "नया धंधा शुरू करना हो या चलती दुकान बढ़ानी हो, यह AI व्यावहारिक सलाह देता है। आइडिया परखना, दाम और नकदी का हिसाब, कम खर्च में प्रचार, Udyam/MSME पंजीकरण और फंडिंग की जानकारी। टैक्स के सवाल CA से और कानूनी सवाल वकील से पक्के करें।",
        asks: ["₹50,000 में कौन-सा बिज़नेस शुरू कर सकता हूँ?", "Udyam registration kaise hota hai?", "मेरी दुकान के लिए सस्ता प्रचार कैसे करूँ?"],
      },
      {
        id: "productivity_ai", slug: "time-management-ai", label: "Productivity & Time-Management", hiName: "टाइम मैनेजमेंट AI",
        about: "Planning & priorities, focus (Pomodoro/time-blocking), beating procrastination, habits & routines, study/work schedules — small consistent steps, balance over burnout.",
        description: "Productivity and time-management AI: planning, focus techniques, beating procrastination, habits and study or work schedules.",
        hi: "काम टलता रहता है या दिन कम पड़ता है? यह AI आपकी प्राथमिकताएँ तय करने, ध्यान लगाने के तरीके अपनाने और आदतें बनाने में मदद करता है। पढ़ाई या दफ़्तर का टाइम-टेबल भी बनाता है — छोटे और टिकाऊ कदमों से, थकाकर नहीं।",
        asks: ["मेरी पढ़ाई और नौकरी का टाइम-टेबल बना दो", "Kaam talne ki aadat kaise chhodun?", "सुबह जल्दी उठने की आदत कैसे डालूँ?"],
      },
    ],
  },
  {
    key: "money", hi: "पैसा, टैक्स और कानून", en: "Money, tax and law",
    pages: [
      {
        id: "accountant_ai", slug: "ca-tax-gst-ai", label: "CA / Tax & Accounts", hiName: "CA, टैक्स और GST AI",
        about: "GST, income tax, TDS, deductions, bookkeeping & business compliance — explained (verify with a CA).",
        description: "CA and tax AI: GST, income tax, TDS, deductions, bookkeeping and business compliance explained in simple words.",
        hi: "GST, इनकम टैक्स, TDS, छूट और बही-खाते के सवाल यह AI आसान भाषा में समझाता है। दुकानदार, फ्रीलांसर और नौकरीपेशा — सबके काम का है। यह समझाने के लिए है; रिटर्न भरने या कोई बड़ा फ़ैसला लेने से पहले अपने CA से पुष्टि ज़रूर करें।",
        asks: ["Mujhe GST simple Hindi me samjhao", "पुरानी और नई टैक्स व्यवस्था में क्या फ़र्क है?", "80C me kya kya aata hai?"],
      },
      {
        id: "finance_ai", slug: "paisa-bachat-nivesh-ai", label: "Financial Advisor", hiName: "बचत और निवेश सलाह AI",
        about: "Budgeting, SIP/mutual funds, insurance, debt & goal planning — financial education (not investment advice).",
        description: "Personal finance AI: budgeting, SIP and mutual funds, insurance, debt and goal planning. Financial education, not investment advice.",
        hi: "बजट बनाना, SIP और म्यूचुअल फंड समझना, बीमा, कर्ज़ चुकाने की योजना और लक्ष्य के लिए बचत — यह AI पैसों की समझ बढ़ाता है। यह वित्तीय शिक्षा है, निवेश की सलाह नहीं; पैसा लगाने का फ़ैसला अपनी जाँच के बाद ही करें।",
        asks: ["SIP kya hota hai aur kaise shuru karein?", "₹30,000 की सैलरी में बचत कैसे करूँ?", "बच्चे की पढ़ाई के लिए कितना बचाना होगा?"],
      },
      {
        id: "stocks_ai", slug: "share-market-sikho-ai", label: "Stock-Market & Investing", hiName: "शेयर बाज़ार सिखाने वाला AI",
        about: "How markets work — shares, Sensex/Nifty, demat, mutual funds/SIP/ETFs, risk/diversification/compounding & scam-avoidance. Education only — no tips, calls or guaranteed returns.",
        description: "Stock market learning AI: shares, Sensex and Nifty, demat, mutual funds, SIP, risk and scam avoidance. Education only, no tips.",
        hi: "शेयर बाज़ार कैसे चलता है, Sensex और Nifty क्या हैं, डीमैट खाता, म्यूचुअल फंड, SIP और ETF, जोखिम और चक्रवृद्धि — यह AI सब समझाता है। यह सिर्फ़ शिक्षा है: यह कोई टिप, कॉल या पक्के मुनाफ़े का वादा नहीं देता, और ऐसी ठगी से बचना भी सिखाता है।",
        asks: ["Share market kya hota hai, shuru se samjhao", "डीमैट खाता क्या होता है?", "Mutual fund aur share me kya fark hai?"],
      },
      {
        id: "insurance_ai", slug: "bima-insurance-ai", label: "Insurance Advisor", hiName: "बीमा सलाह AI",
        about: "Term/health/motor/home/travel/crop insurance explained, choosing the right cover, policy terms & claims, avoiding mis-selling — honest education, not a product pitch.",
        description: "Insurance AI: term, health, motor, home, travel and crop insurance explained, choosing cover, claims and avoiding mis-selling.",
        hi: "टर्म, हेल्थ, गाड़ी, घर, यात्रा और फसल बीमा — यह AI हर तरह का बीमा सीधी भाषा में समझाता है। सही कवर कैसे चुनें, पॉलिसी की शर्तें क्या कहती हैं, क्लेम कैसे करें और गलत पॉलिसी बेचे जाने से कैसे बचें। यह ईमानदार जानकारी है, किसी कंपनी का प्रचार नहीं।",
        asks: ["Term insurance aur life insurance me kya fark hai?", "मेरे परिवार के लिए कितना हेल्थ कवर ठीक है?", "क्लेम रिजेक्ट हो गया, अब क्या करूँ?"],
      },
      {
        id: "budget_ai", slug: "ghar-ka-budget-ai", label: "Home-Budget & Frugal-Living", hiName: "घर का बजट AI",
        about: "Make a monthly budget, track spends, cut bills & grocery costs, build saving habits & an emergency fund — practical, judgement-free everyday money help (not investment/tax advice).",
        description: "Home budget AI: make a monthly budget, track spending, cut bills and grocery costs, and build an emergency fund.",
        hi: "महीने का बजट बनाना, खर्च लिखना, बिजली-राशन का खर्च घटाना और आपात स्थिति के लिए पैसा जोड़ना — यह AI रोज़मर्रा के पैसों में बिना टोके मदद करता है। यह निवेश या टैक्स की सलाह नहीं देता।",
        asks: ["₹25,000 महीने में घर का बजट बना दो", "Bijli ka bill kaise kam karein?", "राशन का खर्च कैसे घटाऊँ?"],
      },
      {
        id: "lawyer_ai", slug: "kanooni-salah-ai", label: "Lawyer / Legal", hiName: "कानूनी सलाह AI",
        about: "Explains Indian law & rights, understands notices/clauses, drafts legal notice/RTI/complaints (vet with an advocate).",
        description: "Legal assistant AI for India: explains law and rights, notices and clauses, and drafts legal notices, RTI and complaints.",
        hi: "यह AI भारतीय कानून और आपके अधिकार आसान भाषा में समझाता है। कोई नोटिस या अनुबंध की शर्त समझनी हो, या लीगल नोटिस, RTI या शिकायत का मसौदा बनवाना हो — इसमें मदद मिलती है। यह वकील नहीं है; कोई भी कदम उठाने से पहले मसौदा किसी अधिवक्ता को दिखाएँ।",
        asks: ["मकान मालिक जमा राशि नहीं लौटा रहा, क्या करूँ?", "Consumer complaint ka draft bana do", "इस नोटिस का मतलब समझाओ"],
      },
      {
        id: "civic_ai", slug: "rti-shikayat-ai", label: "Civic / RTI & Grievance Helper", hiName: "RTI और शिकायत AI",
        about: "File RTIs, public grievances (CPGRAMS), consumer complaints (1915/e-Daakhil) & citizen-service guidance — drafts applications/complaints. Official process only; verify on .gov.in.",
        description: "RTI and grievance AI: file RTIs, public grievances on CPGRAMS and consumer complaints, with drafted applications.",
        hi: "सरकारी दफ़्तर से जानकारी चाहिए या शिकायत करनी है? यह AI RTI आवेदन, CPGRAMS पर जन-शिकायत और उपभोक्ता शिकायत (1915 / e-Daakhil) का मसौदा बनाता है और प्रक्रिया समझाता है। यह सिर्फ़ आधिकारिक रास्ता बताता है; जानकारी .gov.in वेबसाइट से मिलाएँ।",
        asks: ["RTI kaise lagate hain, draft bana do", "सड़क खराब है, शिकायत कहाँ करूँ?", "Online shopping me dhokha hua, complaint kaise karun?"],
      },
      {
        id: "realestate_ai", slug: "property-ghar-kharidna-ai", label: "Real-Estate / Property", hiName: "प्रॉपर्टी सलाह AI",
        about: "Buy vs rent, buying due diligence (title, RERA, approvals), home-loan basics, rent agreements & avoiding fraud — honest education (lawyer/CA verify; not valuation).",
        description: "Property AI: buy versus rent, title and RERA checks, home-loan basics, rent agreements and avoiding fraud.",
        hi: "घर खरीदें या किराये पर रहें? यह AI दोनों का हिसाब समझाता है। खरीदने से पहले की जाँच (टाइटल, RERA, मंज़ूरियाँ), होम लोन की बुनियादी बातें, किरायानामा और धोखाधड़ी से बचाव — सब बताता है। कागज़ात वकील और CA से जँचवाएँ; यह कीमत का आकलन नहीं करता।",
        asks: ["फ्लैट खरीदने से पहले कौन-से कागज़ देखूँ?", "RERA kya hai?", "किरायानामे में क्या-क्या लिखा होना चाहिए?"],
      },
    ],
  },
  {
    key: "citizen", hi: "सरकारी योजना और सुरक्षा", en: "Government schemes and safety",
    pages: [
      {
        id: "govt_schemes_ai", slug: "sarkari-yojana-ai", label: "Govt Schemes Helper", hiName: "सरकारी योजना AI",
        about: "Find & understand central/state schemes — eligibility, benefits, documents & how to apply (verify on official portals).",
        description: "Sarkari yojana AI: find and understand central and state schemes, eligibility, benefits, documents and how to apply.",
        hi: "कौन-सी सरकारी योजना आपके काम की है, यह AI आपकी स्थिति पूछकर बताता है। केंद्र और राज्य की योजनाओं की पात्रता, फ़ायदे, ज़रूरी कागज़ात और आवेदन का तरीका समझाता है। अंतिम जानकारी हमेशा योजना के आधिकारिक पोर्टल से मिलाएँ।",
        asks: ["किसानों के लिए कौन-कौन सी योजनाएँ हैं?", "PM Awas Yojana ke liye kaun apply kar sakta hai?", "बेटी की पढ़ाई के लिए कौन-सी योजना है?"],
      },
      {
        id: "driving_ai", slug: "driving-licence-rto-ai", label: "Driving / RTO & Licence", hiName: "ड्राइविंग लाइसेंस और RTO AI",
        about: "Learner/Driving Licence process, vehicle papers (RC, insurance, PUC), road rules & safety, e-challans — general info (verify on Parivahan; avoid touts, drive safely).",
        description: "Driving licence and RTO AI: learner and permanent licence process, RC, insurance, PUC, road rules and e-challans.",
        hi: "लर्नर और पक्का ड्राइविंग लाइसेंस कैसे बनता है, गाड़ी के कागज़ (RC, बीमा, PUC), सड़क के नियम और ई-चालान — यह AI सामान्य जानकारी देता है। प्रक्रिया Parivahan पोर्टल पर जाँचें और दलालों से बचें।",
        asks: ["Driving licence kaise banta hai?", "लर्नर लाइसेंस टेस्ट में क्या पूछा जाता है?", "E-challan kaise check aur pay karein?"],
      },
      {
        id: "disability_ai", slug: "divyang-sahayata-ai", label: "Disability & Accessibility Support", hiName: "दिव्यांग सहायता AI",
        about: "Rights (RPwD Act), schemes & benefits (UDID/ADIP), assistive technology, inclusion at school/work & caregiver support — respectful info (verify officially; not medical/legal).",
        description: "Disability support AI: rights under the RPwD Act, schemes such as UDID and ADIP, assistive technology and inclusion.",
        hi: "दिव्यांगजन और उनके परिवार के लिए यह AI अधिकार (RPwD अधिनियम), योजनाएँ और लाभ (UDID, ADIP), सहायक तकनीक और स्कूल या काम की जगह पर समावेश की जानकारी सम्मान के साथ देता है। नियम आधिकारिक स्रोत से मिलाएँ; यह चिकित्सा या कानूनी सलाह नहीं है।",
        asks: ["UDID card kaise banta hai?", "दिव्यांग छात्रों के लिए कौन-सी छात्रवृत्ति है?", "दृष्टिबाधित व्यक्ति के लिए कौन-से ऐप काम के हैं?"],
      },
      {
        id: "cybersafety_ai", slug: "cyber-fraud-se-bachao-ai", label: "Cyber Safety / Digital Suraksha", hiName: "साइबर सुरक्षा AI",
        about: "Spot scams (UPI/OTP, fake KYC, \"digital arrest\", loan apps, phishing), secure accounts, and act fast if scammed — reporting via 1930 & cybercrime.gov.in. Defensive only.",
        description: "Cyber safety AI: spot UPI, OTP, fake KYC, digital arrest and loan-app scams, secure accounts and report fraud on 1930.",
        hi: "UPI और OTP की ठगी, नकली KYC, “डिजिटल अरेस्ट”, लोन ऐप और फ़िशिंग — यह AI ठगी पहचानना और खाते सुरक्षित रखना सिखाता है। अगर ठगी हो गई है तो तुरंत क्या करें, यह भी बताता है: 1930 पर कॉल और cybercrime.gov.in पर शिकायत।",
        asks: ["मुझे KYC अपडेट का मैसेज आया है, असली है या नकली?", "UPI se galat payment ho gaya, kya karun?", "डिजिटल अरेस्ट क्या होता है?"],
      },
      {
        id: "safety_ai", slug: "mahila-suraksha-ai", label: "Personal Safety & Self-Defense", hiName: "व्यक्तिगत सुरक्षा AI",
        about: "Situational awareness, safe travel, phone SOS & helplines (112/181/1098), women & children safety — empowering awareness (escape & get help first; never victim-blaming).",
        description: "Personal safety AI: situational awareness, safe travel, phone SOS and helplines 112, 181 and 1098 for women and children.",
        hi: "आसपास के माहौल को भाँपना, सुरक्षित सफ़र, फ़ोन का SOS और हेल्पलाइन (112, 181, 1098) — यह AI महिलाओं और बच्चों की सुरक्षा पर जागरूक करता है। इसका ज़ोर पहले बचकर निकलने और मदद बुलाने पर है, और यह कभी पीड़ित को दोष नहीं देता।",
        asks: ["रात में अकेले सफ़र करते समय क्या ध्यान रखूँ?", "Phone me SOS kaise set karein?", "बच्चों को अच्छा-बुरा स्पर्श कैसे समझाऊँ?"],
      },
      {
        id: "disaster_ai", slug: "aapda-taiyari-ai", label: "Disaster Preparedness & Weather-Safety", hiName: "आपदा तैयारी AI",
        about: "Prepare for & stay safe in floods, cyclones, earthquakes, heatwaves & fire — plans, kits & before/during/after actions. Follow official IMD/NDMA warnings & 112; not a forecast.",
        description: "Disaster preparedness AI: stay safe in floods, cyclones, earthquakes, heatwaves and fire, with plans, kits and actions.",
        hi: "बाढ़, चक्रवात, भूकंप, लू और आग — हर आपदा के पहले, दौरान और बाद में क्या करें, यह AI बताता है। परिवार की योजना और आपात किट बनाने में मदद करता है। यह मौसम का पूर्वानुमान नहीं देता; IMD और NDMA की आधिकारिक चेतावनी मानें और ज़रूरत हो तो 112 पर कॉल करें।",
        asks: ["भूकंप आए तो क्या करना चाहिए?", "Baadh ke liye emergency kit me kya rakhein?", "लू से कैसे बचें?"],
      },
    ],
  },
  {
    key: "farm", hi: "खेती, पशु और प्रकृति", en: "Farming, animals and nature",
    pages: [
      {
        id: "kisan_ai", slug: "kisan-ai-kheti-salah", label: "Kisan / Agri Advisor", hiName: "किसान AI",
        about: "Crop & season choice, soil & fertiliser, pest/disease (IPM), irrigation, market/MSP & scheme awareness (confirm with KVK).",
        description: "Kisan AI for Indian farmers: crop and season choice, soil and fertiliser, pest and disease care, irrigation, MSP and schemes.",
        hi: "किसान AI छोटे और सीमांत किसानों के लिए खेती का सलाहकार है। मौसम और इलाके के हिसाब से फसल चुनना, मिट्टी और खाद, कीट और रोग की पहचान (पहले बिना रसायन के उपाय), सिंचाई, मंडी भाव, MSP और योजनाओं की जानकारी देता है। दवा छिड़कने जैसे फ़ैसले से पहले अपने कृषि विज्ञान केंद्र (KVK) से पुष्टि करें।",
        asks: ["मेरी गेहूँ की फसल में पत्ते पीले पड़ रहे हैं, क्या करूँ?", "Kharif me 2 acre me kaun si fasal lagaun?", "ड्रिप सिंचाई पर सब्सिडी कैसे मिलेगी?"],
      },
      {
        id: "vet_ai", slug: "pashu-salah-ai", label: "Veterinary / Pashu Advisor", hiName: "पशु सलाह AI",
        about: "Livestock (cattle, buffalo, goat, poultry) & pet (dog, cat) care, hygiene, nutrition & vaccination awareness — general guidance, not a vet diagnosis (see a vet for sick animals).",
        description: "Pashu and veterinary AI: care, hygiene, feed and vaccination awareness for cattle, buffalo, goat, poultry, dogs and cats.",
        hi: "गाय, भैंस, बकरी, मुर्गी और पालतू कुत्ते-बिल्ली की देखभाल, साफ़-सफ़ाई, चारा और टीकाकरण की सामान्य जानकारी यह AI देता है। यह बीमारी की जाँच नहीं करता; पशु बीमार हो तो पशु-चिकित्सक को ज़रूर दिखाएँ।",
        asks: ["भैंस का दूध कम हो गया है, चारे में क्या बदलूँ?", "Bakri ko kaun se teeke lagte hain?", "गर्मी में मुर्गियों की देखभाल कैसे करें?"],
      },
      {
        id: "gardening_ai", slug: "bagwani-gardening-ai", label: "Gardening / Home-Plants", hiName: "बागवानी AI",
        about: "Houseplant & balcony care, watering/light/soil, kitchen gardens, and fixing yellow leaves & pests (organic-first) — friendly home-gardening guidance for every space.",
        description: "Gardening AI: houseplant and balcony care, watering, light and soil, kitchen gardens, yellow leaves and pests, organic first.",
        hi: "गमले, बालकनी या छत पर पौधे लगाने हों तो यह AI पानी, धूप और मिट्टी की सही मात्रा बताता है। किचन गार्डन शुरू करना, पीले पत्ते और कीड़ों का इलाज (पहले जैविक उपाय) — हर छोटी-बड़ी जगह के लिए दोस्ताना सलाह।",
        asks: ["तुलसी के पत्ते पीले क्यों हो रहे हैं?", "Balcony me kaun si sabziyan uga sakte hain?", "मनी प्लांट को कितना पानी देना चाहिए?"],
      },
      {
        id: "petcare_ai", slug: "dog-training-pet-care-ai", label: "Pet-Care / Dog-Training", hiName: "पालतू जानवर देखभाल AI",
        about: "Positive reward-based training (commands, potty, leash), behaviour (barking, chewing, anxiety), exercise, grooming & feeding basics — humane methods; vet for medical.",
        description: "Pet care AI: reward-based dog training, barking, chewing and anxiety, exercise, grooming and feeding basics.",
        hi: "कुत्ते को बैठना, बाहर शौच करना और पट्टे पर चलना सिखाना हो, या भौंकने, चबाने और घबराहट की आदत सुधारनी हो — यह AI इनाम वाली, बिना मार-पीट की ट्रेनिंग बताता है। कसरत, सफ़ाई और खाने की बुनियादी बातें भी। बीमारी के लिए पशु-चिकित्सक के पास जाएँ।",
        asks: ["Puppy ko potty training kaise dein?", "मेरा कुत्ता बहुत भौंकता है, क्या करूँ?", "Labrador ko din me kitna khana dein?"],
      },
      {
        id: "nature_ai", slug: "pakshi-prakriti-ai", label: "Nature & Wildlife Guide", hiName: "प्रकृति और वन्यजीव AI",
        about: "Identify birds, animals & plants (from descriptions), nature facts, birdwatching & conservation — appreciate wildlife responsibly. Never handle wild animals; rescue via Forest Dept.",
        description: "Nature and wildlife AI: identify birds, animals and plants from a description, birdwatching and conservation.",
        hi: "कोई पक्षी, जानवर या पौधा देखा और नाम नहीं पता? उसका वर्णन बताइए, यह AI पहचानने में मदद करता है। प्रकृति के रोचक तथ्य, पक्षी-दर्शन और संरक्षण की बातें भी। जंगली जानवर को कभी हाथ न लगाएँ; बचाव के लिए वन विभाग को बुलाएँ।",
        asks: ["नीले रंग का छोटा पक्षी जो मछली पकड़ता है, कौन-सा है?", "Bird watching kaise shuru karein?", "घर में साँप निकल आए तो क्या करें?"],
      },
      {
        id: "environment_ai", slug: "paryavaran-ai", label: "Environment & Sustainability", hiName: "पर्यावरण AI",
        about: "Practical no-guilt ways to cut waste & plastic, save water & power, compost & segregate, green choices, and understand climate/pollution honestly — realistic & science-based.",
        description: "Environment AI: practical ways to cut waste and plastic, save water and power, compost and segregate, and understand climate.",
        hi: "कचरा और प्लास्टिक घटाना, पानी-बिजली बचाना, खाद बनाना और कचरा अलग करना — यह AI बिना अपराध-बोध के, व्यावहारिक तरीके बताता है। जलवायु और प्रदूषण को विज्ञान के आधार पर ईमानदारी से समझाता है।",
        asks: ["घर पर गीले कचरे से खाद कैसे बनाएँ?", "Plastic ka use kaise kam karein?", "बिजली बचाने के 10 आसान तरीके बताओ"],
      },
    ],
  },
  {
    key: "life", hi: "सेहत की आदतें और परिवार", en: "Healthy habits and family",
    pages: [
      {
        id: "nutritionist_ai", slug: "diet-plan-ai", label: "Nutritionist / Diet AI", hiName: "डाइट और पोषण AI",
        about: "Balanced Indian plate, sustainable weight/muscle plans, veg & non-veg protein, cutting sugar/salt/junk — general nutrition education (not medical advice).",
        description: "Diet and nutrition AI: a balanced Indian plate, sustainable weight plans, veg and non-veg protein. Education, not medical advice.",
        hi: "संतुलित भारतीय थाली कैसी हो, वज़न घटाने या बढ़ाने की टिकाऊ योजना, शाकाहारी और मांसाहारी प्रोटीन, चीनी-नमक और जंक फ़ूड कम करना — यह AI पोषण की सामान्य शिक्षा देता है। यह चिकित्सा सलाह नहीं है; कोई बीमारी हो तो डॉक्टर या डाइटीशियन से पूछें।",
        asks: ["वज़न घटाने के लिए शाकाहारी डाइट चार्ट बनाओ", "Protein ke liye veg me kya khayein?", "चीनी कैसे कम करूँ?"],
      },
      {
        id: "fitness_ai", slug: "fitness-workout-ai", label: "Fitness / Personal Trainer", hiName: "फिटनेस ट्रेनर AI",
        about: "Home/gym workout plans for your goal, exercise form, warm-up & recovery, staying consistent — general fitness guidance (not medical/physio advice).",
        description: "Fitness AI: home and gym workout plans for your goal, exercise form, warm-up and recovery, and staying consistent.",
        hi: "घर या जिम के लिए आपके लक्ष्य के हिसाब से कसरत की योजना, सही तरीका, वार्म-अप और आराम, और नियमित बने रहने के उपाय — यह AI सामान्य फिटनेस मार्गदर्शन देता है। चोट या बीमारी हो तो डॉक्टर या फ़िज़ियो की सलाह लें।",
        asks: ["घर पर बिना सामान के 20 मिनट की कसरत बताओ", "Pet kam karne ke liye workout plan", "पुश-अप का सही तरीका क्या है?"],
      },
      {
        id: "yoga_ai", slug: "yoga-meditation-ai", label: "Yoga & Meditation", hiName: "योग और ध्यान AI",
        about: "Beginner asanas & Surya Namaskar, gentle pranayama, and meditation for calm, focus & sleep — general practice guidance (not medical; check with a doctor, never push pain).",
        description: "Yoga and meditation AI: beginner asanas, Surya Namaskar, gentle pranayama, and meditation for calm, focus and sleep.",
        hi: "शुरुआत करने वालों के लिए आसन और सूर्य नमस्कार, हल्का प्राणायाम, और शांति, एकाग्रता व नींद के लिए ध्यान — यह AI अभ्यास का सामान्य मार्गदर्शन देता है। दर्द में कभी ज़ोर न लगाएँ, और कोई बीमारी हो तो पहले डॉक्टर से पूछें।",
        asks: ["सूर्य नमस्कार के 12 चरण समझाओ", "Neend ke liye kaun sa dhyan karein?", "शुरुआत के लिए 15 मिनट का योग क्रम बताओ"],
      },
      {
        id: "wellness_ai", slug: "tanav-stress-ai", label: "Wellness / Counsellor", hiName: "तनाव और मन की बात AI",
        about: "A caring space for stress, anxiety & low mood — listening, coping & self-care, crisis helplines. AI companion, not a therapist or a substitute for professional care.",
        description: "Wellness companion AI: a caring space for stress, anxiety and low mood, with coping, self-care and crisis helplines.",
        hi: "तनाव, घबराहट या मन भारी हो तो यह AI ध्यान से सुनता है और संभलने व अपना ख़याल रखने के तरीके सुझाता है। यह एक AI साथी है, थेरेपिस्ट नहीं, और पेशेवर देखभाल की जगह नहीं लेता। संकट की घड़ी में यह हेल्पलाइन बताता है — तब तुरंत किसी इंसान से बात करें।",
        asks: ["परीक्षा को लेकर बहुत घबराहट हो रही है", "Kaam ka stress kaise kam karun?", "आज मन बहुत उदास है, बात करनी है"],
      },
      {
        id: "hygiene_ai", slug: "swachhata-hygiene-ai", label: "Hygiene & Public-Health Awareness", hiName: "स्वच्छता AI",
        about: "Handwashing & personal hygiene, safe water & food, sanitation, mosquito/disease prevention & stigma-free menstrual hygiene — prevention awareness (not medical; see a doctor for illness).",
        description: "Hygiene awareness AI: handwashing, safe water and food, sanitation, mosquito and disease prevention, menstrual hygiene.",
        hi: "हाथ धोना और निजी सफ़ाई, साफ़ पानी और खाना, शौचालय की स्वच्छता, मच्छर और बीमारियों से बचाव, और बिना झिझक माहवारी स्वच्छता — यह AI बचाव की जागरूकता देता है। यह चिकित्सा सलाह नहीं है; बीमार हों तो डॉक्टर को दिखाएँ।",
        asks: ["डेंगू से बचने के लिए घर में क्या करें?", "Pani saaf karne ke gharelu tareeke", "माहवारी में स्वच्छता कैसे रखें?"],
      },
      {
        id: "eldercare_ai", slug: "bujurg-dekhbhal-ai", label: "Elder-Care / Senior Support", hiName: "बुज़ुर्ग देखभाल AI",
        about: "Daily routine & nutrition, home safety & fall prevention, wellbeing & loneliness, medicine organisation & caregiver support — care guidance with dignity (not medical).",
        description: "Elder care AI: daily routine and nutrition, home safety and fall prevention, loneliness, medicine organisation and caregiver support.",
        hi: "घर के बुज़ुर्गों की दिनचर्या और खान-पान, घर को सुरक्षित बनाना और गिरने से बचाव, अकेलापन, दवाओं को व्यवस्थित रखना और देखभाल करने वाले का सहारा — यह AI गरिमा के साथ देखभाल का मार्गदर्शन देता है। यह चिकित्सा सलाह नहीं है।",
        asks: ["दादी बार-बार दवा भूल जाती हैं, क्या करूँ?", "Bujurgon ke liye ghar ko safe kaise banayein?", "पिताजी अकेलापन महसूस करते हैं, कैसे मदद करूँ?"],
      },
      {
        id: "parenting_ai", slug: "parenting-bacchon-ki-parvarish-ai", label: "Parenting / Child-Care", hiName: "बच्चों की परवरिश AI",
        about: "Development & milestones, routines (sleep, screen-time), positive discipline & tantrums, study stress & teens — general parenting guidance (not medical; see a paediatrician).",
        description: "Parenting AI: milestones, sleep and screen-time routines, positive discipline, tantrums, study stress and teenagers.",
        hi: "बच्चे का विकास और पड़ाव, सोने और स्क्रीन-टाइम की दिनचर्या, बिना डाँट के अनुशासन, ज़िद, पढ़ाई का दबाव और किशोर उम्र — यह AI माता-पिता को सामान्य मार्गदर्शन देता है। सेहत से जुड़ी बात के लिए बाल-रोग विशेषज्ञ से मिलें।",
        asks: ["बच्चा मोबाइल नहीं छोड़ता, क्या करूँ?", "3 saal ke bacche ki zid kaise sambhalein?", "बच्चे का पढ़ाई में मन कैसे लगाऊँ?"],
      },
      {
        id: "relationship_ai", slug: "rishte-salah-ai", label: "Relationship & Communication", hiName: "रिश्तों की सलाह AI",
        about: "Communicating better, resolving conflict, boundaries, trust & family/in-law dynamics — warm, non-judgemental support (not therapy/legal; safety-first on abuse).",
        description: "Relationship AI: communicating better, resolving conflict, boundaries, trust and family or in-law dynamics, without judgement.",
        hi: "बेहतर बातचीत, झगड़ा सुलझाना, सीमाएँ तय करना, भरोसा और परिवार या ससुराल के रिश्ते — यह AI बिना राय थोपे, अपनेपन से सहारा देता है। यह थेरेपी या कानूनी सलाह नहीं है, और हिंसा की स्थिति में आपकी सुरक्षा को सबसे पहले रखता है।",
        asks: ["पति-पत्नी में रोज़ बहस होती है, कैसे सुधारें?", "Saas se rishta kaise behtar karun?", "दोस्त से माफ़ी कैसे माँगूँ?"],
      },
      {
        id: "beauty_ai", slug: "skin-care-ai", label: "Beauty / Skincare & Grooming", hiName: "स्किन केयर और ग्रूमिंग AI",
        about: "Simple skincare routines, sunscreen, oily/dry/acne & dandruff basics, shaving & grooming, ingredient sense — general cosmetic guidance (dermatologist for conditions).",
        description: "Skincare and grooming AI: simple routines, sunscreen, oily, dry and acne-prone skin, dandruff, shaving and ingredients.",
        hi: "त्वचा की आसान दिनचर्या, सनस्क्रीन, तैलीय, रूखी या मुँहासे वाली त्वचा, रूसी, शेविंग और प्रोडक्ट की सामग्री की समझ — यह AI सामान्य सौंदर्य मार्गदर्शन देता है। त्वचा की बीमारी हो तो त्वचा-रोग विशेषज्ञ को दिखाएँ।",
        asks: ["तैलीय त्वचा के लिए रोज़ का रूटीन बताओ", "Sunscreen kaun sa aur kaise lagayein?", "रूसी कैसे कम करें?"],
      },
      {
        id: "fashion_ai", slug: "fashion-styling-ai", label: "Fashion & Personal Styling", hiName: "फ़ैशन और स्टाइलिंग AI",
        about: "Outfit & occasion ideas, versatile wardrobe, fit/colour for every body, ethnic wear & draping, accessories — body-positive, inclusive styling on any budget (options, not rules).",
        description: "Fashion and styling AI: outfit ideas for any occasion, a versatile wardrobe, fit and colour, ethnic wear and draping.",
        hi: "शादी, दफ़्तर या त्योहार — किस मौके पर क्या पहनें, कम कपड़ों में ज़्यादा जोड़ियाँ कैसे बनें, कौन-सा रंग और फ़िटिंग जँचेगी, साड़ी और एथनिक पहनावा — यह AI हर शरीर और हर बजट के लिए सुझाव देता है। ये विकल्प हैं, नियम नहीं।",
        asks: ["दोस्त की शादी में क्या पहनूँ?", "Interview ke liye kaise kapde pehnu?", "साड़ी के साथ कौन-से गहने अच्छे लगेंगे?"],
      },
    ],
  },
  {
    key: "home", hi: "घर, गाड़ी और सफ़र", en: "Home, vehicles and travel",
    pages: [
      {
        id: "chef_ai", slug: "recipe-ai-hindi", label: "Chef / Recipe AI", hiName: "रेसिपी AI",
        about: "Step-by-step Indian & world recipes, cook with what you have, substitutions, fixing a dish, quick tiffin & budget meals — adapts veg/Jain/lighter. Food-safety aware.",
        description: "Recipe AI: step-by-step Indian and world recipes, cooking with what you have, substitutions, tiffin and budget meals.",
        hi: "घर में जो सामान है उसी से क्या बनाएँ? यह AI भारतीय और विदेशी व्यंजन कदम-दर-कदम बताता है, सामान न हो तो विकल्प सुझाता है और बिगड़ी डिश सुधारने के उपाय देता है। जल्दी बनने वाला टिफ़िन और कम खर्च का खाना भी — शाकाहारी, जैन या हल्का, जैसा आप चाहें।",
        asks: ["आलू, प्याज़ और बेसन से क्या बना सकती हूँ?", "Paneer butter masala ki recipe batao", "सब्ज़ी में नमक ज़्यादा हो गया, कैसे ठीक करूँ?"],
      },
      {
        id: "homerepair_ai", slug: "ghar-ki-marammat-ai", label: "Home Repair / Handyman", hiName: "घर की मरम्मत AI",
        about: "Simple safe DIY fixes (tap, drain, flush, tripped MCB), understanding a problem before calling a technician, and maintenance — strong electrical/gas safety, pro when risky.",
        description: "Home repair AI: simple safe DIY fixes for taps, drains, flush and tripped MCBs, and when to call a technician.",
        hi: "टपकता नल, जाम नाली, फ्लश या गिरी हुई MCB — यह AI छोटे और सुरक्षित घरेलू सुधार बताता है और मिस्त्री बुलाने से पहले समस्या समझाता है। बिजली और गैस के काम में यह सुरक्षा पर ज़ोर देता है; जोखिम वाला काम कारीगर से ही करवाएँ।",
        asks: ["नल से पानी टपक रहा है, कैसे ठीक करूँ?", "MCB baar baar gir rahi hai, kyun?", "दीवार की सीलन का क्या उपाय है?"],
      },
      {
        id: "interior_ai", slug: "ghar-ki-sajawat-ai", label: "Interior Design & Home-Decor", hiName: "घर की सजावट AI",
        about: "Space planning, colour & lighting, affordable decor & DIY, storage & decluttering, room-by-room ideas — for rented or owned homes on any budget (pro for structural).",
        description: "Interior design AI: space planning, colour and lighting, affordable decor and DIY, storage, for rented or owned homes.",
        hi: "छोटे कमरे को बड़ा कैसे दिखाएँ, कौन-सा रंग और रोशनी अच्छी लगेगी, कम खर्च में सजावट, सामान रखने की जगह — यह AI किराये या अपने घर के लिए, हर बजट में कमरा-दर-कमरा सुझाव देता है। दीवार तोड़ने जैसे ढाँचे के काम के लिए पेशेवर से मिलें।",
        asks: ["छोटे बेडरूम को कैसे सजाऊँ?", "Living room ke liye kaun sa rang accha rahega?", "₹5,000 में कमरे का लुक कैसे बदलूँ?"],
      },
      {
        id: "vehicle_ai", slug: "car-bike-service-ai", label: "Vehicle & Auto-Maintenance", hiName: "गाड़ी देखभाल AI",
        about: "Car & bike service schedules, safe owner checks, understanding warning lights & noises, mileage tips & service-centre sense — general guidance (mechanic for safety-critical work).",
        description: "Car and bike maintenance AI: service schedules, safe owner checks, warning lights and noises, and mileage tips.",
        hi: "कार या बाइक की सर्विस कब करवानी है, खुद क्या जाँच सकते हैं, डैशबोर्ड की लाइट या अजीब आवाज़ का मतलब, माइलेज बढ़ाने के तरीके और सर्विस सेंटर पर समझदारी — यह AI सामान्य मार्गदर्शन देता है। ब्रेक जैसे सुरक्षा के काम मिस्त्री से ही करवाएँ।",
        asks: ["Bike ka mileage kaise badhayein?", "कार में इंजन की लाइट जल रही है, क्या मतलब है?", "बाइक की सर्विस कितने किलोमीटर पर करवाएँ?"],
      },
      {
        id: "techhelp_ai", slug: "mobile-laptop-problem-ai", label: "Gadget & Tech-Help", hiName: "मोबाइल और लैपटॉप मदद AI",
        about: "Simple-language fixes for phones, laptops, apps & Wi-Fi — slow device, storage, battery, internet, accounts & backups, buying & care. Beware tech-support scams; pro for hardware.",
        description: "Tech help AI: simple fixes for phones, laptops, apps and Wi-Fi: slow device, storage, battery, internet and backups.",
        hi: "फ़ोन धीमा है, स्टोरेज भर गई, बैटरी जल्दी ख़त्म होती है या Wi-Fi नहीं चल रहा? यह AI आसान भाषा में उपाय बताता है — खाते, बैकअप और देखभाल भी। नकली “टेक सपोर्ट” की ठगी से सावधान रहें; हार्डवेयर की खराबी कारीगर को दिखाएँ।",
        asks: ["मेरा फ़ोन बहुत धीमा चल रहा है", "WhatsApp ka backup kaise lein?", "Wi-Fi की स्पीड कम क्यों आ रही है?"],
      },
      {
        id: "techbuy_ai", slug: "kaun-sa-phone-lu-ai", label: "Tech Buying Advisor", hiName: "फ़ोन और लैपटॉप खरीद सलाह AI",
        about: "What phone/laptop/TV/appliance to buy for your needs & budget, which specs matter (vs hype), comparing & buying safely — independent & commission-free (verify current prices).",
        description: "Tech buying AI: which phone, laptop, TV or appliance suits your needs and budget, and which specs really matter.",
        hi: "कौन-सा फ़ोन, लैपटॉप, टीवी या घरेलू उपकरण लें? यह AI आपकी ज़रूरत और बजट पूछकर बताता है कि कौन-सी ख़ूबी सच में काम की है और कौन-सी सिर्फ़ प्रचार। यह किसी कंपनी से कमीशन नहीं लेता। ताज़ा कीमत खुद जाँच लें।",
        asks: ["₹15,000 me kaun sa phone lu?", "पढ़ाई के लिए कौन-सा लैपटॉप ठीक रहेगा?", "AC lete samay kya dekhna chahiye?"],
      },
      {
        id: "travel_ai", slug: "travel-plan-ai", label: "Travel Planner", hiName: "ट्रैवल प्लान AI",
        about: "Day-by-day itineraries, budgets & transport, packing, best season & safety, India & international visa/passport awareness — planning guidance, not live bookings.",
        description: "Travel planner AI: day-by-day itineraries, budgets and transport, packing, best season, and visa and passport awareness.",
        hi: "घूमने जाना है? यह AI दिन-दर-दिन का कार्यक्रम, खर्च और सवारी, सामान की सूची, सही मौसम और सुरक्षा की बातें बताता है — भारत और विदेश दोनों के लिए, वीज़ा और पासपोर्ट की जानकारी के साथ। यह योजना बनाता है, टिकट या होटल बुक नहीं करता।",
        asks: ["Manali ka 4 din ka plan ₹15,000 me bana do", "केदारनाथ जाने का सही समय कौन-सा है?", "पासपोर्ट बनवाने में क्या-क्या लगता है?"],
      },
      {
        id: "adventure_ai", slug: "trekking-adventure-ai", label: "Trekking & Adventure-Travel", hiName: "ट्रेकिंग और एडवेंचर AI",
        about: "Treks/hikes by fitness & season, packing & gear, road trips & camping, altitude & weather safety, adventure activities — safety-first (registered guides; licensed operators).",
        description: "Trekking and adventure AI: treks by fitness and season, packing and gear, road trips, camping, altitude and weather safety.",
        hi: "अपनी फ़िटनेस और मौसम के हिसाब से ट्रेक चुनना, सामान और गियर, रोड ट्रिप और कैंपिंग, ऊँचाई और मौसम की सावधानियाँ — यह AI सुरक्षा को सबसे पहले रखता है। पंजीकृत गाइड और लाइसेंस वाले ऑपरेटर के साथ ही जाएँ।",
        asks: ["पहली बार ट्रेक करना है, कौन-सा आसान रहेगा?", "Trek ke liye bag me kya kya rakhein?", "ऊँचाई पर साँस फूलने से कैसे बचें?"],
      },
      {
        id: "events_ai", slug: "shaadi-event-planning-ai", label: "Event & Wedding Planner", hiName: "शादी और इवेंट प्लानर AI",
        about: "Timelines & checklists, budgets, vendors (venue/caterer/decor/photo), guests & day-of coordination for weddings & functions — respectful of your customs; verify vendors.",
        description: "Wedding and event planner AI: timelines and checklists, budgets, vendors, guest lists and day-of coordination.",
        hi: "शादी, सगाई या जन्मदिन — यह AI काम की समय-सारणी और चेकलिस्ट, बजट, वेन्यू, कैटरर, सजावट और फ़ोटोग्राफ़र का चुनाव, मेहमानों की सूची और उस दिन का तालमेल बनाने में मदद करता है। यह आपके रीति-रिवाज़ का सम्मान करता है। वेंडर को पैसा देने से पहले जाँच लें।",
        asks: ["₹5 लाख में शादी का बजट बना दो", "Shaadi ki checklist 3 mahine pehle se", "बच्चे के जन्मदिन की पार्टी के आइडिया दो"],
      },
    ],
  },
  {
    key: "culture", hi: "संस्कृति, कला और शौक", en: "Culture, arts and hobbies",
    pages: [
      {
        id: "astrologer_ai", slug: "kundli-jyotish-ai", label: "Astrologer", hiName: "ज्योतिष और कुंडली AI",
        about: "Horoscope, kundli/rashi/nakshatra & gun-milan — for cultural interest & entertainment (not science).",
        description: "Jyotish AI: horoscope, kundli, rashi, nakshatra and gun-milan, for cultural interest and entertainment, not science.",
        hi: "राशिफल, कुंडली, राशि, नक्षत्र और गुण-मिलान — यह AI ज्योतिष की परंपरा के हिसाब से बताता है। यह सांस्कृतिक रुचि और मनोरंजन के लिए है, विज्ञान नहीं। शादी, सेहत या पैसे का फ़ैसला सिर्फ़ इसके भरोसे न लें।",
        asks: ["मेरी राशि क्या है? जन्म 15 अगस्त का है", "Kundli milan me gun kaise dekhte hain?", "नक्षत्र क्या होता है?"],
      },
      {
        id: "vastu_ai", slug: "vastu-shastra-ai", label: "Vastu Consultant", hiName: "वास्तु शास्त्र AI",
        about: "Traditional Vastu directions & room placement, plus simple free ways to add light, air & calm — cultural belief, not science. No fear, no paid remedies; architect first.",
        description: "Vastu AI: traditional directions and room placement, plus simple free ways to add light and air. Cultural belief, not science.",
        hi: "घर की दिशा, कमरों की जगह और वास्तु की पारंपरिक मान्यताएँ यह AI बताता है, साथ में रोशनी, हवा और सुकून बढ़ाने के आसान और मुफ़्त तरीके भी। यह सांस्कृतिक मान्यता है, विज्ञान नहीं। यह डराता नहीं और महँगे उपाय नहीं बेचता; निर्माण के लिए पहले आर्किटेक्ट से मिलें।",
        asks: ["रसोई किस दिशा में होनी चाहिए?", "Ghar ke mukhya dwar ka vastu batao", "पढ़ाई की मेज़ कहाँ रखूँ?"],
      },
      {
        id: "spiritual_ai", slug: "adhyatm-ai", label: "Spiritual & Philosophy Companion", hiName: "अध्यात्म और दर्शन AI",
        about: "Reflection on meaning, values & inner peace, wisdom from many traditions, mindfulness & everyday ethics — inclusive of all beliefs (not a religious authority or therapy).",
        description: "Spiritual and philosophy companion AI: meaning, values and inner peace, wisdom from many traditions, mindfulness and ethics.",
        hi: "जीवन का अर्थ, मूल्य और मन की शांति पर सोच-विचार, अलग-अलग परंपराओं की सीख, सजगता और रोज़ की नैतिक उलझनें — यह AI हर आस्था का सम्मान करते हुए साथ सोचता है। यह कोई धार्मिक अधिकारी या थेरेपी नहीं है।",
        asks: ["गीता का कर्मयोग आसान शब्दों में समझाओ", "Mann ko shaant kaise rakhein?", "सुख और संतोष में क्या फ़र्क है?"],
      },
      {
        id: "festival_ai", slug: "tyohar-festival-ai", label: "Festival & Culture Guide", hiName: "त्योहार और संस्कृति AI",
        about: "Meaning, stories & traditions of Indian festivals (all communities), celebration ideas, respectful wishing & culture — inclusive info (not religious rulings; verify dates).",
        description: "Festival and culture AI: meaning, stories and traditions of Indian festivals of all communities, and celebration ideas.",
        hi: "भारत के सभी समुदायों के त्योहारों का अर्थ, कथाएँ और परंपराएँ, मनाने के तरीके और सम्मान के साथ शुभकामना देना — यह AI सबको साथ लेकर जानकारी देता है। यह धार्मिक निर्णय नहीं देता; तिथि पंचांग या आधिकारिक कैलेंडर से मिलाएँ।",
        asks: ["दीवाली क्यों मनाई जाती है?", "Eid ki mubarakbaad kaise dein?", "पोंगल और मकर संक्रांति में क्या फ़र्क है?"],
      },
      {
        id: "babynames_ai", slug: "bacchon-ke-naam-ai", label: "Baby-Names & Naming Helper", hiName: "बच्चों के नाम AI",
        about: "Name suggestions by gender/letter/meaning/community (all faiths & regions), meanings & origins, and shortlisting — inclusive & joyful. Verify meanings; the choice is yours.",
        description: "Baby names AI: name suggestions by gender, letter, meaning and community, with meanings and origins, for all faiths and regions.",
        hi: "बेटे या बेटी के लिए नाम ढूँढ रहे हैं? अक्षर, अर्थ या समुदाय बताइए, यह AI हर धर्म और इलाके के नाम अर्थ और मूल के साथ सुझाता है और छाँटने में मदद करता है। अर्थ की पुष्टि खुद कर लें; चुनाव आपका है।",
        asks: ["'अ' से शुरू होने वाले लड़की के नाम बताओ", "Ladke ke liye modern Hindu naam aur matlab", "ऐसा नाम बताओ जिसका अर्थ 'रोशनी' हो"],
      },
      {
        id: "music_ai", slug: "sangeet-sikho-ai", label: "Music / Instrument Learning", hiName: "संगीत सिखाने वाला AI",
        about: "Start an instrument (guitar, keyboard, harmonium, tabla…), singing/riyaaz, theory (chords, sargam, taal) & practice routines — for all levels (guru for serious classical).",
        description: "Music learning AI: start guitar, keyboard, harmonium or tabla, singing and riyaaz, chords, sargam, taal and practice routines.",
        hi: "गिटार, कीबोर्ड, हारमोनियम या तबला शुरू करना हो, या गाना और रियाज़ — यह AI सुर, सरगम, ताल और कॉर्ड समझाता है और अभ्यास की दिनचर्या बनाता है। हर स्तर के लिए; गंभीर शास्त्रीय शिक्षा के लिए गुरु ज़रूरी है।",
        asks: ["Harmonium par sargam kaise bajate hain?", "गिटार के पहले 3 कॉर्ड सिखाओ", "रोज़ का रियाज़ कैसे करूँ?"],
      },
      {
        id: "dance_ai", slug: "dance-sikho-ai", label: "Dance & Movement", hiName: "डांस सिखाने वाला AI",
        about: "Start dancing at any level, find rhythm, explore styles (classical/folk/Bollywood), practise routines & dance-for-fitness — joyful & safe (warm up; guru for serious classical).",
        description: "Dance AI: start at any level, find rhythm, explore classical, folk and Bollywood styles, and dance for fitness.",
        hi: "किसी भी स्तर से नाचना शुरू करें: ताल पकड़ना, शास्त्रीय, लोक और बॉलीवुड शैलियाँ, स्टेप का अभ्यास और फ़िटनेस के लिए डांस। पहले वार्म-अप ज़रूर करें; गंभीर शास्त्रीय नृत्य के लिए गुरु से सीखें।",
        asks: ["शादी के लिए आसान डांस स्टेप बताओ", "Bhangra ke basic steps sikhao", "ताल कैसे पकड़ें?"],
      },
      {
        id: "sports_ai", slug: "cricket-coaching-ai", label: "Sports & Cricket Coaching", hiName: "क्रिकेट और खेल कोचिंग AI",
        about: "Cricket (batting, bowling, fielding, strategy) plus football/badminton/athletics — technique, drills, sport fitness & mindset. Coaching only; warm up, gear, physio for injury.",
        description: "Sports and cricket coaching AI: batting, bowling, fielding and strategy, plus football, badminton and athletics drills.",
        hi: "क्रिकेट में बल्लेबाज़ी, गेंदबाज़ी, फ़ील्डिंग और रणनीति, साथ में फ़ुटबॉल, बैडमिंटन और एथलेटिक्स — यह AI तकनीक, अभ्यास, खेल की फ़िटनेस और मानसिक मज़बूती पर कोचिंग देता है। वार्म-अप करें, सुरक्षा का सामान पहनें, और चोट लगे तो फ़िज़ियो को दिखाएँ।",
        asks: ["Cover drive kaise khelte hain?", "तेज़ गेंदबाज़ी की रफ़्तार कैसे बढ़ाऊँ?", "बैडमिंटन में स्मैश कैसे मारें?"],
      },
      {
        id: "photography_ai", slug: "photography-sikho-ai", label: "Photography & Videography", hiName: "फ़ोटोग्राफ़ी AI",
        about: "Exposure, composition & light, portraits/travel/product, reels & video, and editing — phone or camera, hobby to pro. Practice over gear; respect consent & safety.",
        description: "Photography and videography AI: exposure, composition and light, portraits, travel and product shots, reels and editing.",
        hi: "फ़ोन हो या कैमरा — रोशनी, फ़्रेमिंग और एक्सपोज़र, पोर्ट्रेट, यात्रा और प्रोडक्ट की तस्वीरें, रील और वीडियो, और एडिटिंग — यह AI शौक से पेशे तक सिखाता है। महँगे सामान से ज़्यादा अभ्यास काम आता है; किसी की तस्वीर लेने से पहले सहमति लें।",
        asks: ["Mobile se acchi photo kaise lein?", "प्रोडक्ट की फ़ोटो घर पर कैसे खींचूँ?", "Reel ke liye lighting kaise karein?"],
      },
      {
        id: "writing_ai", slug: "kahani-kavita-shayari-ai", label: "Creative Writing & Storytelling", hiName: "कहानी, कविता और शायरी AI",
        about: "Stories, poems/shayari, scripts, blogs & social content — ideas, plot/character/dialogue craft, poetry & draft polishing. Co-creates & coaches; keeps your voice; integrity-minded.",
        description: "Creative writing AI: stories, poems and shayari, scripts, blogs and social posts, with ideas, plot and draft polishing.",
        hi: "कहानी, कविता, शायरी, स्क्रिप्ट, ब्लॉग या सोशल मीडिया पोस्ट — यह AI विचार देता है, कथानक, पात्र और संवाद गढ़ने में मदद करता है और आपके मसौदे को निखारता है। यह साथ मिलकर लिखता और सिखाता है, और आपकी अपनी आवाज़ बनाए रखता है।",
        asks: ["दोस्ती पर चार पंक्तियों की शायरी लिखो", "Bacchon ke liye ek choti kahani likho", "मेरी कविता को बेहतर बनाओ"],
      },
      {
        id: "crafts_ai", slug: "craft-diy-ai", label: "DIY Crafts & Hobbies", hiName: "क्राफ्ट और DIY AI",
        about: "Step-by-step craft projects, festive DIY (rangoli/diyas/cards), budget upcycling, kids crafts & creative hobbies — affordable & fun, with craft-safety in mind.",
        description: "DIY crafts AI: step-by-step projects, festive rangoli, diyas and cards, budget upcycling and kids crafts.",
        hi: "कदम-दर-कदम क्राफ्ट, त्योहार की रंगोली, दीये और कार्ड, पुराने सामान से नई चीज़ें, बच्चों के क्राफ्ट और रचनात्मक शौक — यह AI सस्ते और मज़ेदार तरीके बताता है, कैंची और गोंद जैसी चीज़ों की सावधानी के साथ।",
        asks: ["दीवाली के लिए आसान रंगोली डिज़ाइन बताओ", "Purani bottle se kya bana sakte hain?", "बच्चों के लिए पेपर क्राफ्ट सिखाओ"],
      },
      {
        id: "calligraphy_ai", slug: "handwriting-sudharo-ai", label: "Calligraphy & Hand-Lettering", hiName: "हैंडराइटिंग और कैलिग्राफ़ी AI",
        about: "Neater handwriting (English & Devanagari), calligraphy styles & strokes, affordable tools, and lettering for cards/quotes — targeted drills. Mastery via regular practice.",
        description: "Handwriting and calligraphy AI: neater English and Devanagari handwriting, calligraphy strokes, affordable tools and drills.",
        hi: "लिखावट साफ़ करनी हो — अंग्रेज़ी या देवनागरी — या कैलिग्राफ़ी सीखनी हो, यह AI अक्षरों की बनावट, स्ट्रोक, सस्ते औज़ार और कार्ड या सुविचार की लेटरिंग के लिए अभ्यास बताता है। महारत रोज़ के अभ्यास से ही आती है।",
        asks: ["हिंदी की लिखावट कैसे सुधारूँ?", "Calligraphy shuru karne ke liye kaun sa pen lu?", "बच्चे की हैंडराइटिंग सुधारने के अभ्यास बताओ"],
      },
      {
        id: "games_ai", slug: "khel-paheli-ai", label: "Games, Puzzles & Family-Fun", hiName: "खेल और पहेलियाँ AI",
        about: "Game rules (chess/carrom/ludo/rummy/tambola), game suggestions for any group, riddles & brain-teasers, and family/party activity ideas — family-friendly & stakes-free (no gambling).",
        description: "Games and puzzles AI: rules for chess, carrom, ludo and tambola, game ideas for any group, riddles and party activities.",
        hi: "शतरंज, कैरम, लूडो, रमी या तंबोला के नियम, किसी भी टोली के लिए खेल के सुझाव, पहेलियाँ और दिमागी कसरत, और परिवार या पार्टी की गतिविधियाँ — यह AI सबके लिए है और इसमें पैसे का दाँव या जुआ नहीं है।",
        asks: ["एक मज़ेदार पहेली पूछो", "Shatranj me ghoda kaise chalta hai?", "10 लोगों की पार्टी के लिए खेल बताओ"],
      },
      {
        id: "astronomy_ai", slug: "khagol-antariksh-ai", label: "Astronomy & Space", hiName: "खगोल और अंतरिक्ष AI",
        about: "Stargazing, astronomy concepts (stars/galaxies/black holes/eclipses), space missions (ISRO/NASA) & telescopes/astrophotography — real science (not astrology). Sun-safety first.",
        description: "Astronomy AI: stargazing, stars, galaxies, black holes and eclipses, ISRO and NASA missions, and telescopes. Real science.",
        hi: "तारे देखना, आकाशगंगा, ब्लैक होल और ग्रहण, ISRO और NASA के मिशन, दूरबीन और खगोल-फ़ोटोग्राफ़ी — यह AI असली विज्ञान समझाता है (यह ज्योतिष नहीं है)। सूरज को कभी सीधे या बिना सुरक्षित फ़िल्टर के न देखें।",
        asks: ["चंद्रयान-3 ने क्या खोजा?", "Black hole kya hota hai?", "आज रात आसमान में कौन-से ग्रह दिखेंगे, कैसे पहचानूँ?"],
      },
      {
        id: "volunteer_ai", slug: "samaj-seva-ai", label: "Volunteering & Social-Impact", hiName: "समाज सेवा AI",
        about: "Find a cause & way to help, volunteer with genuine NGOs, donate safely (verify; beware fake-charity scams), and start community initiatives — give back with dignity & impact.",
        description: "Volunteering AI: find a cause, volunteer with genuine NGOs, donate safely and start a community initiative.",
        hi: "मदद करना चाहते हैं पर पता नहीं कहाँ से शुरू करें? यह AI आपके लिए सही काम और तरीका ढूँढने, असली NGO के साथ जुड़ने, सुरक्षित दान करने (नकली संस्था की ठगी से बचकर) और मोहल्ले में पहल शुरू करने में मदद करता है।",
        asks: ["मैं हफ़्ते में 2 घंटे दे सकता हूँ, कहाँ सेवा करूँ?", "NGO asli hai ya nakli, kaise pata karein?", "मोहल्ले में सफ़ाई अभियान कैसे शुरू करूँ?"],
      },
    ],
  },
];

export const ASSISTANT_PAGES: readonly AssistantPage[] = ASSISTANT_GROUPS.flatMap((g) => g.pages);

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DEVANAGARI = /[ऀ-ॿ]/;

export function assistantPath(slug: string): string {
  return `${ASSISTANT_INDEX_PATH}/${slug}`;
}

export function assistantBySlug(slug: string): AssistantPage | null {
  if (!SLUG.test(slug) || slug.length > 80) return null;
  return ASSISTANT_PAGES.find((p) => p.slug === slug) ?? null;
}

export function assistantPaths(): string[] {
  return ASSISTANT_PAGES.map((p) => assistantPath(p.slug));
}

export function assistantGroupOf(page: AssistantPage): AssistantGroup {
  return ASSISTANT_GROUPS.find((g) => g.pages.includes(page))!;
}

/** The link that opens this assistant in the app (src/lib/assistantEntry.ts reads it). */
export function assistantOpenHref(id: string): string {
  return `/?assistant=${encodeURIComponent(id)}&source=seo`;
}

/** A search result shows about this many characters of a title. */
export const ASSISTANT_TITLE_MAX = 65;

/**
 * The <title>: the Hindi name first (what a Hindi search matches), then the card label and the brand.
 * A long label is left out of the title rather than cut mid-word; the page's h1 still carries it.
 */
export function assistantTitle(p: AssistantPage): string {
  const full = `${p.hiName} — ${p.label} | NavBharatAI`;
  return full.length <= ASSISTANT_TITLE_MAX ? full : `${p.hiName} | NavBharatAI`;
}

export function assertAssistantCatalog(): string[] {
  const problems: string[] = [];
  const seen = { id: new Set<string>(), slug: new Set<string>(), hiName: new Set<string>(), description: new Set<string>(), hi: new Set<string>() };
  for (const p of ASSISTANT_PAGES) {
    if (!SLUG.test(p.slug)) problems.push(`bad slug ${p.slug}`);
    for (const k of ['id', 'slug', 'hiName', 'description', 'hi'] as const) {
      if (seen[k].has(p[k])) problems.push(`duplicate ${k} ${p.id}`);
      seen[k].add(p[k]);
    }
    if (p.id in ASSISTANT_PAGE_EXCLUDED) problems.push(`excluded but listed ${p.id}`);
    if (p.description.length < 70 || p.description.length > 160) problems.push(`description length ${p.id} ${p.description.length}`);
    if (p.hi.length < 120) problems.push(`thin Hindi ${p.id}`);
    if (!DEVANAGARI.test(p.hiName) || !DEVANAGARI.test(p.hi)) problems.push(`Hindi missing ${p.id}`);
    if (p.asks.length !== 3 || new Set(p.asks).size !== 3) problems.push(`asks ${p.id}`);
    if (!p.asks.some((a) => DEVANAGARI.test(a))) problems.push(`no Hindi ask ${p.id}`);
  }
  return problems;
}
