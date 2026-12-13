using System.Globalization;

namespace Lifeline.Host;

/// <summary>
/// The flat key=value feed from `lifeline-sync status --card`. Values are kept
/// as strings so the card never guesses at the runner's formatting.
/// </summary>
public sealed class CardData
{
    private readonly Dictionary<string, string> values;

    private CardData(Dictionary<string, string> values)
    {
        this.values = values;
    }

    public static CardData Empty { get; } = new(new Dictionary<string, string>(StringComparer.Ordinal));

    public static CardData Parse(string text)
    {
        var map = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var raw in text.Split('\n'))
        {
            var line = raw.TrimEnd('\r');
            var split = line.IndexOf('=');
            if (split > 0)
                map[line[..split]] = line[(split + 1)..];
        }
        return new CardData(map);
    }

    public static CardData Problem(string message)
    {
        var line = string.Join(' ', message.Split(new[] { '\r', '\n' }, StringSplitOptions.RemoveEmptyEntries));
        return Parse("problem=" + line);
    }

    /// <summary>Shown for the first click before any status has been read.</summary>
    public static CardData Pending() => Parse("pending=1");

    /// <summary>"1h 27m", "12m", "due now". Shared by the card and the tooltip.</summary>
    public static string Remaining(double milliseconds)
    {
        if (milliseconds <= 0)
            return "due now";
        var minutes = (int)Math.Ceiling(milliseconds / 60000);
        if (minutes < 60)
            return $"{minutes}m";
        var hours = minutes / 60;
        var rest = minutes % 60;
        return rest == 0 ? $"{hours}h" : $"{hours}h {rest}m";
    }

    public bool Has(string key) => values.ContainsKey(key);

    public string Str(string key, string fallback = "")
        => values.TryGetValue(key, out var value) ? value : fallback;

    public double Num(string key, double fallback = 0)
        => double.TryParse(Str(key), NumberStyles.Integer, CultureInfo.InvariantCulture, out var value)
            ? value
            : fallback;
}
