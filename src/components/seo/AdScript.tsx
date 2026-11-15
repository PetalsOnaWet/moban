"use client";

import { useEffect, useState } from "react";
import Script from "next/script";

/** Adsterra Social Bar. Skipped for buyers of the shared game VIP (localStorage "gvip"). */
export function AdScript() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try {
      setShow(!localStorage.getItem("gvip"));
    } catch {
      setShow(true);
    }
  }, []);
  if (!show) return null;
  return (
    <Script
      src="https://bauval.org/14/7e9b37d7afd3b06f0421d81f2abd70b4"
      data-cfasync="false"
      strategy="afterInteractive"
    />
  );
}
