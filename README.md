# torgram-android
A decentralized messaging application built for privacy!

> **⚠️ Notice:** This project is currently under active development. Features and architecture are subject to change.

## ✨ Key Features
* **Passwordless Challenge-Response Auth (Ed25519):** Users are identified strictly by an Ed25519 keypair. Only your public key is sent to a node, which issues a cryptographic challenge for your device to sign locally—no private keys, passwords, or login credentials ever leave your device.
* **Zero Personal Data:** No phone numbers, emails, or extra personal details are required.
* **No Centralized Authority:** Completely decentralized architecture with no central servers.
* **Censorship-Resistant:** Even the creator of Torgram does not have the power to shut down any node.
* **Full Node Sovereignty:** Node owners have complete authority over their infrastructure.
* **Total Service Control:** Whoever runs a node has full control over the groups, channels, or bots hosted on their service.
* **No Artificial Limits:** Groups and channels have no hardcoded platform limits—node owners can set their own capacities based on their hardware.

## 🔐 Authentication Flow
1. **Identity Generation:** Your device generates an **Ed25519** private/public keypair locally.
2. **Public Key Handshake:** To authenticate, the client sends only its **public key** to the node.
3. **Challenge Verification:** The node returns a unique cryptographic challenge, which your device signs with its private key to prove ownership without exposing any secrets.

## 🚨 Disclaimer & Warning
Torgram does **not** support, endorse, or facilitate any illegal activities or unlawful acts. Because Torgram is completely decentralized, the creator has no authority or control over independent nodes. 

**Whoever runs a node is solely and fully responsible for the content hosted on it and any legal consequences resulting from its operation.**
