import { useEffect, useState } from "react";

const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "bn", label: "বাংলা" },
  { code: "hi", label: "हिन्दी" },
  { code: "ar", label: "العربية" },
  { code: "es", label: "Español" },
  { code: "fr", label: "Français" },
  { code: "de", label: "Deutsch" },
  { code: "zh-CN", label: "中文（简体）" },
  { code: "ja", label: "日本語" },
  { code: "ur", label: "اردو" },
] as const;

declare global {
  interface Window {
    googleTranslateElementInit?: () => void;
    google?: { translate?: { TranslateElement: new (options: Record<string, unknown>, elementId: string) => unknown } };
  }
}

function cookieLanguage() {
  const match = document.cookie.match(/(?:^|;\s*)googtrans=([^;]+)/);
  if (!match) return null;
  const parts = decodeURIComponent(match[1]).split("/");
  return parts[2] || null;
}

function readLanguage() {
  const saved = localStorage.getItem("justice-ulm-site-language");
  if (saved && LANGUAGES.some(item => item.code === saved)) return saved;
  const cookie = cookieLanguage();
  return cookie && LANGUAGES.some(item => item.code === cookie) ? cookie : "en";
}

function writeTranslateCookie(language: string) {
  if (language === "bn") document.cookie = "googtrans=; path=/; max-age=0; SameSite=Lax";
  else document.cookie = "googtrans=/bn/" + language + "; path=/; max-age=31536000; SameSite=Lax";
}

export default function LanguageSelector({ mode = "control" }: { mode?: "engine" | "control" }) {
  const [language, setLanguage] = useState("en");
  useEffect(() => {
    if (mode !== "engine") return;
    const initial = readLanguage();
    setLanguage(initial);
    if (!cookieLanguage() && initial !== "bn") writeTranslateCookie(initial);
    window.googleTranslateElementInit = () => {
      if (!window.google?.translate?.TranslateElement) return;
      new window.google.translate.TranslateElement({ pageLanguage: "bn", includedLanguages: "en,bn,hi,ar,es,fr,de,zh-CN,ja,ur", autoDisplay: false, multilanguagePage: true }, "google_translate_element");
    };
    const existing = document.getElementById("google-translate-script") as HTMLScriptElement | null;
    if (!existing) {
      const script = document.createElement("script");
      script.id = "google-translate-script";
      script.src = "https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit";
      script.async = true;
      document.head.appendChild(script);
    } else if (window.google?.translate?.TranslateElement) window.googleTranslateElementInit();
  }, [mode]);
  function changeLanguage(next: string) {
    if (!LANGUAGES.some(item => item.code === next)) return;
    localStorage.setItem("justice-ulm-site-language", next);
    writeTranslateCookie(next);
    setLanguage(next);
    window.location.reload();
  }
  if (mode === "engine") return <div id="google_translate_element" className="google-translate-engine" aria-hidden="true" />;
  return (
    <div className="settings-language-control">
      <span aria-hidden="true">🌐</span>
      <label htmlFor="justice-site-language">Website language</label>
      <select id="justice-site-language" value={language} onChange={event => changeLanguage(event.target.value)}>
        {LANGUAGES.map(item => <option key={item.code} value={item.code}>{item.label}</option>)}
      </select>
    </div>
  );
}