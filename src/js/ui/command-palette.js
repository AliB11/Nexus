/**
 * Command palette — a keyboard-first launcher for every module and action.
 *
 * `Ctrl/⌘ + K` (or the header button) opens a small dialog with a search field
 * and a ranked list of commands. Typing filters the list through the pure
 * `filterCommands()` in `core/palette.js`; arrow keys move the highlight, Enter
 * runs the highlighted command and Escape closes the palette.
 *
 * Commands reuse the existing controls instead of duplicating their logic:
 * navigation goes through `switchTab()`, settings through `openSettingsDialog()`
 * and the remaining actions click the real buttons (`saveDossierBtn`,
 * `themeToggleBtn`, the presets, …), so behaviour can never drift from the UI.
 */
import { els } from "../core/dom.js";
import { escapeHtml } from "../core/sanitize.js";
import { switchTab } from "../core/navigation.js";
import { toggleTheme } from "../core/theme.js";
import { filterCommands } from "../core/palette.js";
import { openSettingsDialog } from "./settings-dialog.js";

/** How many results the list shows at once. */
const MAX_RESULTS = 9;

/** Classes toggled on the highlighted option. */
const ACTIVE_CLASSES = ["bg-cyan-500/10", "ring-1", "ring-cyan-500/30"];

/** CSS class every option row starts with. */
const OPTION_CLASS =
    "w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-start transition-colors";

let lastFocused = null;
/** @type {Array<{ id: string, group: string, label: string, hint?: string, keywords?: string, run: () => void }>} */
let results = [];
let activeIndex = 0;

/**
 * Clicks a button when it exists, so a command is a no-op instead of a crash
 * when its control is not on the page.
 * @param {HTMLElement | null} element
 */
function clickIfPresent(element) {
    if (element) element.click();
}

/**
 * Builds the full command list. Rebuilt on every open so the preset labels and
 * buttons always reflect the current markup.
 *
 * @returns {Array<{ id: string, group: string, label: string, hint?: string, keywords?: string, run: () => void }>}
 */
function buildCommands() {
    const commands = [
        {
            id: "go-briefing",
            group: "ماژول‌ها",
            label: "رفتن به بریفینگ OSINT",
            hint: "ماژول ۰۱ — گزارش راهبردی",
            keywords: "briefing osint بریفینگ گزارش",
            run: () => switchTab("briefing")
        },
        {
            id: "go-matrix",
            group: "ماژول‌ها",
            label: "رفتن به ماتریس سیگنال",
            hint: "ماژول ۰۲ — استخراج ساختاریافته",
            keywords: "matrix signal سیگنال ماتریس",
            run: () => switchTab("matrix")
        },
        {
            id: "go-visual",
            group: "ماژول‌ها",
            label: "رفتن به اطلاعات بصری",
            hint: "ماژول ۰۳ — تحلیل تصویر و نمودار",
            keywords: "visual image vision بصری تصویر نمودار",
            run: () => switchTab("visual")
        },
        {
            id: "go-comms",
            group: "ماژول‌ها",
            label: "رفتن به گفت‌وگو با تحلیل‌گر",
            hint: "ماژول ۰۴ — پرسش و پاسخ",
            keywords: "chat comms analyst گفتگو تحلیلگر گفت‌وگو",
            run: () => switchTab("comms")
        },
        {
            id: "open-settings",
            group: "اقدام‌ها",
            label: "تنظیمات درگاه و کلید API",
            hint: "درگاه، کلید، نشانی و مدل",
            keywords: "settings provider key api کلید تنظیمات درگاه",
            run: () => openSettingsDialog()
        },
        {
            id: "toggle-theme",
            group: "اقدام‌ها",
            label: "تغییر پوستهٔ روشن و تاریک",
            hint: "جابه‌جایی پوسته",
            keywords: "theme dark light پوسته تم تاریک روشن",
            run: () => toggleTheme()
        },
        {
            id: "save-dossier",
            group: "اقدام‌ها",
            label: "ذخیرهٔ بریفینگ فعلی در بایگانی",
            hint: "افزودن به پرونده‌های ذخیره‌شده",
            keywords: "save dossier archive ذخیره پرونده بایگانی",
            run: () => clickIfPresent(els.saveDossierBtn)
        },
        {
            id: "copy-briefing",
            group: "اقدام‌ها",
            label: "کپی بریفینگ فعلی",
            hint: "در حافظهٔ موقت",
            keywords: "copy clipboard کپی",
            run: () => clickIfPresent(els.copyBriefingBtn)
        },
        {
            id: "send-to-matrix",
            group: "اقدام‌ها",
            label: "استخراج ماتریس از بریفینگ فعلی",
            hint: "ارسال به ماژول ۰۲",
            keywords: "matrix extract استخراج ارسال",
            run: () => clickIfPresent(els.sendToMatrixBtn)
        },
        {
            id: "load-sample",
            group: "اقدام‌ها",
            label: "بارگذاری یادداشت میدانی نمونه",
            hint: "متن نمونه برای ماتریس سیگنال",
            keywords: "sample field note نمونه یادداشت",
            run: () => clickIfPresent(els.loadSampleTextBtn)
        },
        {
            id: "clear-chat",
            group: "اقدام‌ها",
            label: "بازنشانی گفت‌وگوی تحلیل‌گر",
            hint: "پاک‌کردن تاریخچهٔ گفت‌وگو",
            keywords: "clear reset chat بازنشانی پاک گفتگو",
            run: () => clickIfPresent(els.clearChatBtn)
        }
    ];

    els.presetBtns.forEach((btn, index) => {
        const title = btn.textContent.trim();
        commands.push({
            id: `preset-${index}`,
            group: "پیش‌فرض‌های بریفینگ",
            label: `اجرای بریفینگ: ${title}`,
            hint: "شروع سریع بریفینگ",
            keywords: `preset ${btn.dataset.preset || ""}`,
            run: () => btn.click()
        });
    });

    return commands;
}

/**
 * Paints the active highlight on the rendered options without rebuilding them.
 */
function paintActive() {
    const options = els.commandPaletteList.querySelectorAll('[role="option"]');
    options.forEach((option, index) => {
        const active = index === activeIndex;
        option.setAttribute("aria-selected", active ? "true" : "false");
        for (const name of ACTIVE_CLASSES) option.classList.toggle(name, active);
        if (active) option.scrollIntoView?.({ block: "nearest" });
    });
}

/**
 * Re-runs the filter for the current input value and rebuilds the list.
 */
function renderResults() {
    const query = els.commandPaletteInput.value;
    results = filterCommands(buildCommands(), query, MAX_RESULTS);
    activeIndex = 0;

    els.commandPaletteEmpty.classList.toggle("hidden", results.length > 0);
    els.commandPaletteList.innerHTML = results
        .map(
            (command, index) => `
            <button type="button" role="option" data-index="${index}" aria-selected="${index === 0 ? "true" : "false"}"
                class="${OPTION_CLASS}${index === 0 ? ` ${ACTIVE_CLASSES.join(" ")}` : ""}">
                <span class="min-w-0 flex-1">
                    <span class="block text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">${escapeHtml(command.label)}</span>
                    <span class="block text-[11px] text-slate-400 dark:text-slate-500 truncate">${escapeHtml(command.hint || "")}</span>
                </span>
                <span class="text-[10px] font-mono px-2 py-0.5 rounded-md bg-slate-100 dark:bg-obsidian-800 text-slate-500 dark:text-slate-400 shrink-0">${escapeHtml(command.group)}</span>
            </button>
        `
        )
        .join("");
    paintActive();
}

/**
 * Moves the highlight by `step`, wrapping around the ends.
 * @param {number} step
 */
function moveActive(step) {
    if (results.length === 0) return;
    activeIndex = (activeIndex + step + results.length) % results.length;
    paintActive();
}

/**
 * Runs the highlighted command and closes the palette first, so the command
 * takes focus from a clean state.
 */
function runActive() {
    const command = results[activeIndex];
    if (!command) return;
    closePalette();
    command.run();
}

/**
 * @returns {boolean} whether the palette is currently open.
 */
export function isPaletteOpen() {
    return Boolean(els.commandPalette && !els.commandPalette.classList.contains("hidden"));
}

/**
 * Opens the palette with an empty query and focuses the search field.
 */
export function openPalette() {
    if (!els.commandPalette || isPaletteOpen()) return;

    lastFocused = document.activeElement;
    els.commandPalette.classList.remove("hidden");
    els.commandPaletteInput.value = "";
    renderResults();
    els.commandPaletteInput.focus();
}

/**
 * Closes the palette and restores focus to where it was.
 */
export function closePalette() {
    if (!isPaletteOpen()) return;

    els.commandPalette.classList.add("hidden");
    if (lastFocused && typeof lastFocused.focus === "function") lastFocused.focus();
    lastFocused = null;
}

/**
 * Wires the palette, its shortcut and its header button.
 */
export function initCommandPalette() {
    els.commandPaletteBtn?.addEventListener("click", () => {
        isPaletteOpen() ? closePalette() : openPalette();
    });
    els.commandPaletteBackdrop?.addEventListener("click", closePalette);

    els.commandPaletteInput?.addEventListener("input", renderResults);
    els.commandPaletteInput?.addEventListener("keydown", (event) => {
        if (event.key === "ArrowDown") {
            event.preventDefault();
            moveActive(1);
        } else if (event.key === "ArrowUp") {
            event.preventDefault();
            moveActive(-1);
        } else if (event.key === "Enter") {
            event.preventDefault();
            runActive();
        }
    });

    els.commandPaletteList?.addEventListener("click", (event) => {
        const option = event.target.closest?.('[role="option"]');
        if (!option) return;
        activeIndex = Number(option.dataset.index) || 0;
        paintActive();
        runActive();
    });

    // Capture phase: the palette sits above the settings dialog, so while it is
    // open Escape must close only the palette and never the dialog underneath.
    document.addEventListener(
        "keydown",
        (event) => {
            const isPaletteShortcut =
                (event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "k";
            if (isPaletteShortcut) {
                event.preventDefault();
                isPaletteOpen() ? closePalette() : openPalette();
                return;
            }
            if (event.key === "Escape" && isPaletteOpen()) {
                event.stopPropagation();
                closePalette();
            }
        },
        true
    );
}
