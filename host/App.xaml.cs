using System.IO;
using System.Threading;
using System.Windows;

namespace Lifeline.Host;

public partial class App : System.Windows.Application
{
    private Mutex? instance;
    private TrayHost? host;

    protected override void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);

        // A tray app that dies at logon leaves no console to explain why.
        DispatcherUnhandledException += (_, args) =>
        {
            Log("ui: " + args.Exception);
            System.Windows.MessageBox.Show(
                "The Lifeline tray host hit an error:\n\n" + args.Exception.Message,
                "Lifeline",
                MessageBoxButton.OK,
                MessageBoxImage.Error);
            args.Handled = true;
        };
        AppDomain.CurrentDomain.UnhandledException += (_, args) =>
            Log("fatal: " + args.ExceptionObject);

        // Match the WinForms tray menu to the system appearance. WPF draws the
        // card itself; only the menu and its separators come from WinForms.
#pragma warning disable WFO5001 // Experimental in WinForms until .NET 10.
        System.Windows.Forms.Application.SetColorMode(System.Windows.Forms.SystemColorMode.System);
#pragma warning restore WFO5001

        // One host per session. A second copy exits quietly instead of adding a
        // second tray icon and a second minute timer.
        instance = new Mutex(true, @"Local\LifelineSyncHost", out var created);
        if (!created)
        {
            Shutdown();
            return;
        }

        host = new TrayHost();
        host.Start();
    }

    protected override void OnExit(ExitEventArgs e)
    {
        host?.Dispose();
        instance?.Dispose();
        base.OnExit(e);
    }

    /// <summary>Best-effort crash note next to the runner log.</summary>
    private static void Log(string message)
    {
        try
        {
            Directory.CreateDirectory(Runner.ConfigDir);
            File.AppendAllText(
                Path.Combine(Runner.ConfigDir, "host.log"),
                $"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] {message}\n");
        }
        catch
        {
            // Logging must never mask the original failure.
        }
    }
}
