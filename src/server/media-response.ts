/**
 * Builds a response for stored photo/video bytes. Honours a single "Range: bytes=a-b" request,
 * which Safari needs before it will play a video.
 */
export function mediaResponse(request: Request, mime: string, data: Buffer, headers: Record<string, string>): Response {
  const base = { ...headers, "Content-Type": mime, "Accept-Ranges": "bytes" };
  const size = data.length;
  const match = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") ?? "");
  if (match && (match[1] || match[2])) {
    const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
    const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
    if (start >= size || start > end) {
      return new Response(null, { status: 416, headers: { ...base, "Content-Range": `bytes */${size}` } });
    }
    return new Response(new Uint8Array(data.subarray(start, end + 1)), {
      status: 206,
      headers: { ...base, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) },
    });
  }
  return new Response(new Uint8Array(data), { headers: { ...base, "Content-Length": String(size) } });
}
