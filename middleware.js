import { createServerClient } from "@supabase/ssr";
import { NextResponse } from "next/server";

/**
 * Server-side gate for the authenticated portals.
 *
 * The pages still redirect on their own after hydration (that is what keeps a
 * signed-in teacher off a director's dashboard), but this stops a signed-out
 * visitor from ever downloading the portal shell and skeleton first.
 *
 * Roles are deliberately not decided here: one extra query per request in the
 * edge runtime buys nothing over the portal's own profile check, which already
 * knows the tenant and the role.
 */
export async function middleware(request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // Without Supabase credentials there is no session to trust. The API routes
  // are still guarded individually, so let the page render its own error state
  // rather than trapping the developer in a redirect loop.
  if (!supabaseUrl || !anonKey) {
    return NextResponse.next();
  }

  let response = NextResponse.next({ request: { headers: request.headers } });

  const supabase = createServerClient(supabaseUrl, anonKey, {
    cookies: {
      get(name) {
        return request.cookies.get(name)?.value;
      },
      set(name, value, options) {
        request.cookies.set({ name, value, ...options });
        response = NextResponse.next({ request: { headers: request.headers } });
        response.cookies.set({ name, value, ...options });
      },
      remove(name, options) {
        request.cookies.set({ name, value: "", ...options });
        response = NextResponse.next({ request: { headers: request.headers } });
        response.cookies.set({ name, value: "", ...options });
      },
    },
  });

  let user = null;
  try {
    const { data } = await supabase.auth.getUser();
    user = data?.user || null;
  } catch {
    // A Supabase outage must not lock every institute out of its own portal;
    // the page's own session check still decides.
    return response;
  }

  if (!user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    return NextResponse.redirect(loginUrl);
  }

  return response;
}

export const config = {
  matcher: ["/dashboard/:path*", "/admin/:path*", "/teacher/:path*", "/student/:path*"],
};
