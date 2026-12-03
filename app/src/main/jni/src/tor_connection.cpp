#include <sys/socket.h>
#include <arpa/inet.h>
#include <unistd.h>

#include <cstring>
#include <string>
#include <cstdint>

bool connect_tor(
    const char *onion,
    uint16_t port,
    const char *proxy_ip,
    uint16_t proxy_port,
    int &sock
) {
    sock = socket(AF_INET, SOCK_STREAM, 0);

    if (sock < 0)
        return false;

    sockaddr_in proxy{};

    proxy.sin_family = AF_INET;
    proxy.sin_port = htons(proxy_port);

    inet_pton(AF_INET, proxy_ip, &proxy.sin_addr);

    if (connect(
        sock,
        (sockaddr *)&proxy,
        sizeof(proxy)
    ) < 0) {
        close(sock);
        return false;
    }

    // SOCKS5 greeting
    uint8_t greeting[] = {
        0x05, 0x01, 0x00
    };

    if (send(sock, greeting, 3, 0) != 3) {
        close(sock);
        return false;
    }

    uint8_t auth_response[2];

    if (recv(sock, auth_response, 2, MSG_WAITALL) != 2) {
        close(sock);
        return false;
    }

    if (auth_response[0] != 0x05 ||
        auth_response[1] != 0x00) {
        close(sock);
        return false;
    }

    // SOCKS5 CONNECT request
    size_t onion_len = strlen(onion);

    if (onion_len > 255) {
        close(sock);
        return false;
    }

    uint8_t request[4 + 1 + 255 + 2];

    request[0] = 0x05; // SOCKS5
    request[1] = 0x01; // CONNECT
    request[2] = 0x00;
    request[3] = 0x03; // Domain name

    request[4] = (uint8_t)onion_len;

    memcpy(request + 5, onion, onion_len);

    request[5 + onion_len] = port >> 8;
    request[6 + onion_len] = port & 0xff;

    size_t request_size = 7 + onion_len;

    if (send(sock, request, request_size, 0) !=
        (ssize_t)request_size) {
        close(sock);
        return false;
    }

    // SOCKS5 response
    uint8_t response[4];

    if (recv(sock, response, 4, MSG_WAITALL) != 4) {
        close(sock);
        return false;
    }

    if (response[0] != 0x05 ||
        response[1] != 0x00) {
        close(sock);
        return false;
    }

    // Consume bound address
    size_t addr_len = 0;

    if (response[3] == 0x01)
        addr_len = 4;
    else if (response[3] == 0x04)
        addr_len = 16;
    else if (response[3] == 0x03) {
        uint8_t len;

        if (recv(sock, &len, 1, MSG_WAITALL) != 1) {
            close(sock);
            return false;
        }

        addr_len = len;
    } else {
        close(sock);
        return false;
    }

    uint8_t remaining[256];

    if (recv(sock, remaining, addr_len + 2, MSG_WAITALL) !=
        (ssize_t)(addr_len + 2)) {
        close(sock);
        return false;
    }

    return true;
}