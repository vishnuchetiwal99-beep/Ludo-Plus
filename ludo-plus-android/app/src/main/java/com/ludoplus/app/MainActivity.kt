package com.ludoplus.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.DownloadManager
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.Message
import android.view.View
import android.webkit.CookieManager
import android.webkit.PermissionRequest
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.ProgressBar
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.lifecycle.lifecycleScope
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebMessageCompat
import androidx.webkit.WebSettingsCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import androidx.webkit.WebViewAssetLoader
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.android.libraries.identity.googleid.GoogleIdTokenParsingException
import kotlinx.coroutines.launch
import org.json.JSONObject

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var progressBar: ProgressBar
    private lateinit var assetLoader: WebViewAssetLoader

    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private var pendingWebPermissionRequest: PermissionRequest? = null
    private var googleSignInInProgress = false

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val callback = filePathCallback ?: return@registerForActivityResult
        val uris = WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data)
        callback.onReceiveValue(uris)
        filePathCallback = null
    }

    private val micPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        val pending = pendingWebPermissionRequest ?: return@registerForActivityResult
        pendingWebPermissionRequest = null
        if (granted) {
            pending.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
        } else {
            pending.deny()
            Toast.makeText(
                this,
                getString(R.string.mic_permission_denied),
                Toast.LENGTH_SHORT
            ).show()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        WindowCompat.setDecorFitsSystemWindows(window, false)
        setContentView(R.layout.activity_main)

        val rootView: View = findViewById(R.id.root_container)
        ViewCompat.setOnApplyWindowInsetsListener(rootView) { view, insets ->
            val systemBars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            view.setPadding(systemBars.left, systemBars.top, systemBars.right, systemBars.bottom)
            insets
        }

        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = false
        }

        webView = findViewById(R.id.webview)
        progressBar = findViewById(R.id.progress_bar)

        assetLoader = WebViewAssetLoader.Builder()
            .setDomain(APP_ASSETS_DOMAIN)
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        configureWebView()
        setupBackNavigation()

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState)
        } else {
            webView.loadUrl(APP_START_URL)
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView() {
        CookieManager.getInstance().setAcceptCookie(true)
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true)

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowContentAccess = true
            allowFileAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            mediaPlaybackRequiresUserGesture = false
            javaScriptCanOpenWindowsAutomatically = true
            setSupportMultipleWindows(true)
            loadWithOverviewMode = true
            useWideViewPort = true
            builtInZoomControls = false
            displayZoomControls = false
            cacheMode = WebSettings.LOAD_DEFAULT
        }

        if (WebViewFeature.isFeatureSupported(WebViewFeature.ALGORITHMIC_DARKENING)) {
            WebSettingsCompat.setAlgorithmicDarkeningAllowed(webView.settings, false)
        } else if (WebViewFeature.isFeatureSupported(WebViewFeature.FORCE_DARK)) {
            WebSettingsCompat.setForceDark(webView.settings, WebSettingsCompat.FORCE_DARK_OFF)
        }

        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(
                webView,
                "LudoPlusNative",
                setOf("https://$LIVE_WEBSITE_HOST", "https://$APP_ASSETS_DOMAIN")
            ) { _, message, sourceOrigin, isMainFrame, replyProxy ->
                if (isMainFrame) {
                    handleNativeMessage(message, sourceOrigin, replyProxy)
                }
            }
        }

        webView.setBackgroundColor(ContextCompat.getColor(this, R.color.ludo_royal_blue))

        webView.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView,
                request: WebResourceRequest
            ): WebResourceResponse? {
                return assetLoader.shouldInterceptRequest(request.url)
            }

            override fun shouldOverrideUrlLoading(
                view: WebView,
                request: WebResourceRequest
            ): Boolean {
                val uri = request.url
                val host = uri.host ?: return false

                // Keep bundled app assets inside the WebView
                if (host == APP_ASSETS_DOMAIN) {
                    return false
                }

                // Allow Firebase Auth & Google endpoints used by online multiplayer
                if (isAllowedInWebViewHost(host)) {
                    return false
                }

                // Open unrelated external links in the user's browser
                return openExternalUri(uri)
            }

            override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
                super.onPageStarted(view, url, favicon)
                progressBar.visibility = View.VISIBLE
            }

            override fun onPageFinished(view: WebView, url: String?) {
                super.onPageFinished(view, url)
                progressBar.visibility = View.GONE
            }

            override fun onReceivedError(
                view: WebView,
                request: WebResourceRequest,
                error: android.webkit.WebResourceError
            ) {
                super.onReceivedError(view, request, error)
                if (request.isForMainFrame && request.url.host == LIVE_WEBSITE_HOST) {
                    view.loadUrl(APP_START_URL)
                }
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView, newProgress: Int) {
                progressBar.progress = newProgress
                progressBar.visibility = if (newProgress in 1..99) View.VISIBLE else View.GONE
            }

            override fun onShowFileChooser(
                webView: WebView,
                filePathCallback: ValueCallback<Array<Uri>>,
                fileChooserParams: FileChooserParams
            ): Boolean {
                this@MainActivity.filePathCallback?.onReceiveValue(null)
                this@MainActivity.filePathCallback = filePathCallback

                return try {
                    val intent = fileChooserParams.createIntent()
                    fileChooserLauncher.launch(intent)
                    true
                } catch (_: ActivityNotFoundException) {
                    this@MainActivity.filePathCallback = null
                    Toast.makeText(
                        this@MainActivity,
                        getString(R.string.no_file_chooser),
                        Toast.LENGTH_SHORT
                    ).show()
                    false
                }
            }

            override fun onPermissionRequest(request: PermissionRequest) {
                runOnUiThread {
                    val originHost = request.origin?.host
                    val wantsAudio = request.resources.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)
                    val trustedOrigin =
                        originHost == APP_ASSETS_DOMAIN || originHost == LIVE_WEBSITE_HOST
                    if (!wantsAudio || !trustedOrigin) {
                        request.deny()
                        return@runOnUiThread
                    }

                    val hasMic = ContextCompat.checkSelfPermission(
                        this@MainActivity,
                        Manifest.permission.RECORD_AUDIO
                    ) == PackageManager.PERMISSION_GRANTED

                    if (hasMic) {
                        request.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
                    } else {
                        pendingWebPermissionRequest?.deny()
                        pendingWebPermissionRequest = request
                        micPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
                    }
                }
            }

            override fun onCreateWindow(
                view: WebView,
                isDialog: Boolean,
                isUserGesture: Boolean,
                resultMsg: Message
            ): Boolean {
                val transport = resultMsg.obj as? WebView.WebViewTransport ?: return false
                val tempWebView = WebView(this@MainActivity)
                tempWebView.webViewClient = object : WebViewClient() {
                    override fun shouldOverrideUrlLoading(
                        popupView: WebView,
                        request: WebResourceRequest
                    ): Boolean {
                        openExternalUri(request.url)
                        popupView.destroy()
                        return true
                    }
                }
                transport.webView = tempWebView
                resultMsg.sendToTarget()
                return true
            }
        }

        webView.setDownloadListener { url, userAgent, contentDisposition, mimetype, _ ->
            handleDownload(url, userAgent, contentDisposition, mimetype)
        }
    }

    private fun handleNativeMessage(
        message: WebMessageCompat,
        sourceOrigin: Uri,
        replyProxy: JavaScriptReplyProxy
    ) {
        if (sourceOrigin.scheme != "https" ||
            sourceOrigin.host !in setOf(LIVE_WEBSITE_HOST, APP_ASSETS_DOMAIN)
        ) {
            return
        }

        val request = try {
            JSONObject(message.data ?: return)
        } catch (_: org.json.JSONException) {
            return
        }
        if (request.optString("type") != "googleSignIn") return

        val requestId = request.optString("requestId")
        val serverClientId = request.optString("serverClientId")
        if (!REQUEST_ID_PATTERN.matches(requestId) ||
            !GOOGLE_CLIENT_ID_PATTERN.matches(serverClientId)
        ) {
            postGoogleSignInResult(replyProxy, requestId, error = "Invalid sign-in request.")
            return
        }
        if (googleSignInInProgress) {
            postGoogleSignInResult(
                replyProxy,
                requestId,
                error = "Google sign-in is already in progress."
            )
            return
        }

        googleSignInInProgress = true
        lifecycleScope.launch {
            try {
                val idToken = requestGoogleIdToken(serverClientId)
                postGoogleSignInResult(replyProxy, requestId, idToken = idToken)
            } catch (error: GetCredentialCancellationException) {
                postGoogleSignInResult(replyProxy, requestId, error = "Google sign-in was canceled.")
            } catch (error: GetCredentialException) {
                postGoogleSignInResult(
                    replyProxy,
                    requestId,
                    error = "Google sign-in failed. Please try again."
                )
            } catch (error: GoogleIdTokenParsingException) {
                postGoogleSignInResult(
                    replyProxy,
                    requestId,
                    error = "Google returned an invalid sign-in token."
                )
            } catch (error: IllegalStateException) {
                postGoogleSignInResult(replyProxy, requestId, error = error.message)
            } finally {
                googleSignInInProgress = false
            }
        }
    }

    private suspend fun requestGoogleIdToken(serverClientId: String): String {
        val googleIdOption = GetGoogleIdOption.Builder()
            .setFilterByAuthorizedAccounts(false)
            .setServerClientId(serverClientId)
            .setAutoSelectEnabled(false)
            .build()
        val request = GetCredentialRequest.Builder()
            .addCredentialOption(googleIdOption)
            .build()
        val credential = CredentialManager.create(this)
            .getCredential(this, request)
            .credential as? CustomCredential
            ?: throw IllegalStateException("Google did not return a sign-in credential.")

        if (credential.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
            throw IllegalStateException("Google did not return an ID token.")
        }
        return GoogleIdTokenCredential.createFrom(credential.data).idToken
    }

    private fun postGoogleSignInResult(
        replyProxy: JavaScriptReplyProxy,
        requestId: String,
        idToken: String? = null,
        error: String? = null
    ) {
        val result = JSONObject()
            .put("type", "googleSignInResult")
            .put("requestId", requestId)
        if (idToken != null) result.put("idToken", idToken)
        if (error != null) result.put("error", error)
        replyProxy.postMessage(result.toString())
    }

    private fun handleDownload(
        url: String,
        userAgent: String,
        contentDisposition: String,
        mimetype: String
    ) {
        if (url.startsWith("http://") || url.startsWith("https://")) {
            try {
                val fileName = URLUtil.guessFileName(url, contentDisposition, mimetype)
                val request = DownloadManager.Request(Uri.parse(url)).apply {
                    setMimeType(mimetype)
                    addRequestHeader("User-Agent", userAgent)
                    setTitle(fileName)
                    setDescription(getString(R.string.downloading_file))
                    setNotificationVisibility(
                        DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED
                    )
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName)
                    } else {
                        setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName)
                    }
                }
                val manager = getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
                manager.enqueue(request)
                Toast.makeText(
                    this,
                    getString(R.string.download_started, fileName),
                    Toast.LENGTH_SHORT
                ).show()
            } catch (_: Exception) {
                openExternalUri(Uri.parse(url))
            }
        } else {
            Toast.makeText(
                this,
                getString(R.string.download_unsupported),
                Toast.LENGTH_SHORT
            ).show()
        }
    }

    private fun isAllowedInWebViewHost(host: String): Boolean {
        return host == APP_ASSETS_DOMAIN ||
            host == LIVE_WEBSITE_HOST ||
            host.endsWith(".ai.studio") ||
            host.endsWith(".firebaseapp.com") ||
            host.endsWith(".googleapis.com") ||
            host.endsWith(".gstatic.com") ||
            host == "fonts.googleapis.com" ||
            host == "fonts.gstatic.com"
    }

    private fun openExternalUri(uri: Uri): Boolean {
        return try {
            startActivity(Intent(Intent.ACTION_VIEW, uri))
            true
        } catch (_: ActivityNotFoundException) {
            Toast.makeText(this, getString(R.string.no_external_app), Toast.LENGTH_SHORT).show()
            false
        }
    }

    private fun setupBackNavigation() {
        onBackPressedDispatcher.addCallback(
            this,
            object : OnBackPressedCallback(true) {
                override fun handleOnBackPressed() {
                    if (webView.canGoBack()) {
                        webView.goBack()
                    } else {
                        isEnabled = false
                        onBackPressedDispatcher.onBackPressed()
                    }
                }
            }
        )
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    override fun onDestroy() {
        pendingWebPermissionRequest?.deny()
        pendingWebPermissionRequest = null
        filePathCallback?.onReceiveValue(null)
        filePathCallback = null
        webView.destroy()
        super.onDestroy()
    }

    companion object {
        private const val LIVE_WEBSITE_HOST = "ludo-plus.ai.studio"
        private const val APP_ASSETS_DOMAIN = "appassets.androidplatform.net"
        private const val APP_START_URL = "https://$APP_ASSETS_DOMAIN/assets/www/index.html"
        private val REQUEST_ID_PATTERN = Regex("[A-Za-z0-9_-]{1,64}")
        private val GOOGLE_CLIENT_ID_PATTERN =
            Regex("[0-9]+-[A-Za-z0-9_-]+\\.apps\\.googleusercontent\\.com")
    }
}
