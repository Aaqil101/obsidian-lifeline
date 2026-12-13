using System.Diagnostics;
using System.Runtime;
using System.Runtime.InteropServices;

namespace Lifeline.Host;

internal static class Memory
{
    [DllImport("psapi.dll")]
    private static extern bool EmptyWorkingSet(IntPtr process);

    /// <summary>
    /// Collects and hands the working set back to the OS. Called after startup
    /// and whenever the card closes, so an idle tray host does not keep WPF's
    /// pages resident. Compacting, aggressive collections also release the
    /// segments the warm-up window grew, instead of keeping them committed.
    /// </summary>
    public static void Trim()
    {
        try
        {
            GCSettings.LargeObjectHeapCompactionMode = GCLargeObjectHeapCompactionMode.CompactOnce;
            GC.Collect(GC.MaxGeneration, GCCollectionMode.Aggressive, true, true);
            GC.WaitForPendingFinalizers();
            GC.Collect(GC.MaxGeneration, GCCollectionMode.Aggressive, true, true);
            EmptyWorkingSet(Process.GetCurrentProcess().Handle);
        }
        catch
        {
            // Trimming is an optimization, not a requirement.
        }
    }
}
