"""How hard the recording may work the PC: quiet (the default: half of the processor, in Windows' efficiency mode),
medium (half of the processor, but at normal clock speed) or full.

    double-click tools\\tts\\speed_quiet.bat, speed_medium.bat or speed_full.bat, also while it is recording; nothing is lost and nothing starts again.
The choice is kept in work\\speed.txt."""
import ctypes, os, subprocess, sys
FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'work', 'speed.txt'); CORES = os.cpu_count() or 2
def mode():
    try: m = open(FILE, encoding='utf-8').read().strip()
    except OSError: m = ''
    return m if m in ('medium', 'full') else 'quiet'
def threads(): return max(1, CORES // {'full': 2, 'medium': 3, 'quiet': 4}[mode()])
def apply(pid=None):
    """sets this program (or program number pid) to the chosen speed → True when Windows accepted all of it"""
    if os.name != 'nt': return True
    from ctypes import wintypes as w
    class Power(ctypes.Structure): _fields_ = [('Version', w.ULONG), ('ControlMask', w.ULONG), ('StateMask', w.ULONG)]
    k = ctypes.WinDLL('kernel32', use_last_error=True); k.OpenProcess.restype = w.HANDLE; k.OpenProcess.argtypes = (w.DWORD, w.BOOL, w.DWORD); k.CloseHandle.argtypes = (w.HANDLE,)
    k.SetProcessAffinityMask.argtypes = (w.HANDLE, ctypes.c_size_t); k.SetPriorityClass.argtypes = (w.HANDLE, w.DWORD); k.SetProcessInformation.argtypes = (w.HANDLE, ctypes.c_int, ctypes.c_void_p, w.DWORD)
    if not pid: k.SetThreadExecutionState(ctypes.c_uint(0x80000001))      # no sleep while this program runs; the screen may turn off
    h = k.OpenProcess(0x0200 | 0x1000, False, pid or os.getpid())
    if not h: return False
    m = mode(); every = (1 << CORES) - 1; low = (1 << CORES // 2) - 1; p = Power(1, 1, 1 if m == 'quiet' else 0)
    ok = [k.SetProcessAffinityMask(h, {'quiet': every & ~low, 'medium': low, 'full': every}[m]), k.SetPriorityClass(h, 0x20 if m == 'full' else 0x4000), k.SetProcessInformation(h, 4, ctypes.byref(p), ctypes.sizeof(p))]
    k.CloseHandle(h); return all(ok)
def running():
    """the recording programs that are running now: [(number, name)]"""
    names = ('new_audio.py', 'run_all.py', 'test_fast_speech.py', 'make_audio.py')
    r = subprocess.run(['powershell', '-NoProfile', '-Command', "Get-CimInstance Win32_Process -Filter \"Name like 'python%'\" | % { \"$($_.ProcessId)|$($_.CommandLine)\" }"], capture_output=True, text=True, errors='replace')
    return [(int(l.split('|')[0]), n) for l in r.stdout.splitlines() if '|' in l for n in names if n in l]
if __name__ == '__main__':
    if len(sys.argv) > 1:
        if sys.argv[1] not in ('quiet', 'medium', 'full'): sys.exit('quiet, medium or full')
        os.makedirs(os.path.dirname(FILE), exist_ok=True); open(FILE, 'w', encoding='utf-8').write(sys.argv[1])
    print(f'Speed: {mode()} ({CORES} processor threads, the voices use {threads()})')
    for pid, n in running(): print(f'  {n} (process {pid}):', 'set' if apply(pid) else 'Windows did not accept every setting')
