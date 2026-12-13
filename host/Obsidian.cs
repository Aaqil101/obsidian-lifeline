using System.Diagnostics;
using System.Runtime.InteropServices;

namespace Lifeline.Host;

/// <summary>
/// Brings the Obsidian window forward. Electron spawns helper processes and the
/// shell cloaks windows on inactive virtual desktops, so the largest titled
/// top-level window is chosen rather than the first process hit.
/// </summary>
internal static class Obsidian
{
    private const int ShowRestore = 9;

    private delegate bool EnumProc(IntPtr hwnd, IntPtr lparam);

    [DllImport("user32.dll")]
    private static extern bool EnumWindows(EnumProc callback, IntPtr lparam);

    [DllImport("user32.dll")]
    private static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint pid);

    [DllImport("user32.dll")]
    private static extern bool IsWindowVisible(IntPtr hwnd);

    [DllImport("user32.dll")]
    private static extern int GetWindowTextLength(IntPtr hwnd);

    [DllImport("user32.dll")]
    private static extern bool GetWindowRect(IntPtr hwnd, out Rect rect);

    [DllImport("user32.dll")]
    private static extern bool IsIconic(IntPtr hwnd);

    [DllImport("user32.dll")]
    private static extern bool ShowWindow(IntPtr hwnd, int command);

    [DllImport("user32.dll")]
    private static extern bool SetForegroundWindow(IntPtr hwnd);

    [DllImport("user32.dll")]
    private static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll")]
    private static extern void SwitchToThisWindow(IntPtr hwnd, bool altTab);

    [StructLayout(LayoutKind.Sequential)]
    private struct Rect
    {
        public int Left;
        public int Top;
        public int Right;
        public int Bottom;
    }

    public static bool Focus()
    {
        var processes = Process.GetProcessesByName("Obsidian");
        if (processes.Length == 0)
            return false;

        var pids = new HashSet<int>();
        foreach (var process in processes)
        {
            pids.Add(process.Id);
            process.Dispose();
        }

        var target = IntPtr.Zero;
        long bestArea = 0;
        EnumWindows((hwnd, _) =>
        {
            GetWindowThreadProcessId(hwnd, out var pid);
            if (!pids.Contains((int)pid) || !IsWindowVisible(hwnd))
                return true;
            if (GetWindowTextLength(hwnd) == 0 || !GetWindowRect(hwnd, out var rect))
                return true;
            var area = (long)(rect.Right - rect.Left) * (rect.Bottom - rect.Top);
            if (area <= bestArea)
                return true;
            bestArea = area;
            target = hwnd;
            return true;
        }, IntPtr.Zero);

        if (target == IntPtr.Zero)
            return false;

        if (IsIconic(target))
            ShowWindow(target, ShowRestore);
        SetForegroundWindow(target);
        if (GetForegroundWindow() != target)
            SwitchToThisWindow(target, true);
        return true;
    }
}
