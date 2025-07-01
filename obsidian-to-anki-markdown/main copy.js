'use strict';

var obsidian = require('obsidian');
var path$1 = require('path');

const ANKI_PORT = 8765;
function invoke(action, params = {}) {
    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.addEventListener('error', () => reject('failed to issue request'));
        xhr.addEventListener('load', () => {
            try {
                const response = JSON.parse(xhr.responseText);
                if (Object.getOwnPropertyNames(response).length != 2) {
                    throw 'response has an unexpected number of fields';
                }
                if (!response.hasOwnProperty('error')) {
                    throw 'response is missing required error field';
                }
                if (!response.hasOwnProperty('result')) {
                    throw 'response is missing required result field';
                }
                if (response.error) {
                    throw response.error;
                }
                resolve(response.result);
            }
            catch (e) {
                reject(e);
            }
        });
        xhr.open('POST', 'http://127.0.0.1:' + ANKI_PORT.toString());
        xhr.send(JSON.stringify({ action, version: 6, params }));
    });
}
function parse(response) {
    //Helper function for parsing the result of a multi
    if (Object.getOwnPropertyNames(response).length != 2) {
        throw 'response has an unexpected number of fields';
    }
    if (!(response.hasOwnProperty('error'))) {
        throw 'response is missing required error field';
    }
    if (!(response.hasOwnProperty('result'))) {
        throw 'response is missing required result field';
    }
    if (response.error) {
        throw response.error;
    }
    return response.result;
}
// All the rest of these functions only return request objects as opposed to actually carrying out the action. For efficiency!
function request(action, params = {}) {
    return { action, version: 6, params };
}
function multi(actions) {
    return request('multi', { actions: actions });
}
function addNote(note) {
    return request('addNote', { note: note });
}
function createDeck(deck) {
    return request('createDeck', { deck: deck });
}
function deleteNotes(note_ids) {
    return request('deleteNotes', { notes: note_ids });
}
function updateNoteFields(id, fields) {
    return request('updateNoteFields', {
        note: {
            id: id,
            fields: fields
        }
    });
}
function notesInfo(note_ids) {
    return request('notesInfo', {
        notes: note_ids
    });
}
function changeDeck(card_ids, deck) {
    return request('changeDeck', {
        cards: card_ids,
        deck: deck
    });
}
function removeTags(note_ids, tags) {
    return request('removeTags', {
        notes: note_ids,
        tags: tags
    });
}
function addTags(note_ids, tags) {
    return request('addTags', {
        notes: note_ids,
        tags: tags
    });
}
function getTags() {
    return request('getTags');
}
function storeMediaFileByPath(filename, path) {
    return request('storeMediaFile', {
        filename: filename,
        path: path
    });
}

const defaultDescs = {
    "Scan Directory": "The directory to scan. Leave empty to scan the entire vault",
    "Tag": "The tag that the plugin automatically adds to any generated cards.",
    "Deck": "The deck the plugin adds cards to if TARGET DECK is not specified in the file.",
    "Scheduling Interval": "The time, in minutes, between automatic scans of the vault. Set this to 0 to disable automatic scanning.",
    "Add File Link": "Append a link to the file that generated the flashcard on the field specified in the table.",
    "Add Context": "Append 'context' for the card, in the form of path > heading > heading etc, to the field specified in the table.",
    "CurlyCloze": "Convert {cloze deletions} -> {{c1::cloze deletions}} on note types that have a 'Cloze' in their name.",
    "CurlyCloze - Highlights to Clozes": "Convert ==highlights== -> {highlights} to be processed by CurlyCloze.",
    "ID Comments": "Wrap note IDs in a HTML comment.",
    "Add Obsidian Tags": "Interpret #tags in the fields of a note as Anki tags, removing them from the note text in Anki.",
    "Filter Percent Comments": "Filter out content wrapped in %% (percent signs) when syncing to Anki.",
    "Convert Spaces to HTML": "Convert spaces and empty lines to HTML tags (&nbsp; and <br>) when syncing to Anki.",
    "HTML Conversion Mode": "Choose between 'markdown' (keep Markdown format with HTML spaces) or 'html' (convert to full HTML format)."
};
const DEFAULT_IGNORED_FILE_GLOBS = [
    '**/*.excalidraw.md'
];
class SettingsTab extends obsidian.PluginSettingTab {
    setup_custom_regexp(note_type, row_cells) {
        const plugin = this.plugin;
        let regexp_section = plugin.settings["CUSTOM_REGEXPS"];
        let custom_regexp = new obsidian.Setting(row_cells[1])
            .addText(text => text.setValue(regexp_section.hasOwnProperty(note_type) ? regexp_section[note_type] : "")
            .onChange((value) => {
            plugin.settings["CUSTOM_REGEXPS"][note_type] = value;
            plugin.saveAllData();
        }));
        custom_regexp.settingEl = row_cells[1];
        custom_regexp.infoEl.remove();
        custom_regexp.controlEl.className += " anki-center";
    }
    setup_link_field(note_type, row_cells) {
        const plugin = this.plugin;
        let link_fields_section = plugin.settings.FILE_LINK_FIELDS;
        let link_field = new obsidian.Setting(row_cells[2])
            .addDropdown(async (dropdown) => {
            if (!(plugin.fields_dict[note_type])) {
                plugin.fields_dict = await plugin.loadFieldsDict();
                if (Object.keys(plugin.fields_dict).length != plugin.note_types.length) {
                    new obsidian.Notice('Need to connect to Anki to generate fields dictionary...');
                    try {
                        plugin.fields_dict = await plugin.generateFieldsDict();
                        new obsidian.Notice("Fields dictionary successfully generated!");
                    }
                    catch (e) {
                        new obsidian.Notice("Couldn't connect to Anki! Check console for error message.");
                        return;
                    }
                }
            }
            const field_names = plugin.fields_dict[note_type];
            for (let field of field_names) {
                dropdown.addOption(field, field);
            }
            dropdown.setValue(link_fields_section.hasOwnProperty(note_type) ? link_fields_section[note_type] : field_names[0]);
            dropdown.onChange((value) => {
                plugin.settings.FILE_LINK_FIELDS[note_type] = value;
                plugin.saveAllData();
            });
        });
        link_field.settingEl = row_cells[2];
        link_field.infoEl.remove();
        link_field.controlEl.className += " anki-center";
    }
    setup_context_field(note_type, row_cells) {
        const plugin = this.plugin;
        let context_fields_section = plugin.settings.CONTEXT_FIELDS;
        let context_field = new obsidian.Setting(row_cells[3])
            .addDropdown(async (dropdown) => {
            const field_names = plugin.fields_dict[note_type];
            for (let field of field_names) {
                dropdown.addOption(field, field);
            }
            dropdown.setValue(context_fields_section.hasOwnProperty(note_type) ? context_fields_section[note_type] : field_names[0]);
            dropdown.onChange((value) => {
                plugin.settings.CONTEXT_FIELDS[note_type] = value;
                plugin.saveAllData();
            });
        });
        context_field.settingEl = row_cells[3];
        context_field.infoEl.remove();
        context_field.controlEl.className += " anki-center";
    }
    create_collapsible(name) {
        let { containerEl } = this;
        let div = containerEl.createEl('div', { cls: "collapsible-item" });
        div.innerHTML = `
			<div class="collapsible-item-self"><div class="collapsible-item-collapse collapse-icon anki-rotated"><svg viewBox="0 0 100 100" width="8" height="8" class="right-triangle"><path fill="currentColor" stroke="currentColor" d="M94.9,20.8c-1.4-2.5-4.1-4.1-7.1-4.1H12.2c-3,0-5.7,1.6-7.1,4.1c-1.3,2.4-1.2,5.2,0.2,7.6L43.1,88c1.5,2.3,4,3.7,6.9,3.7 s5.4-1.4,6.9-3.7l37.8-59.6C96.1,26,96.2,23.2,94.9,20.8L94.9,20.8z"></path></svg></div><div class="collapsible-item-inner"></div><header>${name}</header></div>
		`;
        div.addEventListener('click', function () {
            this.classList.toggle("active");
            let icon = this.firstElementChild.firstElementChild;
            icon.classList.toggle("anki-rotated");
            let content = this.nextElementSibling;
            if (content.style.display === "block") {
                content.style.display = "none";
            }
            else {
                content.style.display = "block";
            }
        });
    }
    setup_note_table() {
        let { containerEl } = this;
        const plugin = this.plugin;
        containerEl.createEl('h3', { text: 'Note type settings' });
        this.create_collapsible("Note Type Table");
        let note_type_table = containerEl.createEl('table', { cls: "anki-settings-table" });
        let head = note_type_table.createTHead();
        let header_row = head.insertRow();
        for (let header of ["Note Type", "Custom Regexp", "File Link Field", "Context Field"]) {
            let th = document.createElement("th");
            th.appendChild(document.createTextNode(header));
            header_row.appendChild(th);
        }
        let main_body = note_type_table.createTBody();
        if (!(plugin.settings.hasOwnProperty("CONTEXT_FIELDS"))) {
            plugin.settings.CONTEXT_FIELDS = {};
        }
        for (let note_type of plugin.note_types) {
            let row = main_body.insertRow();
            row.insertCell();
            row.insertCell();
            row.insertCell();
            row.insertCell();
            let row_cells = row.children;
            row_cells[0].innerHTML = note_type;
            this.setup_custom_regexp(note_type, row_cells);
            this.setup_link_field(note_type, row_cells);
            this.setup_context_field(note_type, row_cells);
        }
    }
    setup_syntax() {
        let { containerEl } = this;
        const plugin = this.plugin;
        let syntax_settings = containerEl.createEl('h3', { text: 'Syntax Settings' });
        for (let key of Object.keys(plugin.settings["Syntax"])) {
            new obsidian.Setting(syntax_settings)
                .setName(key)
                .addText(text => text.setValue(plugin.settings["Syntax"][key])
                .onChange((value) => {
                plugin.settings["Syntax"][key] = value;
                plugin.saveAllData();
            }));
        }
    }
    setup_defaults() {
        let { containerEl } = this;
        const plugin = this.plugin;
        let defaults_settings = containerEl.createEl('h3', { text: 'Defaults' });
        // To account for new scan directory
        if (!(plugin.settings["Defaults"].hasOwnProperty("Scan Directory"))) {
            plugin.settings["Defaults"]["Scan Directory"] = "";
        }
        // To account for new add context
        if (!(plugin.settings["Defaults"].hasOwnProperty("Add Context"))) {
            plugin.settings["Defaults"]["Add Context"] = false;
        }
        // To account for new scheduling interval
        if (!(plugin.settings["Defaults"].hasOwnProperty("Scheduling Interval"))) {
            plugin.settings["Defaults"]["Scheduling Interval"] = 0;
        }
        // To account for new highlights to clozes
        if (!(plugin.settings["Defaults"].hasOwnProperty("CurlyCloze - Highlights to Clozes"))) {
            plugin.settings["Defaults"]["CurlyCloze - Highlights to Clozes"] = false;
        }
        // To account for new add obsidian tags
        if (!(plugin.settings["Defaults"].hasOwnProperty("Add Obsidian Tags"))) {
            plugin.settings["Defaults"]["Add Obsidian Tags"] = false;
        }
        // To account for new filter percent comments
        if (!(plugin.settings["Defaults"].hasOwnProperty("Filter Percent Comments"))) {
            plugin.settings["Defaults"]["Filter Percent Comments"] = false;
        }
        // To account for new convert spaces to html
        if (!(plugin.settings["Defaults"].hasOwnProperty("Convert Spaces to HTML"))) {
            plugin.settings["Defaults"]["Convert Spaces to HTML"] = false;
        }
        // To account for new html conversion mode
        if (!(plugin.settings["Defaults"].hasOwnProperty("HTML Conversion Mode"))) {
            plugin.settings["Defaults"]["HTML Conversion Mode"] = "markdown";
        }
        for (let key of Object.keys(plugin.settings["Defaults"])) {
            // To account for removal of regex setting
            if (key === "Regex") {
                continue;
            }
            if (key === "HTML Conversion Mode") {
                new obsidian.Setting(defaults_settings)
                    .setName(key)
                    .setDesc(defaultDescs[key])
                    .addDropdown(dropdown => {
                    dropdown.addOption("markdown", "Markdown (with HTML spaces)");
                    dropdown.addOption("html", "Full HTML");
                    dropdown.setValue(plugin.settings["Defaults"][key]);
                    dropdown.onChange((value) => {
                        plugin.settings["Defaults"][key] = value;
                        plugin.saveAllData();
                    });
                });
            }
            else if (key === "Convert Spaces to HTML") {
                // 只在HTML模式下显示这个选项
                if (plugin.settings["Defaults"]["HTML Conversion Mode"] === "markdown") {
                    new obsidian.Setting(defaults_settings)
                        .setName(key)
                        .setDesc(defaultDescs[key])
                        .addToggle(toggle => toggle.setValue(plugin.settings["Defaults"][key])
                        .onChange((value) => {
                        plugin.settings["Defaults"][key] = value;
                        plugin.saveAllData();
                    }));
                }
            }
            else if (typeof plugin.settings["Defaults"][key] === "string") {
                new obsidian.Setting(defaults_settings)
                    .setName(key)
                    .setDesc(defaultDescs[key])
                    .addText(text => text.setValue(plugin.settings["Defaults"][key])
                    .onChange((value) => {
                    plugin.settings["Defaults"][key] = value;
                    plugin.saveAllData();
                }));
            }
            else if (typeof plugin.settings["Defaults"][key] === "boolean") {
                new obsidian.Setting(defaults_settings)
                    .setName(key)
                    .setDesc(defaultDescs[key])
                    .addToggle(toggle => toggle.setValue(plugin.settings["Defaults"][key])
                    .onChange((value) => {
                    plugin.settings["Defaults"][key] = value;
                    plugin.saveAllData();
                }));
            }
            else {
                new obsidian.Setting(defaults_settings)
                    .setName(key)
                    .setDesc(defaultDescs[key])
                    .addSlider(slider => {
                    slider.setValue(plugin.settings["Defaults"][key])
                        .setLimits(0, 360, 5)
                        .setDynamicTooltip()
                        .onChange(async (value) => {
                        plugin.settings["Defaults"][key] = value;
                        await plugin.saveAllData();
                        if (plugin.hasOwnProperty("schedule_id")) {
                            window.clearInterval(plugin.schedule_id);
                        }
                        if (value != 0) {
                            plugin.schedule_id = window.setInterval(async () => await plugin.scanVault(), value * 1000 * 60);
                            plugin.registerInterval(plugin.schedule_id);
                        }
                    });
                });
            }
        }
    }
    get_folders() {
        const app = this.plugin.app;
        let folder_list = [app.vault.getRoot()];
        for (let folder of folder_list) {
            let filtered_list = folder.children.filter((element) => element.hasOwnProperty("children"));
            folder_list.push(...filtered_list);
        }
        return folder_list.slice(1); //Removes initial vault folder
    }
    setup_folder_deck(folder, row_cells) {
        const plugin = this.plugin;
        let folder_decks = plugin.settings.FOLDER_DECKS;
        if (!(folder_decks.hasOwnProperty(folder.path))) {
            folder_decks[folder.path] = "";
        }
        let folder_deck = new obsidian.Setting(row_cells[1])
            .addText(text => text.setValue(folder_decks[folder.path])
            .onChange((value) => {
            plugin.settings.FOLDER_DECKS[folder.path] = value;
            plugin.saveAllData();
        }));
        folder_deck.settingEl = row_cells[1];
        folder_deck.infoEl.remove();
        folder_deck.controlEl.className += " anki-center";
    }
    setup_folder_tag(folder, row_cells) {
        const plugin = this.plugin;
        let folder_tags = plugin.settings.FOLDER_TAGS;
        if (!(folder_tags.hasOwnProperty(folder.path))) {
            folder_tags[folder.path] = "";
        }
        let folder_tag = new obsidian.Setting(row_cells[2])
            .addText(text => text.setValue(folder_tags[folder.path])
            .onChange((value) => {
            plugin.settings.FOLDER_TAGS[folder.path] = value;
            plugin.saveAllData();
        }));
        folder_tag.settingEl = row_cells[2];
        folder_tag.infoEl.remove();
        folder_tag.controlEl.className += " anki-center";
    }
    setup_folder_table() {
        let { containerEl } = this;
        const plugin = this.plugin;
        const folder_list = this.get_folders();
        containerEl.createEl('h3', { text: 'Folder settings' });
        this.create_collapsible("Folder Table");
        let folder_table = containerEl.createEl('table', { cls: "anki-settings-table" });
        let head = folder_table.createTHead();
        let header_row = head.insertRow();
        for (let header of ["Folder", "Folder Deck", "Folder Tags"]) {
            let th = document.createElement("th");
            th.appendChild(document.createTextNode(header));
            header_row.appendChild(th);
        }
        let main_body = folder_table.createTBody();
        if (!(plugin.settings.hasOwnProperty("FOLDER_DECKS"))) {
            plugin.settings.FOLDER_DECKS = {};
        }
        if (!(plugin.settings.hasOwnProperty("FOLDER_TAGS"))) {
            plugin.settings.FOLDER_TAGS = {};
        }
        for (let folder of folder_list) {
            let row = main_body.insertRow();
            row.insertCell();
            row.insertCell();
            row.insertCell();
            let row_cells = row.children;
            row_cells[0].innerHTML = folder.path;
            this.setup_folder_deck(folder, row_cells);
            this.setup_folder_tag(folder, row_cells);
        }
    }
    setup_buttons() {
        let { containerEl } = this;
        const plugin = this.plugin;
        let action_buttons = containerEl.createEl('h3', { text: 'Actions' });
        new obsidian.Setting(action_buttons)
            .setName("Regenerate Note Type Table")
            .setDesc("Connect to Anki to regenerate the table with new note types, or get rid of deleted note types.")
            .addButton(button => {
            button.setButtonText("Regenerate").setClass("mod-cta")
                .onClick(async () => {
                new obsidian.Notice("Need to connect to Anki to update note types...");
                try {
                    plugin.note_types = await invoke('modelNames');
                    plugin.regenerateSettingsRegexps();
                    plugin.fields_dict = await plugin.loadFieldsDict();
                    if (Object.keys(plugin.fields_dict).length != plugin.note_types.length) {
                        new obsidian.Notice('Need to connect to Anki to generate fields dictionary...');
                        try {
                            plugin.fields_dict = await plugin.generateFieldsDict();
                            new obsidian.Notice("Fields dictionary successfully generated!");
                        }
                        catch (e) {
                            new obsidian.Notice("Couldn't connect to Anki! Check console for error message.");
                            return;
                        }
                    }
                    await plugin.saveAllData();
                    this.setup_display();
                    new obsidian.Notice("Note types updated!");
                }
                catch (e) {
                    new obsidian.Notice("Couldn't connect to Anki! Check console for details.");
                }
            });
        });
        new obsidian.Setting(action_buttons)
            .setName("Clear Media Cache")
            .setDesc(`Clear the cached list of media filenames that have been added to Anki.

			The plugin will skip over adding a media file if it's added a file with the same name before, so clear this if e.g. you've updated the media file with the same name.`)
            .addButton(button => {
            button.setButtonText("Clear").setClass("mod-cta")
                .onClick(async () => {
                plugin.added_media = [];
                await plugin.saveAllData();
                new obsidian.Notice("Media Cache cleared successfully!");
            });
        });
        new obsidian.Setting(action_buttons)
            .setName("Clear File Hash Cache")
            .setDesc(`Clear the cached dictionary of file hashes that the plugin has scanned before.

			The plugin will skip over a file if the file path and the hash is unaltered.`)
            .addButton(button => {
            button.setButtonText("Clear").setClass("mod-cta")
                .onClick(async () => {
                plugin.file_hashes = {};
                await plugin.saveAllData();
                new obsidian.Notice("File Hash Cache cleared successfully!");
            });
        });
    }
    setup_ignore_files() {
        let { containerEl } = this;
        const plugin = this.plugin;
        let ignored_files_settings = containerEl.createEl('h3', { text: 'Ignored File Settings' });
        plugin.settings["IGNORED_FILE_GLOBS"] = plugin.settings.hasOwnProperty("IGNORED_FILE_GLOBS") ? plugin.settings["IGNORED_FILE_GLOBS"] : DEFAULT_IGNORED_FILE_GLOBS;
        const descriptionFragment = document.createDocumentFragment();
        descriptionFragment.createEl("span", { text: "Glob patterns for files to ignore. You can add multiple patterns. One per line. Have a look at the " });
        descriptionFragment.createEl("a", { text: "README.md", href: "https://github.com/Pseudonium/Obsidian_to_Anki?tab=readme-ov-file#features" });
        descriptionFragment.createEl("span", { text: " for more information, examples and further resources." });
        new obsidian.Setting(ignored_files_settings)
            .setName("Patterns to ignore")
            .setDesc(descriptionFragment)
            .addTextArea(text => {
            text.setValue(plugin.settings.IGNORED_FILE_GLOBS.join("\n"))
                .setPlaceholder("Examples: '**/*.excalidraw.md', 'Templates/**'")
                .onChange((value) => {
                let ignoreLines = value.split("\n");
                ignoreLines = ignoreLines.filter(e => e.trim() != ""); //filter out empty lines and blank lines
                plugin.settings.IGNORED_FILE_GLOBS = ignoreLines;
                plugin.saveAllData();
            });
            text.inputEl.rows = 10;
            text.inputEl.cols = 30;
        });
    }
    setup_display() {
        let { containerEl } = this;
        containerEl.empty();
        containerEl.createEl('h2', { text: 'Obsidian_to_Anki settings' });
        containerEl.createEl('a', { text: 'For more information check the wiki', href: "https://github.com/Pseudonium/Obsidian_to_Anki/wiki" });
        this.setup_note_table();
        this.setup_folder_table();
        this.setup_syntax();
        this.setup_defaults();
        this.setup_buttons();
        this.setup_ignore_files();
    }
    async display() {
        this.setup_display();
    }
}

const ANKI_ICON = `<path fill="currentColor" stroke="currentColor" d="M 27.00,3.53 C 18.43,6.28 16.05,10.38 16.00,19.00 16.00,19.00 16.00,80.00 16.00,80.00 16.00,82.44 15.87,85.73 16.74,88.00 20.66,98.22 32.23,97.00 41.00,97.00 41.00,97.00 69.00,97.00 69.00,97.00 76.63,96.99 82.81,95.84 86.35,88.00 88.64,82.94 88.00,72.79 88.00,67.00 88.00,67.00 88.00,24.00 88.00,24.00 87.99,16.51 87.72,10.42 80.98,5.65 76.04,2.15 69.73,3.00 64.00,3.00 64.00,3.00 27.00,3.53 27.00,3.53 Z M 68.89,15.71 C 74.04,15.96 71.96,19.20 74.01,22.68 74.01,22.68 76.72,25.74 76.72,25.74 80.91,30.85 74.53,31.03 71.92,34.29 70.70,35.81 70.05,38.73 67.81,39.09 65.64,39.43 63.83,37.03 61.83,36.00 59.14,34.63 56.30,35.24 55.08,33.40 53.56,31.11 56.11,28.55 56.20,25.00 56.24,23.28 55.32,20.97 56.20,19.35 57.67,16.66 60.89,18.51 64.00,17.71 64.00,17.71 68.89,15.71 68.89,15.71 Z M 43.06,43.86 C 49.81,45.71 48.65,51.49 53.21,53.94 56.13,55.51 59.53,53.51 62.94,54.44 64.83,54.96 66.30,56.05 66.54,58.11 67.10,62.74 60.87,66.31 60.69,71.00 60.57,74.03 64.97,81.26 61.40,83.96 57.63,86.82 51.36,80.81 47.00,82.22 43.96,83.20 40.23,88.11 36.11,87.55 29.79,86.71 33.95,77.99 32.40,74.18 30.78,70.20 24.67,68.95 23.17,64.97 22.34,62.79 23.39,61.30 25.15,60.09 28.29,57.92 32.74,58.49 35.44,55.57 39.11,51.60 36.60,45.74 43.06,43.86 Z" />`;
const OBS_INLINE_MATH_REGEXP = /(?<!\$)\$((?=[\S])(?=[^$])[\s\S]*?\S)\$/g;
const OBS_DISPLAY_MATH_REGEXP = /\$\$([\s\S]*?)\$\$/g;
const OBS_CODE_REGEXP = /(?<!`)`(?=[^`])[\s\S]*?`/g;
const OBS_DISPLAY_CODE_REGEXP = /```[\s\S]*?```/g;
function escapeRegex(str) {
    // Got from stackoverflow - https://stackoverflow.com/questions/3561493/is-there-a-regexp-escape-function-in-javascript
    return str.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
}

/*Manages parsing notes into a dictionary formatted for AnkiConnect.

Input must be the note text.
Does NOT deal with finding the note in the file.*/
const TAG_PREFIX = "Tags: ";
const TAG_SEP = " ";
const ID_REGEXP_STR = String.raw `\n?(?:<!--)?(?:ID: (\d+).*)`;
const TAG_REGEXP_STR = String.raw `(Tags: .*)`;
const OBS_TAG_REGEXP = /#(\w+)/g;
const ANKI_CLOZE_REGEXP = /{{c\d+::[\s\S]+?}}/;
const CLOZE_ERROR = 42;
const NOTE_TYPE_ERROR = 69;
function has_clozes(text) {
    /*Checks whether text actually has cloze deletions.*/
    return ANKI_CLOZE_REGEXP.test(text);
}
function note_has_clozes(note) {
    /*Checks whether a note has cloze deletions in any of its fields.*/
    for (let i in note.fields) {
        if (has_clozes(note.fields[i])) {
            return true;
        }
    }
    return false;
}
class AbstractNote {
    text;
    split_text;
    current_field_num;
    delete;
    identifier;
    tags;
    note_type;
    field_names;
    current_field;
    ID_REGEXP = /(?:<!--)?ID: (\d+)/;
    formatter;
    curly_cloze;
    highlights_to_cloze;
    no_note_type;
    filter_percent_comments;
    convert_spaces_to_html;
    html_conversion_mode;
    constructor(note_text, fields_dict, curly_cloze, highlights_to_cloze, formatter, filter_percent_comments = false, convert_spaces_to_html = false, html_conversion_mode = "markdown") {
        this.text = note_text.trim();
        this.current_field_num = 0;
        this.delete = false;
        this.no_note_type = false;
        this.split_text = this.getSplitText();
        this.identifier = this.getIdentifier();
        this.tags = this.getTags();
        this.note_type = this.getNoteType();
        if (!(fields_dict.hasOwnProperty(this.note_type))) {
            this.no_note_type = true;
            return;
        }
        this.field_names = fields_dict[this.note_type];
        this.current_field = this.field_names[0];
        this.formatter = formatter;
        this.curly_cloze = curly_cloze;
        this.highlights_to_cloze = highlights_to_cloze;
        this.filter_percent_comments = filter_percent_comments;
        this.convert_spaces_to_html = convert_spaces_to_html;
        this.html_conversion_mode = html_conversion_mode;
    }
    parse(deck, url, frozen_fields_dict, data, context) {
        let template = JSON.parse(JSON.stringify(data.template));
        template["modelName"] = this.note_type;
        if (this.no_note_type) {
            return { note: template, identifier: NOTE_TYPE_ERROR };
        }
        template["fields"] = this.getFields();
        const file_link_fields = data.file_link_fields;
        if (url) {
            this.formatter.format_note_with_url(template, url, file_link_fields[this.note_type]);
        }
        if (Object.keys(frozen_fields_dict).length) {
            this.formatter.format_note_with_frozen_fields(template, frozen_fields_dict);
        }
        if (context) {
            const context_field = data.context_fields[this.note_type];
            template["fields"][context_field] += context;
        }
        if (data.add_obs_tags) {
            for (let key in template["fields"]) {
                for (let match of template["fields"][key].matchAll(OBS_TAG_REGEXP)) {
                    this.tags.push(match[1]);
                }
                template["fields"][key] = template["fields"][key].replace(OBS_TAG_REGEXP, "");
            }
        }
        template["tags"].push(...this.tags);
        template["deckName"] = deck;
        return { note: template, identifier: this.identifier };
    }
}
class Note extends AbstractNote {
    getSplitText() {
        return this.text.split("\n");
    }
    getIdentifier() {
        if (this.ID_REGEXP.test(this.split_text[this.split_text.length - 1])) {
            return parseInt(this.ID_REGEXP.exec(this.split_text.pop())[1]);
        }
        else {
            return null;
        }
    }
    getTags() {
        if (this.split_text[this.split_text.length - 1].startsWith(TAG_PREFIX)) {
            return this.split_text.pop().slice(TAG_PREFIX.length).split(TAG_SEP);
        }
        else {
            return [];
        }
    }
    getNoteType() {
        return this.split_text[0];
    }
    fieldFromLine(line) {
        /*From a given line, determine the next field to add text into.

        Then, return the stripped line, and the field.*/
        for (let field of this.field_names) {
            if (line.startsWith(field + ":")) {
                return [line.slice((field + ":").length), field];
            }
        }
        return [line, this.current_field];
    }
    getFields() {
        let fields = {};
        for (let field of this.field_names) {
            fields[field] = "";
        }
        for (let line of this.split_text.slice(1)) {
            [line, this.current_field] = this.fieldFromLine(line);
            fields[this.current_field] += line + "\n";
        }
        for (let key in fields) {
            fields[key] = this.formatter.format(fields[key].trim(), this.note_type.includes("Cloze") && this.curly_cloze, this.highlights_to_cloze, this.filter_percent_comments, this.convert_spaces_to_html, this.html_conversion_mode).trim();
        }
        return fields;
    }
}
class InlineNote extends AbstractNote {
    static TAG_REGEXP = /Tags: (.*)/;
    static ID_REGEXP = /(?:<!--)?ID: (\d+)/;
    static TYPE_REGEXP = /\[(.*?)\]/;
    getSplitText() {
        return this.text.split(" ");
    }
    getIdentifier() {
        const result = this.text.match(InlineNote.ID_REGEXP);
        if (result) {
            this.text = this.text.slice(0, result.index).trim();
            return parseInt(result[1]);
        }
        else {
            return null;
        }
    }
    getTags() {
        const result = this.text.match(InlineNote.TAG_REGEXP);
        if (result) {
            this.text = this.text.slice(0, result.index).trim();
            return result[1].split(TAG_SEP);
        }
        else {
            return [];
        }
    }
    getNoteType() {
        const result = this.text.match(InlineNote.TYPE_REGEXP);
        this.text = this.text.slice(result.index + result[0].length);
        return result[1];
    }
    getFields() {
        let fields = {};
        for (let field of this.field_names) {
            fields[field] = "";
        }
        for (let word of this.text.split(" ")) {
            for (let field of this.field_names) {
                if (word === field + ":") {
                    this.current_field = field;
                    word = "";
                }
            }
            fields[this.current_field] += word + " ";
        }
        for (let key in fields) {
            fields[key] = this.formatter.format(fields[key].trim(), this.note_type.includes("Cloze") && this.curly_cloze, this.highlights_to_cloze, this.filter_percent_comments, this.convert_spaces_to_html, this.html_conversion_mode).trim();
        }
        return fields;
    }
}
class RegexNote {
    match;
    note_type;
    groups;
    identifier;
    tags;
    field_names;
    curly_cloze;
    highlights_to_cloze;
    formatter;
    filter_percent_comments;
    convert_spaces_to_html;
    html_conversion_mode;
    constructor(match, note_type, fields_dict, tags, id, curly_cloze, highlights_to_cloze, formatter, filter_percent_comments = false, convert_spaces_to_html = false, html_conversion_mode = "markdown") {
        this.match = match;
        this.note_type = note_type;
        this.identifier = id ? parseInt(this.match.pop()) : null;
        this.tags = tags ? this.match.pop().slice(TAG_PREFIX.length).split(TAG_SEP) : [];
        this.field_names = fields_dict[note_type];
        this.curly_cloze = curly_cloze;
        this.formatter = formatter;
        this.highlights_to_cloze = highlights_to_cloze;
        this.filter_percent_comments = filter_percent_comments;
        this.convert_spaces_to_html = convert_spaces_to_html;
        this.html_conversion_mode = html_conversion_mode;
    }
    getFields() {
        let fields = {};
        for (let field of this.field_names) {
            fields[field] = "";
        }
        for (let index in this.match.slice(1)) {
            fields[this.field_names[index]] = this.match.slice(1)[index] ? this.match.slice(1)[index] : "";
        }
        for (let key in fields) {
            fields[key] = this.formatter.format(fields[key].trim(), this.note_type.includes("Cloze") && this.curly_cloze, this.highlights_to_cloze, this.filter_percent_comments, this.convert_spaces_to_html, this.html_conversion_mode).trim();
        }
        return fields;
    }
    parse(deck, url = "", frozen_fields_dict, data, context) {
        let template = JSON.parse(JSON.stringify(data.template));
        template["modelName"] = this.note_type;
        template["fields"] = this.getFields();
        const file_link_fields = data.file_link_fields;
        if (url) {
            this.formatter.format_note_with_url(template, url, file_link_fields[this.note_type]);
        }
        if (Object.keys(frozen_fields_dict).length) {
            this.formatter.format_note_with_frozen_fields(template, frozen_fields_dict);
        }
        if (context) {
            const context_field = data.context_fields[this.note_type];
            template["fields"][context_field] += context;
        }
        if (this.note_type.includes("Cloze") && !(note_has_clozes(template))) {
            this.identifier = CLOZE_ERROR; //An error code that says "don't add this note!"
        }
        if (data.add_obs_tags) {
            for (let key in template["fields"]) {
                for (let match of template["fields"][key].matchAll(OBS_TAG_REGEXP)) {
                    this.tags.push(match[1]);
                }
                template["fields"][key] = template["fields"][key].replace(OBS_TAG_REGEXP, "");
            }
        }
        template["tags"].push(...this.tags);
        template["deckName"] = deck;
        return { note: template, identifier: this.identifier };
    }
}

async function settingToData(app, settings, fields_dict) {
    let result = {};
    //Some processing required
    result.vault_name = app.vault.getName();
    result.fields_dict = fields_dict;
    result.custom_regexps = settings.CUSTOM_REGEXPS;
    result.file_link_fields = settings.FILE_LINK_FIELDS;
    result.context_fields = settings.CONTEXT_FIELDS;
    result.folder_decks = settings.FOLDER_DECKS;
    result.folder_tags = settings.FOLDER_TAGS;
    result.template = {
        deckName: settings.Defaults.Deck,
        modelName: "",
        fields: {},
        options: {
            allowDuplicate: false,
            duplicateScope: "deck"
        },
        tags: [settings.Defaults.Tag]
    };
    result.EXISTING_IDS = await invoke('findNotes', { query: "" });
    //RegExp section
    result.FROZEN_REGEXP = new RegExp(escapeRegex(settings.Syntax["Frozen Fields Line"]) + String.raw ` - (.*?):\n((?:[^\n][\n]?)+)`, "g");
    result.DECK_REGEXP = new RegExp(String.raw `^` + escapeRegex(settings.Syntax["Target Deck Line"]) + String.raw `(?:\n|: )(.*)`, "m");
    result.TAG_REGEXP = new RegExp(String.raw `^` + escapeRegex(settings.Syntax["File Tags Line"]) + String.raw `(?:\n|: )(.*)`, "m");
    result.NOTE_REGEXP = new RegExp(String.raw `^` + escapeRegex(settings.Syntax["Begin Note"]) + String.raw `\n([\s\S]*?\n)` + escapeRegex(settings.Syntax["End Note"]), "gm");
    result.INLINE_REGEXP = new RegExp(escapeRegex(settings.Syntax["Begin Inline Note"]) + String.raw `(.*?)` + escapeRegex(settings.Syntax["End Inline Note"]), "g");
    result.EMPTY_REGEXP = new RegExp(escapeRegex(settings.Syntax["Delete Note Line"]) + ID_REGEXP_STR, "g");
    //Just a simple transfer
    result.curly_cloze = settings.Defaults.CurlyCloze;
    result.highlights_to_cloze = settings.Defaults["CurlyCloze - Highlights to Clozes"];
    result.add_file_link = settings.Defaults["Add File Link"];
    result.comment = settings.Defaults["ID Comments"];
    result.add_context = settings.Defaults["Add Context"];
    result.add_obs_tags = settings.Defaults["Add Obsidian Tags"];
    result.filter_percent_comments = settings.Defaults["Filter Percent Comments"];
    result.convert_spaces_to_html = settings.Defaults["Convert Spaces to HTML"];
    result.html_conversion_mode = settings.Defaults["HTML Conversion Mode"];
    result.ignored_file_globs = settings.IGNORED_FILE_GLOBS ?? [];
    return result;
}

function createCommonjsModule(fn, basedir, module) {
	return module = {
		path: basedir,
		exports: {},
		require: function (path, base) {
			return commonjsRequire(path, (base === undefined || base === null) ? module.path : base);
		}
	}, fn(module, module.exports), module.exports;
}

function commonjsRequire () {
	throw new Error('Dynamic requires are not currently supported by @rollup/plugin-commonjs');
}

var md5 = createCommonjsModule(function (module, exports) {
/*

TypeScript Md5
==============

Based on work by
* Joseph Myers: http://www.myersdaily.org/joseph/javascript/md5-text.html
* André Cruz: https://github.com/satazor/SparkMD5
* Raymond Hill: https://github.com/gorhill/yamd5.js

Effectively a TypeScrypt re-write of Raymond Hill JS Library

The MIT License (MIT)

Copyright (C) 2014 Raymond Hill

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.



            DO WHAT YOU WANT TO PUBLIC LICENSE
                    Version 2, December 2004

 Copyright (C) 2015 André Cruz <amdfcruz@gmail.com>

 Everyone is permitted to copy and distribute verbatim or modified
 copies of this license document, and changing it is allowed as long
 as the name is changed.

            DO WHAT YOU WANT TO PUBLIC LICENSE
   TERMS AND CONDITIONS FOR COPYING, DISTRIBUTION AND MODIFICATION

  0. You just DO WHAT YOU WANT TO.


*/
Object.defineProperty(exports, "__esModule", { value: true });
exports.Md5 = void 0;
var Md5 = /** @class */ (function () {
    function Md5() {
        this._dataLength = 0;
        this._bufferLength = 0;
        this._state = new Int32Array(4);
        this._buffer = new ArrayBuffer(68);
        this._buffer8 = new Uint8Array(this._buffer, 0, 68);
        this._buffer32 = new Uint32Array(this._buffer, 0, 17);
        this.start();
    }
    Md5.hashStr = function (str, raw) {
        if (raw === void 0) { raw = false; }
        return this.onePassHasher
            .start()
            .appendStr(str)
            .end(raw);
    };
    Md5.hashAsciiStr = function (str, raw) {
        if (raw === void 0) { raw = false; }
        return this.onePassHasher
            .start()
            .appendAsciiStr(str)
            .end(raw);
    };
    Md5._hex = function (x) {
        var hc = Md5.hexChars;
        var ho = Md5.hexOut;
        var n;
        var offset;
        var j;
        var i;
        for (i = 0; i < 4; i += 1) {
            offset = i * 8;
            n = x[i];
            for (j = 0; j < 8; j += 2) {
                ho[offset + 1 + j] = hc.charAt(n & 0x0F);
                n >>>= 4;
                ho[offset + 0 + j] = hc.charAt(n & 0x0F);
                n >>>= 4;
            }
        }
        return ho.join('');
    };
    Md5._md5cycle = function (x, k) {
        var a = x[0];
        var b = x[1];
        var c = x[2];
        var d = x[3];
        // ff()
        a += (b & c | ~b & d) + k[0] - 680876936 | 0;
        a = (a << 7 | a >>> 25) + b | 0;
        d += (a & b | ~a & c) + k[1] - 389564586 | 0;
        d = (d << 12 | d >>> 20) + a | 0;
        c += (d & a | ~d & b) + k[2] + 606105819 | 0;
        c = (c << 17 | c >>> 15) + d | 0;
        b += (c & d | ~c & a) + k[3] - 1044525330 | 0;
        b = (b << 22 | b >>> 10) + c | 0;
        a += (b & c | ~b & d) + k[4] - 176418897 | 0;
        a = (a << 7 | a >>> 25) + b | 0;
        d += (a & b | ~a & c) + k[5] + 1200080426 | 0;
        d = (d << 12 | d >>> 20) + a | 0;
        c += (d & a | ~d & b) + k[6] - 1473231341 | 0;
        c = (c << 17 | c >>> 15) + d | 0;
        b += (c & d | ~c & a) + k[7] - 45705983 | 0;
        b = (b << 22 | b >>> 10) + c | 0;
        a += (b & c | ~b & d) + k[8] + 1770035416 | 0;
        a = (a << 7 | a >>> 25) + b | 0;
        d += (a & b | ~a & c) + k[9] - 1958414417 | 0;
        d = (d << 12 | d >>> 20) + a | 0;
        c += (d & a | ~d & b) + k[10] - 42063 | 0;
        c = (c << 17 | c >>> 15) + d | 0;
        b += (c & d | ~c & a) + k[11] - 1990404162 | 0;
        b = (b << 22 | b >>> 10) + c | 0;
        a += (b & c | ~b & d) + k[12] + 1804603682 | 0;
        a = (a << 7 | a >>> 25) + b | 0;
        d += (a & b | ~a & c) + k[13] - 40341101 | 0;
        d = (d << 12 | d >>> 20) + a | 0;
        c += (d & a | ~d & b) + k[14] - 1502002290 | 0;
        c = (c << 17 | c >>> 15) + d | 0;
        b += (c & d | ~c & a) + k[15] + 1236535329 | 0;
        b = (b << 22 | b >>> 10) + c | 0;
        // gg()
        a += (b & d | c & ~d) + k[1] - 165796510 | 0;
        a = (a << 5 | a >>> 27) + b | 0;
        d += (a & c | b & ~c) + k[6] - 1069501632 | 0;
        d = (d << 9 | d >>> 23) + a | 0;
        c += (d & b | a & ~b) + k[11] + 643717713 | 0;
        c = (c << 14 | c >>> 18) + d | 0;
        b += (c & a | d & ~a) + k[0] - 373897302 | 0;
        b = (b << 20 | b >>> 12) + c | 0;
        a += (b & d | c & ~d) + k[5] - 701558691 | 0;
        a = (a << 5 | a >>> 27) + b | 0;
        d += (a & c | b & ~c) + k[10] + 38016083 | 0;
        d = (d << 9 | d >>> 23) + a | 0;
        c += (d & b | a & ~b) + k[15] - 660478335 | 0;
        c = (c << 14 | c >>> 18) + d | 0;
        b += (c & a | d & ~a) + k[4] - 405537848 | 0;
        b = (b << 20 | b >>> 12) + c | 0;
        a += (b & d | c & ~d) + k[9] + 568446438 | 0;
        a = (a << 5 | a >>> 27) + b | 0;
        d += (a & c | b & ~c) + k[14] - 1019803690 | 0;
        d = (d << 9 | d >>> 23) + a | 0;
        c += (d & b | a & ~b) + k[3] - 187363961 | 0;
        c = (c << 14 | c >>> 18) + d | 0;
        b += (c & a | d & ~a) + k[8] + 1163531501 | 0;
        b = (b << 20 | b >>> 12) + c | 0;
        a += (b & d | c & ~d) + k[13] - 1444681467 | 0;
        a = (a << 5 | a >>> 27) + b | 0;
        d += (a & c | b & ~c) + k[2] - 51403784 | 0;
        d = (d << 9 | d >>> 23) + a | 0;
        c += (d & b | a & ~b) + k[7] + 1735328473 | 0;
        c = (c << 14 | c >>> 18) + d | 0;
        b += (c & a | d & ~a) + k[12] - 1926607734 | 0;
        b = (b << 20 | b >>> 12) + c | 0;
        // hh()
        a += (b ^ c ^ d) + k[5] - 378558 | 0;
        a = (a << 4 | a >>> 28) + b | 0;
        d += (a ^ b ^ c) + k[8] - 2022574463 | 0;
        d = (d << 11 | d >>> 21) + a | 0;
        c += (d ^ a ^ b) + k[11] + 1839030562 | 0;
        c = (c << 16 | c >>> 16) + d | 0;
        b += (c ^ d ^ a) + k[14] - 35309556 | 0;
        b = (b << 23 | b >>> 9) + c | 0;
        a += (b ^ c ^ d) + k[1] - 1530992060 | 0;
        a = (a << 4 | a >>> 28) + b | 0;
        d += (a ^ b ^ c) + k[4] + 1272893353 | 0;
        d = (d << 11 | d >>> 21) + a | 0;
        c += (d ^ a ^ b) + k[7] - 155497632 | 0;
        c = (c << 16 | c >>> 16) + d | 0;
        b += (c ^ d ^ a) + k[10] - 1094730640 | 0;
        b = (b << 23 | b >>> 9) + c | 0;
        a += (b ^ c ^ d) + k[13] + 681279174 | 0;
        a = (a << 4 | a >>> 28) + b | 0;
        d += (a ^ b ^ c) + k[0] - 358537222 | 0;
        d = (d << 11 | d >>> 21) + a | 0;
        c += (d ^ a ^ b) + k[3] - 722521979 | 0;
        c = (c << 16 | c >>> 16) + d | 0;
        b += (c ^ d ^ a) + k[6] + 76029189 | 0;
        b = (b << 23 | b >>> 9) + c | 0;
        a += (b ^ c ^ d) + k[9] - 640364487 | 0;
        a = (a << 4 | a >>> 28) + b | 0;
        d += (a ^ b ^ c) + k[12] - 421815835 | 0;
        d = (d << 11 | d >>> 21) + a | 0;
        c += (d ^ a ^ b) + k[15] + 530742520 | 0;
        c = (c << 16 | c >>> 16) + d | 0;
        b += (c ^ d ^ a) + k[2] - 995338651 | 0;
        b = (b << 23 | b >>> 9) + c | 0;
        // ii()
        a += (c ^ (b | ~d)) + k[0] - 198630844 | 0;
        a = (a << 6 | a >>> 26) + b | 0;
        d += (b ^ (a | ~c)) + k[7] + 1126891415 | 0;
        d = (d << 10 | d >>> 22) + a | 0;
        c += (a ^ (d | ~b)) + k[14] - 1416354905 | 0;
        c = (c << 15 | c >>> 17) + d | 0;
        b += (d ^ (c | ~a)) + k[5] - 57434055 | 0;
        b = (b << 21 | b >>> 11) + c | 0;
        a += (c ^ (b | ~d)) + k[12] + 1700485571 | 0;
        a = (a << 6 | a >>> 26) + b | 0;
        d += (b ^ (a | ~c)) + k[3] - 1894986606 | 0;
        d = (d << 10 | d >>> 22) + a | 0;
        c += (a ^ (d | ~b)) + k[10] - 1051523 | 0;
        c = (c << 15 | c >>> 17) + d | 0;
        b += (d ^ (c | ~a)) + k[1] - 2054922799 | 0;
        b = (b << 21 | b >>> 11) + c | 0;
        a += (c ^ (b | ~d)) + k[8] + 1873313359 | 0;
        a = (a << 6 | a >>> 26) + b | 0;
        d += (b ^ (a | ~c)) + k[15] - 30611744 | 0;
        d = (d << 10 | d >>> 22) + a | 0;
        c += (a ^ (d | ~b)) + k[6] - 1560198380 | 0;
        c = (c << 15 | c >>> 17) + d | 0;
        b += (d ^ (c | ~a)) + k[13] + 1309151649 | 0;
        b = (b << 21 | b >>> 11) + c | 0;
        a += (c ^ (b | ~d)) + k[4] - 145523070 | 0;
        a = (a << 6 | a >>> 26) + b | 0;
        d += (b ^ (a | ~c)) + k[11] - 1120210379 | 0;
        d = (d << 10 | d >>> 22) + a | 0;
        c += (a ^ (d | ~b)) + k[2] + 718787259 | 0;
        c = (c << 15 | c >>> 17) + d | 0;
        b += (d ^ (c | ~a)) + k[9] - 343485551 | 0;
        b = (b << 21 | b >>> 11) + c | 0;
        x[0] = a + x[0] | 0;
        x[1] = b + x[1] | 0;
        x[2] = c + x[2] | 0;
        x[3] = d + x[3] | 0;
    };
    /**
     * Initialise buffer to be hashed
     */
    Md5.prototype.start = function () {
        this._dataLength = 0;
        this._bufferLength = 0;
        this._state.set(Md5.stateIdentity);
        return this;
    };
    // Char to code point to to array conversion:
    // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/String/charCodeAt
    // #Example.3A_Fixing_charCodeAt_to_handle_non-Basic-Multilingual-Plane_characters_if_their_presence_earlier_in_the_string_is_unknown
    /**
     * Append a UTF-8 string to the hash buffer
     * @param str String to append
     */
    Md5.prototype.appendStr = function (str) {
        var buf8 = this._buffer8;
        var buf32 = this._buffer32;
        var bufLen = this._bufferLength;
        var code;
        var i;
        for (i = 0; i < str.length; i += 1) {
            code = str.charCodeAt(i);
            if (code < 128) {
                buf8[bufLen++] = code;
            }
            else if (code < 0x800) {
                buf8[bufLen++] = (code >>> 6) + 0xC0;
                buf8[bufLen++] = code & 0x3F | 0x80;
            }
            else if (code < 0xD800 || code > 0xDBFF) {
                buf8[bufLen++] = (code >>> 12) + 0xE0;
                buf8[bufLen++] = (code >>> 6 & 0x3F) | 0x80;
                buf8[bufLen++] = (code & 0x3F) | 0x80;
            }
            else {
                code = ((code - 0xD800) * 0x400) + (str.charCodeAt(++i) - 0xDC00) + 0x10000;
                if (code > 0x10FFFF) {
                    throw new Error('Unicode standard supports code points up to U+10FFFF');
                }
                buf8[bufLen++] = (code >>> 18) + 0xF0;
                buf8[bufLen++] = (code >>> 12 & 0x3F) | 0x80;
                buf8[bufLen++] = (code >>> 6 & 0x3F) | 0x80;
                buf8[bufLen++] = (code & 0x3F) | 0x80;
            }
            if (bufLen >= 64) {
                this._dataLength += 64;
                Md5._md5cycle(this._state, buf32);
                bufLen -= 64;
                buf32[0] = buf32[16];
            }
        }
        this._bufferLength = bufLen;
        return this;
    };
    /**
     * Append an ASCII string to the hash buffer
     * @param str String to append
     */
    Md5.prototype.appendAsciiStr = function (str) {
        var buf8 = this._buffer8;
        var buf32 = this._buffer32;
        var bufLen = this._bufferLength;
        var i;
        var j = 0;
        for (;;) {
            i = Math.min(str.length - j, 64 - bufLen);
            while (i--) {
                buf8[bufLen++] = str.charCodeAt(j++);
            }
            if (bufLen < 64) {
                break;
            }
            this._dataLength += 64;
            Md5._md5cycle(this._state, buf32);
            bufLen = 0;
        }
        this._bufferLength = bufLen;
        return this;
    };
    /**
     * Append a byte array to the hash buffer
     * @param input array to append
     */
    Md5.prototype.appendByteArray = function (input) {
        var buf8 = this._buffer8;
        var buf32 = this._buffer32;
        var bufLen = this._bufferLength;
        var i;
        var j = 0;
        for (;;) {
            i = Math.min(input.length - j, 64 - bufLen);
            while (i--) {
                buf8[bufLen++] = input[j++];
            }
            if (bufLen < 64) {
                break;
            }
            this._dataLength += 64;
            Md5._md5cycle(this._state, buf32);
            bufLen = 0;
        }
        this._bufferLength = bufLen;
        return this;
    };
    /**
     * Get the state of the hash buffer
     */
    Md5.prototype.getState = function () {
        var s = this._state;
        return {
            buffer: String.fromCharCode.apply(null, Array.from(this._buffer8)),
            buflen: this._bufferLength,
            length: this._dataLength,
            state: [s[0], s[1], s[2], s[3]]
        };
    };
    /**
     * Override the current state of the hash buffer
     * @param state New hash buffer state
     */
    Md5.prototype.setState = function (state) {
        var buf = state.buffer;
        var x = state.state;
        var s = this._state;
        var i;
        this._dataLength = state.length;
        this._bufferLength = state.buflen;
        s[0] = x[0];
        s[1] = x[1];
        s[2] = x[2];
        s[3] = x[3];
        for (i = 0; i < buf.length; i += 1) {
            this._buffer8[i] = buf.charCodeAt(i);
        }
    };
    /**
     * Hash the current state of the hash buffer and return the result
     * @param raw Whether to return the value as an `Int32Array`
     */
    Md5.prototype.end = function (raw) {
        if (raw === void 0) { raw = false; }
        var bufLen = this._bufferLength;
        var buf8 = this._buffer8;
        var buf32 = this._buffer32;
        var i = (bufLen >> 2) + 1;
        this._dataLength += bufLen;
        var dataBitsLen = this._dataLength * 8;
        buf8[bufLen] = 0x80;
        buf8[bufLen + 1] = buf8[bufLen + 2] = buf8[bufLen + 3] = 0;
        buf32.set(Md5.buffer32Identity.subarray(i), i);
        if (bufLen > 55) {
            Md5._md5cycle(this._state, buf32);
            buf32.set(Md5.buffer32Identity);
        }
        // Do the final computation based on the tail and length
        // Beware that the final length may not fit in 32 bits so we take care of that
        if (dataBitsLen <= 0xFFFFFFFF) {
            buf32[14] = dataBitsLen;
        }
        else {
            var matches = dataBitsLen.toString(16).match(/(.*?)(.{0,8})$/);
            if (matches === null) {
                return;
            }
            var lo = parseInt(matches[2], 16);
            var hi = parseInt(matches[1], 16) || 0;
            buf32[14] = lo;
            buf32[15] = hi;
        }
        Md5._md5cycle(this._state, buf32);
        return raw ? this._state : Md5._hex(this._state);
    };
    // Private Static Variables
    Md5.stateIdentity = new Int32Array([1732584193, -271733879, -1732584194, 271733878]);
    Md5.buffer32Identity = new Int32Array([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    Md5.hexChars = '0123456789abcdef';
    Md5.hexOut = [];
    // Permanent instance is to use for one-call hashing
    Md5.onePassHasher = new Md5();
    return Md5;
}());
exports.Md5 = Md5;
if (Md5.hashStr('hello') !== '5d41402abc4b2a76b9719d911017c592') {
    throw new Error('Md5 self test failed.');
}

});

const HIGHLIGHT_REGEXP = /==(.*?)==/g;
// 移除不再使用的替换常量
// const MATH_REPLACE:string = "OBSTOANKIMATH"
// const INLINE_CODE_REPLACE:string = "OBSTOANKICODEINLINE"
// const DISPLAY_CODE_REPLACE:string = "OBSTOANKICODEDISPLAY"
const CLOZE_REGEXP = /(?:(?<!{){(?:c?(\d+)[:|])?(?!{))((?:[^\n][\n]?)+?)(?:(?<!})}(?!}))/g;
const IMAGE_EXTS = [".png", ".jpg", ".jpeg", ".gif", ".bmp", ".svg", ".tiff"];
const AUDIO_EXTS = [".wav", ".m4a", ".flac", ".mp3", ".wma", ".aac", ".webm"];
let cloze_unset_num = 1;
class FormatConverter {
    file_cache;
    vault_name;
    detectedMedia;
    constructor(file_cache, vault_name) {
        this.vault_name = vault_name;
        this.file_cache = file_cache;
        this.detectedMedia = new Set();
    }
    getUrlFromLink(link) {
        return "obsidian://open?vault=" + encodeURIComponent(this.vault_name) + String.raw `&file=` + encodeURIComponent(link);
    }
    format_note_with_url(note, url, field) {
        note.fields[field] += '<br><a href="' + url + '" class="obsidian-link">Obsidian</a>';
    }
    format_note_with_frozen_fields(note, frozen_fields_dict) {
        for (let field in note.fields) {
            note.fields[field] += frozen_fields_dict[note.modelName][field];
        }
    }
    filterPercentComments(text) {
        /*Filter out content wrapped in %% (percent signs)*/
        return text.replace(/%%[\s\S]*?%%/g, '');
    }
    convertSpacesToHtml(text) {
        /*Convert spaces and empty lines to HTML tags*/
        return text
            .replace(/ /g, '&nbsp;') // 将空格转换为 &nbsp;
            .replace(/\n\s*\n/g, '<br><br>') // 将空行转换为 <br><br>
            .replace(/\n/g, '<br>'); // 将单个换行符转换为 <br>
    }
    convertToFullHtml(text) {
        /*Convert Markdown to full HTML format*/
        return text
            // 处理标题
            .replace(/^### (.*$)/gim, '<h3>$1</h3>')
            .replace(/^## (.*$)/gim, '<h2>$1</h2>')
            .replace(/^# (.*$)/gim, '<h1>$1</h1>')
            // 处理粗体
            .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
            .replace(/__(.*?)__/g, '<strong>$1</strong>')
            // 处理斜体
            .replace(/\*(.*?)\*/g, '<em>$1</em>')
            .replace(/_(.*?)_/g, '<em>$1</em>')
            // 处理删除线
            .replace(/~~(.*?)~~/g, '<del>$1</del>')
            // 处理代码块
            .replace(/```([\s\S]*?)```/g, '<pre><code>$1</code></pre>')
            .replace(/`([^`]+)`/g, '<code>$1</code>')
            // 处理链接
            .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>')
            // 处理图片
            .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img src="$2" alt="$1">')
            // 处理列表
            .replace(/^\* (.*$)/gim, '<li>$1</li>')
            .replace(/^- (.*$)/gim, '<li>$1</li>')
            .replace(/^\d+\. (.*$)/gim, '<li>$1</li>')
            // 处理引用
            .replace(/^> (.*$)/gim, '<blockquote>$1</blockquote>')
            // 处理水平线
            .replace(/^---$/gim, '<hr>')
            // 处理段落（将连续的非空行包装在p标签中）
            .replace(/([^<>\n]+)(\n([^<>\n]+))*(\n|$)/g, function (match) {
            if (match.trim() && !match.startsWith('<')) {
                return '<p>' + match.trim() + '</p>';
            }
            return match;
        })
            // 处理空格和换行
            .replace(/ /g, '&nbsp;')
            .replace(/\n\s*\n/g, '<br><br>')
            .replace(/\n/g, '<br>');
    }
    obsidian_to_anki_math(note_text) {
        return note_text.replace(OBS_DISPLAY_MATH_REGEXP, "\\[$1\\]").replace(OBS_INLINE_MATH_REGEXP, "\\($1\\)");
    }
    cloze_repl(_1, match_id, match_content) {
        if (match_id == undefined) {
            let result = "{{c" + cloze_unset_num.toString() + "::" + match_content + "}}";
            cloze_unset_num += 1;
            return result;
        }
        let result = "{{c" + match_id + "::" + match_content + "}}";
        return result;
    }
    curly_to_cloze(text) {
        /*Change text in curly brackets to Anki-formatted cloze.*/
        text = text.replace(CLOZE_REGEXP, this.cloze_repl);
        cloze_unset_num = 1;
        return text;
    }
    getAndFormatMedias(note_text) {
        if (!(this.file_cache.hasOwnProperty("embeds"))) {
            return note_text;
        }
        for (let embed of this.file_cache.embeds) {
            if (note_text.includes(embed.original)) {
                this.detectedMedia.add(embed.link);
                if (AUDIO_EXTS.includes(path$1.extname(embed.link))) {
                    note_text = note_text.replace(new RegExp(escapeRegex(embed.original), "g"), "[sound:" + path$1.basename(embed.link) + "]");
                }
                else if (IMAGE_EXTS.includes(path$1.extname(embed.link))) {
                    note_text = note_text.replace(new RegExp(escapeRegex(embed.original), "g"), '![' + embed.displayText + '](' + path$1.basename(embed.link) + ')');
                }
                else {
                    console.warn("Unsupported extension: ", path$1.extname(embed.link));
                }
            }
        }
        return note_text;
    }
    formatLinks(note_text) {
        if (!(this.file_cache.hasOwnProperty("links"))) {
            return note_text;
        }
        for (let link of this.file_cache.links) {
            note_text = note_text.replace(new RegExp(escapeRegex(link.original), "g"), '[' + link.displayText + '](' + this.getUrlFromLink(link.link) + ')');
        }
        return note_text;
    }
    format(note_text, cloze, highlights_to_cloze, filter_percent_comments = false, convert_spaces_to_html = false, html_conversion_mode = "markdown") {
        // 0. 过滤%%包裹的内容（如果启用）
        if (filter_percent_comments) {
            note_text = this.filterPercentComments(note_text);
        }
        // 1. 转换数学公式（Obsidian格式 -> Anki格式）
        note_text = this.obsidian_to_anki_math(note_text);
        // 2. 处理cloze删除
        if (cloze) {
            if (highlights_to_cloze) {
                note_text = note_text.replace(HIGHLIGHT_REGEXP, "{$1}");
            }
            note_text = this.curly_to_cloze(note_text);
        }
        // 3. 处理媒体文件（图片和音频）
        note_text = this.getAndFormatMedias(note_text);
        // 4. 处理内部链接
        note_text = this.formatLinks(note_text);
        // 5. 保持高亮格式（Markdown格式）
        note_text = note_text.replace(HIGHLIGHT_REGEXP, "==$1==");
        // 6. 根据HTML转换模式处理
        if (html_conversion_mode === "html") {
            // 完整HTML转换模式
            note_text = this.convertToFullHtml(note_text);
        }
        else if (convert_spaces_to_html) {
            // Markdown模式，但转换空格和空行
            note_text = this.convertSpacesToHtml(note_text);
        }
        // 如果都不启用，保持原始格式
        // 7. 清理和返回
        return note_text.trim();
    }
}

/*Performing plugin operations on markdown file contents*/
const double_regexp = /(?:\r\n|\r|\n)((?:\r\n|\r|\n)(?:<!--)?ID: \d+)/g;
function id_to_str(identifier, inline = false, comment = false) {
    let result = "ID: " + identifier.toString();
    if (comment) {
        result = "<!--" + result + "-->";
    }
    if (inline) {
        result += " ";
    }
    else {
        result += "\n";
    }
    return result;
}
function string_insert(text, position_inserts) {
    /*Insert strings in position_inserts into text, at indices.

    position_inserts will look like:
    [(0, "hi"), (3, "hello"), (5, "beep")]*/
    let offset = 0;
    let sorted_inserts = position_inserts.sort((a, b) => a[0] - b[0]);
    for (let insertion of sorted_inserts) {
        let position = insertion[0];
        let insert_str = insertion[1];
        text = text.slice(0, position + offset) + insert_str + text.slice(position + offset);
        offset += insert_str.length;
    }
    return text;
}
function spans(pattern, text) {
    /*Return a list of span-tuples for matches of pattern in text.*/
    let output = [];
    let matches = text.matchAll(pattern);
    for (let match of matches) {
        output.push([match.index, match.index + match[0].length]);
    }
    return output;
}
function contained_in(span, spans) {
    /*Return whether span is contained in spans (+- 1 leeway)*/
    return spans.some((element) => span[0] >= element[0] - 1 && span[1] <= element[1] + 1);
}
function* findignore(pattern, text, ignore_spans) {
    let matches = text.matchAll(pattern);
    for (let match of matches) {
        if (!(contained_in([match.index, match.index + match[0].length], ignore_spans))) {
            yield match;
        }
    }
}
class AbstractFile {
    file;
    path;
    url;
    original_file;
    data;
    file_cache;
    frozen_fields_dict;
    target_deck;
    global_tags;
    notes_to_add;
    id_indexes;
    notes_to_edit;
    notes_to_delete;
    all_notes_to_add;
    note_ids;
    card_ids;
    tags;
    formatter;
    constructor(file_contents, path, url, data, file_cache) {
        this.data = data;
        this.file = file_contents;
        this.path = path;
        this.url = url;
        this.original_file = this.file;
        this.file_cache = file_cache;
        this.formatter = new FormatConverter(file_cache, this.data.vault_name);
    }
    setup_frozen_fields_dict() {
        let frozen_fields_dict = {};
        for (let note_type in this.data.fields_dict) {
            let fields = this.data.fields_dict[note_type];
            let temp_dict = {};
            for (let field of fields) {
                temp_dict[field] = "";
            }
            frozen_fields_dict[note_type] = temp_dict;
        }
        for (let match of this.file.matchAll(this.data.FROZEN_REGEXP)) {
            const [note_type, fields] = [match[1], match[2]];
            const virtual_note = note_type + "\n" + fields;
            const parsed_fields = new Note(virtual_note, this.data.fields_dict, this.data.curly_cloze, this.data.highlights_to_cloze, this.formatter, this.data.filter_percent_comments, this.data.convert_spaces_to_html, this.data.html_conversion_mode).getFields();
            frozen_fields_dict[note_type] = parsed_fields;
        }
        this.frozen_fields_dict = frozen_fields_dict;
    }
    setup_target_deck() {
        const result = this.file.match(this.data.DECK_REGEXP);
        this.target_deck = result ? result[1] : this.data.template["deckName"];
    }
    setup_global_tags() {
        const result = this.file.match(this.data.TAG_REGEXP);
        this.global_tags = result ? result[1] : "";
    }
    getHash() {
        return md5.Md5.hashStr(this.file);
    }
    scanDeletions() {
        for (let match of this.file.matchAll(this.data.EMPTY_REGEXP)) {
            this.notes_to_delete.push(parseInt(match[1]));
        }
    }
    getContextAtIndex(position) {
        let result = this.path;
        let currentContext = [];
        if (!(this.file_cache.hasOwnProperty('headings'))) {
            return result;
        }
        for (let currentHeading of this.file_cache.headings) {
            if (position < currentHeading.position.start.offset) {
                //We've gone past position now with headings, so let's return!
                break;
            }
            let insert_index = 0;
            for (let contextHeading of currentContext) {
                if (currentHeading.level > contextHeading.level) {
                    insert_index += 1;
                    continue;
                }
                break;
            }
            currentContext = currentContext.slice(0, insert_index);
            currentContext.push(currentHeading);
        }
        let heading_strs = [];
        for (let contextHeading of currentContext) {
            heading_strs.push(contextHeading.heading);
        }
        let result_arr = [result];
        result_arr.push(...heading_strs);
        return result_arr.join(" > ");
    }
    removeEmpties() {
        this.file = this.file.replace(this.data.EMPTY_REGEXP, "");
    }
    getCreateDecks() {
        let actions = [];
        for (let note of this.all_notes_to_add) {
            actions.push(createDeck(note.deckName));
        }
        return multi(actions);
    }
    getAddNotes() {
        let actions = [];
        for (let note of this.all_notes_to_add) {
            actions.push(addNote(note));
        }
        return multi(actions);
    }
    getDeleteNotes() {
        return deleteNotes(this.notes_to_delete);
    }
    getUpdateFields() {
        let actions = [];
        for (let parsed of this.notes_to_edit) {
            actions.push(updateNoteFields(parsed.identifier, parsed.note.fields));
        }
        return multi(actions);
    }
    getNoteInfo() {
        let IDs = [];
        for (let parsed of this.notes_to_edit) {
            IDs.push(parsed.identifier);
        }
        return notesInfo(IDs);
    }
    getChangeDecks() {
        return changeDeck(this.card_ids, this.target_deck);
    }
    getClearTags() {
        let IDs = [];
        for (let parsed of this.notes_to_edit) {
            IDs.push(parsed.identifier);
        }
        return removeTags(IDs, this.tags.join(" "));
    }
    getAddTags() {
        let actions = [];
        for (let parsed of this.notes_to_edit) {
            actions.push(addTags([parsed.identifier], parsed.note.tags.join(" ") + " " + this.global_tags));
        }
        return multi(actions);
    }
}
class AllFile extends AbstractFile {
    ignore_spans;
    custom_regexps;
    inline_notes_to_add;
    inline_id_indexes;
    regex_notes_to_add;
    regex_id_indexes;
    constructor(file_contents, path, url, data, file_cache) {
        super(file_contents, path, url, data, file_cache);
        this.custom_regexps = data.custom_regexps;
    }
    add_spans_to_ignore() {
        this.ignore_spans = [];
        this.ignore_spans.push(...spans(this.data.FROZEN_REGEXP, this.file));
        const deck_result = this.file.match(this.data.DECK_REGEXP);
        if (deck_result) {
            this.ignore_spans.push([deck_result.index, deck_result.index + deck_result[0].length]);
        }
        const tag_result = this.file.match(this.data.TAG_REGEXP);
        if (tag_result) {
            this.ignore_spans.push([tag_result.index, tag_result.index + tag_result[0].length]);
        }
        this.ignore_spans.push(...spans(this.data.NOTE_REGEXP, this.file));
        this.ignore_spans.push(...spans(this.data.INLINE_REGEXP, this.file));
        this.ignore_spans.push(...spans(OBS_INLINE_MATH_REGEXP, this.file));
        this.ignore_spans.push(...spans(OBS_DISPLAY_MATH_REGEXP, this.file));
        this.ignore_spans.push(...spans(OBS_CODE_REGEXP, this.file));
        this.ignore_spans.push(...spans(OBS_DISPLAY_CODE_REGEXP, this.file));
    }
    setupScan() {
        this.setup_frozen_fields_dict();
        this.setup_target_deck();
        this.setup_global_tags();
        this.add_spans_to_ignore();
        this.notes_to_add = [];
        this.inline_notes_to_add = [];
        this.regex_notes_to_add = [];
        this.id_indexes = [];
        this.inline_id_indexes = [];
        this.regex_id_indexes = [];
        this.notes_to_edit = [];
        this.notes_to_delete = [];
    }
    scanNotes() {
        for (let note_match of this.file.matchAll(this.data.NOTE_REGEXP)) {
            let [note, position] = [note_match[1], note_match.index + note_match[0].indexOf(note_match[1]) + note_match[1].length];
            // That second thing essentially gets the index of the end of the first capture group.
            let parsed = new Note(note, this.data.fields_dict, this.data.curly_cloze, this.data.highlights_to_cloze, this.formatter, this.data.filter_percent_comments, this.data.convert_spaces_to_html, this.data.html_conversion_mode).parse(this.target_deck, this.url, this.frozen_fields_dict, this.data, this.data.add_context ? this.getContextAtIndex(note_match.index) : "");
            if (parsed.identifier == null) {
                // Need to make sure global_tags get added
                parsed.note.tags.push(...this.global_tags.split(TAG_SEP));
                this.notes_to_add.push(parsed.note);
                this.id_indexes.push(position);
            }
            else if (!this.data.EXISTING_IDS.includes(parsed.identifier)) {
                if (parsed.identifier == CLOZE_ERROR) {
                    continue;
                }
                // Need to show an error otherwise
                else if (parsed.identifier == NOTE_TYPE_ERROR) {
                    console.warn("Did not recognise note type ", parsed.note.modelName, " in file ", this.path);
                }
                else {
                    console.warn("Note with id", parsed.identifier, " in file ", this.path, " does not exist in Anki!");
                }
            }
            else {
                this.notes_to_edit.push(parsed);
            }
        }
    }
    scanInlineNotes() {
        for (let note_match of this.file.matchAll(this.data.INLINE_REGEXP)) {
            let [note, position] = [note_match[1], note_match.index + note_match[0].indexOf(note_match[1]) + note_match[1].length];
            // That second thing essentially gets the index of the end of the first capture group.
            let parsed = new InlineNote(note, this.data.fields_dict, this.data.curly_cloze, this.data.highlights_to_cloze, this.formatter, this.data.filter_percent_comments, this.data.convert_spaces_to_html, this.data.html_conversion_mode).parse(this.target_deck, this.url, this.frozen_fields_dict, this.data, this.data.add_context ? this.getContextAtIndex(note_match.index) : "");
            if (parsed.identifier == null) {
                // Need to make sure global_tags get added
                parsed.note.tags.push(...this.global_tags.split(TAG_SEP));
                this.inline_notes_to_add.push(parsed.note);
                this.inline_id_indexes.push(position);
            }
            else if (!this.data.EXISTING_IDS.includes(parsed.identifier)) {
                // Need to show an error
                if (parsed.identifier == CLOZE_ERROR) {
                    continue;
                }
                console.warn("Note with id", parsed.identifier, " in file ", this.path, " does not exist in Anki!");
            }
            else {
                this.notes_to_edit.push(parsed);
            }
        }
    }
    search(note_type, regexp_str) {
        //Search the file for regex matches
        //ignoring matches inside ignore_spans,
        //and adding any matches to ignore_spans.
        for (let search_id of [true, false]) {
            for (let search_tags of [true, false]) {
                let id_str = search_id ? ID_REGEXP_STR : "";
                let tag_str = search_tags ? TAG_REGEXP_STR : "";
                let regexp = new RegExp(regexp_str + tag_str + id_str, 'gm');
                for (let match of findignore(regexp, this.file, this.ignore_spans)) {
                    this.ignore_spans.push([match.index, match.index + match[0].length]);
                    const parsed = new RegexNote(match, note_type, this.data.fields_dict, search_tags, search_id, this.data.curly_cloze, this.data.highlights_to_cloze, this.formatter, this.data.filter_percent_comments, this.data.convert_spaces_to_html, this.data.html_conversion_mode).parse(this.target_deck, this.url, this.frozen_fields_dict, this.data, this.data.add_context ? this.getContextAtIndex(match.index) : "");
                    if (search_id) {
                        if (!(this.data.EXISTING_IDS.includes(parsed.identifier))) {
                            if (parsed.identifier == CLOZE_ERROR) {
                                // This means it wasn't actually a note! So we should remove it from ignore_spans
                                this.ignore_spans.pop();
                                continue;
                            }
                            console.warn("Note with id", parsed.identifier, " in file ", this.path, " does not exist in Anki!");
                        }
                        else {
                            this.notes_to_edit.push(parsed);
                        }
                    }
                    else {
                        if (parsed.identifier == CLOZE_ERROR) {
                            // This means it wasn't actually a note! So we should remove it from ignore_spans
                            this.ignore_spans.pop();
                            continue;
                        }
                        parsed.note.tags.push(...this.global_tags.split(TAG_SEP));
                        this.regex_notes_to_add.push(parsed.note);
                        this.regex_id_indexes.push(match.index + match[0].length);
                    }
                }
            }
        }
    }
    scanFile() {
        this.setupScan();
        this.scanNotes();
        this.scanInlineNotes();
        for (let note_type in this.custom_regexps) {
            const regexp_str = this.custom_regexps[note_type];
            if (regexp_str) {
                this.search(note_type, regexp_str);
            }
        }
        this.all_notes_to_add = this.notes_to_add.concat(this.inline_notes_to_add).concat(this.regex_notes_to_add);
        this.scanDeletions();
    }
    fix_newline_ids() {
        this.file = this.file.replace(double_regexp, "$1");
    }
    writeIDs() {
        let normal_inserts = [];
        this.id_indexes.forEach((id_position, index) => {
            const identifier = this.note_ids[index];
            if (identifier) {
                normal_inserts.push([id_position, id_to_str(identifier, false, this.data.comment)]);
            }
        });
        let inline_inserts = [];
        this.inline_id_indexes.forEach((id_position, index) => {
            const identifier = this.note_ids[index + this.notes_to_add.length]; //Since regular then inline
            if (identifier) {
                inline_inserts.push([id_position, id_to_str(identifier, true, this.data.comment)]);
            }
        });
        let regex_inserts = [];
        this.regex_id_indexes.forEach((id_position, index) => {
            const identifier = this.note_ids[index + this.notes_to_add.length + this.inline_notes_to_add.length]; // Since regular then inline then regex
            if (identifier) {
                regex_inserts.push([id_position, "\n" + id_to_str(identifier, false, this.data.comment)]);
            }
        });
        this.file = string_insert(this.file, normal_inserts.concat(inline_inserts).concat(regex_inserts));
        this.fix_newline_ids();
    }
}

var balancedMatch = balanced;
function balanced(a, b, str) {
  if (a instanceof RegExp) a = maybeMatch(a, str);
  if (b instanceof RegExp) b = maybeMatch(b, str);

  var r = range(a, b, str);

  return r && {
    start: r[0],
    end: r[1],
    pre: str.slice(0, r[0]),
    body: str.slice(r[0] + a.length, r[1]),
    post: str.slice(r[1] + b.length)
  };
}

function maybeMatch(reg, str) {
  var m = str.match(reg);
  return m ? m[0] : null;
}

balanced.range = range;
function range(a, b, str) {
  var begs, beg, left, right, result;
  var ai = str.indexOf(a);
  var bi = str.indexOf(b, ai + 1);
  var i = ai;

  if (ai >= 0 && bi > 0) {
    if(a===b) {
      return [ai, bi];
    }
    begs = [];
    left = str.length;

    while (i >= 0 && !result) {
      if (i == ai) {
        begs.push(i);
        ai = str.indexOf(a, i + 1);
      } else if (begs.length == 1) {
        result = [ begs.pop(), bi ];
      } else {
        beg = begs.pop();
        if (beg < left) {
          left = beg;
          right = bi;
        }

        bi = str.indexOf(b, i + 1);
      }

      i = ai < bi && ai >= 0 ? ai : bi;
    }

    if (begs.length) {
      result = [ left, right ];
    }
  }

  return result;
}

var braceExpansion = expandTop;

var escSlash = '\0SLASH'+Math.random()+'\0';
var escOpen = '\0OPEN'+Math.random()+'\0';
var escClose = '\0CLOSE'+Math.random()+'\0';
var escComma = '\0COMMA'+Math.random()+'\0';
var escPeriod = '\0PERIOD'+Math.random()+'\0';

function numeric(str) {
  return parseInt(str, 10) == str
    ? parseInt(str, 10)
    : str.charCodeAt(0);
}

function escapeBraces(str) {
  return str.split('\\\\').join(escSlash)
            .split('\\{').join(escOpen)
            .split('\\}').join(escClose)
            .split('\\,').join(escComma)
            .split('\\.').join(escPeriod);
}

function unescapeBraces(str) {
  return str.split(escSlash).join('\\')
            .split(escOpen).join('{')
            .split(escClose).join('}')
            .split(escComma).join(',')
            .split(escPeriod).join('.');
}


// Basically just str.split(","), but handling cases
// where we have nested braced sections, which should be
// treated as individual members, like {a,{b,c},d}
function parseCommaParts(str) {
  if (!str)
    return [''];

  var parts = [];
  var m = balancedMatch('{', '}', str);

  if (!m)
    return str.split(',');

  var pre = m.pre;
  var body = m.body;
  var post = m.post;
  var p = pre.split(',');

  p[p.length-1] += '{' + body + '}';
  var postParts = parseCommaParts(post);
  if (post.length) {
    p[p.length-1] += postParts.shift();
    p.push.apply(p, postParts);
  }

  parts.push.apply(parts, p);

  return parts;
}

function expandTop(str) {
  if (!str)
    return [];

  // I don't know why Bash 4.3 does this, but it does.
  // Anything starting with {} will have the first two bytes preserved
  // but *only* at the top level, so {},a}b will not expand to anything,
  // but a{},b}c will be expanded to [a}c,abc].
  // One could argue that this is a bug in Bash, but since the goal of
  // this module is to match Bash's rules, we escape a leading {}
  if (str.substr(0, 2) === '{}') {
    str = '\\{\\}' + str.substr(2);
  }

  return expand(escapeBraces(str), true).map(unescapeBraces);
}

function embrace(str) {
  return '{' + str + '}';
}
function isPadded(el) {
  return /^-?0\d/.test(el);
}

function lte(i, y) {
  return i <= y;
}
function gte(i, y) {
  return i >= y;
}

function expand(str, isTop) {
  var expansions = [];

  var m = balancedMatch('{', '}', str);
  if (!m) return [str];

  // no need to expand pre, since it is guaranteed to be free of brace-sets
  var pre = m.pre;
  var post = m.post.length
    ? expand(m.post, false)
    : [''];

  if (/\$$/.test(m.pre)) {    
    for (var k = 0; k < post.length; k++) {
      var expansion = pre+ '{' + m.body + '}' + post[k];
      expansions.push(expansion);
    }
  } else {
    var isNumericSequence = /^-?\d+\.\.-?\d+(?:\.\.-?\d+)?$/.test(m.body);
    var isAlphaSequence = /^[a-zA-Z]\.\.[a-zA-Z](?:\.\.-?\d+)?$/.test(m.body);
    var isSequence = isNumericSequence || isAlphaSequence;
    var isOptions = m.body.indexOf(',') >= 0;
    if (!isSequence && !isOptions) {
      // {a},b}
      if (m.post.match(/,.*\}/)) {
        str = m.pre + '{' + m.body + escClose + m.post;
        return expand(str);
      }
      return [str];
    }

    var n;
    if (isSequence) {
      n = m.body.split(/\.\./);
    } else {
      n = parseCommaParts(m.body);
      if (n.length === 1) {
        // x{{a,b}}y ==> x{a}y x{b}y
        n = expand(n[0], false).map(embrace);
        if (n.length === 1) {
          return post.map(function(p) {
            return m.pre + n[0] + p;
          });
        }
      }
    }

    // at this point, n is the parts, and we know it's not a comma set
    // with a single entry.
    var N;

    if (isSequence) {
      var x = numeric(n[0]);
      var y = numeric(n[1]);
      var width = Math.max(n[0].length, n[1].length);
      var incr = n.length == 3
        ? Math.abs(numeric(n[2]))
        : 1;
      var test = lte;
      var reverse = y < x;
      if (reverse) {
        incr *= -1;
        test = gte;
      }
      var pad = n.some(isPadded);

      N = [];

      for (var i = x; test(i, y); i += incr) {
        var c;
        if (isAlphaSequence) {
          c = String.fromCharCode(i);
          if (c === '\\')
            c = '';
        } else {
          c = String(i);
          if (pad) {
            var need = width - c.length;
            if (need > 0) {
              var z = new Array(need + 1).join('0');
              if (i < 0)
                c = '-' + z + c.slice(1);
              else
                c = z + c;
            }
          }
        }
        N.push(c);
      }
    } else {
      N = [];

      for (var j = 0; j < n.length; j++) {
        N.push.apply(N, expand(n[j], false));
      }
    }

    for (var j = 0; j < N.length; j++) {
      for (var k = 0; k < post.length; k++) {
        var expansion = pre + N[j] + post[k];
        if (!isTop || isSequence || expansion)
          expansions.push(expansion);
      }
    }
  }

  return expansions;
}

const MAX_PATTERN_LENGTH = 1024 * 64;
const assertValidPattern = (pattern) => {
    if (typeof pattern !== 'string') {
        throw new TypeError('invalid pattern');
    }
    if (pattern.length > MAX_PATTERN_LENGTH) {
        throw new TypeError('pattern is too long');
    }
};

// translate the various posix character classes into unicode properties
// this works across all unicode locales
// { <posix class>: [<translation>, /u flag required, negated]
const posixClasses = {
    '[:alnum:]': ['\\p{L}\\p{Nl}\\p{Nd}', true],
    '[:alpha:]': ['\\p{L}\\p{Nl}', true],
    '[:ascii:]': ['\\x' + '00-\\x' + '7f', false],
    '[:blank:]': ['\\p{Zs}\\t', true],
    '[:cntrl:]': ['\\p{Cc}', true],
    '[:digit:]': ['\\p{Nd}', true],
    '[:graph:]': ['\\p{Z}\\p{C}', true, true],
    '[:lower:]': ['\\p{Ll}', true],
    '[:print:]': ['\\p{C}', true],
    '[:punct:]': ['\\p{P}', true],
    '[:space:]': ['\\p{Z}\\t\\r\\n\\v\\f', true],
    '[:upper:]': ['\\p{Lu}', true],
    '[:word:]': ['\\p{L}\\p{Nl}\\p{Nd}\\p{Pc}', true],
    '[:xdigit:]': ['A-Fa-f0-9', false],
};
// only need to escape a few things inside of brace expressions
// escapes: [ \ ] -
const braceEscape = (s) => s.replace(/[[\]\\-]/g, '\\$&');
// escape all regexp magic characters
const regexpEscape = (s) => s.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
// everything has already been escaped, we just have to join
const rangesToString = (ranges) => ranges.join('');
// takes a glob string at a posix brace expression, and returns
// an equivalent regular expression source, and boolean indicating
// whether the /u flag needs to be applied, and the number of chars
// consumed to parse the character class.
// This also removes out of order ranges, and returns ($.) if the
// entire class just no good.
const parseClass = (glob, position) => {
    const pos = position;
    /* c8 ignore start */
    if (glob.charAt(pos) !== '[') {
        throw new Error('not in a brace expression');
    }
    /* c8 ignore stop */
    const ranges = [];
    const negs = [];
    let i = pos + 1;
    let sawStart = false;
    let uflag = false;
    let escaping = false;
    let negate = false;
    let endPos = pos;
    let rangeStart = '';
    WHILE: while (i < glob.length) {
        const c = glob.charAt(i);
        if ((c === '!' || c === '^') && i === pos + 1) {
            negate = true;
            i++;
            continue;
        }
        if (c === ']' && sawStart && !escaping) {
            endPos = i + 1;
            break;
        }
        sawStart = true;
        if (c === '\\') {
            if (!escaping) {
                escaping = true;
                i++;
                continue;
            }
            // escaped \ char, fall through and treat like normal char
        }
        if (c === '[' && !escaping) {
            // either a posix class, a collation equivalent, or just a [
            for (const [cls, [unip, u, neg]] of Object.entries(posixClasses)) {
                if (glob.startsWith(cls, i)) {
                    // invalid, [a-[] is fine, but not [a-[:alpha]]
                    if (rangeStart) {
                        return ['$.', false, glob.length - pos, true];
                    }
                    i += cls.length;
                    if (neg)
                        negs.push(unip);
                    else
                        ranges.push(unip);
                    uflag = uflag || u;
                    continue WHILE;
                }
            }
        }
        // now it's just a normal character, effectively
        escaping = false;
        if (rangeStart) {
            // throw this range away if it's not valid, but others
            // can still match.
            if (c > rangeStart) {
                ranges.push(braceEscape(rangeStart) + '-' + braceEscape(c));
            }
            else if (c === rangeStart) {
                ranges.push(braceEscape(c));
            }
            rangeStart = '';
            i++;
            continue;
        }
        // now might be the start of a range.
        // can be either c-d or c-] or c<more...>] or c] at this point
        if (glob.startsWith('-]', i + 1)) {
            ranges.push(braceEscape(c + '-'));
            i += 2;
            continue;
        }
        if (glob.startsWith('-', i + 1)) {
            rangeStart = c;
            i += 2;
            continue;
        }
        // not the start of a range, just a single character
        ranges.push(braceEscape(c));
        i++;
    }
    if (endPos < i) {
        // didn't see the end of the class, not a valid class,
        // but might still be valid as a literal match.
        return ['', false, 0, false];
    }
    // if we got no ranges and no negates, then we have a range that
    // cannot possibly match anything, and that poisons the whole glob
    if (!ranges.length && !negs.length) {
        return ['$.', false, glob.length - pos, true];
    }
    // if we got one positive range, and it's a single character, then that's
    // not actually a magic pattern, it's just that one literal character.
    // we should not treat that as "magic", we should just return the literal
    // character. [_] is a perfectly valid way to escape glob magic chars.
    if (negs.length === 0 &&
        ranges.length === 1 &&
        /^\\?.$/.test(ranges[0]) &&
        !negate) {
        const r = ranges[0].length === 2 ? ranges[0].slice(-1) : ranges[0];
        return [regexpEscape(r), false, endPos - pos, false];
    }
    const sranges = '[' + (negate ? '^' : '') + rangesToString(ranges) + ']';
    const snegs = '[' + (negate ? '' : '^') + rangesToString(negs) + ']';
    const comb = ranges.length && negs.length
        ? '(' + sranges + '|' + snegs + ')'
        : ranges.length
            ? sranges
            : snegs;
    return [comb, uflag, endPos - pos, true];
};

/**
 * Un-escape a string that has been escaped with {@link escape}.
 *
 * If the {@link windowsPathsNoEscape} option is used, then square-brace
 * escapes are removed, but not backslash escapes.  For example, it will turn
 * the string `'[*]'` into `*`, but it will not turn `'\\*'` into `'*'`,
 * becuase `\` is a path separator in `windowsPathsNoEscape` mode.
 *
 * When `windowsPathsNoEscape` is not set, then both brace escapes and
 * backslash escapes are removed.
 *
 * Slashes (and backslashes in `windowsPathsNoEscape` mode) cannot be escaped
 * or unescaped.
 */
const unescape = (s, { windowsPathsNoEscape = false, } = {}) => {
    return windowsPathsNoEscape
        ? s.replace(/\[([^\/\\])\]/g, '$1')
        : s.replace(/((?!\\).|^)\[([^\/\\])\]/g, '$1$2').replace(/\\([^\/])/g, '$1');
};

// parse a single path portion
const types = new Set(['!', '?', '+', '*', '@']);
const isExtglobType = (c) => types.has(c);
// Patterns that get prepended to bind to the start of either the
// entire string, or just a single path portion, to prevent dots
// and/or traversal patterns, when needed.
// Exts don't need the ^ or / bit, because the root binds that already.
const startNoTraversal = '(?!(?:^|/)\\.\\.?(?:$|/))';
const startNoDot = '(?!\\.)';
// characters that indicate a start of pattern needs the "no dots" bit,
// because a dot *might* be matched. ( is not in the list, because in
// the case of a child extglob, it will handle the prevention itself.
const addPatternStart = new Set(['[', '.']);
// cases where traversal is A-OK, no dot prevention needed
const justDots = new Set(['..', '.']);
const reSpecials = new Set('().*{}+?[]^$\\!');
const regExpEscape$1 = (s) => s.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
// any single thing other than /
const qmark$1 = '[^/]';
// * => any number of characters
const star$1 = qmark$1 + '*?';
// use + when we need to ensure that *something* matches, because the * is
// the only thing in the path portion.
const starNoEmpty = qmark$1 + '+?';
// remove the \ chars that we added if we end up doing a nonmagic compare
// const deslash = (s: string) => s.replace(/\\(.)/g, '$1')
class AST {
    type;
    #root;
    #hasMagic;
    #uflag = false;
    #parts = [];
    #parent;
    #parentIndex;
    #negs;
    #filledNegs = false;
    #options;
    #toString;
    // set to true if it's an extglob with no children
    // (which really means one child of '')
    #emptyExt = false;
    constructor(type, parent, options = {}) {
        this.type = type;
        // extglobs are inherently magical
        if (type)
            this.#hasMagic = true;
        this.#parent = parent;
        this.#root = this.#parent ? this.#parent.#root : this;
        this.#options = this.#root === this ? options : this.#root.#options;
        this.#negs = this.#root === this ? [] : this.#root.#negs;
        if (type === '!' && !this.#root.#filledNegs)
            this.#negs.push(this);
        this.#parentIndex = this.#parent ? this.#parent.#parts.length : 0;
    }
    get hasMagic() {
        /* c8 ignore start */
        if (this.#hasMagic !== undefined)
            return this.#hasMagic;
        /* c8 ignore stop */
        for (const p of this.#parts) {
            if (typeof p === 'string')
                continue;
            if (p.type || p.hasMagic)
                return (this.#hasMagic = true);
        }
        // note: will be undefined until we generate the regexp src and find out
        return this.#hasMagic;
    }
    // reconstructs the pattern
    toString() {
        if (this.#toString !== undefined)
            return this.#toString;
        if (!this.type) {
            return (this.#toString = this.#parts.map(p => String(p)).join(''));
        }
        else {
            return (this.#toString =
                this.type + '(' + this.#parts.map(p => String(p)).join('|') + ')');
        }
    }
    #fillNegs() {
        /* c8 ignore start */
        if (this !== this.#root)
            throw new Error('should only call on root');
        if (this.#filledNegs)
            return this;
        /* c8 ignore stop */
        // call toString() once to fill this out
        this.toString();
        this.#filledNegs = true;
        let n;
        while ((n = this.#negs.pop())) {
            if (n.type !== '!')
                continue;
            // walk up the tree, appending everthing that comes AFTER parentIndex
            let p = n;
            let pp = p.#parent;
            while (pp) {
                for (let i = p.#parentIndex + 1; !pp.type && i < pp.#parts.length; i++) {
                    for (const part of n.#parts) {
                        /* c8 ignore start */
                        if (typeof part === 'string') {
                            throw new Error('string part in extglob AST??');
                        }
                        /* c8 ignore stop */
                        part.copyIn(pp.#parts[i]);
                    }
                }
                p = pp;
                pp = p.#parent;
            }
        }
        return this;
    }
    push(...parts) {
        for (const p of parts) {
            if (p === '')
                continue;
            /* c8 ignore start */
            if (typeof p !== 'string' && !(p instanceof AST && p.#parent === this)) {
                throw new Error('invalid part: ' + p);
            }
            /* c8 ignore stop */
            this.#parts.push(p);
        }
    }
    toJSON() {
        const ret = this.type === null
            ? this.#parts.slice().map(p => (typeof p === 'string' ? p : p.toJSON()))
            : [this.type, ...this.#parts.map(p => p.toJSON())];
        if (this.isStart() && !this.type)
            ret.unshift([]);
        if (this.isEnd() &&
            (this === this.#root ||
                (this.#root.#filledNegs && this.#parent?.type === '!'))) {
            ret.push({});
        }
        return ret;
    }
    isStart() {
        if (this.#root === this)
            return true;
        // if (this.type) return !!this.#parent?.isStart()
        if (!this.#parent?.isStart())
            return false;
        if (this.#parentIndex === 0)
            return true;
        // if everything AHEAD of this is a negation, then it's still the "start"
        const p = this.#parent;
        for (let i = 0; i < this.#parentIndex; i++) {
            const pp = p.#parts[i];
            if (!(pp instanceof AST && pp.type === '!')) {
                return false;
            }
        }
        return true;
    }
    isEnd() {
        if (this.#root === this)
            return true;
        if (this.#parent?.type === '!')
            return true;
        if (!this.#parent?.isEnd())
            return false;
        if (!this.type)
            return this.#parent?.isEnd();
        // if not root, it'll always have a parent
        /* c8 ignore start */
        const pl = this.#parent ? this.#parent.#parts.length : 0;
        /* c8 ignore stop */
        return this.#parentIndex === pl - 1;
    }
    copyIn(part) {
        if (typeof part === 'string')
            this.push(part);
        else
            this.push(part.clone(this));
    }
    clone(parent) {
        const c = new AST(this.type, parent);
        for (const p of this.#parts) {
            c.copyIn(p);
        }
        return c;
    }
    static #parseAST(str, ast, pos, opt) {
        let escaping = false;
        let inBrace = false;
        let braceStart = -1;
        let braceNeg = false;
        if (ast.type === null) {
            // outside of a extglob, append until we find a start
            let i = pos;
            let acc = '';
            while (i < str.length) {
                const c = str.charAt(i++);
                // still accumulate escapes at this point, but we do ignore
                // starts that are escaped
                if (escaping || c === '\\') {
                    escaping = !escaping;
                    acc += c;
                    continue;
                }
                if (inBrace) {
                    if (i === braceStart + 1) {
                        if (c === '^' || c === '!') {
                            braceNeg = true;
                        }
                    }
                    else if (c === ']' && !(i === braceStart + 2 && braceNeg)) {
                        inBrace = false;
                    }
                    acc += c;
                    continue;
                }
                else if (c === '[') {
                    inBrace = true;
                    braceStart = i;
                    braceNeg = false;
                    acc += c;
                    continue;
                }
                if (!opt.noext && isExtglobType(c) && str.charAt(i) === '(') {
                    ast.push(acc);
                    acc = '';
                    const ext = new AST(c, ast);
                    i = AST.#parseAST(str, ext, i, opt);
                    ast.push(ext);
                    continue;
                }
                acc += c;
            }
            ast.push(acc);
            return i;
        }
        // some kind of extglob, pos is at the (
        // find the next | or )
        let i = pos + 1;
        let part = new AST(null, ast);
        const parts = [];
        let acc = '';
        while (i < str.length) {
            const c = str.charAt(i++);
            // still accumulate escapes at this point, but we do ignore
            // starts that are escaped
            if (escaping || c === '\\') {
                escaping = !escaping;
                acc += c;
                continue;
            }
            if (inBrace) {
                if (i === braceStart + 1) {
                    if (c === '^' || c === '!') {
                        braceNeg = true;
                    }
                }
                else if (c === ']' && !(i === braceStart + 2 && braceNeg)) {
                    inBrace = false;
                }
                acc += c;
                continue;
            }
            else if (c === '[') {
                inBrace = true;
                braceStart = i;
                braceNeg = false;
                acc += c;
                continue;
            }
            if (isExtglobType(c) && str.charAt(i) === '(') {
                part.push(acc);
                acc = '';
                const ext = new AST(c, part);
                part.push(ext);
                i = AST.#parseAST(str, ext, i, opt);
                continue;
            }
            if (c === '|') {
                part.push(acc);
                acc = '';
                parts.push(part);
                part = new AST(null, ast);
                continue;
            }
            if (c === ')') {
                if (acc === '' && ast.#parts.length === 0) {
                    ast.#emptyExt = true;
                }
                part.push(acc);
                acc = '';
                ast.push(...parts, part);
                return i;
            }
            acc += c;
        }
        // unfinished extglob
        // if we got here, it was a malformed extglob! not an extglob, but
        // maybe something else in there.
        ast.type = null;
        ast.#hasMagic = undefined;
        ast.#parts = [str.substring(pos - 1)];
        return i;
    }
    static fromGlob(pattern, options = {}) {
        const ast = new AST(null, undefined, options);
        AST.#parseAST(pattern, ast, 0, options);
        return ast;
    }
    // returns the regular expression if there's magic, or the unescaped
    // string if not.
    toMMPattern() {
        // should only be called on root
        /* c8 ignore start */
        if (this !== this.#root)
            return this.#root.toMMPattern();
        /* c8 ignore stop */
        const glob = this.toString();
        const [re, body, hasMagic, uflag] = this.toRegExpSource();
        // if we're in nocase mode, and not nocaseMagicOnly, then we do
        // still need a regular expression if we have to case-insensitively
        // match capital/lowercase characters.
        const anyMagic = hasMagic ||
            this.#hasMagic ||
            (this.#options.nocase &&
                !this.#options.nocaseMagicOnly &&
                glob.toUpperCase() !== glob.toLowerCase());
        if (!anyMagic) {
            return body;
        }
        const flags = (this.#options.nocase ? 'i' : '') + (uflag ? 'u' : '');
        return Object.assign(new RegExp(`^${re}$`, flags), {
            _src: re,
            _glob: glob,
        });
    }
    // returns the string match, the regexp source, whether there's magic
    // in the regexp (so a regular expression is required) and whether or
    // not the uflag is needed for the regular expression (for posix classes)
    // TODO: instead of injecting the start/end at this point, just return
    // the BODY of the regexp, along with the start/end portions suitable
    // for binding the start/end in either a joined full-path makeRe context
    // (where we bind to (^|/), or a standalone matchPart context (where
    // we bind to ^, and not /).  Otherwise slashes get duped!
    //
    // In part-matching mode, the start is:
    // - if not isStart: nothing
    // - if traversal possible, but not allowed: ^(?!\.\.?$)
    // - if dots allowed or not possible: ^
    // - if dots possible and not allowed: ^(?!\.)
    // end is:
    // - if not isEnd(): nothing
    // - else: $
    //
    // In full-path matching mode, we put the slash at the START of the
    // pattern, so start is:
    // - if first pattern: same as part-matching mode
    // - if not isStart(): nothing
    // - if traversal possible, but not allowed: /(?!\.\.?(?:$|/))
    // - if dots allowed or not possible: /
    // - if dots possible and not allowed: /(?!\.)
    // end is:
    // - if last pattern, same as part-matching mode
    // - else nothing
    //
    // Always put the (?:$|/) on negated tails, though, because that has to be
    // there to bind the end of the negated pattern portion, and it's easier to
    // just stick it in now rather than try to inject it later in the middle of
    // the pattern.
    //
    // We can just always return the same end, and leave it up to the caller
    // to know whether it's going to be used joined or in parts.
    // And, if the start is adjusted slightly, can do the same there:
    // - if not isStart: nothing
    // - if traversal possible, but not allowed: (?:/|^)(?!\.\.?$)
    // - if dots allowed or not possible: (?:/|^)
    // - if dots possible and not allowed: (?:/|^)(?!\.)
    //
    // But it's better to have a simpler binding without a conditional, for
    // performance, so probably better to return both start options.
    //
    // Then the caller just ignores the end if it's not the first pattern,
    // and the start always gets applied.
    //
    // But that's always going to be $ if it's the ending pattern, or nothing,
    // so the caller can just attach $ at the end of the pattern when building.
    //
    // So the todo is:
    // - better detect what kind of start is needed
    // - return both flavors of starting pattern
    // - attach $ at the end of the pattern when creating the actual RegExp
    //
    // Ah, but wait, no, that all only applies to the root when the first pattern
    // is not an extglob. If the first pattern IS an extglob, then we need all
    // that dot prevention biz to live in the extglob portions, because eg
    // +(*|.x*) can match .xy but not .yx.
    //
    // So, return the two flavors if it's #root and the first child is not an
    // AST, otherwise leave it to the child AST to handle it, and there,
    // use the (?:^|/) style of start binding.
    //
    // Even simplified further:
    // - Since the start for a join is eg /(?!\.) and the start for a part
    // is ^(?!\.), we can just prepend (?!\.) to the pattern (either root
    // or start or whatever) and prepend ^ or / at the Regexp construction.
    toRegExpSource(allowDot) {
        const dot = allowDot ?? !!this.#options.dot;
        if (this.#root === this)
            this.#fillNegs();
        if (!this.type) {
            const noEmpty = this.isStart() && this.isEnd();
            const src = this.#parts
                .map(p => {
                const [re, _, hasMagic, uflag] = typeof p === 'string'
                    ? AST.#parseGlob(p, this.#hasMagic, noEmpty)
                    : p.toRegExpSource(allowDot);
                this.#hasMagic = this.#hasMagic || hasMagic;
                this.#uflag = this.#uflag || uflag;
                return re;
            })
                .join('');
            let start = '';
            if (this.isStart()) {
                if (typeof this.#parts[0] === 'string') {
                    // this is the string that will match the start of the pattern,
                    // so we need to protect against dots and such.
                    // '.' and '..' cannot match unless the pattern is that exactly,
                    // even if it starts with . or dot:true is set.
                    const dotTravAllowed = this.#parts.length === 1 && justDots.has(this.#parts[0]);
                    if (!dotTravAllowed) {
                        const aps = addPatternStart;
                        // check if we have a possibility of matching . or ..,
                        // and prevent that.
                        const needNoTrav = 
                        // dots are allowed, and the pattern starts with [ or .
                        (dot && aps.has(src.charAt(0))) ||
                            // the pattern starts with \., and then [ or .
                            (src.startsWith('\\.') && aps.has(src.charAt(2))) ||
                            // the pattern starts with \.\., and then [ or .
                            (src.startsWith('\\.\\.') && aps.has(src.charAt(4)));
                        // no need to prevent dots if it can't match a dot, or if a
                        // sub-pattern will be preventing it anyway.
                        const needNoDot = !dot && !allowDot && aps.has(src.charAt(0));
                        start = needNoTrav ? startNoTraversal : needNoDot ? startNoDot : '';
                    }
                }
            }
            // append the "end of path portion" pattern to negation tails
            let end = '';
            if (this.isEnd() &&
                this.#root.#filledNegs &&
                this.#parent?.type === '!') {
                end = '(?:$|\\/)';
            }
            const final = start + src + end;
            return [
                final,
                unescape(src),
                (this.#hasMagic = !!this.#hasMagic),
                this.#uflag,
            ];
        }
        // We need to calculate the body *twice* if it's a repeat pattern
        // at the start, once in nodot mode, then again in dot mode, so a
        // pattern like *(?) can match 'x.y'
        const repeated = this.type === '*' || this.type === '+';
        // some kind of extglob
        const start = this.type === '!' ? '(?:(?!(?:' : '(?:';
        let body = this.#partsToRegExp(dot);
        if (this.isStart() && this.isEnd() && !body && this.type !== '!') {
            // invalid extglob, has to at least be *something* present, if it's
            // the entire path portion.
            const s = this.toString();
            this.#parts = [s];
            this.type = null;
            this.#hasMagic = undefined;
            return [s, unescape(this.toString()), false, false];
        }
        // XXX abstract out this map method
        let bodyDotAllowed = !repeated || allowDot || dot || !startNoDot
            ? ''
            : this.#partsToRegExp(true);
        if (bodyDotAllowed === body) {
            bodyDotAllowed = '';
        }
        if (bodyDotAllowed) {
            body = `(?:${body})(?:${bodyDotAllowed})*?`;
        }
        // an empty !() is exactly equivalent to a starNoEmpty
        let final = '';
        if (this.type === '!' && this.#emptyExt) {
            final = (this.isStart() && !dot ? startNoDot : '') + starNoEmpty;
        }
        else {
            const close = this.type === '!'
                ? // !() must match something,but !(x) can match ''
                    '))' +
                        (this.isStart() && !dot && !allowDot ? startNoDot : '') +
                        star$1 +
                        ')'
                : this.type === '@'
                    ? ')'
                    : this.type === '?'
                        ? ')?'
                        : this.type === '+' && bodyDotAllowed
                            ? ')'
                            : this.type === '*' && bodyDotAllowed
                                ? `)?`
                                : `)${this.type}`;
            final = start + body + close;
        }
        return [
            final,
            unescape(body),
            (this.#hasMagic = !!this.#hasMagic),
            this.#uflag,
        ];
    }
    #partsToRegExp(dot) {
        return this.#parts
            .map(p => {
            // extglob ASTs should only contain parent ASTs
            /* c8 ignore start */
            if (typeof p === 'string') {
                throw new Error('string type in extglob ast??');
            }
            /* c8 ignore stop */
            // can ignore hasMagic, because extglobs are already always magic
            const [re, _, _hasMagic, uflag] = p.toRegExpSource(dot);
            this.#uflag = this.#uflag || uflag;
            return re;
        })
            .filter(p => !(this.isStart() && this.isEnd()) || !!p)
            .join('|');
    }
    static #parseGlob(glob, hasMagic, noEmpty = false) {
        let escaping = false;
        let re = '';
        let uflag = false;
        for (let i = 0; i < glob.length; i++) {
            const c = glob.charAt(i);
            if (escaping) {
                escaping = false;
                re += (reSpecials.has(c) ? '\\' : '') + c;
                continue;
            }
            if (c === '\\') {
                if (i === glob.length - 1) {
                    re += '\\\\';
                }
                else {
                    escaping = true;
                }
                continue;
            }
            if (c === '[') {
                const [src, needUflag, consumed, magic] = parseClass(glob, i);
                if (consumed) {
                    re += src;
                    uflag = uflag || needUflag;
                    i += consumed - 1;
                    hasMagic = hasMagic || magic;
                    continue;
                }
            }
            if (c === '*') {
                if (noEmpty && glob === '*')
                    re += starNoEmpty;
                else
                    re += star$1;
                hasMagic = true;
                continue;
            }
            if (c === '?') {
                re += qmark$1;
                hasMagic = true;
                continue;
            }
            re += regExpEscape$1(c);
        }
        return [re, unescape(glob), !!hasMagic, uflag];
    }
}

/**
 * Escape all magic characters in a glob pattern.
 *
 * If the {@link windowsPathsNoEscape | GlobOptions.windowsPathsNoEscape}
 * option is used, then characters are escaped by wrapping in `[]`, because
 * a magic character wrapped in a character class can only be satisfied by
 * that exact character.  In this mode, `\` is _not_ escaped, because it is
 * not interpreted as a magic character, but instead as a path separator.
 */
const escape = (s, { windowsPathsNoEscape = false, } = {}) => {
    // don't need to escape +@! because we escape the parens
    // that make those magic, and escaping ! as [!] isn't valid,
    // because [!]] is a valid glob class meaning not ']'.
    return windowsPathsNoEscape
        ? s.replace(/[?*()[\]]/g, '[$&]')
        : s.replace(/[?*()[\]\\]/g, '\\$&');
};

const minimatch = (p, pattern, options = {}) => {
    assertValidPattern(pattern);
    // shortcut: comments match nothing.
    if (!options.nocomment && pattern.charAt(0) === '#') {
        return false;
    }
    return new Minimatch(pattern, options).match(p);
};
// Optimized checking for the most common glob patterns.
const starDotExtRE = /^\*+([^+@!?\*\[\(]*)$/;
const starDotExtTest = (ext) => (f) => !f.startsWith('.') && f.endsWith(ext);
const starDotExtTestDot = (ext) => (f) => f.endsWith(ext);
const starDotExtTestNocase = (ext) => {
    ext = ext.toLowerCase();
    return (f) => !f.startsWith('.') && f.toLowerCase().endsWith(ext);
};
const starDotExtTestNocaseDot = (ext) => {
    ext = ext.toLowerCase();
    return (f) => f.toLowerCase().endsWith(ext);
};
const starDotStarRE = /^\*+\.\*+$/;
const starDotStarTest = (f) => !f.startsWith('.') && f.includes('.');
const starDotStarTestDot = (f) => f !== '.' && f !== '..' && f.includes('.');
const dotStarRE = /^\.\*+$/;
const dotStarTest = (f) => f !== '.' && f !== '..' && f.startsWith('.');
const starRE = /^\*+$/;
const starTest = (f) => f.length !== 0 && !f.startsWith('.');
const starTestDot = (f) => f.length !== 0 && f !== '.' && f !== '..';
const qmarksRE = /^\?+([^+@!?\*\[\(]*)?$/;
const qmarksTestNocase = ([$0, ext = '']) => {
    const noext = qmarksTestNoExt([$0]);
    if (!ext)
        return noext;
    ext = ext.toLowerCase();
    return (f) => noext(f) && f.toLowerCase().endsWith(ext);
};
const qmarksTestNocaseDot = ([$0, ext = '']) => {
    const noext = qmarksTestNoExtDot([$0]);
    if (!ext)
        return noext;
    ext = ext.toLowerCase();
    return (f) => noext(f) && f.toLowerCase().endsWith(ext);
};
const qmarksTestDot = ([$0, ext = '']) => {
    const noext = qmarksTestNoExtDot([$0]);
    return !ext ? noext : (f) => noext(f) && f.endsWith(ext);
};
const qmarksTest = ([$0, ext = '']) => {
    const noext = qmarksTestNoExt([$0]);
    return !ext ? noext : (f) => noext(f) && f.endsWith(ext);
};
const qmarksTestNoExt = ([$0]) => {
    const len = $0.length;
    return (f) => f.length === len && !f.startsWith('.');
};
const qmarksTestNoExtDot = ([$0]) => {
    const len = $0.length;
    return (f) => f.length === len && f !== '.' && f !== '..';
};
/* c8 ignore start */
const defaultPlatform = (typeof process === 'object' && process
    ? (typeof process.env === 'object' &&
        process.env &&
        process.env.__MINIMATCH_TESTING_PLATFORM__) ||
        process.platform
    : 'posix');
const path = {
    win32: { sep: '\\' },
    posix: { sep: '/' },
};
/* c8 ignore stop */
const sep = defaultPlatform === 'win32' ? path.win32.sep : path.posix.sep;
minimatch.sep = sep;
const GLOBSTAR = Symbol('globstar **');
minimatch.GLOBSTAR = GLOBSTAR;
// any single thing other than /
// don't need to escape / when using new RegExp()
const qmark = '[^/]';
// * => any number of characters
const star = qmark + '*?';
// ** when dots are allowed.  Anything goes, except .. and .
// not (^ or / followed by one or two dots followed by $ or /),
// followed by anything, any number of times.
const twoStarDot = '(?:(?!(?:\\/|^)(?:\\.{1,2})($|\\/)).)*?';
// not a ^ or / followed by a dot,
// followed by anything, any number of times.
const twoStarNoDot = '(?:(?!(?:\\/|^)\\.).)*?';
const filter = (pattern, options = {}) => (p) => minimatch(p, pattern, options);
minimatch.filter = filter;
const ext = (a, b = {}) => Object.assign({}, a, b);
const defaults = (def) => {
    if (!def || typeof def !== 'object' || !Object.keys(def).length) {
        return minimatch;
    }
    const orig = minimatch;
    const m = (p, pattern, options = {}) => orig(p, pattern, ext(def, options));
    return Object.assign(m, {
        Minimatch: class Minimatch extends orig.Minimatch {
            constructor(pattern, options = {}) {
                super(pattern, ext(def, options));
            }
            static defaults(options) {
                return orig.defaults(ext(def, options)).Minimatch;
            }
        },
        AST: class AST extends orig.AST {
            /* c8 ignore start */
            constructor(type, parent, options = {}) {
                super(type, parent, ext(def, options));
            }
            /* c8 ignore stop */
            static fromGlob(pattern, options = {}) {
                return orig.AST.fromGlob(pattern, ext(def, options));
            }
        },
        unescape: (s, options = {}) => orig.unescape(s, ext(def, options)),
        escape: (s, options = {}) => orig.escape(s, ext(def, options)),
        filter: (pattern, options = {}) => orig.filter(pattern, ext(def, options)),
        defaults: (options) => orig.defaults(ext(def, options)),
        makeRe: (pattern, options = {}) => orig.makeRe(pattern, ext(def, options)),
        braceExpand: (pattern, options = {}) => orig.braceExpand(pattern, ext(def, options)),
        match: (list, pattern, options = {}) => orig.match(list, pattern, ext(def, options)),
        sep: orig.sep,
        GLOBSTAR: GLOBSTAR,
    });
};
minimatch.defaults = defaults;
// Brace expansion:
// a{b,c}d -> abd acd
// a{b,}c -> abc ac
// a{0..3}d -> a0d a1d a2d a3d
// a{b,c{d,e}f}g -> abg acdfg acefg
// a{b,c}d{e,f}g -> abdeg acdeg abdeg abdfg
//
// Invalid sets are not expanded.
// a{2..}b -> a{2..}b
// a{b}c -> a{b}c
const braceExpand = (pattern, options = {}) => {
    assertValidPattern(pattern);
    // Thanks to Yeting Li <https://github.com/yetingli> for
    // improving this regexp to avoid a ReDOS vulnerability.
    if (options.nobrace || !/\{(?:(?!\{).)*\}/.test(pattern)) {
        // shortcut. no need to expand.
        return [pattern];
    }
    return braceExpansion(pattern);
};
minimatch.braceExpand = braceExpand;
// parse a component of the expanded set.
// At this point, no pattern may contain "/" in it
// so we're going to return a 2d array, where each entry is the full
// pattern, split on '/', and then turned into a regular expression.
// A regexp is made at the end which joins each array with an
// escaped /, and another full one which joins each regexp with |.
//
// Following the lead of Bash 4.1, note that "**" only has special meaning
// when it is the *only* thing in a path portion.  Otherwise, any series
// of * is equivalent to a single *.  Globstar behavior is enabled by
// default, and can be disabled by setting options.noglobstar.
const makeRe = (pattern, options = {}) => new Minimatch(pattern, options).makeRe();
minimatch.makeRe = makeRe;
const match = (list, pattern, options = {}) => {
    const mm = new Minimatch(pattern, options);
    list = list.filter(f => mm.match(f));
    if (mm.options.nonull && !list.length) {
        list.push(pattern);
    }
    return list;
};
minimatch.match = match;
// replace stuff like \* with *
const globMagic = /[?*]|[+@!]\(.*?\)|\[|\]/;
const regExpEscape = (s) => s.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
class Minimatch {
    options;
    set;
    pattern;
    windowsPathsNoEscape;
    nonegate;
    negate;
    comment;
    empty;
    preserveMultipleSlashes;
    partial;
    globSet;
    globParts;
    nocase;
    isWindows;
    platform;
    windowsNoMagicRoot;
    regexp;
    constructor(pattern, options = {}) {
        assertValidPattern(pattern);
        options = options || {};
        this.options = options;
        this.pattern = pattern;
        this.platform = options.platform || defaultPlatform;
        this.isWindows = this.platform === 'win32';
        this.windowsPathsNoEscape =
            !!options.windowsPathsNoEscape || options.allowWindowsEscape === false;
        if (this.windowsPathsNoEscape) {
            this.pattern = this.pattern.replace(/\\/g, '/');
        }
        this.preserveMultipleSlashes = !!options.preserveMultipleSlashes;
        this.regexp = null;
        this.negate = false;
        this.nonegate = !!options.nonegate;
        this.comment = false;
        this.empty = false;
        this.partial = !!options.partial;
        this.nocase = !!this.options.nocase;
        this.windowsNoMagicRoot =
            options.windowsNoMagicRoot !== undefined
                ? options.windowsNoMagicRoot
                : !!(this.isWindows && this.nocase);
        this.globSet = [];
        this.globParts = [];
        this.set = [];
        // make the set of regexps etc.
        this.make();
    }
    hasMagic() {
        if (this.options.magicalBraces && this.set.length > 1) {
            return true;
        }
        for (const pattern of this.set) {
            for (const part of pattern) {
                if (typeof part !== 'string')
                    return true;
            }
        }
        return false;
    }
    debug(..._) { }
    make() {
        const pattern = this.pattern;
        const options = this.options;
        // empty patterns and comments match nothing.
        if (!options.nocomment && pattern.charAt(0) === '#') {
            this.comment = true;
            return;
        }
        if (!pattern) {
            this.empty = true;
            return;
        }
        // step 1: figure out negation, etc.
        this.parseNegate();
        // step 2: expand braces
        this.globSet = [...new Set(this.braceExpand())];
        if (options.debug) {
            this.debug = (...args) => console.error(...args);
        }
        this.debug(this.pattern, this.globSet);
        // step 3: now we have a set, so turn each one into a series of
        // path-portion matching patterns.
        // These will be regexps, except in the case of "**", which is
        // set to the GLOBSTAR object for globstar behavior,
        // and will not contain any / characters
        //
        // First, we preprocess to make the glob pattern sets a bit simpler
        // and deduped.  There are some perf-killing patterns that can cause
        // problems with a glob walk, but we can simplify them down a bit.
        const rawGlobParts = this.globSet.map(s => this.slashSplit(s));
        this.globParts = this.preprocess(rawGlobParts);
        this.debug(this.pattern, this.globParts);
        // glob --> regexps
        let set = this.globParts.map((s, _, __) => {
            if (this.isWindows && this.windowsNoMagicRoot) {
                // check if it's a drive or unc path.
                const isUNC = s[0] === '' &&
                    s[1] === '' &&
                    (s[2] === '?' || !globMagic.test(s[2])) &&
                    !globMagic.test(s[3]);
                const isDrive = /^[a-z]:/i.test(s[0]);
                if (isUNC) {
                    return [...s.slice(0, 4), ...s.slice(4).map(ss => this.parse(ss))];
                }
                else if (isDrive) {
                    return [s[0], ...s.slice(1).map(ss => this.parse(ss))];
                }
            }
            return s.map(ss => this.parse(ss));
        });
        this.debug(this.pattern, set);
        // filter out everything that didn't compile properly.
        this.set = set.filter(s => s.indexOf(false) === -1);
        // do not treat the ? in UNC paths as magic
        if (this.isWindows) {
            for (let i = 0; i < this.set.length; i++) {
                const p = this.set[i];
                if (p[0] === '' &&
                    p[1] === '' &&
                    this.globParts[i][2] === '?' &&
                    typeof p[3] === 'string' &&
                    /^[a-z]:$/i.test(p[3])) {
                    p[2] = '?';
                }
            }
        }
        this.debug(this.pattern, this.set);
    }
    // various transforms to equivalent pattern sets that are
    // faster to process in a filesystem walk.  The goal is to
    // eliminate what we can, and push all ** patterns as far
    // to the right as possible, even if it increases the number
    // of patterns that we have to process.
    preprocess(globParts) {
        // if we're not in globstar mode, then turn all ** into *
        if (this.options.noglobstar) {
            for (let i = 0; i < globParts.length; i++) {
                for (let j = 0; j < globParts[i].length; j++) {
                    if (globParts[i][j] === '**') {
                        globParts[i][j] = '*';
                    }
                }
            }
        }
        const { optimizationLevel = 1 } = this.options;
        if (optimizationLevel >= 2) {
            // aggressive optimization for the purpose of fs walking
            globParts = this.firstPhasePreProcess(globParts);
            globParts = this.secondPhasePreProcess(globParts);
        }
        else if (optimizationLevel >= 1) {
            // just basic optimizations to remove some .. parts
            globParts = this.levelOneOptimize(globParts);
        }
        else {
            globParts = this.adjascentGlobstarOptimize(globParts);
        }
        return globParts;
    }
    // just get rid of adjascent ** portions
    adjascentGlobstarOptimize(globParts) {
        return globParts.map(parts => {
            let gs = -1;
            while (-1 !== (gs = parts.indexOf('**', gs + 1))) {
                let i = gs;
                while (parts[i + 1] === '**') {
                    i++;
                }
                if (i !== gs) {
                    parts.splice(gs, i - gs);
                }
            }
            return parts;
        });
    }
    // get rid of adjascent ** and resolve .. portions
    levelOneOptimize(globParts) {
        return globParts.map(parts => {
            parts = parts.reduce((set, part) => {
                const prev = set[set.length - 1];
                if (part === '**' && prev === '**') {
                    return set;
                }
                if (part === '..') {
                    if (prev && prev !== '..' && prev !== '.' && prev !== '**') {
                        set.pop();
                        return set;
                    }
                }
                set.push(part);
                return set;
            }, []);
            return parts.length === 0 ? [''] : parts;
        });
    }
    levelTwoFileOptimize(parts) {
        if (!Array.isArray(parts)) {
            parts = this.slashSplit(parts);
        }
        let didSomething = false;
        do {
            didSomething = false;
            // <pre>/<e>/<rest> -> <pre>/<rest>
            if (!this.preserveMultipleSlashes) {
                for (let i = 1; i < parts.length - 1; i++) {
                    const p = parts[i];
                    // don't squeeze out UNC patterns
                    if (i === 1 && p === '' && parts[0] === '')
                        continue;
                    if (p === '.' || p === '') {
                        didSomething = true;
                        parts.splice(i, 1);
                        i--;
                    }
                }
                if (parts[0] === '.' &&
                    parts.length === 2 &&
                    (parts[1] === '.' || parts[1] === '')) {
                    didSomething = true;
                    parts.pop();
                }
            }
            // <pre>/<p>/../<rest> -> <pre>/<rest>
            let dd = 0;
            while (-1 !== (dd = parts.indexOf('..', dd + 1))) {
                const p = parts[dd - 1];
                if (p && p !== '.' && p !== '..' && p !== '**') {
                    didSomething = true;
                    parts.splice(dd - 1, 2);
                    dd -= 2;
                }
            }
        } while (didSomething);
        return parts.length === 0 ? [''] : parts;
    }
    // First phase: single-pattern processing
    // <pre> is 1 or more portions
    // <rest> is 1 or more portions
    // <p> is any portion other than ., .., '', or **
    // <e> is . or ''
    //
    // **/.. is *brutal* for filesystem walking performance, because
    // it effectively resets the recursive walk each time it occurs,
    // and ** cannot be reduced out by a .. pattern part like a regexp
    // or most strings (other than .., ., and '') can be.
    //
    // <pre>/**/../<p>/<p>/<rest> -> {<pre>/../<p>/<p>/<rest>,<pre>/**/<p>/<p>/<rest>}
    // <pre>/<e>/<rest> -> <pre>/<rest>
    // <pre>/<p>/../<rest> -> <pre>/<rest>
    // **/**/<rest> -> **/<rest>
    //
    // **/*/<rest> -> */**/<rest> <== not valid because ** doesn't follow
    // this WOULD be allowed if ** did follow symlinks, or * didn't
    firstPhasePreProcess(globParts) {
        let didSomething = false;
        do {
            didSomething = false;
            // <pre>/**/../<p>/<p>/<rest> -> {<pre>/../<p>/<p>/<rest>,<pre>/**/<p>/<p>/<rest>}
            for (let parts of globParts) {
                let gs = -1;
                while (-1 !== (gs = parts.indexOf('**', gs + 1))) {
                    let gss = gs;
                    while (parts[gss + 1] === '**') {
                        // <pre>/**/**/<rest> -> <pre>/**/<rest>
                        gss++;
                    }
                    // eg, if gs is 2 and gss is 4, that means we have 3 **
                    // parts, and can remove 2 of them.
                    if (gss > gs) {
                        parts.splice(gs + 1, gss - gs);
                    }
                    let next = parts[gs + 1];
                    const p = parts[gs + 2];
                    const p2 = parts[gs + 3];
                    if (next !== '..')
                        continue;
                    if (!p ||
                        p === '.' ||
                        p === '..' ||
                        !p2 ||
                        p2 === '.' ||
                        p2 === '..') {
                        continue;
                    }
                    didSomething = true;
                    // edit parts in place, and push the new one
                    parts.splice(gs, 1);
                    const other = parts.slice(0);
                    other[gs] = '**';
                    globParts.push(other);
                    gs--;
                }
                // <pre>/<e>/<rest> -> <pre>/<rest>
                if (!this.preserveMultipleSlashes) {
                    for (let i = 1; i < parts.length - 1; i++) {
                        const p = parts[i];
                        // don't squeeze out UNC patterns
                        if (i === 1 && p === '' && parts[0] === '')
                            continue;
                        if (p === '.' || p === '') {
                            didSomething = true;
                            parts.splice(i, 1);
                            i--;
                        }
                    }
                    if (parts[0] === '.' &&
                        parts.length === 2 &&
                        (parts[1] === '.' || parts[1] === '')) {
                        didSomething = true;
                        parts.pop();
                    }
                }
                // <pre>/<p>/../<rest> -> <pre>/<rest>
                let dd = 0;
                while (-1 !== (dd = parts.indexOf('..', dd + 1))) {
                    const p = parts[dd - 1];
                    if (p && p !== '.' && p !== '..' && p !== '**') {
                        didSomething = true;
                        const needDot = dd === 1 && parts[dd + 1] === '**';
                        const splin = needDot ? ['.'] : [];
                        parts.splice(dd - 1, 2, ...splin);
                        if (parts.length === 0)
                            parts.push('');
                        dd -= 2;
                    }
                }
            }
        } while (didSomething);
        return globParts;
    }
    // second phase: multi-pattern dedupes
    // {<pre>/*/<rest>,<pre>/<p>/<rest>} -> <pre>/*/<rest>
    // {<pre>/<rest>,<pre>/<rest>} -> <pre>/<rest>
    // {<pre>/**/<rest>,<pre>/<rest>} -> <pre>/**/<rest>
    //
    // {<pre>/**/<rest>,<pre>/**/<p>/<rest>} -> <pre>/**/<rest>
    // ^-- not valid because ** doens't follow symlinks
    secondPhasePreProcess(globParts) {
        for (let i = 0; i < globParts.length - 1; i++) {
            for (let j = i + 1; j < globParts.length; j++) {
                const matched = this.partsMatch(globParts[i], globParts[j], !this.preserveMultipleSlashes);
                if (!matched)
                    continue;
                globParts[i] = matched;
                globParts[j] = [];
            }
        }
        return globParts.filter(gs => gs.length);
    }
    partsMatch(a, b, emptyGSMatch = false) {
        let ai = 0;
        let bi = 0;
        let result = [];
        let which = '';
        while (ai < a.length && bi < b.length) {
            if (a[ai] === b[bi]) {
                result.push(which === 'b' ? b[bi] : a[ai]);
                ai++;
                bi++;
            }
            else if (emptyGSMatch && a[ai] === '**' && b[bi] === a[ai + 1]) {
                result.push(a[ai]);
                ai++;
            }
            else if (emptyGSMatch && b[bi] === '**' && a[ai] === b[bi + 1]) {
                result.push(b[bi]);
                bi++;
            }
            else if (a[ai] === '*' &&
                b[bi] &&
                (this.options.dot || !b[bi].startsWith('.')) &&
                b[bi] !== '**') {
                if (which === 'b')
                    return false;
                which = 'a';
                result.push(a[ai]);
                ai++;
                bi++;
            }
            else if (b[bi] === '*' &&
                a[ai] &&
                (this.options.dot || !a[ai].startsWith('.')) &&
                a[ai] !== '**') {
                if (which === 'a')
                    return false;
                which = 'b';
                result.push(b[bi]);
                ai++;
                bi++;
            }
            else {
                return false;
            }
        }
        // if we fall out of the loop, it means they two are identical
        // as long as their lengths match
        return a.length === b.length && result;
    }
    parseNegate() {
        if (this.nonegate)
            return;
        const pattern = this.pattern;
        let negate = false;
        let negateOffset = 0;
        for (let i = 0; i < pattern.length && pattern.charAt(i) === '!'; i++) {
            negate = !negate;
            negateOffset++;
        }
        if (negateOffset)
            this.pattern = pattern.slice(negateOffset);
        this.negate = negate;
    }
    // set partial to true to test if, for example,
    // "/a/b" matches the start of "/*/b/*/d"
    // Partial means, if you run out of file before you run
    // out of pattern, then that's fine, as long as all
    // the parts match.
    matchOne(file, pattern, partial = false) {
        const options = this.options;
        // UNC paths like //?/X:/... can match X:/... and vice versa
        // Drive letters in absolute drive or unc paths are always compared
        // case-insensitively.
        if (this.isWindows) {
            const fileDrive = typeof file[0] === 'string' && /^[a-z]:$/i.test(file[0]);
            const fileUNC = !fileDrive &&
                file[0] === '' &&
                file[1] === '' &&
                file[2] === '?' &&
                /^[a-z]:$/i.test(file[3]);
            const patternDrive = typeof pattern[0] === 'string' && /^[a-z]:$/i.test(pattern[0]);
            const patternUNC = !patternDrive &&
                pattern[0] === '' &&
                pattern[1] === '' &&
                pattern[2] === '?' &&
                typeof pattern[3] === 'string' &&
                /^[a-z]:$/i.test(pattern[3]);
            const fdi = fileUNC ? 3 : fileDrive ? 0 : undefined;
            const pdi = patternUNC ? 3 : patternDrive ? 0 : undefined;
            if (typeof fdi === 'number' && typeof pdi === 'number') {
                const [fd, pd] = [file[fdi], pattern[pdi]];
                if (fd.toLowerCase() === pd.toLowerCase()) {
                    pattern[pdi] = fd;
                    if (pdi > fdi) {
                        pattern = pattern.slice(pdi);
                    }
                    else if (fdi > pdi) {
                        file = file.slice(fdi);
                    }
                }
            }
        }
        // resolve and reduce . and .. portions in the file as well.
        // dont' need to do the second phase, because it's only one string[]
        const { optimizationLevel = 1 } = this.options;
        if (optimizationLevel >= 2) {
            file = this.levelTwoFileOptimize(file);
        }
        this.debug('matchOne', this, { file, pattern });
        this.debug('matchOne', file.length, pattern.length);
        for (var fi = 0, pi = 0, fl = file.length, pl = pattern.length; fi < fl && pi < pl; fi++, pi++) {
            this.debug('matchOne loop');
            var p = pattern[pi];
            var f = file[fi];
            this.debug(pattern, p, f);
            // should be impossible.
            // some invalid regexp stuff in the set.
            /* c8 ignore start */
            if (p === false) {
                return false;
            }
            /* c8 ignore stop */
            if (p === GLOBSTAR) {
                this.debug('GLOBSTAR', [pattern, p, f]);
                // "**"
                // a/**/b/**/c would match the following:
                // a/b/x/y/z/c
                // a/x/y/z/b/c
                // a/b/x/b/x/c
                // a/b/c
                // To do this, take the rest of the pattern after
                // the **, and see if it would match the file remainder.
                // If so, return success.
                // If not, the ** "swallows" a segment, and try again.
                // This is recursively awful.
                //
                // a/**/b/**/c matching a/b/x/y/z/c
                // - a matches a
                // - doublestar
                //   - matchOne(b/x/y/z/c, b/**/c)
                //     - b matches b
                //     - doublestar
                //       - matchOne(x/y/z/c, c) -> no
                //       - matchOne(y/z/c, c) -> no
                //       - matchOne(z/c, c) -> no
                //       - matchOne(c, c) yes, hit
                var fr = fi;
                var pr = pi + 1;
                if (pr === pl) {
                    this.debug('** at the end');
                    // a ** at the end will just swallow the rest.
                    // We have found a match.
                    // however, it will not swallow /.x, unless
                    // options.dot is set.
                    // . and .. are *never* matched by **, for explosively
                    // exponential reasons.
                    for (; fi < fl; fi++) {
                        if (file[fi] === '.' ||
                            file[fi] === '..' ||
                            (!options.dot && file[fi].charAt(0) === '.'))
                            return false;
                    }
                    return true;
                }
                // ok, let's see if we can swallow whatever we can.
                while (fr < fl) {
                    var swallowee = file[fr];
                    this.debug('\nglobstar while', file, fr, pattern, pr, swallowee);
                    // XXX remove this slice.  Just pass the start index.
                    if (this.matchOne(file.slice(fr), pattern.slice(pr), partial)) {
                        this.debug('globstar found match!', fr, fl, swallowee);
                        // found a match.
                        return true;
                    }
                    else {
                        // can't swallow "." or ".." ever.
                        // can only swallow ".foo" when explicitly asked.
                        if (swallowee === '.' ||
                            swallowee === '..' ||
                            (!options.dot && swallowee.charAt(0) === '.')) {
                            this.debug('dot detected!', file, fr, pattern, pr);
                            break;
                        }
                        // ** swallows a segment, and continue.
                        this.debug('globstar swallow a segment, and continue');
                        fr++;
                    }
                }
                // no match was found.
                // However, in partial mode, we can't say this is necessarily over.
                /* c8 ignore start */
                if (partial) {
                    // ran out of file
                    this.debug('\n>>> no match, partial?', file, fr, pattern, pr);
                    if (fr === fl) {
                        return true;
                    }
                }
                /* c8 ignore stop */
                return false;
            }
            // something other than **
            // non-magic patterns just have to match exactly
            // patterns with magic have been turned into regexps.
            let hit;
            if (typeof p === 'string') {
                hit = f === p;
                this.debug('string match', p, f, hit);
            }
            else {
                hit = p.test(f);
                this.debug('pattern match', p, f, hit);
            }
            if (!hit)
                return false;
        }
        // Note: ending in / means that we'll get a final ""
        // at the end of the pattern.  This can only match a
        // corresponding "" at the end of the file.
        // If the file ends in /, then it can only match a
        // a pattern that ends in /, unless the pattern just
        // doesn't have any more for it. But, a/b/ should *not*
        // match "a/b/*", even though "" matches against the
        // [^/]*? pattern, except in partial mode, where it might
        // simply not be reached yet.
        // However, a/b/ should still satisfy a/*
        // now either we fell off the end of the pattern, or we're done.
        if (fi === fl && pi === pl) {
            // ran out of pattern and filename at the same time.
            // an exact hit!
            return true;
        }
        else if (fi === fl) {
            // ran out of file, but still had pattern left.
            // this is ok if we're doing the match as part of
            // a glob fs traversal.
            return partial;
        }
        else if (pi === pl) {
            // ran out of pattern, still have file left.
            // this is only acceptable if we're on the very last
            // empty segment of a file with a trailing slash.
            // a/* should match a/b/
            return fi === fl - 1 && file[fi] === '';
            /* c8 ignore start */
        }
        else {
            // should be unreachable.
            throw new Error('wtf?');
        }
        /* c8 ignore stop */
    }
    braceExpand() {
        return braceExpand(this.pattern, this.options);
    }
    parse(pattern) {
        assertValidPattern(pattern);
        const options = this.options;
        // shortcuts
        if (pattern === '**')
            return GLOBSTAR;
        if (pattern === '')
            return '';
        // far and away, the most common glob pattern parts are
        // *, *.*, and *.<ext>  Add a fast check method for those.
        let m;
        let fastTest = null;
        if ((m = pattern.match(starRE))) {
            fastTest = options.dot ? starTestDot : starTest;
        }
        else if ((m = pattern.match(starDotExtRE))) {
            fastTest = (options.nocase
                ? options.dot
                    ? starDotExtTestNocaseDot
                    : starDotExtTestNocase
                : options.dot
                    ? starDotExtTestDot
                    : starDotExtTest)(m[1]);
        }
        else if ((m = pattern.match(qmarksRE))) {
            fastTest = (options.nocase
                ? options.dot
                    ? qmarksTestNocaseDot
                    : qmarksTestNocase
                : options.dot
                    ? qmarksTestDot
                    : qmarksTest)(m);
        }
        else if ((m = pattern.match(starDotStarRE))) {
            fastTest = options.dot ? starDotStarTestDot : starDotStarTest;
        }
        else if ((m = pattern.match(dotStarRE))) {
            fastTest = dotStarTest;
        }
        const re = AST.fromGlob(pattern, this.options).toMMPattern();
        return fastTest ? Object.assign(re, { test: fastTest }) : re;
    }
    makeRe() {
        if (this.regexp || this.regexp === false)
            return this.regexp;
        // at this point, this.set is a 2d array of partial
        // pattern strings, or "**".
        //
        // It's better to use .match().  This function shouldn't
        // be used, really, but it's pretty convenient sometimes,
        // when you just want to work with a regex.
        const set = this.set;
        if (!set.length) {
            this.regexp = false;
            return this.regexp;
        }
        const options = this.options;
        const twoStar = options.noglobstar
            ? star
            : options.dot
                ? twoStarDot
                : twoStarNoDot;
        const flags = new Set(options.nocase ? ['i'] : []);
        // regexpify non-globstar patterns
        // if ** is only item, then we just do one twoStar
        // if ** is first, and there are more, prepend (\/|twoStar\/)? to next
        // if ** is last, append (\/twoStar|) to previous
        // if ** is in the middle, append (\/|\/twoStar\/) to previous
        // then filter out GLOBSTAR symbols
        let re = set
            .map(pattern => {
            const pp = pattern.map(p => {
                if (p instanceof RegExp) {
                    for (const f of p.flags.split(''))
                        flags.add(f);
                }
                return typeof p === 'string'
                    ? regExpEscape(p)
                    : p === GLOBSTAR
                        ? GLOBSTAR
                        : p._src;
            });
            pp.forEach((p, i) => {
                const next = pp[i + 1];
                const prev = pp[i - 1];
                if (p !== GLOBSTAR || prev === GLOBSTAR) {
                    return;
                }
                if (prev === undefined) {
                    if (next !== undefined && next !== GLOBSTAR) {
                        pp[i + 1] = '(?:\\/|' + twoStar + '\\/)?' + next;
                    }
                    else {
                        pp[i] = twoStar;
                    }
                }
                else if (next === undefined) {
                    pp[i - 1] = prev + '(?:\\/|' + twoStar + ')?';
                }
                else if (next !== GLOBSTAR) {
                    pp[i - 1] = prev + '(?:\\/|\\/' + twoStar + '\\/)' + next;
                    pp[i + 1] = GLOBSTAR;
                }
            });
            return pp.filter(p => p !== GLOBSTAR).join('/');
        })
            .join('|');
        // need to wrap in parens if we had more than one thing with |,
        // otherwise only the first will be anchored to ^ and the last to $
        const [open, close] = set.length > 1 ? ['(?:', ')'] : ['', ''];
        // must match entire pattern
        // ending in a * or ** will make it less strict.
        re = '^' + open + re + close + '$';
        // can match anything, as long as it's not this.
        if (this.negate)
            re = '^(?!' + re + ').+$';
        try {
            this.regexp = new RegExp(re, [...flags].join(''));
            /* c8 ignore start */
        }
        catch (ex) {
            // should be impossible
            this.regexp = false;
        }
        /* c8 ignore stop */
        return this.regexp;
    }
    slashSplit(p) {
        // if p starts with // on windows, we preserve that
        // so that UNC paths aren't broken.  Otherwise, any number of
        // / characters are coalesced into one, unless
        // preserveMultipleSlashes is set to true.
        if (this.preserveMultipleSlashes) {
            return p.split('/');
        }
        else if (this.isWindows && /^\/\/[^\/]+/.test(p)) {
            // add an extra '' for the one we lose
            return ['', ...p.split(/\/+/)];
        }
        else {
            return p.split(/\/+/);
        }
    }
    match(f, partial = this.partial) {
        this.debug('match', f, this.pattern);
        // short-circuit in the case of busted things.
        // comments, etc.
        if (this.comment) {
            return false;
        }
        if (this.empty) {
            return f === '';
        }
        if (f === '/' && partial) {
            return true;
        }
        const options = this.options;
        // windows: need to use /, not \
        if (this.isWindows) {
            f = f.split('\\').join('/');
        }
        // treat the test path as a set of pathparts.
        const ff = this.slashSplit(f);
        this.debug(this.pattern, 'split', ff);
        // just ONE of the pattern sets in this.set needs to match
        // in order for it to be valid.  If negating, then just one
        // match means that we have failed.
        // Either way, return on the first hit.
        const set = this.set;
        this.debug(this.pattern, 'set', set);
        // Find the basename of the path by looking for the last non-empty segment
        let filename = ff[ff.length - 1];
        if (!filename) {
            for (let i = ff.length - 2; !filename && i >= 0; i--) {
                filename = ff[i];
            }
        }
        for (let i = 0; i < set.length; i++) {
            const pattern = set[i];
            let file = ff;
            if (options.matchBase && pattern.length === 1) {
                file = [filename];
            }
            const hit = this.matchOne(file, pattern, partial);
            if (hit) {
                if (options.flipNegate) {
                    return true;
                }
                return !this.negate;
            }
        }
        // didn't get any hits.  this is success if it's a negative
        // pattern, failure otherwise.
        if (options.flipNegate) {
            return false;
        }
        return this.negate;
    }
    static defaults(def) {
        return minimatch.defaults(def).Minimatch;
    }
}
/* c8 ignore stop */
minimatch.AST = AST;
minimatch.Minimatch = Minimatch;
minimatch.escape = escape;
minimatch.unescape = unescape;

const arrayUnion = (...arguments_) => [...new Set(arguments_.flat())];

function arrayDiffer(array, ...values) {
	const rest = new Set([...values].flat());
	return array.filter(element => !rest.has(element));
}

function multimatch(list, patterns, options = {}) {
	list = [list].flat();
	patterns = [patterns].flat();

	if (list.length === 0 || patterns.length === 0) {
		return [];
	}

	let result = [];
	for (const item of list) {
		for (let pattern of patterns) {
			let process = arrayUnion;

			if (pattern[0] === '!') {
				pattern = pattern.slice(1);
				process = arrayDiffer;
			}

			result = process(result, minimatch.match([item], pattern, options));
		}
	}

	return result;
}

function difference(setA, setB) {
    let _difference = new Set(setA);
    for (let elem of setB) {
        _difference.delete(elem);
    }
    return _difference;
}
class FileManager {
    app;
    data;
    files;
    ownFiles;
    file_hashes;
    requests_1_result;
    added_media_set;
    constructor(app, data, files, file_hashes, added_media) {
        this.app = app;
        this.data = data;
        this.files = this.findFilesThatAreNotIgnored(files, data);
        this.ownFiles = [];
        this.file_hashes = file_hashes;
        this.added_media_set = new Set(added_media);
    }
    getUrl(file) {
        return "obsidian://open?vault=" + encodeURIComponent(this.data.vault_name) + String.raw `&file=` + encodeURIComponent(file.path);
    }
    findFilesThatAreNotIgnored(files, data) {
        let ignoredFiles = [];
        ignoredFiles = multimatch(files.map(file => file.path), data.ignored_file_globs);
        let notIgnoredFiles = files.filter(file => !ignoredFiles.contains(file.path));
        return notIgnoredFiles;
    }
    getFolderPathList(file) {
        let result = [];
        let abstractFile = file;
        while (abstractFile && abstractFile.hasOwnProperty('parent')) {
            result.push(abstractFile.parent);
            abstractFile = abstractFile.parent;
        }
        result.pop(); // Removes top-level vault
        return result;
    }
    getDefaultDeck(file, folder_path_list) {
        let folder_decks = this.data.folder_decks;
        for (let folder of folder_path_list) {
            // Loops over them from innermost folder
            if (folder_decks[folder.path]) {
                return folder_decks[folder.path];
            }
        }
        // If no decks specified
        return this.data.template.deckName;
    }
    getDefaultTags(file, folder_path_list) {
        let folder_tags = this.data.folder_tags;
        let tags_list = [];
        for (let folder of folder_path_list) {
            // Loops over them from innermost folder
            if (folder_tags[folder.path]) {
                tags_list.push(...folder_tags[folder.path].split(" "));
            }
        }
        tags_list.push(...this.data.template.tags);
        return tags_list;
    }
    dataToFileData(file) {
        const folder_path_list = this.getFolderPathList(file);
        let result = JSON.parse(JSON.stringify(this.data));
        //Lost regexp, so have to get them back
        result.FROZEN_REGEXP = this.data.FROZEN_REGEXP;
        result.DECK_REGEXP = this.data.DECK_REGEXP;
        result.TAG_REGEXP = this.data.TAG_REGEXP;
        result.NOTE_REGEXP = this.data.NOTE_REGEXP;
        result.INLINE_REGEXP = this.data.INLINE_REGEXP;
        result.EMPTY_REGEXP = this.data.EMPTY_REGEXP;
        result.template.deckName = this.getDefaultDeck(file, folder_path_list);
        result.template.tags = this.getDefaultTags(file, folder_path_list);
        return result;
    }
    async genAllFiles() {
        for (let file of this.files) {
            const content = await this.app.vault.read(file);
            const cache = this.app.metadataCache.getCache(file.path);
            const file_data = this.dataToFileData(file);
            this.ownFiles.push(new AllFile(content, file.path, this.data.add_file_link ? this.getUrl(file) : "", file_data, cache));
        }
    }
    async initialiseFiles() {
        await this.genAllFiles();
        let files_changed = [];
        let obfiles_changed = [];
        for (let index in this.ownFiles) {
            const i = parseInt(index);
            let file = this.ownFiles[i];
            if (!(this.file_hashes.hasOwnProperty(file.path) && file.getHash() === this.file_hashes[file.path])) {
                //Indicates it's changed or new
                console.info("Scanning ", file.path, "as it's changed or new.");
                file.scanFile();
                files_changed.push(file);
                obfiles_changed.push(this.files[i]);
            }
        }
        this.ownFiles = files_changed;
        this.files = obfiles_changed;
    }
    async requests_1() {
        let requests = [];
        let temp = [];
        console.info("Requesting addition of new deck into Anki...");
        for (let file of this.ownFiles) {
            temp.push(file.getCreateDecks());
        }
        requests.push(multi(temp));
        temp = [];
        console.info("Requesting addition of notes into Anki...");
        for (let file of this.ownFiles) {
            temp.push(file.getAddNotes());
        }
        requests.push(multi(temp));
        temp = [];
        console.info("Requesting card IDs of notes to be edited...");
        for (let file of this.ownFiles) {
            temp.push(file.getNoteInfo());
        }
        requests.push(multi(temp));
        temp = [];
        console.info("Requesting tag list...");
        requests.push(getTags());
        console.info("Requesting update of fields of existing notes");
        for (let file of this.ownFiles) {
            temp.push(file.getUpdateFields());
        }
        requests.push(multi(temp));
        temp = [];
        console.info("Requesting deletion of notes..");
        for (let file of this.ownFiles) {
            temp.push(file.getDeleteNotes());
        }
        requests.push(multi(temp));
        temp = [];
        console.info("Requesting addition of media...");
        for (let file of this.ownFiles) {
            const mediaLinks = difference(file.formatter.detectedMedia, this.added_media_set);
            for (let mediaLink of mediaLinks) {
                console.log("Adding media file: ", mediaLink);
                const dataFile = this.app.metadataCache.getFirstLinkpathDest(mediaLink, file.path);
                if (!(dataFile)) {
                    console.warn("Couldn't locate media file ", mediaLink);
                }
                else {
                    // Located successfully, so treat as if we've added the media
                    this.added_media_set.add(mediaLink);
                    const realPath = this.app.vault.adapter.getFullPath(dataFile.path);
                    temp.push(storeMediaFileByPath(path$1.basename(mediaLink), realPath));
                }
            }
        }
        requests.push(multi(temp));
        temp = [];
        this.requests_1_result = (await invoke('multi', { actions: requests })).slice(1);
        await this.parse_requests_1();
    }
    async parse_requests_1() {
        const response = this.requests_1_result;
        if (response[5].result.length >= 1 && response[5].result[0].error != null) {
            new obsidian.Notice("Please update AnkiConnect! The way the script has added media files has changed.");
            console.warn("Please update AnkiConnect! The way the script has added media files has changed.");
        }
        let note_ids_array_by_file;
        try {
            note_ids_array_by_file = parse(response[0]);
        }
        catch (error) {
            console.error("Error: ", error);
            note_ids_array_by_file = response[0].result;
        }
        const note_info_array_by_file = parse(response[1]);
        const tag_list = parse(response[2]);
        for (let index in note_ids_array_by_file) {
            let i = parseInt(index);
            let file = this.ownFiles[i];
            let file_response;
            try {
                file_response = parse(note_ids_array_by_file[i]);
            }
            catch (error) {
                console.error("Error: ", error);
                file_response = note_ids_array_by_file[i].result;
            }
            file.note_ids = [];
            for (let index in file_response) {
                let i = parseInt(index);
                let response = file_response[i];
                try {
                    file.note_ids.push(parse(response));
                }
                catch (error) {
                    console.warn("Failed to add note ", file.all_notes_to_add[i], " in file", file.path, " due to error ", error);
                    file.note_ids.push(response.result);
                }
            }
        }
        for (let index in note_info_array_by_file) {
            let i = parseInt(index);
            let file = this.ownFiles[i];
            const file_response = parse(note_info_array_by_file[i]);
            let temp = [];
            for (let note_response of file_response) {
                temp.push(...note_response.cards);
            }
            file.card_ids = temp;
        }
        for (let index in this.ownFiles) {
            let i = parseInt(index);
            let ownFile = this.ownFiles[i];
            let obFile = this.files[i];
            ownFile.tags = tag_list;
            ownFile.writeIDs();
            ownFile.removeEmpties();
            if (ownFile.file !== ownFile.original_file) {
                await this.app.vault.modify(obFile, ownFile.file);
            }
        }
        await this.requests_2();
    }
    getHashes() {
        let result = {};
        for (let file of this.ownFiles) {
            result[file.path] = file.getHash();
        }
        return result;
    }
    async requests_2() {
        let requests = [];
        let temp = [];
        console.info("Requesting cards to be moved to target deck...");
        for (let file of this.ownFiles) {
            temp.push(file.getChangeDecks());
        }
        requests.push(multi(temp));
        temp = [];
        console.info("Requesting tags to be replaced...");
        for (let file of this.ownFiles) {
            let rem = file.getClearTags();
            if (rem.params.notes.length) {
                temp.push(rem);
            }
        }
        requests.push(multi(temp));
        temp = [];
        for (let file of this.ownFiles) {
            temp.push(file.getAddTags());
        }
        requests.push(multi(temp));
        temp = [];
        await invoke('multi', { actions: requests });
        console.info("All done!");
    }
}

class MyPlugin extends obsidian.Plugin {
    settings;
    note_types;
    fields_dict;
    added_media;
    file_hashes;
    async getDefaultSettings() {
        let settings = {
            CUSTOM_REGEXPS: {},
            FILE_LINK_FIELDS: {},
            CONTEXT_FIELDS: {},
            FOLDER_DECKS: {},
            FOLDER_TAGS: {},
            Syntax: {
                "Begin Note": "START",
                "End Note": "END",
                "Begin Inline Note": "STARTI",
                "End Inline Note": "ENDI",
                "Target Deck Line": "TARGET DECK",
                "File Tags Line": "FILE TAGS",
                "Delete Note Line": "DELETE",
                "Frozen Fields Line": "FROZEN"
            },
            Defaults: {
                "Scan Directory": "",
                "Tag": "Obsidian_to_Anki",
                "Deck": "Default",
                "Scheduling Interval": 0,
                "Add File Link": false,
                "Add Context": false,
                "CurlyCloze": false,
                "CurlyCloze - Highlights to Clozes": false,
                "ID Comments": true,
                "Add Obsidian Tags": false,
                "Filter Percent Comments": false,
                "Convert Spaces to HTML": false,
                "HTML Conversion Mode": "markdown",
            },
            IGNORED_FILE_GLOBS: DEFAULT_IGNORED_FILE_GLOBS,
        };
        /*Making settings from scratch, so need note types*/
        this.note_types = await invoke('modelNames');
        this.fields_dict = await this.generateFieldsDict();
        for (let note_type of this.note_types) {
            settings["CUSTOM_REGEXPS"][note_type] = "";
            const field_names = await invoke('modelFieldNames', { modelName: note_type });
            this.fields_dict[note_type] = field_names;
            settings["FILE_LINK_FIELDS"][note_type] = field_names[0];
        }
        return settings;
    }
    async generateFieldsDict() {
        let fields_dict = {};
        for (let note_type of this.note_types) {
            const field_names = await invoke('modelFieldNames', { modelName: note_type });
            fields_dict[note_type] = field_names;
        }
        return fields_dict;
    }
    async saveDefault() {
        const default_sets = await this.getDefaultSettings();
        this.saveData({
            settings: default_sets,
            "Added Media": [],
            "File Hashes": {},
            fields_dict: {}
        });
    }
    async loadSettings() {
        let current_data = await this.loadData();
        if (current_data == null || Object.keys(current_data).length != 4) {
            new obsidian.Notice("Need to connect to Anki generate default settings...");
            const default_sets = await this.getDefaultSettings();
            this.saveData({
                settings: default_sets,
                "Added Media": [],
                "File Hashes": {},
                fields_dict: {}
            });
            new obsidian.Notice("Default settings successfully generated!");
            return default_sets;
        }
        else {
            return current_data.settings;
        }
    }
    async loadAddedMedia() {
        let current_data = await this.loadData();
        if (current_data == null) {
            await this.saveDefault();
            return [];
        }
        else {
            return current_data["Added Media"];
        }
    }
    async loadFileHashes() {
        let current_data = await this.loadData();
        if (current_data == null) {
            await this.saveDefault();
            return {};
        }
        else {
            return current_data["File Hashes"];
        }
    }
    async loadFieldsDict() {
        let current_data = await this.loadData();
        if (current_data == null) {
            await this.saveDefault();
            const fields_dict = await this.generateFieldsDict();
            return fields_dict;
        }
        return current_data.fields_dict;
    }
    async saveAllData() {
        this.saveData({
            settings: this.settings,
            "Added Media": this.added_media,
            "File Hashes": this.file_hashes,
            fields_dict: this.fields_dict
        });
    }
    regenerateSettingsRegexps() {
        let regexp_section = this.settings["CUSTOM_REGEXPS"];
        // For new note types
        for (let note_type of this.note_types) {
            this.settings["CUSTOM_REGEXPS"][note_type] = regexp_section.hasOwnProperty(note_type) ? regexp_section[note_type] : "";
        }
        // Removing old note types
        for (let note_type of Object.keys(this.settings["CUSTOM_REGEXPS"])) {
            if (!this.note_types.includes(note_type)) {
                delete this.settings["CUSTOM_REGEXPS"][note_type];
            }
        }
    }
    /**
     * Recursively traverse a TFolder and return all TFiles.
     * @param tfolder - The TFolder to start the traversal from.
     * @returns An array of TFiles found within the folder and its subfolders.
     */
    getAllTFilesInFolder(tfolder) {
        const allTFiles = [];
        // Check if the provided object is a TFolder
        if (!(tfolder instanceof obsidian.TFolder)) {
            return allTFiles;
        }
        // Iterate through the contents of the folder
        tfolder.children.forEach((child) => {
            // If it's a TFile, add it to the result
            if (child instanceof obsidian.TFile) {
                allTFiles.push(child);
            }
            else if (child instanceof obsidian.TFolder) {
                // If it's a TFolder, recursively call the function on it
                const filesInSubfolder = this.getAllTFilesInFolder(child);
                allTFiles.push(...filesInSubfolder);
            }
            // Ignore other types of files or objects
        });
        return allTFiles;
    }
    async scanVault() {
        new obsidian.Notice('Scanning vault, check console for details...');
        console.info("Checking connection to Anki...");
        try {
            await invoke('modelNames');
        }
        catch (e) {
            new obsidian.Notice("Error, couldn't connect to Anki! Check console for error message.");
            return;
        }
        new obsidian.Notice("Successfully connected to Anki! This could take a few minutes - please don't close Anki until the plugin is finished");
        const data = await settingToData(this.app, this.settings, this.fields_dict);
        const scanDir = this.app.vault.getAbstractFileByPath(this.settings.Defaults["Scan Directory"]);
        let manager = null;
        if (scanDir !== null) {
            let markdownFiles = [];
            if (scanDir instanceof obsidian.TFolder) {
                console.info("Using custom scan directory: " + scanDir.path);
                markdownFiles = this.getAllTFilesInFolder(scanDir);
            }
            else {
                new obsidian.Notice("Error: incorrect path for scan directory " + this.settings.Defaults["Scan Directory"]);
                return;
            }
            manager = new FileManager(this.app, data, markdownFiles, this.file_hashes, this.added_media);
        }
        else {
            manager = new FileManager(this.app, data, this.app.vault.getMarkdownFiles(), this.file_hashes, this.added_media);
        }
        await manager.initialiseFiles();
        await manager.requests_1();
        this.added_media = Array.from(manager.added_media_set);
        const hashes = manager.getHashes();
        for (let key in hashes) {
            this.file_hashes[key] = hashes[key];
        }
        new obsidian.Notice("All done! Saving file hashes and added media now...");
        this.saveAllData();
    }
    async onload() {
        console.log('loading Obsidian_to_Anki...');
        obsidian.addIcon('anki', ANKI_ICON);
        try {
            this.settings = await this.loadSettings();
        }
        catch (e) {
            new obsidian.Notice("Couldn't connect to Anki! Check console for error message.");
            return;
        }
        this.note_types = Object.keys(this.settings["CUSTOM_REGEXPS"]);
        this.fields_dict = await this.loadFieldsDict();
        if (Object.keys(this.fields_dict).length == 0) {
            new obsidian.Notice('Need to connect to Anki to generate fields dictionary...');
            try {
                this.fields_dict = await this.generateFieldsDict();
                new obsidian.Notice("Fields dictionary successfully generated!");
            }
            catch (e) {
                new obsidian.Notice("Couldn't connect to Anki! Check console for error message.");
                return;
            }
        }
        this.added_media = await this.loadAddedMedia();
        this.file_hashes = await this.loadFileHashes();
        this.addSettingTab(new SettingsTab(this.app, this));
        this.addRibbonIcon('anki', 'Obsidian_to_Anki - Scan Vault', async () => {
            await this.scanVault();
        });
        this.addCommand({
            id: 'anki-scan-vault',
            name: 'Scan Vault',
            callback: async () => {
                await this.scanVault();
            }
        });
    }
    async onunload() {
        console.log("Saving settings for Obsidian_to_Anki...");
        this.saveAllData();
        console.log('unloading Obsidian_to_Anki...');
    }
}

module.exports = MyPlugin;
