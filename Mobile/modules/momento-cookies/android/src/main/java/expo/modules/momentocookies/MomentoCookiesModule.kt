package expo.modules.momentocookies

import android.webkit.CookieManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * The app's login cookie lives in Android's CookieManager, shared by React Native's fetch, Image and the WebView.
 * Native uploads and downloads (expo-file-system) use their own HTTP client without it, so they ask here for the
 * Cookie header to send, and hand back any Set-Cookie the server answers with (the login rotates every 12 hours).
 */
class MomentoCookiesModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("MomentoCookies")

    Function("cookieHeader") { url: String ->
      CookieManager.getInstance().getCookie(url) ?: ""
    }

    Function("storeSetCookie") { url: String, setCookie: String ->
      val manager = CookieManager.getInstance()
      manager.setCookie(url, setCookie)
      manager.flush()
      true
    }

    Function("clearAll") {
      val manager = CookieManager.getInstance()
      manager.removeAllCookies(null)
      manager.flush()
      true
    }
  }
}
