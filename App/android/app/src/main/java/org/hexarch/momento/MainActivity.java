package org.hexarch.momento;

import android.app.DownloadManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.webkit.CookieManager;
import android.webkit.URLUtil;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.activity.EdgeToEdge;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;

/**
 * The app opens the live website (capacitor.config.json). On top of Capacitor this adds:
 *  - Momento's app layer (assets/public/app-bridge.js, from App/www) to every momento.hexarch.org page, natively,
 *    the way Capacitor adds its own bridge, so the site's security policy doesn't stop it
 *  - downloads: a photo or an album zip from the server is saved by Android's download manager, signed in with the
 *    app's cookies (a WebView does nothing with downloads by itself)
 */
public class MainActivity extends BridgeActivity {

    private static final String SITE = "https://momento.hexarch.org";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(MomentoFilesPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        WebView web = getBridge().getWebView();
        final String appLayer = readAsset("public/app-bridge.js");
        if (appLayer != null) {
            if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
                WebViewCompat.addDocumentStartJavaScript(web, appLayer, Collections.singleton(SITE));
            }
            // Also once each page has loaded, for WebViews without document-start scripts and for the very first
            // page (it may have started before the line above). The script runs only once per page.
            getBridge().addWebViewListener(new WebViewListener() {
                @Override
                public void onPageLoaded(WebView view) {
                    String url = view.getUrl();
                    if (url != null && url.startsWith(SITE)) view.evaluateJavascript(appLayer, null);
                }
            });
        }

        web.setDownloadListener((url, userAgent, contentDisposition, mimeType, contentLength) -> download(url, userAgent, contentDisposition, mimeType));
    }

    private void download(String url, String userAgent, String contentDisposition, String mimeType) {
        if (url == null || !(url.startsWith("https://") || url.startsWith("http://"))) {
            Toast.makeText(this, "That download isn’t available in the app yet.", Toast.LENGTH_SHORT).show();
            return;
        }
        try {
            String name = URLUtil.guessFileName(url, contentDisposition, mimeType);
            DownloadManager.Request req = new DownloadManager.Request(Uri.parse(url));
            String cookies = CookieManager.getInstance().getCookie(url);
            if (cookies != null) req.addRequestHeader("Cookie", cookies);
            if (userAgent != null) req.addRequestHeader("User-Agent", userAgent);
            req.setTitle(name);
            if (mimeType != null) req.setMimeType(mimeType);
            req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            // Photos go to Pictures/Momento (so they show in the gallery), anything else to Downloads/Momento
            boolean photo = mimeType != null && mimeType.startsWith("image/");
            String folder = photo ? Environment.DIRECTORY_PICTURES : Environment.DIRECTORY_DOWNLOADS;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) req.setDestinationInExternalPublicDir(folder, "Momento/" + name);
            else req.setDestinationInExternalFilesDir(this, folder, name);
            DownloadManager dm = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
            dm.enqueue(req);
            Toast.makeText(this, "Downloading " + name, Toast.LENGTH_SHORT).show();
        } catch (Exception e) {
            Toast.makeText(this, "That couldn’t be downloaded. Try again.", Toast.LENGTH_SHORT).show();
        }
    }

    private String readAsset(String path) {
        try (InputStream in = getAssets().open(path); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
            return out.toString(StandardCharsets.UTF_8.name());
        } catch (IOException e) {
            return null;
        }
    }
}
