using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Input;
using System.Windows.Interop;

namespace Lifeline.Host;

/// <summary>The gate dialog: explain who owns syncing and offer to switch.</summary>
public partial class NoticeWindow : Window
{
    private readonly Action onPrimary;

    public NoticeWindow(Action onPrimary)
    {
        InitializeComponent();
        this.onPrimary = onPrimary;
        SourceInitialized += (_, _) => ApplyFrame();
        KeyDown += (_, args) =>
        {
            if (args.Key == Key.Escape)
                Close();
        };
        CloseButton.Click += (_, _) => Close();
        PrimaryButton.Click += (_, _) =>
        {
            // Close first so the dialog is not left on top of Obsidian.
            Close();
            onPrimary();
        };
        Loaded += (_, _) => PrimaryButton.Focus();
    }

    [DllImport("dwmapi.dll")]
    private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attribute, ref int value, int size);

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
}
