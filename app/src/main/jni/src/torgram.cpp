#include <jni.h>
#include <string>

#include <jni.h>
#include <sodium.h>
#include <string>


#include <jni.h>
#include <string>
#include <filesystem>


#include <jni.h>

#include <jni.h>

#include <jni.h>

#include "onion.h"
#include "base32.h"
#include "net_rw.h"
#include "sha3.h"



/*
bool derive_onion_address(const uint8_t public_key[32], char *out, size_t out_size)
{
	if (public_key == NULL || out == NULL || out_size < ONION_ADDRESS_SIZE) {
		return false;
	}

	// Note: the salt is 15 bytes without a terminating NUL. 
	static const uint8_t checksum_salt[16] = ".onion checksum";

	uint8_t hash_input[15 + 32 + 1];
	size_t off = 0;

	write_bytes(hash_input + off, checksum_salt, 15); off += 15;
	write_bytes(hash_input + off, public_key, 32);    off += 32;
	write_u8(hash_input + off, ONION_VERSION);        off += 1;

	uint8_t checksum[SHA3_256_MD_LEN];
	sha3_256_digest(hash_input, off, checksum);

	// 32 (key) + 2 (checksum) + 1 (version) = 35 bytes = 56 base32 chars. 
	uint8_t payload[35];
	off = 0;

	write_bytes(payload + off, public_key, 32); off += 32;
	write_bytes(payload + off, checksum, 2);    off += 2;
	write_u8(payload + off, ONION_VERSION);     off += 1;

	base32_encode(payload, off, (unsigned char *)out);
	memcpy(out + 56, ".onion", 7); // includes the NUL 

	return true;
}
*/



#include <jni.h>
#include <string>
#include <cstdint>
#include <cstdio>

// Include your onion address derivation header
// #include "onion.h"

extern "C"
JNIEXPORT jobject JNICALL
Java_com_torgram_TorgramNativeBridge_nativeResolvePeer(
    JNIEnv *env,
    jobject thiz,
    jstring publicKey
) {
    // JSONObject class
    jclass jsonClass = env->FindClass("org/json/JSONObject");

    jmethodID constructor = env->GetMethodID(
        jsonClass, "<init>", "()V"
    );

    jmethodID put = env->GetMethodID(
        jsonClass,
        "put",
        "(Ljava/lang/String;Ljava/lang/Object;)Lorg/json/JSONObject;"
    );

    // Create response
    jobject result = env->NewObject(jsonClass, constructor);

    // Boolean class
    jclass booleanClass = env->FindClass("java/lang/Boolean");

    jmethodID booleanValueOf = env->GetStaticMethodID(
        booleanClass,
        "valueOf",
        "(Z)Ljava/lang/Boolean;"
    );

    // Error helper
    auto setError = [&](const char *message) {
        jobject falseValue = env->CallStaticObjectMethod(
            booleanClass,
            booleanValueOf,
            JNI_FALSE
        );

        env->CallObjectMethod(
            result, put,
            env->NewStringUTF("success"),
            falseValue
        );

        env->CallObjectMethod(
            result, put,
            env->NewStringUTF("error"),
            env->NewStringUTF(message)
        );
    };

    // Check input
    if (publicKey == nullptr) {
        setError("Public key is required");
        return result;
    }

    // Read public key
    const char *key = env->GetStringUTFChars(publicKey, nullptr);

    if (key == nullptr) {
        return result;
    }

    std::string pubKey(key);

    env->ReleaseStringUTFChars(publicKey, key);

    // Remove 0x prefix
    if (pubKey.compare(0, 2, "0x") == 0 ||
        pubKey.compare(0, 2, "0X") == 0) {
        pubKey = pubKey.substr(2);
    }

    // Validate public key length
    if (pubKey.length() != 64) {
        setError("Invalid public key length");
        return result;
    }

    // Convert hexadecimal public key to bytes
    uint8_t public_key[32];

    for (size_t i = 0; i < 32; i++) {
        unsigned int value;

        if (sscanf(pubKey.substr(i * 2, 2).c_str(), "%2x", &value) != 1) {
            setError("Invalid public key format");
            return result;
        }

        public_key[i] = static_cast<uint8_t>(value);
    }

    // Derive onion address
    char onion_address[ONION_ADDRESS_SIZE];

    if (!derive_onion_address(
            public_key,
            onion_address,
            sizeof(onion_address))) {

        setError("Failed to derive onion address");
        return result;
    }

    // success = true
    jobject trueValue = env->CallStaticObjectMethod(
        booleanClass,
        booleanValueOf,
        JNI_TRUE
    );

    env->CallObjectMethod(
        result,
        put,
        env->NewStringUTF("success"),
        trueValue
    );

    // Create peer metadata
    jobject peer = env->NewObject(jsonClass, constructor);

    // Public key
    env->CallObjectMethod(
        peer, put,
        env->NewStringUTF("publicKey"),
        env->NewStringUTF(pubKey.c_str())
    );

    // Peer name
    env->CallObjectMethod(
        peer, put,
        env->NewStringUTF("name"),
        env->NewStringUTF("Torgram Community")
    );

    // Peer type
    env->CallObjectMethod(
        peer, put,
        env->NewStringUTF("type"),
        env->NewStringUTF("group")
    );

    // Description = derived onion address
    env->CallObjectMethod(
        peer, put,
        env->NewStringUTF("description"),
        env->NewStringUTF(onion_address)
    );

    // Add peer to response
    env->CallObjectMethod(
        result, put,
        env->NewStringUTF("peer"),
        peer
    );

    return result;
}





extern "C"
JNIEXPORT jobject JNICALL
Java_com_torgram_TorgramNativeBridge_nativeResolvePeer2(
    JNIEnv *env,
    jobject thiz,
    jstring publicKey
) {
    // JSONObject class
    jclass jsonClass = env->FindClass("org/json/JSONObject");

    jmethodID constructor = env->GetMethodID(
        jsonClass, "<init>", "()V"
    );

    jmethodID put = env->GetMethodID(
        jsonClass,
        "put",
        "(Ljava/lang/String;Ljava/lang/Object;)Lorg/json/JSONObject;"
    );

    // Create response
    jobject result = env->NewObject(jsonClass, constructor);

    // success = true
    jclass booleanClass = env->FindClass("java/lang/Boolean");

    jmethodID booleanValueOf = env->GetStaticMethodID(
        booleanClass,
        "valueOf",
        "(Z)Ljava/lang/Boolean;"
    );

    jobject trueValue = env->CallStaticObjectMethod(
        booleanClass, booleanValueOf, JNI_TRUE
    );

    env->CallObjectMethod(
        result,
        put,
        env->NewStringUTF("success"),
        trueValue
    );

    // Create peer metadata
    jobject peer = env->NewObject(jsonClass, constructor);

    // Read public key
    const char *key = env->GetStringUTFChars(publicKey, nullptr);

    // Remove 0x prefix if present
    std::string pubKey(key);
    
    env->ReleaseStringUTFChars(publicKey, key);

    if (pubKey.compare(0, 2, "0x") == 0 ||
        pubKey.compare(0, 2, "0X") == 0) {
        pubKey = pubKey.substr(2);
    }
    
    

    // Peer public key
    env->CallObjectMethod(
        peer, put,
        env->NewStringUTF("publicKey"),
        env->NewStringUTF(pubKey.c_str())
    );

    // Peer name
    env->CallObjectMethod(
        peer, put,
        env->NewStringUTF("name"),
        env->NewStringUTF("Torgram Community")
    );

    // Peer type
    env->CallObjectMethod(
        peer, put,
        env->NewStringUTF("type"),
        env->NewStringUTF("group")
    );

    // Description
    env->CallObjectMethod(
        peer, put,
        env->NewStringUTF("description"),
        env->NewStringUTF("Public community node")
    );

    // Add peer to response
    env->CallObjectMethod(
        result, put,
        env->NewStringUTF("peer"),
        peer
    );

    return result;
}
/*
extern "C"
JNIEXPORT jobject JNICALL
Java_com_torgram_TorgramNativeBridge_nativeResolvePeer(
    JNIEnv *env,
    jobject thiz,
    jstring publicKey
) {
	
    jclass jsonClass = env->FindClass("org/json/JSONObject");
    jmethodID constructor = env->GetMethodID(
        jsonClass, "<init>", "()V"
    );

    jobject result = env->NewObject(jsonClass, constructor);

    jmethodID put = env->GetMethodID(
        jsonClass,
        "put",
        "(Ljava/lang/String;Ljava/lang/Object;)Lorg/json/JSONObject;"
    );

    jclass stringClass = env->FindClass("java/lang/String");

    // success: true
    jstring successKey = env->NewStringUTF("success");
    jclass booleanClass = env->FindClass("java/lang/Boolean");
    jmethodID valueOf = env->GetStaticMethodID(
        booleanClass, "valueOf", "(Z)Ljava/lang/Boolean;"
    );
    jobject successValue = env->CallStaticObjectMethod(
        booleanClass, valueOf, JNI_TRUE
    );

    env->CallObjectMethod(result, put, successKey, successValue);

    // metadata
    jobject metadata = env->NewObject(jsonClass, constructor);

    auto putString = [&](jobject obj, const char *key, const char *value) {
        jstring k = env->NewStringUTF(key);
        jstring v = env->NewStringUTF(value);
        env->CallObjectMethod(obj, put, k, v);
    };

    putString(metadata, "name", "Torgram Community");
    putString(metadata, "type", "group");

    jclass integerClass = env->FindClass("java/lang/Integer");
    jmethodID intValueOf = env->GetStaticMethodID(
        integerClass, "valueOf", "(I)Ljava/lang/Integer;"
    );
    jobject protocol = env->CallStaticObjectMethod(
        integerClass, intValueOf, 1
    );

    jstring protocolKey = env->NewStringUTF("protocol");
    env->CallObjectMethod(metadata, put, protocolKey, protocol);

    jstring metadataKey = env->NewStringUTF("metadata");
    env->CallObjectMethod(result, put, metadataKey, metadata);

    return result;
	
}
*/

extern "C"
JNIEXPORT jboolean JNICALL
Java_com_torgram_TorgramNativeBridge_nativeDeleteAccount(
    JNIEnv *env,
    jobject thiz,
    jstring filesDir
) {
    const char *path = env->GetStringUTFChars(filesDir, nullptr);

    std::string identityPath = std::string(path) + "/identity";

    env->ReleaseStringUTFChars(filesDir, path);

    std::error_code ec;

    std::filesystem::remove_all(identityPath, ec);

    if (ec) {
        return JNI_FALSE;
    }

    return JNI_TRUE;
}

extern "C"
JNIEXPORT jstring JNICALL
Java_com_torgram_TorgramNativeBridge_nativeDerivePublicKey(
    JNIEnv* env,
    jobject thiz,
    jstring seedString) {

    const char* input = env->GetStringUTFChars(seedString, nullptr);

    unsigned char seed[crypto_sign_SEEDBYTES];
    unsigned char publicKey[crypto_sign_PUBLICKEYBYTES];
    unsigned char secretKey[crypto_sign_SECRETKEYBYTES];

    if (sodium_init() < 0) {
        env->ReleaseStringUTFChars(seedString, input);
        return nullptr;
    }

    if (strlen(input) != 64 ||
        sodium_hex2bin(
            seed,
            sizeof(seed),
            input,
            strlen(input),
            nullptr,
            nullptr,
            nullptr
        ) != 0) {

        env->ReleaseStringUTFChars(seedString, input);
        return nullptr;
    }

    if (crypto_sign_seed_keypair(
        publicKey,
        secretKey,
        seed
    ) != 0) {

        sodium_memzero(seed, sizeof(seed));
        sodium_memzero(secretKey, sizeof(secretKey));

        env->ReleaseStringUTFChars(seedString, input);
        return nullptr;
    }

    char publicHex[crypto_sign_PUBLICKEYBYTES * 2 + 1];

    sodium_bin2hex(
        publicHex,
        sizeof(publicHex),
        publicKey,
        sizeof(publicKey)
    );

    sodium_memzero(seed, sizeof(seed));
    sodium_memzero(secretKey, sizeof(secretKey));

    env->ReleaseStringUTFChars(seedString, input);

    return env->NewStringUTF(publicHex);
}

extern "C"
JNIEXPORT jstring JNICALL
Java_com_torgram_TorgramNativeBridge_stringFromJNI(
        JNIEnv* env,
        jobject /* this */) {

    std::string message = "Torgram JNI is working!";

    return env->NewStringUTF(message.c_str());
}

extern "C"
JNIEXPORT jstring JNICALL
Java_com_torgram_MainActivity_stringFromJNI(
        JNIEnv* env,
        jobject /* this */) {

    std::string message = "Torgram JNI is working!";

    return env->NewStringUTF(message.c_str());
}

