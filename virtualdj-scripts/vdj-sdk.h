// The parts of the VirtualDJ 8 plugin interface this plugin uses, written from the public documentation:
// https://virtualdj.com/wiki/Plugins_SDKv8.html
// VirtualDJ calls these classes through their virtual tables, so the order of the functions must not change.
#pragma once
#include <windows.h>

struct TVdjPluginInfo8 {
  const char* PluginName;
  const char* Author;
  const char* Description;
  const char* Version;
  HBITMAP Bitmap;
  DWORD Flags;
};

struct IVdjCallbacks8 {
  virtual HRESULT SendCommand(const char* command) = 0;
  virtual HRESULT GetInfo(const char* command, double* result) = 0;
  virtual HRESULT GetStringInfo(const char* command, void* result, int size) = 0;
  virtual HRESULT DeclareParameter(void* parameter, int type, int id, const char* name, const char* shortName, float defaultValue) = 0;
  virtual HRESULT GetSongBuffer(int pos, int nb, short** buffer) = 0;
};

class IVdjPlugin8 {
 public:
  virtual HRESULT __stdcall OnLoad() { return S_OK; }
  virtual HRESULT __stdcall OnGetPluginInfo(TVdjPluginInfo8*) { return E_NOTIMPL; }
  virtual ULONG __stdcall Release() { delete this; return 0; }
  virtual ~IVdjPlugin8() {}
  virtual HRESULT __stdcall OnParameter(int) { return S_OK; }
  virtual HRESULT __stdcall OnGetParameterString(int, char*, int) { return E_NOTIMPL; }
  virtual HRESULT __stdcall OnGetUserInterface(void*) { return E_NOTIMPL; }

  HINSTANCE hInstance;  // VirtualDJ fills in these two before OnLoad
  IVdjCallbacks8* cb;
};

static const GUID CLSID_VdjPlugin8 = {0xED8A8D87, 0xF4F9, 0x4DCD, {0xBD, 0x24, 0x29, 0x14, 0x12, 0xE9, 0x3B, 0x60}};
static const GUID IID_IVdjPluginBasic8 = {0xa1d90ea1, 0x4d0d, 0x42dd, {0xa4, 0xd0, 0xb8, 0xf3, 0x37, 0xb3, 0x21, 0xf1}};
