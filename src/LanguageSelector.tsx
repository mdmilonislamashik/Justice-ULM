import { useEffect, useState } from "react";

const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "bn", label: "বাংলা" },
  { code: "hi", label: "हिन्दी" },
  { code: "ar", label: "العربية" },
  { code: "es", label: "Español" },
  { code: "fr", label: "Français" },
  { code: "de", label: "Deutsch" },
  { code: "zh-CN", label: "中文" },
  { code: "ja", label: "日本語" },
  { code: "ur", label: "اردو" },
] as const;

declare global {
  interface Window {
    googleTranslateElementInit?: () => void;
    google?: {
      translate?: {
        TranslateElement: new (options: Record<string, unknown>, elementId: string) => unknown;
      };
    };
  }
}

function readLanguage() {
  const match = document.cookie.match(/(?:^|; )googtrans=([^;]+)/);
  if (!match) return "en";
  const parts = decodeURIComponent(match[1]).split("/");
  return parts[2] || "en";
}

export default function LanguageSelector() {
  const [language, setLanguage] = useState("en");

  useEffect(() => {
    const saved = readLanguage();
    setLanguage(saved);
    if (!document.cookie.includes("googtrans=")) {
      document.cookie = "googtrans=/bn/en; path=/; max-age=31536000; SameSite=Lax";
    }

    window.googleTranslateElementInit = () => {
      if (!window.google?.translate?.TranslateElement) return;
      const TranslateElement = window.google.translate.TranslateElement;
      new TranslateElement({
        pageLanguage: "bn",
        includedLanguages: "en,bn,hi,ar,es,fr,de,zh-CN,ja,ur",
        autoDisplay: false,
        multilanguagePage: true,
      }, "google_translate_element");
    };

    if (!document.getElementById("google-translate-script")) {
      const script = document.createElement("script");
      script.id = "google-translate-script";
      script.src = "https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit";
      script.async = true;
      document.head.appendChild(script);
    } else if (window.google?.translate?.TranslateElement) {
      window.googleTranslateElementInit();
    }
  }, []);

  function changeLanguage(next: string) {
    setLanguage(next);
    if (next === "bn") {
      document.cookie = "googtrans=; path=/; max-age=0; SameSite=Lax";
    } else {
      document.cookie = `googtrans=/bn/${next}; path=/; max-age=31536000; SameSite=Lax`;
    }
    window.location.reload();
  }

  return (
    <div className="language-control">
      <label className="sr-only" htmlFor="site-language">Website language</label>
      <span aria-hidden="true">🌐</span>
      <select id="site-language" value={language} onChange={event => changeLanguage(event.target.value)} aria-label="Select website language">
        {LANGUAGES.map(item => <option key={item.code} value={item.code}>{item.label}</option>)}
      </select>
      <div id="google_translate_element" className="google-translate-hidden" aria-hidden="true" />
      <style>{`
        .language-control{position:fixed;top:12px;right:12px;z-index:10000;display:inline-flex;align-items:center;gap:6px;padding:0 9px;min-height:36px;border:1px solid var(--border,rgba(148,163,184,.35));border-radius:10px;background:var(--surface,#fff);color:var(--text,#172033);font-size:13px}
        .language-control select{max-width:112px;border:0;outline:0;background:transparent;color:inherit;font:inherit;cursor:pointer}
        .language-control option{color:#172033}
        .google-translate-hidden{position:absolute!important;width:1px!important;height:1px!important;overflow:hidden!important;clip:rect(0,0,0,0)!important;white-space:nowrap!important}
        .goog-te-banner-frame,.skiptranslate iframe{display:none!important}
        body{top:0!important}
        .goog-logo-link,.goog-te-gadget{display:none!important}
        .goog-te-gadget .goog-te-combo{display:none!important}
        .sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
      `}</style>
    </div>
  );
}
