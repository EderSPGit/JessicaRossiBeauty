// App Check (reCAPTCHA Enterprise, called Fraud Defense in the Firebase console): makes the sign-up function refuse anything that does not come from this website. It needs a reCAPTCHA key
// registered in the Firebase console (App Check > Apps) and written in firebase-config.js (APP_CHECK_SITE_KEY). Without the key nothing
// starts, and the pages that need it do not offer what it protects. The SDK sends the token with every function call by itself.
export async function startAppCheck(app, siteKey) {
  if (!siteKey) return false;
  try {
    const { initializeAppCheck, ReCaptchaEnterpriseProvider } = await import("https://www.gstatic.com/firebasejs/12.14.0/firebase-app-check.js");
    initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(siteKey), isTokenAutoRefreshEnabled: true });
    return true;
  } catch (error) {
    console.warn("App Check did not start:", error?.code ?? error);
    return false;
  }
}
