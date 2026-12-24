import { useApp } from "../context/useApp";
import { BrandLogo } from "./BrandLogo";

const MESSAGES = {
  en: {
    overview: "Mapping your cluster",
    notifications: "Fetching your notifications",
    "line-down": "Getting emergency dispatch ready",
    requests: "Checking who needs your help",
    stock: "Opening your stock shelves",
    handover: "Preparing your handover",
    loans: "Tallying your loans and credits",
    risk: "Counting who shares your critical parts",
    monitor: "Warming up the control room",
    default: "Loading",
  },
  hi: {
    overview: "आपका क्लस्टर मैप हो रहा है",
    notifications: "आपकी सूचनाएं लाई जा रही हैं",
    "line-down": "इमरजेंसी डिस्पैच तैयार हो रहा है",
    requests: "देख रहे हैं किसे आपकी मदद चाहिए",
    stock: "आपका स्टॉक खोला जा रहा है",
    handover: "आपका हैंडओवर तैयार हो रहा है",
    loans: "आपके लोन और क्रेडिट जोड़े जा रहे हैं",
    risk: "देख रहे हैं आपके ज़रूरी पार्ट किसके पास हैं",
    monitor: "कंट्रोल रूम शुरू हो रहा है",
    default: "लोड हो रहा है",
  },
};

export function SectionLoader({ pathname }) {
  const { lang } = useApp();
  const messages = MESSAGES[lang] || MESSAGES.en;
  const text = messages[pathname.split("/")[2]] || messages.default;
  return (
    <div className="sec-loader" role="status">
      <div className="sec-loader__spin" aria-hidden="true">
        <i />
        <i />
        <BrandLogo size={52} />
      </div>
      <p key={text}>
        {text}
        <span aria-hidden="true">
          <b>.</b>
          <b>.</b>
          <b>.</b>
        </span>
      </p>
    </div>
  );
}
