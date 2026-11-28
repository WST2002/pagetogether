"use client";
import { useEffect, useState } from "react";
import type { LangCode } from "@/i18n/languages";
import type { InferenceSourceLabel } from "@/lib/ai/models";
import type { ItemStatus } from "@/lib/pageResult";
import { speak, stopSpeaking } from "@/lib/speak";
import { useI18n } from "./i18n";
import { Icon, type IconName } from "./icons";

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "quiet" | "danger" | "light" | "onDark";
  icon?: IconName;
  ref?: React.Ref<HTMLButtonElement>;
};

const VARIANTS = {
  primary: "lift border border-ink bg-ink text-paper shadow-md shadow-ink/25 hover:bg-ink/92",
  secondary: "lift glass text-ink hover:ring-1 hover:ring-ink/20",
  quiet: "bg-transparent text-ink underline underline-offset-4 min-h-12 hover:bg-ink/5",
  danger: "bg-alert text-white hover:bg-alert/90",
  light: "lift border border-white bg-white text-ink shadow-lg shadow-black/15 hover:bg-white/95",
  onDark: "lift border border-white/35 bg-white/10 text-white hover:bg-white/15",
};

export function BigButton({ variant = "primary", icon, className = "", children, ...props }: ButtonProps) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex min-h-14 w-full items-center justify-center gap-3 break-words rounded-2xl px-[16px] py-3 text-lg font-semibold transition active:scale-[0.99] disabled:opacity-50 focus-visible:outline-4 focus-visible:outline-saffron ${VARIANTS[variant]} ${className}`}
    >
      {icon && <Icon name={icon} />}
      <span className="min-w-0">{children}</span>
    </button>
  );
}

export function Card({ children, className = "", ...rest }: React.HTMLAttributes<HTMLElement> & { "data-tour"?: string }) {
  return (
    <section className={`glass rounded-3xl p-[20px] ${className}`} {...rest}>
      {children}
    </section>
  );
}

export function SourceBadge({ source, kind = "read" }: { source: InferenceSourceLabel; kind?: "read" | "explain" | "note" }) {
  const { tr } = useI18n();
  const onDevice = source === "on-device";
  const text =
    kind === "note"
      ? tr(onDevice ? "source.noteDevice" : "source.noteCloud")
      : onDevice
        ? tr("source.onDevice")
        : kind === "explain"
          ? tr("source.explainCloud")
          : tr("source.cloud");
  return (
    <span
      data-testid="source-badge"
      data-source={source}
      className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-semibold ${onDevice ? "bg-good/10 text-good" : "bg-sky-100 text-sky-800"}`}
    >
      <Icon name={onDevice ? "device" : "cloud"} className="size-4" />
      {text}
    </span>
  );
}

const STATUS_STYLE: Record<ItemStatus, { icon: IconName; className: string }> = {
  correct: { icon: "check", className: "bg-good text-white" },
  "needs-attention": { icon: "alert", className: "bg-warn text-white" },
  "please-check": { icon: "question", className: "bg-slate-500 text-white" },
};

export function StatusIcon({ status }: { status: ItemStatus }) {
  const { tr } = useI18n();
  const style = STATUS_STYLE[status];
  return (
    <span
      role="img"
      aria-label={tr(`result.status.${status}`)}
      className={`grid size-10 shrink-0 place-items-center rounded-full ${style.className}`}
    >
      <Icon name={style.icon} className="size-6 stroke-[3]" />
    </span>
  );
}

export function ListenButton({ text, lang, describedBy }: { text: string; lang?: LangCode; describedBy?: string }) {
  const { tr, lang: uiLang, voiceRate } = useI18n();
  const [state, setState] = useState<"idle" | "speaking" | "none">("idle");
  useEffect(() => () => stopSpeaking(), []);
  if (state === "none") return <p className="text-sm text-ink/70">{tr("voice.none")}</p>;
  return (
    <button
      type="button"
      aria-describedby={describedBy}
      className="inline-flex min-h-12 items-center gap-2 rounded-full bg-saffron/15 px-4 text-base font-semibold text-ink transition hover:bg-saffron/30"
      onClick={async () => {
        if (state === "speaking") {
          stopSpeaking();
          setState("idle");
          return;
        }
        setState("speaking");
        const result = await speak(text, lang ?? uiLang, voiceRate);
        setState(result === "no-voice" ? "none" : "idle");
      }}
    >
      <Icon name={state === "speaking" ? "stop" : "speaker"} className="size-5" />
      {state === "speaking" ? tr("voice.stop") : tr("voice.listen")}
    </button>
  );
}

export function BackButton({ onClick }: { onClick: () => void }) {
  const { tr } = useI18n();
  return (
    <button
      type="button"
      onClick={onClick}
      className="lift grid size-12 shrink-0 place-items-center rounded-full bg-white/80 ring-1 ring-ink/10"
      aria-label={tr("nav.back")}
    >
      <Icon name="back" className="size-6 rtl:rotate-180" />
    </button>
  );
}

export function TopBar({ title, onBack }: { title: string; onBack?: () => void }) {
  return (
    <header className="flex items-center gap-3 py-2">
      {onBack && <BackButton onClick={onBack} />}
      <h1 className="text-2xl font-bold text-ink">{title}</h1>
    </header>
  );
}
