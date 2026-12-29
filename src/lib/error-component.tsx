import {useEffect} from "react";
import {reportIssue} from "./membership";
import type { ErrorComponentProps } from "@tanstack/react-router";
import { TriangleAlert } from "lucide-react";

export function AppErrorComponent({ reset }: ErrorComponentProps) {
  useEffect(()=>{void reportIssue({data:location.pathname}).catch(()=>{})},[]);
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-bg px-6 text-center text-fg">
      <span className="grid size-14 place-items-center rounded-xl bg-accent-soft text-accent">
        <TriangleAlert className="size-7" />
      </span>
      <h1 className="text-xl font-semibold">Something went wrong</h1>
      <p className="max-w-md text-sm text-muted">
        The desk could not load this page. Please try again.
      </p>
      <button
        type="button"
        onClick={() => reset()}
        className="rounded-xl bg-accent px-5 py-3 text-sm font-semibold text-bg"
      >
        Try again
      </button>
      <a href="/" className="text-sm font-medium text-accent">
        Return to dashboard
      </a>
    </main>
  );
}
