import { useEffect, useState } from "react";

const LANGUAGES = [
  { code: "bn", label: "বাংলা" },
  { code: "en", label: "English" },
  { code: "hi", label: "हिन्दी" },
  { code: "ar", label: "العربية" },
  { code: "es", label: "Español" },
  { code: "fr", label: "Français" },
  { code: "de", label: "Deutsch" },
  { code: "zh-CN", label: "中文（简体）" },
  { code: "ja", label: "日本語" },
  { code: "ur", label: "اردو" },
] as const;

const LANGUAGE_STORAGE_KEY = "justice-ulm-site-language";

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

function isSupportedLanguage(value: string | null): value is typeof LANGUAGES[number]["code"] {
  return !!value && LANGUAGES.some(item => item.code === value);
}

function readLanguage() {
  if (typeof window === "undefined") return "bn";
  const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
  return isSupportedLanguage(saved) ? saved : "bn";
}

function clearTranslateCookie() {
  const expired = "expires=Thu, 01 Jan 1970 00:00:00 GMT; max-age=0; path=/; SameSite=Lax";
  document.cookie = "googtrans=; " + expired;
  document.cookie = "googtrans=; expires=Thu, 01 Jan 1970 00:00:00 GMT; max-age=0; path=" + (window.location.pathname || "/") + "; SameSite=Lax";
}

function writeTranslateCookie(language: string) {
  if (language === "bn") {
    clearTranslateCookie();
    return;
  }
  document.cookie = "googtrans=/bn/" + language + "; path=/; max-age=31536000; SameSite=Lax";
}

function suppressGoogleTranslatePopups() {
  const styleId = "justice-hide-google-translate-popups";
  if (!document.getElementById(styleId)) {
    const style = document.createElement("style");
    style.id = styleId;
    style.textContent = `
      #goog-gt-tt,
      .goog-te-balloon-frame,
      iframe.goog-te-balloon-frame,
      .goog-te-menu-frame,
      iframe.goog-te-menu-frame,
      .goog-te-ftab,
      .goog-te-banner-frame,
      iframe[class*="goog-te"],
      [id^="goog-gt-"] {
        display: none !important;
        visibility: hidden !important;
        opacity: 0 !important;
        pointer-events: none !important;
        width: 0 !important;
        height: 0 !important;
      }
      html, body { top: 0 !important; }
    `;
    document.head.appendChild(style);
  }

  const removePopups = () => {
    document.querySelectorAll(
      "#goog-gt-tt, .goog-te-balloon-frame, iframe.goog-te-balloon-frame, " +
      ".goog-te-menu-frame, iframe.goog-te-menu-frame, .goog-te-ftab, " +
      ".goog-te-banner-frame, iframe[class*='goog-te'], [id^='goog-gt-']"
    ).forEach(element => {
      if (element.id !== "google_translate_element" && !element.closest("#google_translate_element")) {
        element.remove();
      }
    });
  };

  removePopups();
  if (!document.documentElement.dataset.justiceTranslatePopupGuard) {
    document.documentElement.dataset.justiceTranslatePopupGuard = "true";
    const observer = new MutationObserver(removePopups);
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }
}

function mountGoogleTranslate() {
  if (!window.google?.translate?.TranslateElement) return;
  const target = document.getElementById("google_translate_element");
  if (!target || target.dataset.initialized === "true") return;
  new window.google.translate.TranslateElement(
    {
      pageLanguage: "bn",
      includedLanguages: "bn,en,hi,ar,es,fr,de,zh-CN,ja,ur",
      autoDisplay: false,
      multilanguagePage: true,
    },
    "google_translate_element"
  );
  target.dataset.initialized = "true";
}

export default function LanguageSelector({ mode = "control" }: { mode?: "engine" | "control" }) {
  const [language, setLanguage] = useState<string>(() => readLanguage());

  useEffect(() => {
    if (mode !== "engine") return;

    const initial = readLanguage();
    setLanguage(initial);
    localStorage.setItem(LANGUAGE_STORAGE_KEY, initial);
    localStorage.setItem("justice-ulm-language", initial === "en" ? "en" : "bn");
    document.documentElement.lang = initial;
    suppressGoogleTranslatePopups();

    // The saved preference is authoritative. An old Google cookie must not
    // silently force English when the user has not selected English.
    writeTranslateCookie(initial);

    window.googleTranslateElementInit = mountGoogleTranslate;
    const existing = document.getElementById("google-translate-script") as HTMLScriptElement | null;

    if (!existing) {
      const script = document.createElement("script");
      script.id = "google-translate-script";
      script.src = "https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit";
      script.async = true;
      script.onerror = () => {
        console.error("Google Translate could not be loaded.");
      };
      document.head.appendChild(script);
    } else {
      mountGoogleTranslate();
    }
  }, [mode]);

  function changeLanguage(next: string) {
    if (!isSupportedLanguage(next)) return;

    // Save both keys before reloading so the app and translation engine
    // restore the same language on the next visit.
    localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
    localStorage.setItem("justice-ulm-language", next === "en" ? "en" : "bn");
    document.documentElement.lang = next;
    writeTranslateCookie(next);
    setLanguage(next);

    // Google Translate reads this cookie during page initialization.
    window.location.reload();
  }

  if (mode === "engine") {
    return <div id="google_translate_element" className="google-translate-engine" aria-hidden="true" />;
  }

  return (
    <div className="settings-language-control">
      <span aria-hidden="true">🌐</span>
      <label htmlFor="justice-site-language">ওয়েবসাইটের ভাষা / Website language</label>
      <select
        id="justice-site-language"
        value={language}
        onChange={event => changeLanguage(event.target.value)}
      >
        {LANGUAGES.map(item => (
          <option key={item.code} value={item.code}>{item.label}</option>
        ))}
      </select>
    </div>
  );
}
