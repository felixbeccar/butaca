import { NextResponse, type NextRequest } from "next/server";

// Cheap gate: real signature check happens in getUserId() on the server.
export function proxy(request: NextRequest) {
  if (!request.cookies.has("butaca_session")) {
    // The TV signs in by QR code instead of typing a password.
    const target = request.nextUrl.pathname.startsWith("/tv") ? "/tv/connect" : "/login";
    return NextResponse.redirect(new URL(target, request.url));
  }
}

export const config = {
  matcher: ["/((?!login|tv/connect|tv\\.apk|api/inbound|api/tv/pair|api/cron|_next/static|_next/image|favicon.ico|icon|apple-icon|manifest).*)"],
};
