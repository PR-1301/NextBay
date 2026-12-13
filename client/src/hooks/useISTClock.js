import { useEffect, useState } from "react";

/** HH:MM:SS in Asia/Kolkata, ticking every second. */
export function useISTClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return now.toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata", hour12: false });
}
