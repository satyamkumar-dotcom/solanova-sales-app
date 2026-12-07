// Cloudflare Worker: /sb/* ko Supabase tak proxy karta hai (India me *.supabase.co ISP block ke liye).
// Baaki sab requests static files (public/) se serve hoti hain.
const SUPABASE_HOST = 'fmxfknezamaqamylgmcb.supabase.co';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/sb/')) {
      const target = new URL(request.url);
      target.protocol = 'https:';
      target.hostname = SUPABASE_HOST;
      target.port = '';
      target.pathname = url.pathname.slice(3); // '/sb' hata do
      return fetch(new Request(target, request));
    }
    return env.ASSETS.fetch(request);
  }
};
