#include "onion.h"

#include <string.h>

#include "base32.h"
#include "net_rw.h"
#include "sha3.h"

#define ONION_VERSION 0x03

bool derive_onion_address(const uint8_t public_key[32], char *out, size_t out_size)
{
	if (public_key == NULL || out == NULL || out_size < ONION_ADDRESS_SIZE) {
		return false;
	}

	/* Note: the salt is 15 bytes without a terminating NUL. */
	static const uint8_t checksum_salt[16] = ".onion checksum";

	uint8_t hash_input[15 + 32 + 1];
	size_t off = 0;

	write_bytes(hash_input + off, checksum_salt, 15); off += 15;
	write_bytes(hash_input + off, public_key, 32);    off += 32;
	write_u8(hash_input + off, ONION_VERSION);        off += 1;

	uint8_t checksum[SHA3_256_MD_LEN];
	sha3_256_digest(hash_input, off, checksum);

	/* 32 (key) + 2 (checksum) + 1 (version) = 35 bytes = 56 base32 chars. */
	uint8_t payload[35];
	off = 0;

	write_bytes(payload + off, public_key, 32); off += 32;
	write_bytes(payload + off, checksum, 2);    off += 2;
	write_u8(payload + off, ONION_VERSION);     off += 1;

	base32_encode(payload, off, (unsigned char *)out);
	memcpy(out + 56, ".onion", 7); /* includes the NUL */

	return true;
}
