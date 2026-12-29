export type NotificationType =
  | "tool_published"
  | "comment_added"
  | "request_received"
  | "request_approved"
  | "request_declined"
  | "loan_due_soon"
  | "loan_overdue"
  | "loan_returned"
  | "loan_reminder"
  | "kyc_updated"
  | "trusted_granted";

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"'\x60]/g, (ch) => {
    switch (ch) {
      case "&": return "&amp;";
      case "<": return "&lt;";
      case ">": return "&gt;";
      case '"': return "&quot;";
      case "'": return "&#39;";
      default: return "&#96;";
    }
  });
}

const EVENTS: Record<NotificationType, { badge: string; cta: string; color: string; background: string }> = {
  tool_published: { badge: "Listing published", cta: "View listing", color: "#047857", background: "#ecfdf5" },
  comment_added: { badge: "New comment", cta: "View conversation", color: "#047857", background: "#ecfdf5" },
  request_received: { badge: "Borrow request", cta: "Review request", color: "#0369a1", background: "#f0f9ff" },
  request_approved: { badge: "Request approved", cta: "View your loan", color: "#047857", background: "#ecfdf5" },
  request_declined: { badge: "Request update", cta: "View your requests", color: "#475569", background: "#f1f5f9" },
  loan_due_soon: { badge: "Return coming up", cta: "View loan timeline", color: "#b45309", background: "#fffbeb" },
  loan_overdue: { badge: "Loan overdue", cta: "View loan timeline", color: "#b91c1c", background: "#fef2f2" },
  loan_returned: { badge: "Tool returned", cta: "Leave a review", color: "#047857", background: "#ecfdf5" },
  loan_reminder: { badge: "Return reminder", cta: "View loan timeline", color: "#b45309", background: "#fffbeb" },
  kyc_updated: { badge: "Identity verification", cta: "View verification", color: "#0369a1", background: "#f0f9ff" },
  trusted_granted: { badge: "Trusted Lender", cta: "View your listings", color: "#047857", background: "#ecfdf5" },
};

/** Only internal paths are valid notification destinations. */
export function isInternalPath(href: string): boolean {
  if (!href.startsWith("/") || href.startsWith("//")) return false;
  if (/[\\\u0000-\u0020\u007f]/.test(href)) return false;
  return true;
}

function safeOrigin(raw?: string): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw.trim());
    if ((u.protocol !== "https:" && u.protocol !== "http:") || u.username || u.password) return null;
    return u.origin;
  } catch {
    return null;
  }
}

function resolveLink(href: string, origin: string | null): string {
  if (isInternalPath(href)) return origin ? origin + href : href;
  if (!/[\\\u0000-\u0020\u007f]/.test(href)) {
    try {
      const u = new URL(href);
      if ((u.protocol === "https:" || u.protocol === "http:") && !u.username && !u.password) return u.toString();
    } catch {
      // Fall through to the board.
    }
  }
  return origin ? origin + "/board" : "/board";
}

export type BrandedNotificationInput = {
  type: NotificationType;
  title: string;
  body: string;
  href: string;
  recipientName?: string;
  appUrl?: string;
};

export function renderBrandedNotificationTemplate(input: BrandedNotificationInput): {
  subject: string;
  html: string;
  text: string;
  url: string;
} {
  const event = Object.prototype.hasOwnProperty.call(EVENTS, input.type)
    ? EVENTS[input.type]
    : { badge: "LendLoop update", cta: "Open LendLoop", color: "#047857", background: "#ecfdf5" };
  const origin = safeOrigin(input.appUrl);
  const url = resolveLink(input.href, origin);
  const subject = input.title.replace(/[\r\n]+/g, " ").trim();
  const greeting = input.recipientName ? "Hi " + input.recipientName + "," : "Hi neighbor,";
  const e = escapeHtml;
  const font = "'DM Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif";
  const legal = (path: string) => origin ? origin + path : path;
  const bodyHtml = e(input.body).replace(/\r?\n/g, "<br />");
  const footer = "You received this service message because of your activity on LendLoop. LendLoop connects neighbors; lenders and borrowers are responsible for inspecting tools, agreeing on handoffs, and using borrowed items safely.";

  const html = '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><meta name="color-scheme" content="light" /><title>' + e(subject) + '</title><link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&amp;display=swap" rel="stylesheet" /></head>'
    + '<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:' + font + ';color:#0f172a;">'
    + '<div style="display:none;max-height:0;overflow:hidden;opacity:0;">' + e(input.body.slice(0, 140)) + '</div>'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f1f5f9;"><tr><td align="center" style="padding:32px 12px;">'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">'
    + '<tr><td style="background-color:#0f172a;padding:24px 28px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>'
    + '<td style="width:38px;height:38px;background-color:#059669;border-radius:10px;text-align:center;vertical-align:middle;color:#ffffff;font-family:' + font + ';font-size:22px;font-weight:700;">L</td>'
    + '<td style="padding-left:12px;font-family:' + font + ';"><div style="color:#ffffff;font-size:20px;font-weight:700;letter-spacing:-0.4px;">LendLoop</div><div style="color:#94a3b8;font-size:12px;margin-top:2px;">Neighborhood tool library</div></td>'
    + '</tr></table></td></tr>'
    + '<tr><td style="padding:32px 28px;font-family:' + font + ';">'
    + '<span style="display:inline-block;padding:5px 10px;border-radius:999px;background-color:' + e(event.background) + ';color:' + e(event.color) + ';font-size:12px;font-weight:600;letter-spacing:0.2px;">' + e(event.badge) + '</span>'
    + '<h1 style="margin:18px 0 20px;font-size:26px;line-height:1.25;letter-spacing:-0.5px;font-weight:700;color:#0f172a;overflow-wrap:anywhere;word-break:break-word;">' + e(input.title) + '</h1>'
    + '<p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#334155;">' + e(greeting) + '</p>'
    + '<p style="margin:0 0 28px;font-size:15px;line-height:1.65;color:#334155;overflow-wrap:anywhere;word-break:break-word;">' + bodyHtml + '</p>'
    + '<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="border-radius:10px;background-color:#047857;"><a href="' + e(url) + '" style="display:inline-block;padding:13px 22px;font-family:' + font + ';font-size:14px;font-weight:700;line-height:20px;color:#ffffff;text-decoration:none;border-radius:10px;">' + e(event.cta) + '</a></td></tr></table>'
    + '</td></tr>'
    + '<tr><td style="padding:22px 28px;background-color:#f8fafc;border-top:1px solid #e2e8f0;font-family:' + font + ';font-size:12px;line-height:1.6;color:#64748b;">'
    + '<p style="margin:0 0 10px;">' + e(footer) + '</p>'
    + '<p style="margin:0;">LendLoop &nbsp;·&nbsp; <a href="' + e(legal("/terms")) + '" style="color:#475569;text-decoration:underline;">Terms</a> &nbsp;·&nbsp; <a href="' + e(legal("/privacy")) + '" style="color:#475569;text-decoration:underline;">Privacy</a> &nbsp;·&nbsp; <a href="' + e(legal("/safety")) + '" style="color:#475569;text-decoration:underline;">Safety</a></p>'
    + '</td></tr></table></td></tr></table></body></html>';

  const text = [
    "LendLoop · Neighborhood tool library",
    event.badge,
    "",
    input.title,
    "",
    greeting,
    input.body,
    "",
    event.cta + ": " + url,
    "",
    footer,
    "Terms: " + legal("/terms"),
    "Privacy: " + legal("/privacy"),
    "Safety: " + legal("/safety"),
  ].join("\n");

  return { subject, html, text, url };
}
