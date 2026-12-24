/**
 * Words used in Telegram alerts, in the language each company picked.
 * The Marathi text still needs a check by a native speaker before real use (see docs/ROLLOUT.md).
 */

export const ALERT_LANGUAGES = ["en", "hi", "mr"];
export const LANGUAGE_NAMES = { en: "English", hi: "हिन्दी", mr: "मराठी" };

const TEXT = {
  en: {
    urgent: "URGENT: MACHINE STOPPED", from: "From", needed: "Part needed", qty: "Qty", machine: "Machine",
    yourPart: "Your part", tap: "Do you have it on the shelf? Tap to answer:",
    ask: "You do not list this part. Do you have it anyway?",
    yes: "✅ Yes", partial: "⚠️ Only some", no: "❌ No",
    tiers: { 1: "Exact", 2: "Equivalent", 3: "Substitute", 4: "Check first" },
    check: "Please check before you say Yes",
    howMany: "How many can you give?", sellOrLend: "Thank you. Sell or lend?", sell: "💰 Sell", lend: "🔁 Lend",
    price: "Send the price in rupees as a number, for example 450.", later: "Agree at pickup",
    days: "For how many days?", day: "days",
    done: "Saved. The company can see your offer now.", declined: "Saved: not available.",
    sold: "Sell", lent: "Lend", priceLater: "price agreed at pickup",
    badNumber: "Please send only a number, for example 450.",
    closed: "This request is already closed.", notYours: "This alert does not belong to your company.",
    exhausted: "Everyone we could ask nearby has been asked for", exhaustedNext: "Open NextBay to change the part or see where to buy it.",
    language: "Alerts will come in English.",
  },
  hi: {
    urgent: "ज़रूरी: मशीन बंद है", from: "किससे", needed: "चाहिए", qty: "संख्या", machine: "मशीन",
    yourPart: "आपका पार्ट", tap: "क्या यह आपके पास अभी है? जवाब दें:",
    ask: "यह पार्ट आपकी सूची में नहीं है। क्या फिर भी आपके पास है?",
    yes: "✅ हाँ", partial: "⚠️ कुछ ही हैं", no: "❌ नहीं",
    tiers: { 1: "बिल्कुल वही", 2: "समान", 3: "विकल्प", 4: "पहले जाँचें" },
    check: "हाँ कहने से पहले कृपया जाँच लें",
    howMany: "कितने दे सकते हैं?", sellOrLend: "धन्यवाद। बेचेंगे या उधार देंगे?", sell: "💰 बेचेंगे", lend: "🔁 उधार देंगे",
    price: "कीमत रुपये में सिर्फ़ अंक में भेजें, जैसे 450.", later: "पिकअप पर तय करेंगे",
    days: "कितने दिन के लिए?", day: "दिन",
    done: "दर्ज हो गया। कंपनी अब आपका ऑफ़र देख सकती है।", declined: "दर्ज हो गया: उपलब्ध नहीं।",
    sold: "बिक्री", lent: "उधार", priceLater: "कीमत पिकअप पर",
    badNumber: "कृपया सिर्फ़ अंक भेजें, जैसे 450.",
    closed: "यह अनुरोध बंद हो चुका है।", notYours: "यह अलर्ट आपकी कंपनी का नहीं है।",
    exhausted: "आसपास जिनसे पूछ सकते थे, सबसे पूछ लिया:", exhaustedNext: "पार्ट बदलने या ख़रीदने के लिए NextBay खोलें।",
    language: "अलर्ट अब हिन्दी में आएँगे।",
  },
  mr: {
    urgent: "तातडीचे: मशीन बंद आहे", from: "कोणाकडून", needed: "हवा आहे", qty: "संख्या", machine: "मशीन",
    yourPart: "तुमचा पार्ट", tap: "हा आत्ता तुमच्याकडे आहे का? उत्तर द्या:",
    ask: "हा पार्ट तुमच्या यादीत नाही. तरीही तुमच्याकडे आहे का?",
    yes: "✅ हो", partial: "⚠️ थोडेच आहेत", no: "❌ नाही",
    tiers: { 1: "अगदी तोच", 2: "समान", 3: "पर्याय", 4: "आधी तपासा" },
    check: "हो म्हणण्यापूर्वी कृपया तपासा",
    howMany: "किती देऊ शकता?", sellOrLend: "धन्यवाद. विकणार की उसने देणार?", sell: "💰 विकणार", lend: "🔁 उसने देणार",
    price: "किंमत रुपयांत फक्त अंकात पाठवा, उदा. 450.", later: "पिकअपवेळी ठरवू",
    days: "किती दिवसांसाठी?", day: "दिवस",
    done: "नोंद झाली. कंपनीला आता तुमची ऑफर दिसेल.", declined: "नोंद झाली: उपलब्ध नाही.",
    sold: "विक्री", lent: "उसने", priceLater: "किंमत पिकअपवेळी",
    badNumber: "कृपया फक्त अंक पाठवा, उदा. 450.",
    closed: "ही विनंती बंद झाली आहे.", notYours: "हा अलर्ट तुमच्या कंपनीचा नाही.",
    exhausted: "जवळ ज्यांना विचारता येत होते त्या सर्वांना विचारले:", exhaustedNext: "पार्ट बदलण्यासाठी किंवा विकत घेण्यासाठी NextBay उघडा.",
    language: "अलर्ट आता मराठीत येतील.",
  },
};

export function alertText(language) {
  return TEXT[language] || TEXT.en;
}
