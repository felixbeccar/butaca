import { NextResponse, type NextRequest } from "next/server";

// Cheap gate: real signature check happens in getUserId() on the server.
export function proxy(request: NextRequest) {
  if (!request.cookies.has("butaca_session")) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
}

export const config = {
  matcher: ["/((?!login|api/inbound|_next/static|_next/image|favicon.ico|icon|apple-icon|manifest).*)"],
};
