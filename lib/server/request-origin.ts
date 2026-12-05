/** Check the browser origin against the public Host, not Next's internal hostname. */
export function hasSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin || origin === "null" || request.headers.get("sec-fetch-site") === "cross-site")
    return false;

  try {
    const requestUrl = new URL(request.url);
    if (!["http:", "https:"].includes(requestUrl.protocol)) return false;

    // Next already accounts for proxy TLS when constructing request.url, but
    // next start may replace its hostname with localhost. Host retains the
    // address the browser actually used, including its port. Do not accept
    // x-forwarded-host or Forwarded as alternate allowed origins.
    const host = request.headers.get("host") ?? requestUrl.host;
    if (!host || /[\s,/@\\?#%]/.test(host)) return false;
    const expected = new URL(`${requestUrl.protocol}//${host}`);
    const supplied = new URL(origin);

    // Origin is a single serialized origin, never a URL with credentials,
    // path, query, fragment, or a list of origins.
    return supplied.origin === origin && supplied.origin === expected.origin;
  } catch {
    return false;
  }
}
