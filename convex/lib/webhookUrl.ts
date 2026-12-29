/**
 * SSRF guard for the outbound n8n webhook.
 * The URL comes from the N8N_REQUEST_WEBHOOK_URL deployment env var, never from user input,
 * but it is still checked before every delivery so a typo or bad value cannot point the
 * signed request at cloud metadata or an unexpected internal service.
 *
 * Allowed:
 *  - https:// to a public host
 *  - http:// only to local n8n hosts (localhost, 127.0.0.1, ::1, host.docker.internal),
 *    which is how the README wires a local Docker setup
 * Rejected: other schemes, credentials in the URL, and private / loopback / link-local /
 * metadata addresses (including decimal, hex and IPv4-mapped IPv6 spellings) over https.
 */

const LOCAL_HTTP_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "host.docker.internal"]);

function parseIpv4(host: string): number[] | null {
  // Dotted decimal, plus the decimal and hex single-number forms browsers and fetch accept.
  if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host)) {
    const n = Number(host);
    if (!Number.isSafeInteger(n) || n < 0 || n > 0xffffffff) return [0, 0, 0, 0];
    return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
  }
  const parts = host.split(".");
  if (parts.length !== 4) return null;
  const nums: number[] = [];
  for (const p of parts) {
    if (!/^(\d+|0x[0-9a-f]+)$/i.test(p)) return null;
    const n = Number(p);
    if (!Number.isInteger(n) || n < 0 || n > 255) return [0, 0, 0, 0];
    nums.push(n);
  }
  return nums;
}

function isPrivateIpv4([a, b]: number[]): boolean {
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 169 && b === 254) return true; // link-local, includes 169.254.169.254
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 192 && b === 0) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a >= 224) return true; // multicast / reserved
  return false;
}

function isPrivateHost(host: string): boolean {
  if (host === "localhost" || host.endsWith(".localhost")) return true;
  if (host === "metadata" || host === "metadata.google.internal" || host.endsWith(".internal")) return true;
  if (host.endsWith(".local")) return true;

  const v4 = parseIpv4(host);
  if (v4) return isPrivateIpv4(v4);

  if (host.includes(":")) {
    const h = host.toLowerCase();
    if (h === "::" || h === "::1") return true;
    if (/^f[cd]/.test(h) || /^fe[89ab]/.test(h)) return true; // unique local, link-local
    const mapped = /^::ffff:(.+)$/.exec(h);
    if (mapped) {
      const inner = parseIpv4(mapped[1]);
      if (inner) return isPrivateIpv4(inner);
      // Hex form ::ffff:7f00:1
      const hex = /^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(mapped[1]);
      if (hex) {
        const hi = parseInt(hex[1], 16);
        return isPrivateIpv4([hi >> 8, hi & 255]);
      }
      return true;
    }
    return false;
  }
  return false;
}

/** Returns the parsed URL when it is safe to call, otherwise null. */
export function safeWebhookUrl(raw: string | undefined): URL | null {
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.username || url.password) return null;
  const host = url.hostname.replace(/^\[|\]$/g, "").replace(/\.$/, "").toLowerCase();
  if (!host) return null;

  if (url.protocol === "http:") {
    return LOCAL_HTTP_HOSTS.has(host) ? url : null;
  }
  if (url.protocol !== "https:") return null;
  if (isPrivateHost(host)) return null;
  return url;
}
