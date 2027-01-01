// Lets VirtualDJ MCP control VirtualDJ versions before 2023, which have no Network Control plugin.
// It offers the same two addresses on this computer only: /execute?script= and /query?script=.
// Settings are in VirtualDJMCP.ini next to this DLL. Without a password there it does not start.
#include <winsock2.h>
#include <ws2tcpip.h>
#include "vdj-sdk.h"
#include "allowlist.h"
#include <cstdio>
#include <string>
#include <thread>

namespace {

// 2021 build 7183 is the last build VirtualDJ lists before 2023. Newer versions must use VirtualDJ's own plugin.
constexpr int LAST_BUILD = 7183;
constexpr size_t MAX_REQUEST = 16384;

int hostBuild() {
  wchar_t path[MAX_PATH];
  GetModuleFileNameW(nullptr, path, MAX_PATH);
  const DWORD size = GetFileVersionInfoSizeW(path, nullptr);
  std::string data(size, '\0');
  VS_FIXEDFILEINFO* info = nullptr;
  UINT length = 0;
  if (!size || !GetFileVersionInfoW(path, 0, size, &data[0]) || !VerQueryValueW(data.data(), L"\\", reinterpret_cast<void**>(&info), &length)) return -1;
  return HIWORD(info->dwFileVersionLS);
}

std::string decode(const std::string& text) {
  std::string out;
  for (size_t i = 0; i < text.size(); i++) {
    if (text[i] == '%' && i + 2 < text.size() && isxdigit((unsigned char)text[i + 1]) && isxdigit((unsigned char)text[i + 2])) {
      out += static_cast<char>(std::stoi(text.substr(i + 1, 2), nullptr, 16));
      i += 2;
    } else {
      out += text[i];
    }
  }
  return out;
}

// Exactly one allowed verb, with an optional deck and plain or quoted arguments.
bool allowed(const std::string& script, const std::set<std::string>& verbs) {
  size_t at = 0;
  if (script.compare(0, 5, "deck ") == 0) {
    if (script.size() < 8 || script[5] < '1' || script[5] > '4' || script[6] != ' ') return false;
    at = 7;
  }
  const size_t end = script.find(' ', at);
  if (!verbs.count(script.substr(at, end == std::string::npos ? end : end - at))) return false;
  char quote = 0;
  for (size_t i = end; i < script.size(); i++) {
    const unsigned char c = script[i];
    if (c < 32 || c == 127 || c == '`') return false;
    if (quote) {
      if (c == (unsigned char)quote) quote = 0;
    } else if (c == '"' || c == '\'') {
      quote = c;
    } else if (!isalnum(c) && !strchr(" _.%+-", c)) {
      return false;
    }
  }
  return !quote;
}

// Takes the same time however many characters are right.
bool same(const std::string& a, const std::string& b) {
  unsigned char diff = a.size() != b.size();
  for (size_t i = 0; i < a.size(); i++) diff |= a[i] ^ b[i % b.size()];
  return !diff;
}

class Plugin : public IVdjPlugin8 {
 public:
  HRESULT __stdcall OnLoad() override {
    const int build = hostBuild();
    if (build < 0 || build > LAST_BUILD) return S_OK;
    wchar_t path[MAX_PATH];
    GetModuleFileNameW(hInstance, path, MAX_PATH);
    std::wstring ini(path);
    ini = ini.substr(0, ini.find_last_of(L"\\/") + 1) + L"VirtualDJMCP.ini";
    wchar_t secret[256];
    GetPrivateProfileStringW(L"server", L"password", L"", secret, 256, ini.c_str());
    for (const wchar_t* c = secret; *c; c++) password_ += static_cast<char>(*c);
    const int port = GetPrivateProfileIntW(L"server", L"port", 8082, ini.c_str());
    if (password_.size() >= 16 && port > 0 && port < 65536) start(static_cast<u_short>(port));
    return S_OK;
  }

  HRESULT __stdcall OnGetPluginInfo(TVdjPluginInfo8* info) override {
    info->PluginName = "VirtualDJ MCP";
    info->Author = "AXCEL BLADE";
    info->Description = "Lets VirtualDJ MCP on this computer control VirtualDJ";
    info->Version = "1.0";
    info->Bitmap = nullptr;
    info->Flags = 0;
    return S_OK;
  }

  ULONG __stdcall Release() override {
    stop();
    delete this;
    return 0;
  }

 private:
  void start(u_short port) {
    WSADATA wsa;
    if (WSAStartup(MAKEWORD(2, 2), &wsa)) return;
    started_ = true;
    listener_ = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
    const BOOL exclusive = TRUE;
    setsockopt(listener_, SOL_SOCKET, SO_EXCLUSIVEADDRUSE, reinterpret_cast<const char*>(&exclusive), sizeof exclusive);
    sockaddr_in address{};
    address.sin_family = AF_INET;
    address.sin_port = htons(port);
    address.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    if (bind(listener_, reinterpret_cast<sockaddr*>(&address), sizeof address) || listen(listener_, 8)) return;
    worker_ = std::thread([this] {
      for (;;) {
        const SOCKET client = accept(listener_, nullptr, nullptr);
        if (client == INVALID_SOCKET) return;  // the listener was closed
        const DWORD timeout = 2000;
        setsockopt(client, SOL_SOCKET, SO_RCVTIMEO, reinterpret_cast<const char*>(&timeout), sizeof timeout);
        setsockopt(client, SOL_SOCKET, SO_SNDTIMEO, reinterpret_cast<const char*>(&timeout), sizeof timeout);
        answer(client);
        shutdown(client, SD_SEND);
        closesocket(client);
      }
    });
  }

  void stop() {
    if (!started_) return;
    closesocket(listener_);
    if (worker_.joinable()) worker_.join();
    WSACleanup();
    started_ = false;
  }

  void answer(SOCKET client) {
    std::string request;
    char buffer[4096];
    while (request.find("\r\n\r\n") == std::string::npos) {
      const int got = recv(client, buffer, sizeof buffer, 0);
      if (got <= 0 || request.size() + got > MAX_REQUEST) return;
      request.append(buffer, got);
    }
    std::string body;
    const char* status = handle(request, body);
    char head[160];
    snprintf(head, sizeof head, "HTTP/1.1 %s\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: %u\r\nConnection: close\r\n\r\n", status, (unsigned)body.size());
    const std::string response = head + body;
    for (size_t sent = 0; sent < response.size();) {
      const int n = send(client, response.data() + sent, static_cast<int>(response.size() - sent), 0);
      if (n <= 0) return;
      sent += n;
    }
  }

  const char* handle(const std::string& request, std::string& body) {
    std::string token;
    for (size_t at = request.find("\r\n") + 2; at < request.size();) {
      const size_t end = request.find("\r\n", at);
      if (end == at || end == std::string::npos) break;
      const std::string line = request.substr(at, end - at);
      if (_strnicmp(line.c_str(), "authorization: bearer ", 22) == 0) token = line.substr(22);
      at = end + 2;
    }
    if (!same(token, password_)) return "401 Unauthorized";
    if (request.compare(0, 4, "GET ")) return "405 Method Not Allowed";
    const std::string target = request.substr(4, request.find(' ', 4) - 4);
    const bool execute = target.compare(0, 16, "/execute?script=") == 0;
    if (!execute && target.compare(0, 14, "/query?script=")) return "404 Not Found";
    const std::string script = decode(target.substr(execute ? 16 : 14));
    if (!allowed(script, execute ? ACTIONS : QUERIES)) return "403 Forbidden";
    if (execute) {
      body = cb->SendCommand(script.c_str()) == S_OK ? "true" : "false";
      return "200 OK";
    }
    // As text, VirtualDJ writes values for display: "?" for off and "0:30.0" for a time. So ask for numbers as numbers.
    char text[4096] = "";
    const size_t verb = script.compare(0, 5, "deck ") == 0 ? 7 : 0;
    if (TEXTS.count(script.substr(verb, script.find(' ', verb) - verb))) {
      if (SUCCEEDED(cb->GetStringInfo(script.c_str(), text, sizeof text))) {
        text[sizeof text - 1] = 0;
        body = text;
      }
      return "200 OK";
    }
    double value = 0;
    if (SUCCEEDED(cb->GetInfo(script.c_str(), &value))) {
      snprintf(text, sizeof text, "%.10g", value);
      body = text;
    }
    return "200 OK";
  }

  std::string password_;
  SOCKET listener_ = INVALID_SOCKET;
  std::thread worker_;
  bool started_ = false;
};

}  // namespace

extern "C" HRESULT __stdcall DllGetClassObject(const GUID& clsid, const GUID& iid, void** object) {
  if (memcmp(&clsid, &CLSID_VdjPlugin8, sizeof(GUID)) || memcmp(&iid, &IID_IVdjPluginBasic8, sizeof(GUID))) return CLASS_E_CLASSNOTAVAILABLE;
  *object = new Plugin();
  return NO_ERROR;
}
