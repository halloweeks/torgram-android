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


## ⚠️ Legal Disclaimer & Warning

**Please read this disclaimer carefully before using, compiling, or running Torgram.**

### 1. Client-Only Open-Source Software (No Hardcoded Nodes)
**Torgram (`torgram-android`) is strictly a decentralized, open-source client application.** 
* This software **does not contain any hardcoded node addresses, `.onion` links, public keys, directories, or default servers**.
* Users can only connect to nodes whose public keys they independently obtain and manually enter.

### 2. Zero Authority, Tracking, or Shutdown Capability
Because Torgram operates on a completely decentralized architecture over the Tor network:
* **No Central Control:** The creator and contributors of Torgram have **no authority, administrative access, or control** over any independent nodes.
* **Inability to Track or Shut Down:** Torgram **cannot monitor, censor, track, block, or shut down** any node—even if a third party uses the protocol to operate an illegal or malicious service.

### 3. Strictly Prohibited Use & Node Operator Liability
* **No Endorsement of Illegal Activity:** Torgram is built solely for lawful privacy, security, and freedom of expression. The developer **does not support, encourage, endorse, or facilitate** any illegal, harmful, or unlawful activities.
* **Sole Responsibility of Node Operators:** Any individual or entity who chooses to host or run a Torgram node is **100% solely responsible** for the content, services, moderation, and compliance with local and international laws on their infrastructure.
* **User Responsibility:** End users are solely responsible for the nodes they choose to connect to and their own actions while using the software.

### 4. Limitation of Liability ("As-Is" Software)
This software is provided **"AS IS"**, without warranty of any kind, express or implied. In no event shall the creator, developers, or contributors of Torgram be held liable for any claim, damages, illegal content hosted on third-party nodes, or legal consequences arising from the use or misuse of this software.

