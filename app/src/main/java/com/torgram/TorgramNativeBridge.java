package com.torgram;

import android.content.Context;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import org.json.JSONObject;
import java.io.File;

public class TorgramNativeBridge {
	private Context context;
	private WebView webView;
	
	public TorgramNativeBridge(Context context, WebView webView) {
		this.context = context;
		this.webView = webView;
	}
	
	@JavascriptInterface
	public void call(final String id, final String method, final String data) {
		new Thread(new Runnable() {
			@Override
			public void run() {
				JSONObject result = new JSONObject();
				
				try {
					handle(method, new JSONObject(data), result);
				} catch (Exception e) {
					try {
						result.put("error", String.valueOf(e.getMessage()));
					} catch (Exception ignored) {
						
					}
				}
				
				respond(id, result);
			}
		}).start();
	}
	
	private void handle(String method, JSONObject json, JSONObject result) throws Exception {
		if (method.equals("account.delete")) {
			boolean deleted = deleteAccount();

			result.put("success", deleted);
		} else if (method.equals("peer.resolve")) {
			
			String publicKey = json.optString("publicKey", "");

			if (publicKey.isEmpty()) {
				result.put("error", "Missing public key");
			} else {
				JSONObject peerResult = resolvePeer(publicKey);

				java.util.Iterator<String> keys = peerResult.keys();

				while (keys.hasNext()) {
					String key = keys.next();
					result.put(key, peerResult.get(key));
				}
			}
			/*
			String publicKey = json.optString("publicKey", "");

			if (publicKey.isEmpty()) {
				result.put("success", false);
				result.put("error", "Missing public key");
			} else {
				JSONObject peerResult = resolvePeer(publicKey);
				result = peerResult;
			}*/
		} else if (method.equals("account.hasIdentity")) {
			result.put("exists", hasIdentity());
		} else if (method.equals("account.create")) {
			if (hasIdentity()) {
				throw new Exception("An identity already exists on this device.");
			}
			
			loading("Generating keys…");
			
			String privateKey = generateSeed();
			String publicKey = nativeDerivePublicKey(privateKey);
			
			if (publicKey == null || publicKey.length() != 64) {
				throw new Exception("Failed to generate public key.");
			}
			
			saveIdentity(privateKey, publicKey);
			
			result.put("success", true);
			result.put("publicKey", publicKey);
		} else if (method.equals("account.import")) {

    if (hasIdentity()) {
        throw new Exception("An identity already exists on this device.");
    }

    String privateKey = json.getString("privateKey").trim();

    if (privateKey.startsWith("0x") ||
        privateKey.startsWith("0X")) {

        privateKey = privateKey.substring(2);
    }

    if (!privateKey.matches("(?i)[0-9a-f]{64}")) {
        throw new Exception("Invalid Ed25519 private seed.");
    }

    loading("Importing identity…");

    privateKey = privateKey.toLowerCase();

    String publicKey = nativeDerivePublicKey(privateKey);

    if (publicKey == null || publicKey.length() != 64) {
        throw new Exception("Invalid private key.");
    }

    saveIdentity(privateKey, publicKey);

    result.put("success", true);
    result.put("publicKey", publicKey);
} else if (method.equals("account.export")) {
            result.put("privateKey", loadSeedHex());
        } else if (method.equals("account.info")) {

            result.put("publicKey", getPublicKeyHex());   // 64 hex chars
            result.put("name", "");

        } else if (method.equals("chats.list")) {

            result.put("chats", new org.json.JSONArray());  // TODO: load saved chats

        } else {
            throw new Exception("Unknown native method: " + method);
        }
    }
    
    private String loadSeedHex() throws Exception {

    File f = new File(
        getIdentityDirectory(),
        "ed25519_private"
    );

    if (!f.isFile()) {
        throw new Exception("Private key not found.");
    }

    byte[] data = new byte[(int) f.length()];

    java.io.FileInputStream in =
        new java.io.FileInputStream(f);

    try {
        int offset = 0;

        while (offset < data.length) {
            int count = in.read(data, offset, data.length - offset);

            if (count == -1) break;

            offset += count;
        }

        if (offset != data.length) {
            throw new Exception("Cannot read private key.");
        }

    } finally {
        in.close();
    }

    return new String(data, "UTF-8").trim();
}
    

    private void respond(final String id, final JSONObject result) {
        webView.post(new Runnable() {
                @Override
                public void run() {
                    webView.evaluateJavascript(
                        "Torgram.reply(" + JSONObject.quote(id) + "," + result + ");", null);
                }
            });
    }

    private void loading(final String text) {
        webView.post(new Runnable() {
                @Override
                public void run() {
                    webView.evaluateJavascript(
                        "Torgram.emit('loading',{text:" + JSONObject.quote(text) + "});", null);
                }
            });
            
    }
    
    
    private String getPublicKeyHex() throws Exception {

    File f = new File(
        getIdentityDirectory(),
        "ed25519_public"
    );

    if (!f.isFile()) {
        throw new Exception("Public key not found.");
    }

    byte[] data = new byte[(int) f.length()];

    java.io.FileInputStream in =
        new java.io.FileInputStream(f);

    try {
        int offset = 0;

        while (offset < data.length) {
            int count = in.read(data, offset, data.length - offset);

            if (count == -1) break;

            offset += count;
        }

        if (offset != data.length) {
            throw new Exception("Cannot read public key.");
        }

    } finally {
        in.close();
    }

    String publicKey = new String(data, "UTF-8").trim();

    if (publicKey.startsWith("0x") ||
        publicKey.startsWith("0X")) {
        publicKey = publicKey.substring(2);
    }

    if (!publicKey.matches("(?i)[0-9a-f]{64}")) {
        throw new Exception("Invalid stored public key.");
    }

    return publicKey.toLowerCase();
}
    /*
    private String getPublicKeyHex() throws Exception {
        File f = new File(context.getFilesDir(), "identity/ed25519_public");
        byte[] b = new byte[(int) f.length()];
        java.io.FileInputStream in = new java.io.FileInputStream(f);
        try { in.read(b); } finally { in.close(); }
        StringBuilder sb = new StringBuilder();
        for (int i = b.length - 32; i < b.length; i++) sb.append(String.format("%02x", b[i] & 0xff));
        return sb.toString();
    }
    */
	/*
    private boolean hasIdentity() {

        File directory = new File(context.getFilesDir(), "identity");

        File privateKey = new File(directory, "ed25519_private");
        File publicKey = new File(directory, "ed25519_public");

        return privateKey.isFile()
            && publicKey.isFile()
            && privateKey.canRead()
            && publicKey.canRead()
            && privateKey.length() == 32
            && publicKey.length() == 32;
    }*/
    
    private void loading(final String title, final String message) {
        webView.post(new Runnable() {
                @Override
                public void run() {
                    webView.evaluateJavascript(
                        "TorgramLoading.update(" + JSONObject.quote(title) + "," +
                        JSONObject.quote(message) + ");", null);
                }
            });
    }
    
    private File getIdentityDirectory() {
    return new File(context.getFilesDir(), "identity");
}

private boolean hasIdentity() {
    File dir = getIdentityDirectory();

    File privateKey = new File(dir, "ed25519_private");
    File publicKey = new File(dir, "ed25519_public");

    return privateKey.exists() && publicKey.exists();
}

private String generateSeed() {
    byte[] seed = new byte[32];

    new java.security.SecureRandom().nextBytes(seed);

    return bytesToHex(seed);
}

private String bytesToHex(byte[] bytes) {
    StringBuilder result = new StringBuilder();

    for (byte b : bytes) {
        result.append(String.format("%02x", b & 0xff));
    }

    return result.toString();
}

private boolean saveIdentity(String privateKey, String publicKey)
        throws Exception {

    File dir = getIdentityDirectory();

    if (!dir.exists() && !dir.mkdirs()) {
        throw new Exception("Cannot create identity directory.");
    }

    File privateFile = new File(dir, "ed25519_private");
    File publicFile = new File(dir, "ed25519_public");

    if (privateFile.exists() || publicFile.exists()) {
        throw new Exception("Identity already exists.");
    }

    File privateTemp = new File(dir, "private.tmp");
    File publicTemp = new File(dir, "public.tmp");

    try {
        writeText(privateTemp, privateKey);
        writeText(publicTemp, publicKey);

        if (!privateTemp.renameTo(privateFile)) {
            throw new Exception("Cannot save private key.");
        }

        if (!publicTemp.renameTo(publicFile)) {
            privateFile.delete();
            throw new Exception("Cannot save public key.");
        }

        return true;

    } finally {
        privateTemp.delete();
        publicTemp.delete();
    }
}

private void writeText(File file, String text) throws Exception {
    java.io.FileOutputStream output =
        new java.io.FileOutputStream(file);

    try {
        output.write(text.getBytes("UTF-8"));
        output.flush();
        output.getFD().sync();
    } finally {
        output.close();
    }
}
    

	

	private boolean deleteAccount() {
		File identityDir = new File(context.getFilesDir(), "identity");

		if (!identityDir.exists()) {
			return true;
		}

		return deleteRecursive(identityDir);
	}

	private boolean deleteRecursive(File file) {
		if (file.isDirectory()) {
			File[] children = file.listFiles();

			if (children != null) {
				for (File child : children) {
					if (!deleteRecursive(child)) {
						return false;
					}
				}
			}
		}

		return file.delete();
	}
    
	
	static {
		System.loadLibrary("torgram");
	}
	
	public native String stringFromJNI();
	public native boolean hasIdentity(String identityPath);
	public native String nativeDerivePublicKey(String seed);
	
	
	private JSONObject resolvePeer(String publicKey) {

		return nativeResolvePeer(publicKey);
	}

	private native JSONObject nativeResolvePeer(String publicKey);
	
	private native boolean nativeDeleteAccount(String filesDir);
	
}
