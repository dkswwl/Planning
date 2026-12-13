"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import type { ClientState, Project } from "@/lib/types";

// 기본 UI 조각. 디자인 시스템은 기능 확정 후 입힌다.

export function cx(...xs: (string | false | null | undefined)[]) {
  return xs.filter(Boolean).join(" ");
}

type Variant = "primary" | "ghost" | "outline" | "danger";
export function Button({ variant = "outline", size = "md", className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" }) {
  return (
    <button
      {...p}
      className={cx(
        "inline-flex items-center justify-center gap-1 rounded-md transition disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap",
        size === "sm" ? "px-2 py-0.5 text-xs" : "px-3 py-1.5 text-sm",
        variant === "primary" && "bg-neutral-900 text-white hover:bg-neutral-700",
        variant === "outline" && "border border-neutral-300 bg-white hover:bg-neutral-100",
        variant === "ghost" && "text-neutral-600 hover:bg-neutral-100",
        variant === "danger" && "text-red-600 hover:bg-red-50",
        className,
      )}
    />
  );
}

export function Card({ title, right, children, className }: { title?: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx("rounded-lg border border-neutral-200 bg-white", className)}>
      {(title || right) && (
        <header className="flex items-center justify-between gap-2 border-b border-neutral-100 px-3 py-2">
          <h2 className="text-sm font-semibold">{title}</h2>
          {right}
        </header>
      )}
      <div className="p-3">{children}</div>
    </section>
  );
}

export function Tag({ project }: { project?: Project }) {
  if (!project) return null;
  return (
    <span className="inline-block shrink-0 rounded px-1.5 py-px text-[11px] font-medium text-white" style={{ background: project.color }}>
      {project.name}
    </span>
  );
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "amber" | "red" | "blue" | "green" }) {
  const map = {
    neutral: "bg-neutral-100 text-neutral-600",
    amber: "bg-amber-100 text-amber-800",
    red: "bg-red-100 text-red-700",
    blue: "bg-blue-100 text-blue-700",
    green: "bg-green-100 text-green-700",
  };
  return <span className={cx("inline-block shrink-0 rounded px-1.5 py-px text-[11px]", map[tone])}>{children}</span>;
}

export function Spinner({ label }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-neutral-500">
      <span className="h-3 w-3 animate-spin rounded-full border-2 border-neutral-300 border-t-neutral-700" />
      {label}
    </span>
  );
}

export function projectOf(s: ClientState, id: string | null | undefined) {
  return s.projects.find((p) => p.id === id);
}

export function Modal({ onClose, title, children }: { onClose: () => void; title: ReactNode; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 sm:items-center" onMouseDown={onClose}>
      <div
        className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-t-xl bg-white shadow-xl sm:rounded-xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-neutral-100 px-4 py-3">
          <div className="min-w-0 text-sm font-semibold">{title}</div>
          <Button variant="ghost" size="sm" onClick={onClose}>
            닫기
          </Button>
        </header>
        {children}
      </div>
    </div>
  );
}
