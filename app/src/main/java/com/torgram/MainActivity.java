package com.torgram;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.FileWriter;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import org.json.JSONObject;
import android.util.Log;
import android.transition.Visibility;
import android.view.View;

public class MainActivity extends Activity {
	private WebView webView;
	private Process torProcess;
	private boolean webReady = false;
	private String pendingStatus = "Connecting…";
	
	private android.widget.TextView debugView;
	private StringBuilder debugLogs = new StringBuilder();
	
    
	private static final boolean DEBUG_MODE = false;
    
    
	@Override
	public void onCreate(Bundle savedInstanceState) {
		super.onCreate(savedInstanceState);
		
		setupTorFiles();
		
		File identityDir = new File(getFilesDir(), "identity");
		
		if (!identityDir.exists()) {
			identityDir.mkdirs();
		}


		android.widget.FrameLayout root = new android.widget.FrameLayout(this);
        
     
		// WebView
		webView = new WebView(this);
		
		root.addView(webView, new android.widget.FrameLayout.LayoutParams(-1, -1));
		
		// Debug console
		debugView = new android.widget.TextView(this);
		debugView.setTextColor(0xFF00FF00);
		debugView.setTextSize(12);
		debugView.setBackgroundColor(0xEE111111);
		debugView.setPadding(12, 12, 12, 12);
		debugView.setText("Torgram Debug Console\n");
		
		debugView.setTextIsSelectable(true);
		debugView.setLinksClickable(true);
		
		android.widget.ScrollView scroll = new android.widget.ScrollView(this);
		scroll.addView(debugView);

		if (DEBUG_MODE) {
			android.widget.FrameLayout.LayoutParams debugParams =
				new android.widget.FrameLayout.LayoutParams(
				-1, 250,
				android.view.Gravity.BOTTOM
			);

			root.addView(scroll, debugParams);
		}

		setContentView(root);
		
		// WebView settings
		WebSettings settings = webView.getSettings();
		
		settings.setJavaScriptEnabled(true);
		settings.setAllowFileAccess(true);
		settings.setAllowContentAccess(true);
		
		webView.addJavascriptInterface(
			new TorgramNativeBridge(this, webView),
			"TorgramNative"
		);
		
		webView.setWebViewClient(new WebViewClient() {
			@Override
			public void onPageFinished(WebView view, String url) {
				super.onPageFinished(view, url);
				webReady = true;
				// updateTorgramStatus("Hello!");
				startTor();
			}
		});
		
		
		// Load Torgram
		webView.loadUrl("file:///android_asset/torgram/app.html");
		
		// debug("JNI:" + stringFromJNI());
	}
    
	private void debug2(String message) {
		final String text = message;

		runOnUiThread(new Runnable() {
				@Override
				public void run() {
					debugLogs.append(text).append("\n");
					debugView.setText(debugLogs.toString());
				}
			});
	}
	
	private void debug(final String message) {
    runOnUiThread(new Runnable() {
        @Override
        public void run() {
            debugView.append(message + "\n");
        }
    });
}
    
    private void setupTorFiles() {
        // Data directory
        File torData = new File(getFilesDir(), "tordata");
        if (!torData.exists()) torData.mkdirs();

        // torrc file
        File torrc = new File(getFilesDir(), "torrc");
        try {
            FileWriter writer = new FileWriter(torrc);
            writer.write("SocksPort 127.0.0.1:9069\n");
            writer.write("DataDirectory " + torData.getAbsolutePath() + "\n");
            writer.write("ClientOnly 1\n");
            writer.write("Log notice stdout\n");
            writer.close();
        } catch (IOException e) {
            e.printStackTrace();
        }

        // Copy libTor.so from assets
        copyTorBinary();
    }
	
    private void copyTorBinary() {
        File outFile = new File(getFilesDir(), "libTor.so");

        // Avoid copying again
        if (outFile.exists()) return;

        try {
            InputStream in = getAssets().open("libTor.so");
            FileOutputStream out = new FileOutputStream(outFile);

            byte[] buffer = new byte[8192];
            int read;
            while ((read = in.read(buffer)) != -1) {
                out.write(buffer, 0, read);
            }

            in.close();
            out.close();

            // 🔥 VERY IMPORTANT (or it won't run)
            outFile.setReadable(true);
            outFile.setExecutable(true);
            outFile.setWritable(true);

        } catch (Exception e) {
            e.printStackTrace();
        }
	}
    
	
	private void startTor() {
		debug("Starting Tor...");

		if (torProcess != null) {
			debug("Process already exists");
			return;
		}

		new Thread(new Runnable() {
				@Override
				public void run() {
					try {
						File binary = new File(getFilesDir(), "libTor.so");
						File config = new File(getFilesDir(), "torrc");

						debug("Binary exists: " + binary.exists());
						debug("Binary executable: " + binary.canExecute());
						debug("Config exists: " + config.exists());

						ProcessBuilder pb = new ProcessBuilder(
							binary.getAbsolutePath(),
							"-f",
							config.getAbsolutePath()
						);

						pb.redirectErrorStream(true);

						torProcess = pb.start();

						debug("Tor process started!");

						BufferedReader reader = new BufferedReader(
							new InputStreamReader(torProcess.getInputStream())
						);

						String line;

						while ((line = reader.readLine()) != null) {
							debug("TOR: " + line);
                            handleLog(line);
						}

						int exitCode = torProcess.waitFor();

						debug("Tor exited: " + exitCode);

						torProcess = null;

					} catch (Exception e) {
						debug("ERROR: " + e.toString());
					}
				}
			}).start();
	}
	
    
    private void startTor2() {
        if (torProcess != null) return;

        Thread torThread = new Thread(new Runnable() {
                @Override
                public void run() {
                    try {
                        ProcessBuilder pb = new ProcessBuilder(
                            getFilesDir() + "/libTor.so",
                            "-f", getFilesDir() + "/torrc"
                        );
                        pb.redirectErrorStream(true);
                        torProcess = pb.start();

                        readTorLogs(torProcess);
						updateTorgramStatus("Tor started");
						
                        torProcess.waitFor();
                    } catch (Exception e) {
						updateTorgramStatus("error: " + e.getMessage());
                        // e.printStackTrace();
                    }
                }
            });
        torThread.start();
    }
    
    
    private void readTorLogs(final Process process) {
        Thread logThread = new Thread(new Runnable() {
                @Override
                public void run() {
                    try {
                        BufferedReader reader = new BufferedReader(
                            new InputStreamReader(process.getInputStream())
                        );

                        String line;
                        while ((line = reader.readLine()) != null) {
                            handleLog(line);
							// updateTorgramStatus(line);
                        }
                    } catch (Exception e) {
                        e.printStackTrace();
                    }
                }
            });
        logThread.start();
    }
	
	private void handleLog(final String line) {
		// android.util.Log.d("TOR", line)
		
		// Parse bootstrapped %
		if (line.contains("Bootstrapped")) {
			final int percent = extractPercent(line);
			final String message;
			
			if (percent < 10) {
				message = "Connecting...";
			} else if (percent < 50) {
				message = "Securing connection...";
			} else if (percent < 100) {
				message = "Almost ready...";
			} else {
				message = "Connected";
			}
            
            updateTorgramStatus(message);
		}
    }
    
    private int extractPercent(String line) {
        try {
            int start = line.indexOf("Bootstrapped ");
            int end = line.indexOf("%");
            if (start != -1 && end != -1) {
                String num = line.substring(start + 13, end).trim();
                return Integer.parseInt(num);
            }
        } catch (Exception e) {}
        return 0;
    }
    
    
    private void updateTorgramStatus(final String status) {
		pendingStatus = status;

		if (!webReady) return;
		
        runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    webView.evaluateJavascript(
                        "Torgram.emit('status', {text: " +
                        JSONObject.quote(status) + "});",
                        null
                    );
                }
            });
    }
    
    private void stopTor() {

        if (torProcess != null) {
            torProcess.destroy();

            try {
                torProcess.waitFor(2, java.util.concurrent.TimeUnit.SECONDS);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }

            if (torProcess.isAlive()) {
                torProcess.destroyForcibly();
            }

            torProcess = null;
        }
    }
    
    
	private void hideSystemUI() {
		getWindow().getDecorView().setSystemUiVisibility(
			android.view.View.SYSTEM_UI_FLAG_FULLSCREEN
			| android.view.View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
			| android.view.View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
			| android.view.View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
			| android.view.View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
			| android.view.View.SYSTEM_UI_FLAG_LAYOUT_STABLE
		);
	}
	

	@Override
	public void onBackPressed() {
		if (webView.canGoBack()) {
			webView.goBack();
		} else {
			super.onBackPressed();
		}
	}
    
    
    @Override
    protected void onDestroy() {
        super.onDestroy();

        stopTor();
    }

}
