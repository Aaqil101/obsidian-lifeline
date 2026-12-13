using System.Globalization;
using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Media.Imaging;
using System.Windows.Threading;
using MediaColor = System.Windows.Media.Color;

namespace Lifeline.Host;

/// <summary>What the card's four buttons ask the host to do.</summary>
public interface ICardActions
{
    void SyncNow();
    void TogglePause();
    void OpenLog();
    void OpenConfig();
}

public partial class StatusCardWindow : Window
{
    private static readonly MediaColor Muted = MediaColor.FromRgb(0x56, 0x5F, 0x89);
    private static readonly MediaColor Ok = MediaColor.FromRgb(0x2E, 0xA0, 0x43);
    private static readonly MediaColor Warn = MediaColor.FromRgb(0xD2, 0x99, 0x22);
    private static readonly MediaColor Err = MediaColor.FromRgb(0xDA, 0x36, 0x33);
    private static readonly MediaColor Info = MediaColor.FromRgb(0x58, 0xA6, 0xFF);

    private readonly ICardActions actions;
    private readonly DispatcherTimer clock;

    private CardData data;
    private bool syncing;
    private DateTime pausedUntil;
    private double baseRemaining;
    private long baseTick;
    private long shownAt;
    private bool allowClose;

    /// <summary>Raised when the card hides itself, so the host can trim pages.</summary>
    public event Action? Hidden;

    public StatusCardWindow(
        ICardActions actions,
        CardData data,
        bool syncing,
        DateTime pausedUntil)
    {
        InitializeComponent();
        this.actions = actions;
        this.data = data;
        this.syncing = syncing;
        this.pausedUntil = pausedUntil;

        LoadIcon();
        SourceInitialized += (_, _) => ApplyFrame();
        KeyDown += (_, args) =>
        {
            if (args.Key == Key.Escape)
                HideForNow();
        };
        Deactivated += (_, _) =>
        {
            // Ignore the activation race right after opening.
            if (Environment.TickCount64 - shownAt > 300)
                HideForNow();
        };
        Closing += (_, args) =>
        {
            if (allowClose)
                return;
            args.Cancel = true;
            HideForNow();
        };
        SizeChanged += (_, _) => UpdateProgress();

        SyncButton.Click += (_, _) => actions.SyncNow();
        PauseButton.Click += (_, _) => actions.TogglePause();
        LogButton.Click += (_, _) => actions.OpenLog();
        ConfigButton.Click += (_, _) => actions.OpenConfig();

        clock = new DispatcherTimer { Interval = TimeSpan.FromSeconds(1) };
        clock.Tick += (_, _) => UpdateClock();
        Closed += (_, _) =>
        {
            clock.Stop();
            BeginAnimation(OpacityProperty, null);
        };

        Apply();
    }

    public void Update(CardData next, bool isSyncing, DateTime pauseUntil)
    {
        data = next;
        syncing = isSyncing;
        pausedUntil = pauseUntil;
        Apply();
    }

    /// <summary>
    /// Creates and shows the window offscreen once so the BAML, JIT, D3D
    /// surface, and icon cache are ready before the first real click, then
    /// hides it for reuse. The host trims the working set afterwards.
    /// </summary>
    public void WarmUp()
    {
        ShowActivated = false;
        Left = -4000;
        Top = -4000;
        Opacity = 0;
        Show();
        UpdateLayout();
        Hide();
        Opacity = 1;
    }

    /// <summary>Stops the clock, hides, and lets the host release the pages.</summary>
    private void HideForNow()
    {
        clock.Stop();
        Hide();
        Hidden?.Invoke();
    }

    /// <summary>Allows the real close at application shutdown.</summary>
    public void AllowClose() => allowClose = true;

    /// <summary>Opens above the taskbar near the pointer, then fades in.</summary>
    public void ShowNearCursor()
    {
        ShowActivated = true;
        Opacity = 0;
        Left = -4000;
        Top = -4000;
        Show();
        UpdateLayout();

        GetCursorPos(out var cursor);
        var local = PointFromScreen(new System.Windows.Point(cursor.X, cursor.Y));
        var screenX = Left + local.X;
        var screenY = Top + local.Y;
        var area = SystemParameters.WorkArea;
        var x = Math.Clamp(
            screenX - ActualWidth + 24,
            area.Left + 8,
            Math.Max(area.Left + 8, area.Right - ActualWidth - 8));
        var y = Math.Clamp(
            screenY - ActualHeight - 16,
            area.Top + 8,
            Math.Max(area.Top + 8, area.Bottom - ActualHeight - 8));
        Left = x;
        Top = y;
        shownAt = Environment.TickCount64;
        Activate();
        clock.Start();
        BeginAnimation(OpacityProperty, new DoubleAnimation(0, 1, TimeSpan.FromMilliseconds(120))
        {
            EasingFunction = new CubicEase { EasingMode = EasingMode.EaseOut },
        });
    }

    private void LoadIcon()
    {
        try
        {
            Mark.Source = CachedIcon();
        }
        catch
        {
            // The card reads fine without the mark.
        }
    }

    private static ImageSource? cachedIcon;

    /// <summary>Extracting the icon from the 69 MB exe is not free; do it once.</summary>
    private static ImageSource? CachedIcon()
    {
        if (cachedIcon is not null)
            return cachedIcon;
        using var icon = System.Drawing.Icon.ExtractAssociatedIcon(Environment.ProcessPath ?? string.Empty);
        if (icon is null)
            return null;
        var source = Imaging.CreateBitmapSourceFromHIcon(
            icon.Handle,
            Int32Rect.Empty,
            BitmapSizeOptions.FromWidthAndHeight(32, 32));
        source.Freeze();
        cachedIcon = source;
        return source;
    }

    [DllImport("dwmapi.dll")]
    private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attribute, ref int value, int size);

    [DllImport("user32.dll")]
    private static extern bool GetCursorPos(out Point32 point);

    [StructLayout(LayoutKind.Sequential)]
    private struct Point32
    {
        public int X;
        public int Y;
    }

    private void ApplyFrame()
    {
        var handle = new WindowInteropHelper(this).Handle;
        if (handle == IntPtr.Zero)
            return;
        var round = 2;
        DwmSetWindowAttribute(handle, 33, ref round, sizeof(int));
        var border = 0x3D2F2A; // #2A2F3D in COLORREF order.
        DwmSetWindowAttribute(handle, 34, ref border, sizeof(int));
    }

    private bool IsPaused => pausedUntil != default && pausedUntil > DateTime.Now;

    private static SolidColorBrush Brush(MediaColor color)
    {
        var brush = new SolidColorBrush(color);
        brush.Freeze();
        return brush;
    }

    private void Apply()
    {
        var problem = data.Str("problem");
        var lastStatus = data.Str("lastStatus", "never");
        var paused = IsPaused;
        var isSyncing = syncing;

        if (data.Has("pending"))
        {
            VaultText.Text = "";
            BadgeText.Text = "CHECKING";
            BadgeText.Foreground = Brush(Info);
            BadgeDot.Fill = Brush(Info);
            VideosText.Text = "0";
            PlaylistsText.Text = "0";
            ChannelsText.Text = "0";
            MetaText.Text = "";
            ContextText.Text = "";
            PauseButton.Content = "Pause 1h";
            HeroLabel.Text = "status";
            HeroValue.Text = "checking";
            HeroSub.Text = "one moment";
            BarFill.Width = 0;
            baseRemaining = 0;
            baseTick = Environment.TickCount64;
            return;
        }

        VaultText.Text = data.Str("vault");
        VideosText.Text = data.Num("videos").ToString("N0", CultureInfo.CurrentCulture);
        PlaylistsText.Text = data.Num("playlists").ToString("N0", CultureInfo.CurrentCulture);
        ChannelsText.Text = data.Num("channels").ToString("N0", CultureInfo.CurrentCulture);
        PauseButton.Content = paused ? "Resume" : "Pause 1h";

        (string label, MediaColor color) badge = ("NEVER", Muted);
        if (problem.Length > 0) badge = ("CHECK SETUP", Err);
        else if (data.Str("stateError").Length > 0) badge = ("STATE ERROR", Err);
        else if (isSyncing) badge = ("SYNCING", Info);
        else if (paused) badge = ("PAUSED", Warn);
        else if (lastStatus == "ok") badge = ("SYNCED", Ok);
        else if (lastStatus == "warn") badge = ("WARNINGS", Warn);
        else if (lastStatus == "error") badge = ("FAILED", Err);

        BadgeText.Text = badge.label;
        BadgeText.Foreground = Brush(badge.color);
        BadgeDot.Fill = Brush(badge.color);

        (string text, MediaColor color) context;
        if (problem.Length > 0)
            context = (problem, Err);
        else if (data.Str("stateError").Length > 0)
            context = ("State: " + data.Str("stateError"), Err);
        else if (data.Num("versionMismatch") >= 1)
            context = ($"Runner {data.Str("runnerVersion")}, plugin {data.Str("pluginVersion")} - rebuild the runner", Err);
        else if (data.Num("backoffUntil") > 0)
            context = ($"Retrying at {data.Str("backoffClock")} after {data.Num("backoffFailures")} failed run(s)", Warn);
        else if (data.Str("lock", "free") != "free")
            context = ($"A run is in progress ({data.Str("lock")} holds the lock)", Info);
        else if ((lastStatus == "warn" || lastStatus == "error") && data.Str("errorSummary").Length > 0)
            context = (data.Str("errorSummary"), lastStatus == "error" ? Err : Warn);
        else if (data.Str("obsidian") == "covered")
            context = ("Obsidian has this vault open; the plugin owns syncing", Warn);
        else if (data.Str("obsidian") == "on")
            context = ("Obsidian is open on another vault; the runner can still sync", Muted);
        else
            context = ("Obsidian is closed; the runner owns syncing", Muted);

        ContextText.Text = context.text;
        ContextText.Foreground = Brush(context.color);

        var synced = lastStatus == "never" ? "no run yet" : "synced " + data.Str("lastClock");
        var lockText = data.Str("lock", "free") == "free" ? "lock free" : "lock: " + data.Str("lock");
        var minutes = data.Num("intervalMinutes", 360);
        var interval = minutes % 60 == 0 ? $"every {minutes / 60}h" : $"every {minutes}m";
        MetaText.Text = $"{synced}  \u00b7  {lockText}  \u00b7  {interval}";

        baseRemaining = data.Num("remainingMs");
        baseTick = Environment.TickCount64;
        UpdateClock();
    }

    private void UpdateClock()
    {
        if (data.Has("pending"))
            return;

        var problem = data.Str("problem");
        var paused = IsPaused;

        if (problem.Length > 0)
        {
            HeroLabel.Text = "status";
            HeroValue.Text = "not ready";
            HeroSub.Text = "check the setup";
        }
        else if (paused)
        {
            HeroLabel.Text = "automatic sync";
            HeroValue.Text = "paused";
            var left = (pausedUntil - DateTime.Now).TotalMilliseconds;
            HeroSub.Text = left > 0 ? "resumes in " + CardData.Remaining(left) : "resuming now";
        }
        else if (syncing)
        {
            HeroLabel.Text = "background run";
            HeroValue.Text = "syncing";
            HeroSub.Text = "in progress";
        }
        else if (baseRemaining - (Environment.TickCount64 - baseTick) <= 0)
        {
            HeroLabel.Text = "next sync in";
            HeroValue.Text = "due now";
            HeroSub.Text = "starts within a minute";
        }
        else
        {
            HeroLabel.Text = "next sync in";
            HeroValue.Text = CardData.Remaining(baseRemaining - (Environment.TickCount64 - baseTick));
            HeroSub.Text = "at " + data.Str("nextClock");
        }

        UpdateProgress();
    }

    private void UpdateProgress()
    {
        var interval = data.Num("intervalMinutes", 360) * 60000;
        var remaining = Math.Max(0, baseRemaining - (Environment.TickCount64 - baseTick));
        var percent = interval > 0 ? 100 - remaining / interval * 100 : 0;
        percent = Math.Clamp(percent, 0, 100);
        BarFill.Width = BarTrack.ActualWidth * percent / 100.0;
    }

}
