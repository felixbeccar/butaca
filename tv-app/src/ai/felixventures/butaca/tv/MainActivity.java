package ai.felixventures.butaca.tv;

import android.app.Activity;
import android.app.SearchManager;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.KeyEvent;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.util.List;

/**
 * Fullscreen shell around the Butaca /tv page. The page does the UI; this
 * class launches the streaming apps (window.ButacaTV) and routes Back.
 *
 * Written without lambdas: the build converts to Java 6 bytecode for dx.
 */
public class MainActivity extends Activity {
    static final String HOST = "butaca.felixventures.ai";
    static final String HOME = "https://" + HOST + "/tv";
    static final long RELOAD_AFTER_MS = 10 * 60 * 1000;

    WebView web;
    long pausedAt = 0;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN);

        web = new WebView(this);
        web.setBackgroundColor(0xff0b0b0f);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setUserAgentString(s.getUserAgentString() + " ButacaTV/" + BuildInfo.VERSION);

        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(web, true);

        web.addJavascriptInterface(new Bridge(), "ButacaTV");
        web.setWebViewClient(new Client());
        setContentView(web);
        web.requestFocus();
        web.loadUrl(HOME);
    }

    @Override
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
        pausedAt = SystemClock.elapsedRealtime();
    }

    @Override
    protected void onResume() {
        super.onResume();
        // Coming back from Netflix etc. after a while: refresh the lists.
        if (pausedAt > 0 && SystemClock.elapsedRealtime() - pausedAt > RELOAD_AFTER_MS) {
            web.loadUrl(HOME);
        }
        pausedAt = 0;
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        if (event.getKeyCode() == KeyEvent.KEYCODE_BACK) {
            if (event.getAction() == KeyEvent.ACTION_UP) {
                // Let the page close its menu first; exit if it had nothing open.
                web.evaluateJavascript(
                    "(window.__butacaBack && window.__butacaBack()) ? 'y' : 'n'",
                    new ValueCallback<String>() {
                        @Override
                        public void onReceiveValue(String value) {
                            if (!"\"y\"".equals(value)) finish();
                        }
                    });
            }
            return true;
        }
        return super.dispatchKeyEvent(event);
    }

    void showOffline() {
        String html = "<html><body style='background:#0b0b0f;color:#f2f0eb;font-family:sans-serif;"
            + "display:flex;align-items:center;justify-content:center;height:100vh;margin:0'>"
            + "<div style='text-align:center'><h1>Can't reach Butaca</h1>"
            + "<p style='color:#9a98a3'>Check the TV's internet connection. Retrying…</p></div>"
            + "<script>setTimeout(function(){location.replace('" + HOME + "')},8000)</script>"
            + "</body></html>";
        web.loadDataWithBaseURL("https://" + HOST + "/", html, "text/html", "utf-8", null);
    }

    class Client extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (HOST.equals(uri.getHost())) return false;
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            } catch (ActivityNotFoundException ignored) {
            }
            return true;
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (request.isForMainFrame()) showOffline();
        }
    }

    /** Exposed to the page as window.ButacaTV. Methods run on a binder thread. */
    class Bridge {
        /**
         * Opens a title in a streaming app. urls holds candidate links, one per
         * line, best first; the first one the app declares it can handle wins.
         * Returns "opened", "app" (app home only), "not_installed" or "error".
         */
        @JavascriptInterface
        public String open(String service, String urls, String title) {
            String pkg = findPackage(service);
            if (pkg == null) return "not_installed";

            if (urls != null) {
                for (String url : urls.split("\n")) {
                    url = url.trim();
                    if (url.length() == 0 || !handles(pkg, url)) continue;
                    if (start(viewIntent(pkg, url, service))) return "opened";
                }
            }

            Intent launch = launchIntent(pkg);
            return launch != null && start(launch) ? "app" : "error";
        }

        /** Diagnostics: "yes" if the app declares it can open this link, "no" if not. */
        @JavascriptInterface
        public String canOpen(String service, String url) {
            String pkg = findPackage(service);
            if (pkg == null) return "not_installed";
            return handles(pkg, url) ? "yes" : "no";
        }

        /** Diagnostics: try exactly this link, no fallback. */
        @JavascriptInterface
        public String openUrl(String service, String url) {
            String pkg = findPackage(service);
            if (pkg == null) return "not_installed";
            return start(viewIntent(pkg, url, service)) ? "opened" : "no_handler";
        }

        @JavascriptInterface
        public String packageFor(String service) {
            String pkg = findPackage(service);
            return pkg == null ? "" : pkg;
        }

        /** Google TV's own search, which knows how to deep link into most apps. */
        @JavascriptInterface
        public String search(String title) {
            String[] actions = {"android.search.action.GLOBAL_SEARCH", Intent.ACTION_WEB_SEARCH};
            for (String action : actions) {
                try {
                    Intent i = new Intent(action);
                    i.putExtra(SearchManager.QUERY, title);
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(i);
                    return "opened";
                } catch (ActivityNotFoundException ignored) {
                }
            }
            return "error";
        }

        /** Puts text on the clipboard, e.g. a title to paste into an app's search. */
        @JavascriptInterface
        public String copy(final String text) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                    if (cm != null) cm.setPrimaryClip(ClipData.newPlainText("title", text));
                }
            });
            return "ok";
        }

        @JavascriptInterface
        public String version() {
            return BuildInfo.VERSION;
        }
    }

    Intent viewIntent(String pkg, String url, String service) {
        Intent view = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
        view.setPackage(pkg);
        // Netflix: CLEAR_TASK, or an open app just comes back to where it was
        // and ignores the link. Prime Video: don't restart it. A cold start shows
        // the profile picker and forgets the link, so an open app gets it instead.
        int flags = Intent.FLAG_ACTIVITY_NEW_TASK;
        if (!"prime".equals(service)) flags |= Intent.FLAG_ACTIVITY_CLEAR_TASK;
        view.addFlags(flags);
        if ("netflix".equals(service)) view.putExtra("source", "30");
        return view;
    }

    boolean handles(String pkg, String url) {
        try {
            return !getPackageManager().queryIntentActivities(viewIntent(pkg, url, null), 0).isEmpty();
        } catch (RuntimeException e) {
            return false;
        }
    }

    boolean start(Intent intent) {
        try {
            startActivity(intent);
            return true;
        } catch (RuntimeException e) {
            return false;
        }
    }

    Intent launchIntent(String pkg) {
        PackageManager pm = getPackageManager();
        Intent i = pm.getLeanbackLaunchIntentForPackage(pkg);
        if (i == null) i = pm.getLaunchIntentForPackage(pkg);
        if (i != null) i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return i;
    }

    /** Known package names first, then any installed app whose name matches. */
    String findPackage(String service) {
        String[] known;
        String[] keywords;
        if ("netflix".equals(service)) {
            known = new String[] {"com.netflix.ninja", "com.netflix.mediaclient"};
            keywords = new String[] {"netflix"};
        } else if ("prime".equals(service)) {
            known = new String[] {"com.amazon.amazonvideo.livingroom", "com.amazon.avod.thirdpartyclient"};
            keywords = new String[] {"amazonvideo", "primevideo", "avod"};
        } else if ("apple".equals(service)) {
            known = new String[] {"com.apple.atve.androidtv.appletv", "com.apple.atve.amazon.appletv"};
            keywords = new String[] {"appletv", "apple.atve"};
        } else if ("movistar".equals(service)) {
            known = new String[] {};
            keywords = new String[] {"movistar", "yomvi"};
        } else {
            return null;
        }

        PackageManager pm = getPackageManager();
        for (String pkg : known) {
            if (launchIntent(pkg) != null) return pkg;
        }
        List<ApplicationInfo> apps = pm.getInstalledApplications(0);
        for (ApplicationInfo app : apps) {
            String name = app.packageName.toLowerCase();
            for (String k : keywords) {
                if (name.contains(k) && launchIntent(app.packageName) != null) return app.packageName;
            }
        }
        return null;
    }
}
