export type EmojiEntry = {
  shortcode: string;
  emoji: string;
};

/**
 * Curated English shortcode catalog for Ground WYSIWYG `:<text>` autocomplete (R12).
 * Inserted as standard Unicode characters so saved MDX stays portable.
 */
export const EMOJI_CATALOG: EmojiEntry[] = [
  { shortcode: "rocket", emoji: "🚀" },
  { shortcode: "white_check_mark", emoji: "✅" },
  { shortcode: "check", emoji: "✔️" },
  { shortcode: "x", emoji: "❌" },
  { shortcode: "warning", emoji: "⚠️" },
  { shortcode: "bulb", emoji: "💡" },
  { shortcode: "memo", emoji: "📝" },
  { shortcode: "fire", emoji: "🔥" },
  { shortcode: "sparkles", emoji: "✨" },
  { shortcode: "star", emoji: "⭐" },
  { shortcode: "heart", emoji: "❤️" },
  { shortcode: "thumbsup", emoji: "👍" },
  { shortcode: "thumbsdown", emoji: "👎" },
  { shortcode: "eyes", emoji: "👀" },
  { shortcode: "thinking", emoji: "🤔" },
  { shortcode: "tada", emoji: "🎉" },
  { shortcode: "bug", emoji: "🐛" },
  { shortcode: "wrench", emoji: "🔧" },
  { shortcode: "hammer", emoji: "🔨" },
  { shortcode: "gear", emoji: "⚙️" },
  { shortcode: "lock", emoji: "🔒" },
  { shortcode: "unlock", emoji: "🔓" },
  { shortcode: "key", emoji: "🔑" },
  { shortcode: "link", emoji: "🔗" },
  { shortcode: "pushpin", emoji: "📌" },
  { shortcode: "bookmark", emoji: "🔖" },
  { shortcode: "calendar", emoji: "📅" },
  { shortcode: "clock", emoji: "🕒" },
  { shortcode: "hourglass", emoji: "⏳" },
  { shortcode: "bell", emoji: "🔔" },
  { shortcode: "megaphone", emoji: "📣" },
  { shortcode: "speech_balloon", emoji: "💬" },
  { shortcode: "question", emoji: "❓" },
  { shortcode: "exclamation", emoji: "❗" },
  { shortcode: "plus", emoji: "➕" },
  { shortcode: "minus", emoji: "➖" },
  { shortcode: "arrow_right", emoji: "➡️" },
  { shortcode: "arrow_left", emoji: "⬅️" },
  { shortcode: "arrow_up", emoji: "⬆️" },
  { shortcode: "arrow_down", emoji: "⬇️" },
  { shortcode: "red_circle", emoji: "🔴" },
  { shortcode: "yellow_circle", emoji: "🟡" },
  { shortcode: "green_circle", emoji: "🟢" },
  { shortcode: "blue_circle", emoji: "🔵" },
  { shortcode: "purple_circle", emoji: "🟣" },
  { shortcode: "smile", emoji: "😄" },
  { shortcode: "grin", emoji: "😁" },
  { shortcode: "laughing", emoji: "😆" },
  { shortcode: "wink", emoji: "😉" },
  { shortcode: "sweat_smile", emoji: "😅" },
  { shortcode: "sob", emoji: "😭" },
  { shortcode: "sunglasses", emoji: "😎" },
  { shortcode: "clap", emoji: "👏" },
  { shortcode: "muscle", emoji: "💪" },
  { shortcode: "pray", emoji: "🙏" },
  { shortcode: "wave", emoji: "👋" },
  { shortcode: "coffee", emoji: "☕" },
  { shortcode: "books", emoji: "📚" },
  { shortcode: "book", emoji: "📖" },
  { shortcode: "pencil", emoji: "✏️" },
  { shortcode: "clipboard", emoji: "📋" },
  { shortcode: "folder", emoji: "📁" },
  { shortcode: "page_facing_up", emoji: "📄" },
  { shortcode: "chart_with_upwards_trend", emoji: "📈" },
  { shortcode: "mag", emoji: "🔍" },
  { shortcode: "zap", emoji: "⚡" },
  { shortcode: "seedling", emoji: "🌱" },
  { shortcode: "target", emoji: "🎯" },
  { shortcode: "trophy", emoji: "🏆" },
  { shortcode: "flag", emoji: "🚩" },
  { shortcode: "construction", emoji: "🚧" },
  { shortcode: "stop_sign", emoji: "🛑" },
  { shortcode: "recycle", emoji: "♻️" },
  { shortcode: "package", emoji: "📦" },
  { shortcode: "ship", emoji: "🚢" },
  { shortcode: "compass", emoji: "🧭" },
  { shortcode: "brain", emoji: "🧠" },
  { shortcode: "100", emoji: "💯" },
];

const EXACT_MAP = new Map<string, EmojiEntry>(
  EMOJI_CATALOG.map((entry) => [entry.shortcode.toLowerCase(), entry])
);

export function findEmojiExact(shortcode: string): EmojiEntry | undefined {
  return EXACT_MAP.get(shortcode.toLowerCase());
}

export function filterEmojis(query: string, limit = 8): EmojiEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return EMOJI_CATALOG.slice(0, limit);

  const prefix: EmojiEntry[] = [];
  const contains: EmojiEntry[] = [];
  for (const entry of EMOJI_CATALOG) {
    const code = entry.shortcode.toLowerCase();
    if (code.startsWith(q)) {
      prefix.push(entry);
    } else if (code.includes(q)) {
      contains.push(entry);
    }
  }
  return [...prefix, ...contains].slice(0, limit);
}
