"use client";

import { sileo } from "sileo";
import { errorMessage } from "@/lib/constants";

export type Feedback = {
  loading: string;
  success: string;
  error: string;
  description?: string;
  successDescription?: string;
};

export function isOverlap(message: string) {
  return /overlap|already booked|pending request for those dates/i.test(message);
}

export function notifyWarning(title: string, description: string) {
  sileo.warning({ title, description, duration: 6000, autopilot: { expand: 100, collapse: 5800 } });
}

export function notifyPromise<T>(fn: () => Promise<T>, feedback: Feedback): Promise<T> {
  return sileo.promise(fn, {
    loading: { title: feedback.loading },
    success: {
      title: feedback.success,
      description: feedback.successDescription ?? feedback.description,
    },
    error: (err) => {
      const message = errorMessage(err);
      return {
        title: isOverlap(message) ? "Dates unavailable" : feedback.error,
        description: message,
        duration: 7000,
        autopilot: { expand: 100, collapse: 6800 },
      };
    },
  });
}
