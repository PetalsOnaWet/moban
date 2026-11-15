import Script from "next/script";

export function AdScript() {
  return (
    <Script
      src="https://bauval.org/14/7e9b37d7afd3b06f0421d81f2abd70b4"
      data-cfasync="false"
      strategy="beforeInteractive"
    />
  );
}
