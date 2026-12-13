using System.Diagnostics;
using System.IO;
using System.Text;

namespace Lifeline.Host;

internal sealed record RunResult(int ExitCode, string Output, bool TimedOut);

/// <summary>
/// The only contact between the host and the runner. Every command is started
/// hidden and read as UTF-8, so the host can stay a WinExe with no console.
/// </summary>
internal static class Runner
{
    /// <summary>
    /// The folder holding the exe. With extract-all single-file publishing,
    /// AppContext.BaseDirectory is the temp extraction folder, not the install
    /// folder, so the process path is the only reliable anchor.
    /// </summary>
    public static string Directory { get; } =
        Path.GetDirectoryName(Environment.ProcessPath) ?? AppContext.BaseDirectory;

    public static string ExePath => Path.Combine(Directory, "lifeline-sync.exe");

    public static string ConfigDir { get; } = ResolveConfigDir();

    public static string ConfigFile => Path.Combine(ConfigDir, "config.json");

    public static string LogFile => Path.Combine(ConfigDir, "lifeline.log");

    /// <summary>False until the runner and its config.json are both present.</summary>
    public static bool Ready => File.Exists(ExePath) && File.Exists(ConfigFile);

    private static string ResolveConfigDir()
    {
        var home = Environment.GetEnvironmentVariable("LIFELINE_SYNC_HOME");
        return string.IsNullOrWhiteSpace(home)
            ? Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
                "lifeline-sync")
            : home;
    }

    public static async Task<RunResult> RunAsync(
        string arguments,
        int timeoutMs = 60_000,
        CancellationToken cancellationToken = default)
    {
        var start = new ProcessStartInfo(ExePath, arguments)
        {
            WorkingDirectory = Directory,
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            StandardOutputEncoding = Encoding.UTF8,
            StandardErrorEncoding = Encoding.UTF8,
        };

        using var process = new Process { StartInfo = start };
        process.Start();
        var output = process.StandardOutput.ReadToEndAsync(cancellationToken);
        var error = process.StandardError.ReadToEndAsync(cancellationToken);

        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        timeout.CancelAfter(timeoutMs);
        try
        {
            await process.WaitForExitAsync(timeout.Token).ConfigureAwait(false);
        }
        catch (OperationCanceledException)
        {
            try
            {
                process.Kill(entireProcessTree: true);
            }
            catch
            {
                // The runner may have exited between the timeout and the kill.
            }
            return new RunResult(-1, string.Empty, true);
        }

        var text = await output.ConfigureAwait(false);
        _ = await error.ConfigureAwait(false);
        return new RunResult(process.ExitCode, text, false);
    }
}
