import { useEffect, useState } from "react";

const LANGUAGES = [
  { code: "bn", label: "বাংলা" },
  { code: "en", label: "English" },
] as const;

const LANGUAGE_STORAGE_KEY = "justice-ulm-site-language";

type LanguageCode = typeof LANGUAGES[number]["code"];

function isSupportedLanguage(value: string | null): value is LanguageCode {
  return !!value && LANGUAGES.some(item => item.code === value);
}

function readLanguage(): LanguageCode {
  if (typeof window === "undefined") return "en";
  const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY) || localStorage.getItem("justice-ulm-site-language");
  return isSupportedLanguage(saved) ? saved : "en";
}

export default function LanguageSelector() {
  const [language, setLanguage] = useState<LanguageCode>(() => readLanguage());

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = "ltr";
    localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    localStorage.setItem("justice-ulm-language", language);
    window.dispatchEvent(new CustomEvent("justice-language-change", { detail: language }));
  }, [language]);

  function changeLanguage(next: string) {
    if (!isSupportedLanguage(next)) return;
    setLanguage(next);
  }

  return (
    <div className="settings-language-control">
      <span aria-hidden="true">🌐</span>
      <label htmlFor="justice-site-language">Website language</label>
      <select
        id="justice-site-language"
        value={language}
        onChange={event => changeLanguage(event.target.value)}
        aria-label="Website language"
      >
        {LANGUAGES.map(item => (
          <option key={item.code} value={item.code}>{item.label}</option>
        ))}
      </select>
    </div>
  );
}
