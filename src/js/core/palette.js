/**
 * Command-palette search.
 *
 * Pure functions only — the palette UI (`ui/command-palette.js`) calls
 * `filterCommands()` on every keystroke and unit tests drive the same function
 * without a DOM.
 *
 * Persian input is forgiving: an analyst may type the Arabic letter forms
 * (`ي`, `ك`), Arabic-Indic digits, a half-space (ZWNJ) or plain spaces where the
 * label uses the other form. Both sides are folded to one canonical shape before
 * comparing, so «تنظيمات», «تنظیمات» and «تنظیمات» all reach the same command.
 */

/** Single-character folds applied before matching. */
const CHAR_FOLDS = {
    ي: "ی",
    ى: "ی",
    ك: "ک",
    ة: "ه",
    أ: "ا",
    إ: "ا",
    آ: "ا",
    ؤ: "و"
};

/**
 * Folds text into the form used for comparison: lower case, Arabic letter
 * variants unified, Persian/Arabic digits to ASCII, ZWNJ / tatweel / diacritics
 * and direction marks removed, repeated spaces collapsed.
 *
 * @param {unknown} text
 * @returns {string}
 */
export function normalizeQueryText(text) {
    return String(text ?? "")
        .toLowerCase()
        .replace(/\p{Cf}/gu, "") // ZWNJ, ZWJ, direction marks
        .replace(/\u0640/g, "") // tatweel
        .replace(/\p{M}/gu, "") // Arabic diacritics
        .replace(/[يىكأةإآؤ]/g, (ch) => CHAR_FOLDS[ch])
        .replace(/[۰-۹]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
        .replace(/[٠-٩]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
        .replace(/\s+/g, " ")
        .trim();
}

/**
 * @param {string} text already normalised
 * @returns {string} the same text without whitespace, so «گفت و گو» matches «گفت‌وگو»
 */
function compact(text) {
    return text.replace(/\s+/g, "");
}

/**
 * Filters and ranks palette commands for a query.
 *
 * Every whitespace-separated token of the query must appear in the label, the
 * hint or the keywords. Matches in the label rank above keyword-only matches,
 * and a label that starts with the token ranks above one that merely contains
 * it. Ties keep the caller's order.
 *
 * @template {{ label: string, hint?: string, keywords?: string }} T
 * @param {T[]} commands
 * @param {string} query
 * @param {number} [limit] maximum number of results (default 8)
 * @returns {T[]} matching commands, best first
 */
export function filterCommands(commands, query, limit = 8) {
    if (!Array.isArray(commands)) return [];

    const max = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : commands.length;
    const normalized = normalizeQueryText(query);
    const tokens = normalized.split(" ").filter(Boolean);
    if (tokens.length === 0) return commands.slice(0, max);

    const compactQuery = compact(normalized);
    const scored = [];

    commands.forEach((command, order) => {
        if (!command || typeof command.label !== "string") return;

        const label = normalizeQueryText(command.label);
        const labelCompact = compact(label);
        const words = label.split(" ");
        const metaCompact = compact(normalizeQueryText([command.hint, command.keywords].filter(Boolean).join(" ")));

        let score = 0;
        for (const token of tokens) {
            if (labelCompact.startsWith(token)) {
                score += 60;
            } else if (labelCompact.includes(token)) {
                score += 25;
                if (words.some((word) => word.startsWith(token))) score += 15;
            } else if (metaCompact.includes(token)) {
                score += 10;
            } else {
                return; // A token matched nothing: the command is out.
            }
        }
        if (labelCompact.startsWith(compactQuery)) score += 40;

        scored.push({ command, score, order });
    });

    scored.sort((a, b) => b.score - a.score || a.order - b.order);
    return scored.slice(0, max).map((entry) => entry.command);
}
