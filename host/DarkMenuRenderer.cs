using System.Drawing;
using System.Windows.Forms;

namespace Lifeline.Host;

/// <summary>Dark tray menu, matching the status card instead of the system chrome.</summary>
internal sealed class DarkMenuRenderer : ToolStripProfessionalRenderer
{
    public DarkMenuRenderer()
        : base(new DarkMenuColors())
    {
        RoundedEdges = false;
    }

    protected override void OnRenderMenuItemBackground(ToolStripItemRenderEventArgs e)
    {
        // Draw the hover ourselves. The system professional renderer falls back
        // to the accent-blue selection, which does not belong in this palette.
        if (!e.Item.Selected && !e.Item.Pressed)
            return;
        var color = e.Item.Pressed
            ? Color.FromArgb(0x20, 0x24, 0x30)
            : Color.FromArgb(0x2D, 0x33, 0x43);
        using var brush = new SolidBrush(color);
        e.Graphics.FillRectangle(
            brush,
            new Rectangle(2, 1, Math.Max(0, e.Item.Width - 4), Math.Max(0, e.Item.Height - 2)));
    }

    protected override void OnRenderItemText(ToolStripItemTextRenderEventArgs e)
    {
        e.TextColor = e.Item.Enabled
            ? Color.FromArgb(0xC0, 0xCA, 0xF5)
            : Color.FromArgb(0x56, 0x5F, 0x89);
        base.OnRenderItemText(e);
    }

    protected override void OnRenderSeparator(ToolStripSeparatorRenderEventArgs e)
    {
        using var pen = new Pen(Color.FromArgb(0x2F, 0x35, 0x42));
        var y = e.Item.Height / 2;
        e.Graphics.DrawLine(pen, 12, y, e.Item.Width - 12, y);
    }
}

internal sealed class DarkMenuColors : ProfessionalColorTable
{
    private static readonly Color Bg = Color.FromArgb(0x1A, 0x1B, 0x26);
    private static readonly Color Panel = Color.FromArgb(0x24, 0x28, 0x3B);
    private static readonly Color Hover = Color.FromArgb(0x2D, 0x33, 0x43);
    private static readonly Color Border = Color.FromArgb(0x2A, 0x2F, 0x3D);
    private static readonly Color Line = Color.FromArgb(0x2F, 0x35, 0x42);

    public override Color ToolStripDropDownBackground => Bg;
    public override Color ImageMarginGradientBegin => Bg;
    public override Color ImageMarginGradientMiddle => Bg;
    public override Color ImageMarginGradientEnd => Bg;
    public override Color MenuBorder => Border;
    public override Color MenuItemBorder => Hover;
    public override Color MenuItemSelected => Hover;
    public override Color MenuItemSelectedGradientBegin => Hover;
    public override Color MenuItemSelectedGradientEnd => Hover;
    public override Color MenuItemPressedGradientBegin => Panel;
    public override Color MenuItemPressedGradientEnd => Panel;
    public override Color SeparatorDark => Line;
    public override Color SeparatorLight => Bg;
}
