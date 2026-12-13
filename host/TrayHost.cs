using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Threading;
using WinForms = System.Windows.Forms;

namespace Lifeline.Host;

/// <summary>
/// The tray process: one icon, one minute timer, and two small windows that are
/// created only when needed. The runner owns every sync decision; this class
/// only asks it what happened and what is due.
/// </summary>
internal sealed class TrayHost : ICardActions, IDisposable
{
    private readonly WinForms.NotifyIcon tray = new();
    private readonly WinForms.ContextMenuStrip menu = new();
    private readonly DispatcherTimer tick = new() { Interval = TimeSpan.FromMinutes(1) };
    private readonly Icon appIcon;
    private readonly Font menuFont = new("Segoe UI Variable Text", 9f);

    private WinForms.ToolStripMenuItem headerItem = null!;
    private WinForms.ToolStripMenuItem pauseItem = null!;
    private WinForms.ToolStripMenuItem resumeItem = null!;

    private StatusCardWindow? card;
    private CardData? lastCard;
    private bool syncing;
    private bool refreshing;
    private bool noticeOpen;
    private DateTime pausedUntil;

    public TrayHost()
    {
        appIcon = Icon.ExtractAssociatedIcon(Environment.ProcessPath ?? string.Empty)
            ?? SystemIcons.Application;
    }

    public void Start()
    {
        tray.Icon = appIcon;
        tray.Text = "Lifeline background sync";
        tray.Visible = true;
        tray.MouseClick += (_, args) =>
        {
            if (args.Button == WinForms.MouseButtons.Left)
                _ = ShowCardAsync();
        };

        BuildMenu();
        tray.ContextMenuStrip = menu;
        _ = RefreshAsync();

        tick.Tick += async (_, _) => await OnTickAsync();
        tick.Start();

        // Support and screenshot hooks: open a window at startup without a click.
        var preview = Environment.GetEnvironmentVariable("LIFELINE_HOST_PREVIEW");
        if (preview == "card")
        {
            var previewTimer = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(700) };
            previewTimer.Tick += (_, _) =>
            {
                previewTimer.Stop();
                _ = ShowCardAsync();
            };
            previewTimer.Start();
        }
        else if (preview == "notice")
        {
            var noticeTimer = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(700) };
            noticeTimer.Tick += (_, _) =>
            {
                noticeTimer.Stop();
                ShowNotice();
            };
            noticeTimer.Start();
        }
        else if (preview == "menu")
        {
            var menuTimer = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(700) };
            menuTimer.Tick += (_, _) =>
            {
                menuTimer.Stop();
                menu.Show(WinForms.Cursor.Position);
            };
            menuTimer.Start();
        }

        // The first WPF window costs several hundred milliseconds to create.
        // Build it offscreen once, keep it hidden, and reuse it: every later
        // open is just a data update, a position, and a show. The trim below
        // releases its pages while it sits hidden.
        var warm = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(400) };
        warm.Tick += (_, _) =>
        {
            warm.Stop();
            try
            {
                card ??= CreateCard();
                card.WarmUp();
            }
            catch
            {
                // A warm-up failure must never stop the host.
            }
        };
        warm.Start();

        // Start-up JIT and window plumbing leave a large working set behind.
        // Give those pages back once the icon is up; the card faults them in
        // again on first open.
        var trim = new DispatcherTimer { Interval = TimeSpan.FromSeconds(3) };
        trim.Tick += (_, _) =>
        {
            trim.Stop();
            Memory.Trim();
        };
        trim.Start();
    }

    private void BuildMenu()
    {
        menu.Font = menuFont;
        menu.Renderer = new DarkMenuRenderer();
        menu.BackColor = Color.FromArgb(0x1A, 0x1B, 0x26);
        menu.ForeColor = Color.FromArgb(0xC0, 0xCA, 0xF5);
        menu.ShowImageMargin = false;
        menu.ShowCheckMargin = false;
        menu.Padding = new WinForms.Padding(0, 6, 0, 6);
        menu.Opened += (_, _) => RoundMenu(menu.Handle);

        headerItem = Item("Lifeline", enabled: false);
        headerItem.ForeColor = Color.FromArgb(0x56, 0x5F, 0x89);

        var status = Item("Status card", () => _ = ShowCardAsync());
        status.Font = new Font(menuFont, System.Drawing.FontStyle.Bold);

        var sync = Item("Sync now", () => _ = SyncNowAsync(manual: true));
        pauseItem = Item("Pause for 1 hour", Pause);
        resumeItem = Item("Resume automatic sync", Resume);
        var log = Item("Open log", OpenLog);
        var config = Item("Open config folder", OpenConfig);
        var exit = Item("Exit", () => System.Windows.Application.Current.Shutdown());

        menu.Items.Add(headerItem);
        menu.Items.Add(new WinForms.ToolStripSeparator());
        menu.Items.Add(status);
        menu.Items.Add(sync);
        menu.Items.Add(pauseItem);
        menu.Items.Add(resumeItem);
        menu.Items.Add(log);
        menu.Items.Add(config);
        menu.Items.Add(new WinForms.ToolStripSeparator());
        menu.Items.Add(exit);
    }

    private static WinForms.ToolStripMenuItem Item(
        string text,
        Action? action = null,
        bool enabled = true)
    {
        var item = new WinForms.ToolStripMenuItem(text)
        {
            Padding = new WinForms.Padding(12, 4, 12, 4),
            Enabled = enabled,
        };
        if (action is not null)
            item.Click += (_, _) => action();
        return item;
    }

    [DllImport("dwmapi.dll")]
    private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attribute, ref int value, int size);

    /// <summary>
    /// DWMWCP_ROUNDSMALL: smaller than the standard window radius and, unlike a
    /// window region, anti-aliased. Windows 10 ignores it and stays square.
    /// </summary>
    private static void RoundMenu(IntPtr hwnd)
    {
        try
        {
            var roundSmall = 3;
            DwmSetWindowAttribute(hwnd, 33, ref roundSmall, sizeof(int));
        }
        catch
        {
            // A square menu is still readable.
        }
    }

    private async Task OnTickAsync()
    {
        if (pausedUntil != default && pausedUntil <= DateTime.Now)
            pausedUntil = default;
        if (syncing || pausedUntil > DateTime.Now)
            return;
        await SyncNowAsync(manual: false);
    }

    private async Task SyncNowAsync(bool manual)
    {
        if (syncing)
            return;
        if (!Runner.Ready)
        {
            await RefreshAsync();
            return;
        }

        if (manual)
        {
            RunResult gate;
            try
            {
                gate = await Runner.RunAsync("gate", 15_000);
            }
            catch (Exception error)
            {
                SetTooltip("Lifeline host: could not start the runner\n" + error.Message);
                return;
            }
            if (gate.Output.TrimStart().StartsWith("gate skip", StringComparison.Ordinal))
            {
                ShowNotice();
                return;
            }
        }

        syncing = true;
        SetTooltip(manual ? "Lifeline: syncing (manual)..." : "Lifeline: syncing...");
        RefreshCardView();
        try
        {
            await Runner.RunAsync(manual ? "sync --force" : "sync", 30 * 60_000);
        }
        catch (Exception error)
        {
            SetTooltip("Lifeline host: the runner failed\n" + error.Message);
        }
        finally
        {
            syncing = false;
            await RefreshAsync();
        }
    }

    private async Task RefreshAsync()
    {
        if (refreshing)
            return;
        refreshing = true;
        try
        {
            if (!Runner.Ready)
            {
                var problem = File.Exists(Runner.ExePath)
                    ? "Not configured. Run lifeline-sync.exe login in a terminal."
                    : "lifeline-sync.exe was not found next to the host.";
                lastCard = CardData.Problem(problem);
                SetTooltip("Lifeline: " + problem);
                SetHeader("Lifeline: " + problem);
                RefreshCardView();
                return;
            }

            // One card feed serves both the tooltip and the card, so the click
            // that follows always has data ready to draw.
            var data = await LoadCardAsync();
            lastCard = data;
            if (data.Has("lastStatus"))
            {
                var text = TooltipText(data);
                SetTooltip(text);
                SetHeader(text.Split('\n')[0]);
            }
            else
            {
                var problem = data.Str("problem", "The status command failed.");
                SetTooltip("Lifeline: " + problem);
                SetHeader("Lifeline: " + problem);
            }
            card?.Update(data, syncing, EffectivePause);
            UpdatePauseItems();
        }
        finally
        {
            refreshing = false;
        }
    }

    /// <summary>Mirrors the runner's own tray wording from the card fields.</summary>
    private string TooltipText(CardData data)
    {
        if (!data.Has("lastStatus"))
            return "Lifeline: " + data.Str("problem", "no status");
        var last = data.Str("lastStatus", "never");
        var first = last == "never"
            ? "Lifeline: never synced"
            : $"Lifeline {last.ToUpperInvariant()} - {data.Str("lastClock")}";
        var due = data.Num("due") >= 1 || data.Num("remainingMs") <= 0;
        var next = due
            ? "Next: now"
            : $"Next {data.Str("nextClock")} ({CardData.Remaining(data.Num("remainingMs"))})";
        string third;
        if (data.Num("versionMismatch") >= 1)
            third = $"Version mismatch: runner {data.Str("runnerVersion")}, plugin {data.Str("pluginVersion")}";
        else if (data.Num("backoffUntil") > 0)
            third = $"Retrying {data.Str("backoffClock")} after {data.Num("backoffFailures")} failed run(s)";
        else if (data.Str("obsidian") == "covered")
            third = "Obsidian covers this vault";
        else if (data.Str("obsidian") == "on")
            third = "Obsidian open, runner can sync";
        else
            third = "Obsidian closed, runner can sync";

        var text = $"{first}\n{next}\n{third}";
        if (pausedUntil > DateTime.Now)
            text += "\nPaused until " + pausedUntil.ToString("h:mm tt");
        return text;
    }

    private async Task<CardData> LoadCardAsync()
    {
        if (!Runner.Ready)
        {
            lastCard = CardData.Problem(File.Exists(Runner.ExePath)
                ? "Not configured. Run lifeline-sync.exe login in a terminal."
                : "lifeline-sync.exe was not found next to the host.");
            return lastCard;
        }

        RunResult result;
        try
        {
            result = await Runner.RunAsync("status --card", 15_000);
        }
        catch (Exception error)
        {
            lastCard = CardData.Problem("The status command failed: " + error.Message);
            return lastCard;
        }

        var data = CardData.Parse(result.Output);
        if (!data.Has("lastStatus"))
        {
            var fallback = await Runner.RunAsync("status --tray", 15_000);
            var text = fallback.Output.Trim();
            data = CardData.Problem(text.Length == 0
                ? $"The status command failed (exit {result.ExitCode})."
                : text);
        }
        lastCard = data;
        return data;
    }

    private async Task RefreshCardAsync()
    {
        if (card is null)
            return;
        card.Update(await LoadCardAsync(), syncing, EffectivePause);
    }

    /// <summary>Repaints from the last feed without spawning another process.</summary>
    private void RefreshCardView()
    {
        card?.Update(lastCard ?? CardData.Empty, syncing, EffectivePause);
    }

    private DateTime EffectivePause => pausedUntil > DateTime.Now ? pausedUntil : default;

    private async Task ShowCardAsync()
    {
        if (card is { IsVisible: true })
        {
            card.Activate();
            await RefreshCardAsync();
            return;
        }

        // The window already exists from startup; feed it the latest cached
        // status and show it. No runner process runs before the first frame.
        var started = Environment.TickCount64;
        if (card is null)
        {
            card = CreateCard();
            card.WarmUp();
        }
        card.Update(lastCard ?? CardData.Pending(), syncing, EffectivePause);
        card.ShowNearCursor();
        if (Environment.GetEnvironmentVariable("LIFELINE_HOST_PREVIEW") is not null)
        {
            try
            {
                File.AppendAllText(
                    Path.Combine(Runner.ConfigDir, "host.log"),
                    $"card visible in {Environment.TickCount64 - started} ms\n");
            }
            catch
            {
                // Diagnostics only.
            }
        }
        await RefreshCardAsync();
    }

    private StatusCardWindow CreateCard()
    {
        var window = new StatusCardWindow(this, lastCard ?? CardData.Empty, syncing, EffectivePause);
        window.Hidden += Memory.Trim;
        return window;
    }

    private void ShowNotice()
    {
        if (noticeOpen)
            return;
        noticeOpen = true;
        try
        {
            var notice = new NoticeWindow(() => Obsidian.Focus());
            notice.ShowDialog();
        }
        finally
        {
            noticeOpen = false;
        }
    }

    private void SetTooltip(string text)
    {
        text = (text ?? string.Empty).Trim();
        if (text.Length == 0)
            text = "Lifeline";
        var display = text.Replace("\r\n", "\n").Replace("\n", "\r\n");
        try
        {
            tray.Text = display;
        }
        catch (ArgumentException)
        {
            // Older shells cap the tooltip at 63 characters.
            var compact = display.Replace("\r", " ").Replace("\n", " ");
            tray.Text = compact.Length <= 63 ? compact : compact[..63];
        }
    }

    private void SetHeader(string text)
    {
        var line = text.Split('\n')[0].Trim().Replace("&", string.Empty);
        if (line.Length == 0)
            line = "Lifeline";
        headerItem.Text = line;
        UpdatePauseItems();
    }

    private void UpdatePauseItems()
    {
        var paused = pausedUntil > DateTime.Now;
        pauseItem.Enabled = !paused;
        resumeItem.Enabled = paused;
    }

    private void Pause()
    {
        pausedUntil = DateTime.Now.AddHours(1);
        UpdatePauseItems();
        RefreshCardView();
        _ = RefreshAsync();
    }

    private void Resume()
    {
        pausedUntil = default;
        UpdatePauseItems();
        RefreshCardView();
        _ = RefreshAsync();
    }

    private void OpenLog()
    {
        if (File.Exists(Runner.LogFile))
        {
            System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(Runner.LogFile)
            {
                UseShellExecute = true,
            });
            return;
        }
        System.Windows.MessageBox.Show(
            "No log yet. Runs that happen while Obsidian is closed are written here.",
            "Lifeline",
            MessageBoxButton.OK,
            MessageBoxImage.Information);
    }

    private void OpenConfig()
    {
        System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(
            "explorer.exe", $"\"{Runner.ConfigDir}\"")
        {
            UseShellExecute = true,
        });
    }

    void ICardActions.SyncNow() => _ = SyncNowAsync(manual: true);

    void ICardActions.TogglePause()
    {
        if (pausedUntil > DateTime.Now)
            Resume();
        else
            Pause();
    }

    void ICardActions.OpenLog() => OpenLog();

    void ICardActions.OpenConfig() => OpenConfig();

    public void Dispose()
    {
        tick.Stop();
        if (card is not null)
        {
            card.AllowClose();
            card.Close();
        }
        tray.Visible = false;
        tray.Dispose();
        menu.Dispose();
        appIcon.Dispose();
        menuFont.Dispose();
    }
}
