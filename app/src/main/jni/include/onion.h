#ifndef ONION_H
#define ONION_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

/* "<56 base32 chars>.onion" plus the terminating NUL. */
#define ONION_ADDRESS_SIZE 64

/*
 * Derives the Tor v3 onion address for an Ed25519 public key
 * (rend-spec-v3: base32(pubkey || checksum[0..2] || version) + ".onion",
 * checksum = SHA3-256(".onion checksum" || pubkey || version)).
 *
 * This is the public-key -> onion-address binding: the client derives the
 * address from the node's public key, and Tor itself proves the service
 * controls the matching private key.
 *
 * out must hold at least ONION_ADDRESS_SIZE bytes. Returns false on bad
 * arguments. Reentrant: no static state.
 */
bool derive_onion_address(const uint8_t public_key[32], char *out, size_t out_size);

#endif /* ONION_H */
