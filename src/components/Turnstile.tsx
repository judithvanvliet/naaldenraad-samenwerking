import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

type TurnstileApi = {
  render: (el: HTMLElement, opties: Record<string, unknown>) => string;
  reset: (id?: string) => void;
  remove: (id: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let laadBelofte: Promise<void> | null = null;

function laadScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  if (!laadBelofte) {
    laadBelofte = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = SCRIPT_URL;
      s.async = true;
      s.defer = true;
      s.onload = () => resolve();
      s.onerror = () => {
        laadBelofte = null;
        reject(new Error("turnstile"));
      };
      document.head.appendChild(s);
    });
  }
  return laadBelofte;
}

export type TurnstileHandle = { reset: () => void };

type Props = {
  siteKey: string;
  onToken: (token: string | null) => void;
  onFout: () => void;
};

/** Cloudflare Turnstile-widget. Het script wordt pas geladen als het formulier in beeld komt. */
const Turnstile = forwardRef<TurnstileHandle, Props>(({ siteKey, onToken, onFout }, ref) => {
  const houder = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const callbacks = useRef({ onToken, onFout });
  callbacks.current = { onToken, onFout };

  useImperativeHandle(ref, () => ({
    reset: () => {
      if (widgetId.current && window.turnstile) window.turnstile.reset(widgetId.current);
      callbacks.current.onToken(null);
    },
  }));

  useEffect(() => {
    let actief = true;
    const el = houder.current;
    if (!el || !siteKey) return;

    const start = () =>
      laadScript()
        .then(() => {
          if (!actief || !window.turnstile || widgetId.current) return;
          widgetId.current = window.turnstile.render(el, {
            sitekey: siteKey,
            language: "nl",
            appearance: "interaction-only",
            callback: (t: string) => callbacks.current.onToken(t),
            "expired-callback": () => callbacks.current.onToken(null),
            "error-callback": () => {
              callbacks.current.onToken(null);
              callbacks.current.onFout();
            },
          });
        })
        .catch(() => callbacks.current.onFout());

    // Pas laden als het formulier bijna in beeld is: scheelt laadtijd op de landingspagina.
    const io = new IntersectionObserver(
      (items) => {
        if (items.some((i) => i.isIntersecting)) {
          io.disconnect();
          start();
        }
      },
      { rootMargin: "400px" },
    );
    io.observe(el);

    return () => {
      actief = false;
      io.disconnect();
      if (widgetId.current && window.turnstile) window.turnstile.remove(widgetId.current);
      widgetId.current = null;
    };
  }, [siteKey]);

  return <div ref={houder} className="min-h-0" />;
});

Turnstile.displayName = "Turnstile";
export default Turnstile;
