"use client";

import { useRef, useState } from "react";
import { errorMessage } from "@/lib/constants";
import { useConfirmDialog, type Confirmation } from "./Dialog";
import { notifyPromise, type Feedback } from "./feedback";

export function useActions() {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const lock = useRef(false);
  const confirmation = useConfirmDialog();

  async function execute(key: string, fn: () => Promise<unknown>, feedback: Feedback) {
    if (lock.current) throw new Error("Another action is in progress.");
    lock.current = true;
    setPending(key);
    setError(null);
    try {
      await notifyPromise(fn, feedback);
    } finally {
      lock.current = false;
      setPending(null);
    }
  }

  async function run(key: string, fn: () => Promise<unknown>, feedback: Feedback) {
    if (lock.current) return;
    try {
      await execute(key, fn, feedback);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  function ask(
    key: string,
    fn: () => Promise<unknown>,
    feedback: Feedback,
    options: Omit<Confirmation, "onConfirm">,
  ) {
    if (lock.current) return;
    confirmation.ask({ ...options, onConfirm: () => execute(key, fn, feedback) });
  }

  return { error, pending, run, ask, dialog: confirmation.dialog };
}
