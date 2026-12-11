/**
 * @license
 * Copyright 2026 Raspberry Pi Foundation
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * The toolbox editor: palette, toolbox pane and flyout pane in one injected
 * workspace, and the toolbox definition they edit. Everything the host
 * decides comes in through the constructor's options.
 */

import * as Blockly from 'blockly';
import {categoryColour} from './chips';
import {Outcome, paneClick} from './drop_rules';
import {showEditPopover} from './edit_popover';
import {
  EditorToolbox,
  editorToolboxFor,
  registerCategoryClass,
} from './editor_toolbox';
import {FlyoutPane, FlyoutPaneMetrics} from './flyout_pane';
import {PALETTE_ITEM, PaletteFlyout} from './palette';
import {toCategories, toFlyout} from './toolbox_model';

/** The palette's empty category. Adding it asks for a name. */
const NEW_CATEGORY = {
  kind: 'category',
  name: 'New category',
  colour: '#888888',
  contents: [],
};

/** The palette's label. Adding it asks for its text. */
const NEW_LABEL = {kind: 'label', text: 'New label'};

/**
 * What the host gives the editor.
 * @typedef {{
 *   toolbox: !Object,
 *   categories: !Array<!Object>,
 *   dynamicCategories: !Array<!Object>,
 *   blocks: function(): !Array<string|!Object>,
 *   buttonCallbacks: !Array<{text: string, callbackkey: string}>,
 *   categoryStyles: !Array<string>,
 *   renderer: string,
 *   continuous: boolean,
 *   onMessage: function(string),
 * }} EditorOptions
 */

/** The toolbox editor. */
export class ToolboxEditor {
  /**
   * @param {!HTMLElement} container Where to inject the editor.
   * @param {!EditorOptions} options The host's settings: the toolbox to
   *     edit; the static and dynamic categories, blocks, button callbacks
   *     and category styles the palette offers; the renderer; whether the
   *     host uses @blockly/continuous-toolbox; and where to show messages.
   */
  constructor(container, options) {
    this.container = container;
    this.options = options;
    this.renderer = options.renderer;
    /** The host's setting: whether it uses @blockly/continuous-toolbox. */
    this.continuous = options.continuous;
    /** The toolbox definition being edited. */
    this.model = structuredClone(options.toolbox);
    /** The author's choice, from the header's Toolbox Type toggle. */
    this.categories = this.model.kind !== 'flyoutToolbox';
    /** Which model entry pane 3 shows, in category mode. */
    this.currentIndex = -1;
    /** Set while selecting a category in code, to skip saving pane 3. */
    this.suppressSave = false;
    /**
     * In flyout mode, the category toolbox to restore, and each item's
     * category. See toolbox_model.
     */
    this.stash = null;
    this.flyoutTags = [];
    /** The widest palette category, which every category is drawn at. */
    this.categoryChipWidth = 0;
    this.workspace = null;
    this.pane = null;
    this.inject();
  }

  /** @returns {string} 'flyout', 'category' or 'continuous'. */
  get mode() {
    if (!this.categories) return 'flyout';
    return this.continuous ? 'continuous' : 'category';
  }

  /**
   * @returns {{continuous: boolean, minWidth: number}} How to draw a
   *     category in the palette, or dragged from it. See drawCategory.
   */
  categoryStyle() {
    return {
      continuous: this.mode === 'continuous',
      minWidth: this.categoryChipWidth,
    };
  }

  /**
   * @returns {!Object} The toolbox definition, with pane 3's changes.
   */
  getToolbox() {
    this.commitPane();
    return structuredClone(this.model);
  }

  /**
   * Switches the toolbox between categories and a flyout, from the header's
   * toggle, and gives the new toggle focus.
   * @param {boolean} categories Whether it should have categories.
   */
  setCategories(categories) {
    this.commitPane();
    if (categories) {
      this.model = toCategories(
        this.model.contents,
        this.stash,
        this.flyoutTags,
      );
      if (this.stash) this.message('Restored the categories.');
      this.stash = null;
      this.flyoutTags = [];
    } else {
      const flyout = toFlyout(this.model);
      this.model = flyout.model;
      this.stash = flyout.stash;
      this.flyoutTags = flyout.tags;
      if (flyout.hidden.length) {
        this.message(`Hid dynamic categories: ${flyout.hidden.join(', ')}`);
      }
    }
    this.categories = categories;
    this.inject();
    this.workspace.getToolbox().header.focusToggle();
  }

  /**
   * Category and continuous toolboxes share a definition, so this only
   * changes how the editor draws it.
   * @param {boolean} continuous Whether the host uses continuous toolboxes.
   */
  setContinuous(continuous) {
    this.commitPane();
    this.continuous = continuous;
    this.inject();
  }

  /**
   * A workspace's renderer is fixed when it's injected, so this reopens the
   * editor. It clears undo.
   * @param {string} renderer The renderer's name.
   */
  setRenderer(renderer) {
    this.commitPane();
    this.renderer = renderer;
    this.inject();
  }

  /**
   * Fills the palette again, after the host's options change. The palette
   * is filled when its toolbox is, so this reopens the editor. It clears
   * undo.
   */
  refresh() {
    this.commitPane();
    this.inject();
  }

  /**
   * @param {string} message What to tell the author.
   */
  message(message) {
    this.options.onMessage(message);
  }

  /**
   * Says why an action did nothing, with core's error beep.
   * @param {string} message The reason.
   */
  reject(message) {
    this.message(message);
    this.workspace.getAudioManager().playErrorBeep();
  }

  /** Creates the editor's workspace for the current mode. */
  inject() {
    this.workspace?.dispose();
    registerCategoryClass(this.mode === 'continuous');
    this.container.classList.toggle(
      'spikeContinuous',
      this.mode === 'continuous',
    );

    // The workspace has to be created with a category toolbox so that its
    // flyout, the palette, exists. In flyout mode the toolbox is hidden.
    const ws = Blockly.inject(this.container, {
      toolbox:
        this.mode === 'flyout'
          ? {kind: 'categoryToolbox', contents: []}
          : this.model,
      plugins: {
        toolbox: editorToolboxFor(this),
        flyoutsVerticalToolbox: PaletteFlyout,
        metricsManager: FlyoutPaneMetrics,
      },
      renderer: this.renderer,
      trashcan: false,
      zoom: {controls: false, wheel: false},
      move: {
        scrollbars: {vertical: true, horizontal: false},
        drag: false,
        wheel: true,
      },
    });
    this.workspace = ws;
    this.pane = new FlyoutPane(ws, {
      onEdit: (item) => this.editSurfaceItem(item),
      onReject: (message) => this.reject(message),
    });

    this.currentIndex = -1;
    if (this.mode === 'flyout') {
      ws.getToolbox().setVisible(false);
      this.loadPane();
    } else {
      const first = ws
        .getToolbox()
        .getToolboxItems()
        .findIndex((item) => item.isSelectable());
      this.renderToolbox(first);
    }
  }

  /**
   * Fills the palette. In a category toolbox, it's filled twice, so every
   * category is drawn as wide as the widest, as toolbox rows are.
   * @param {!Blockly.IFlyout} flyout The palette.
   */
  fillPalette(flyout) {
    this.categoryChipWidth = 0;
    flyout.show(this.paletteContents());
    if (this.mode === 'flyout') return;
    const widths = flyout
      .getContents()
      .filter((item) => item.getElement().item?.kind === 'category')
      .map((item) => item.getElement().chipWidth);
    this.categoryChipWidth = Math.max(0, ...widths);
    flyout.show(this.paletteContents());
  }

  /** @returns {!Array<!Object>} The palette's flyout contents. */
  paletteContents() {
    const {categories, dynamicCategories, buttonCallbacks, blocks} =
      this.options;
    const entry = (item) => ({kind: PALETTE_ITEM, item});
    // Small and faded, so they don't look like the Label entry, which is
    // drawn as a real label.
    const heading = (text) => ({
      'kind': 'label',
      'text': text.toUpperCase(),
      'web-class': 'spikePaletteHeading',
    });
    return [
      // A flyout toolbox has no categories to add them to.
      ...(this.mode === 'flyout'
        ? []
        : [
            heading('Add categories'),
            entry(NEW_CATEGORY),
            ...categories.map(entry),
            ...dynamicCategories.map(entry),
          ]),
      heading('Buttons, labels and separators'),
      ...buttonCallbacks.map((button) => entry({kind: 'button', ...button})),
      entry(NEW_LABEL),
      entry({kind: 'sep', gap: 48}),
      heading('Blocks'),
      ...paletteBlocks(blocks()),
    ];
  }

  /**
   * Creates the item a palette entry drags as.
   * @param {!Object} info The toolbox JSON the entry creates.
   * @returns {!Object} A SurfaceItem on pane 3.
   */
  createDragItem(info) {
    return this.pane.addSurfaceItem(structuredClone(info), {
      categoryStyle: this.categoryStyle(),
      fromPalette: true,
      editOnDrop: info === NEW_CATEGORY || info === NEW_LABEL,
    });
  }

  /**
   * Adds a clicked palette entry: a category or dynamic category at the end
   * of the toolbox, anything else at the end of the open flyout.
   * @param {!Object} info The toolbox JSON the entry adds.
   */
  insertFromPalette(info) {
    // The palette only offers categories when the toolbox has them.
    if (info.kind.toLowerCase() === 'category') {
      this.insertInToolbox(info, this.model.contents.length);
      return;
    }
    const section =
      this.mode === 'continuous' ? this.selectedSection() : undefined;
    const {outcome, message} = paneClick(
      this.pane.hasSection(),
      this.pane.isSectionReadOnly(section),
    );
    if (outcome !== Outcome.INSERT) {
      this.reject(message);
      return;
    }
    const item = this.pane.loadItem(structuredClone(info), false);
    this.pane.appendToSection(item, section);
    if (info === NEW_LABEL) this.pane.editSoon(item);
  }

  /**
   * Adds a copy of a palette block, clicked rather than dragged.
   * @param {!Blockly.BlockSvg} block The palette block.
   */
  insertBlockFromPalette(block) {
    this.insertFromPalette({
      kind: 'block',
      ...Blockly.serialization.blocks.save(block, {saveIds: false}),
    });
  }

  /**
   * Inserts a category or separator dropped on pane 2. Anything else
   * dropped there is deleted instead (toolboxDrop).
   * @param {!Object} element The dropped SurfaceItem.
   * @param {number} index The model index to insert it at.
   */
  dropOnToolbox(element, index) {
    // It's in the toolbox now, not pane 3. Core ends its drag afterwards,
    // which a disposed SurfaceItem allows for.
    element.dispose();
    // A separator between categories has no gap.
    const info = element.kind === 'sep' ? {kind: 'sep'} : element.info;
    this.insertInToolbox(info, index, element.editOnDrop);
  }

  /**
   * Inserts a category or separator in pane 2. A category is selected, and
   * the new, empty one asks for a name.
   * @param {!Object} info Its toolbox JSON.
   * @param {number} index The model index to insert it at.
   * @param {boolean=} isNew Whether it's the palette's new category, when
   *     info is a copy of it.
   */
  insertInToolbox(info, index, isNew = info === NEW_CATEGORY) {
    this.commitPane();
    const entry = structuredClone(info);
    this.model.contents.splice(index, 0, entry);
    let selected = this.currentIndex;
    if (selected >= index) selected++;
    if (entry.kind === 'category') selected = index;
    this.renderToolbox(selected);
    this.message(`Added ${entry.kind === 'sep' ? 'a separator' : entry.name}.`);
    if (isNew) {
      // After the drag or click that added it has finished, so the end of
      // the gesture doesn't take focus from the name field.
      setTimeout(() => this.editCategory(index));
    }
  }

  /**
   * @returns {number} The pane 3 section of the category selected in pane 2,
   *     in continuous mode, or the first if none is.
   */
  selectedSection() {
    if (this.model.contents[this.currentIndex]?.kind !== 'category') return 0;
    return this.sectionAt(this.currentIndex);
  }

  /**
   * @param {number} index A model index.
   * @returns {number} The pane 3 section, in continuous mode, of the
   *     category there: how many categories come before it.
   */
  sectionAt(index) {
    return this.model.contents
      .slice(0, index)
      .filter((entry) => entry.kind === 'category').length;
  }

  /**
   * Edits a label's or button's text, a button's callback, or a separator's
   * gap, in a small popover over the item.
   * @param {!Object} item The SurfaceItem.
   */
  editSurfaceItem(item) {
    let text;
    let callback;
    let gap;
    showEditPopover(
      this.workspace,
      item.getSvgRoot().getBoundingClientRect(),
      (field) => {
        if (item.kind === 'sep') {
          gap = field('Size ', document.createElement('input'));
          gap.type = 'number';
          gap.min = '0';
          gap.value = String(item.getGap());
          return;
        }
        text = field('Text ', document.createElement('input'));
        text.value = item.info.text;
        if (item.kind === 'button') {
          callback = field('Callback ', document.createElement('select'));
          for (const button of this.options.buttonCallbacks) {
            callback.add(new Option(button.callbackkey, button.callbackkey));
          }
          callback.value = item.info.callbackkey;
        }
      },
      () => {
        const info = {...item.info};
        if (gap) info.gap = Math.max(0, parseInt(gap.value) || 0);
        if (text) info.text = text.value;
        if (callback) info.callbackkey = callback.value;
        item.setInfo(info);
        this.pane.layout();
        Blockly.getFocusManager().focusNode(item);
      },
    );
  }

  /**
   * Edits a category's name and colour, in the same popover as a label's
   * text. The colour is one of the host's category styles. An empty name
   * keeps the old one.
   * @param {number} index The category's model index.
   */
  editCategory(index) {
    const row = this.workspace.getToolbox().getToolboxItems()[index];
    const entry = this.model.contents[index];
    if (!row || entry?.kind !== 'category') return;
    this.commitPane();
    let name;
    let style = entry.categorystyle;
    showEditPopover(
      this.workspace,
      row.getDiv().getBoundingClientRect(),
      (field, form) => {
        name = field('Name ', document.createElement('input'));
        name.value = entry.name;
        form.append(this.createSwatches(style, (chosen) => (style = chosen)));
      },
      () => {
        if (name.value) entry.name = name.value;
        else this.reject('A category needs a name.');
        if (style !== entry.categorystyle) {
          entry.categorystyle = style;
          delete entry.colour;
        }
        this.renderToolbox(this.currentIndex);
        this.focusToolboxItem(index);
      },
      () => this.focusToolboxItem(index),
    );
  }

  /**
   * @param {string|undefined} selected The chosen category style.
   * @param {function(string)} onChoose Called with the style picked.
   * @returns {!HTMLElement} A radio group of the host's category styles.
   */
  createSwatches(selected, onChoose) {
    const swatches = document.createElement('div');
    swatches.className = 'spikeSwatches';
    swatches.setAttribute('role', 'radiogroup');
    swatches.setAttribute('aria-label', 'Colour');
    for (const option of this.options.categoryStyles) {
      const swatch = document.createElement('button');
      swatch.type = 'button';
      swatch.className = 'spikeSwatch';
      swatch.title = option.replace(/_category$/, '').replace(/_/g, ' ');
      swatch.setAttribute('role', 'radio');
      swatch.setAttribute('aria-label', swatch.title);
      swatch.setAttribute('aria-checked', String(option === selected));
      swatch.style.background = categoryColour(
        {categorystyle: option},
        this.workspace,
      );
      swatch.addEventListener('click', () => {
        onChoose(option);
        for (const other of swatches.children) {
          other.setAttribute('aria-checked', String(other === swatch));
        }
      });
      swatches.append(swatch);
    }
    return swatches;
  }

  /**
   * Focuses a row in pane 2.
   * @param {number} index Its model index.
   */
  focusToolboxItem(index) {
    const item = this.workspace.getToolbox().getToolboxItems()[index];
    if (item) Blockly.getFocusManager().focusNode(item);
  }

  /**
   * Deletes a category or separator from pane 2.
   * @param {number} index Its model index.
   */
  deleteToolboxItem(index) {
    this.commitPane();
    const contents = this.model.contents;
    contents.splice(index, 1);
    let selected = this.currentIndex;
    if (selected === index) selected = Math.min(index, contents.length - 1);
    else if (selected > index) selected--;
    this.renderToolbox(selected);
  }

  /**
   * Moves a toolbox entry, keeping the same category selected.
   * @param {number} from Its model index.
   * @param {number} before The index it should go before, counting itself.
   */
  moveToolboxItem(from, before) {
    const to = before > from ? before - 1 : before;
    if (to === from) return;
    this.commitPane();
    const contents = this.model.contents;
    const selected = contents[this.currentIndex];
    const [entry] = contents.splice(from, 1);
    contents.splice(to, 0, entry);
    this.renderToolbox(contents.indexOf(selected));
  }

  /** Saves pane 3 back into the model. */
  commitPane() {
    if (!this.pane || this.suppressSave) return;
    const {sections, tags} = this.pane.save();
    if (this.mode === 'flyout') {
      this.model.contents = sections[0];
      this.flyoutTags = tags[0];
    } else if (this.mode === 'continuous') {
      const categories = this.model.contents.filter(
        (item) => item.kind === 'category',
      );
      categories.forEach((category, i) => {
        if (!category.custom) category.contents = sections[i] ?? [];
      });
    } else {
      const category = this.model.contents[this.currentIndex];
      if (category?.kind === 'category' && !category.custom) {
        category.contents = sections[0];
      }
    }
  }

  /**
   * Shows a category in pane 3, or scrolls to it in continuous mode.
   * @param {?Blockly.IToolboxItem} item The selected toolbox item.
   */
  onCategorySelected(item) {
    const index = this.workspace.getToolbox().getToolboxItems().indexOf(item);
    if (this.mode === 'continuous') {
      this.pane.scrollToSection(this.sectionAt(index));
      this.currentIndex = index;
      return;
    }
    this.commitPane();
    this.currentIndex = index;
    this.loadPane();
  }

  /** Loads pane 3 from the model. */
  loadPane() {
    if (this.mode === 'flyout') {
      this.pane.load([{contents: this.model.contents, tags: this.flyoutTags}]);
    } else if (this.mode === 'continuous') {
      this.pane.load(
        this.model.contents
          .filter((entry) => entry.kind === 'category')
          .map((category) => this.sectionFor(category, category.name)),
      );
    } else {
      const category = this.model.contents[this.currentIndex];
      this.pane.load(
        category?.kind === 'category' ? [this.sectionFor(category)] : [],
      );
    }
  }

  /**
   * @param {!Object} category A category's JSON.
   * @param {string=} heading The section's heading, in continuous mode.
   * @returns {!Object} Its pane 3 section. A dynamic category's contents
   *     come from its callback, read-only, as the student would see them.
   */
  sectionFor(category, heading) {
    if (!category.custom) {
      return {heading, contents: category.contents ?? []};
    }
    const callback = this.workspace.getToolboxCategoryCallback(category.custom);
    const contents = callback ? callback(this.workspace) : [];
    return {
      heading,
      readOnly: true,
      contents: Blockly.utils.toolbox.convertFlyoutDefToJsonArray(contents),
    };
  }

  /**
   * Redraws pane 2 from the model and selects an entry without saving pane 3
   * over it. Redraws through IToolbox.render, which is public; only Toolbox's
   * own implementation is marked @internal.
   * @param {number} selected The model index to select.
   */
  renderToolbox(selected) {
    /** @type {!Blockly.IToolbox} */
    const toolbox = this.workspace.getToolbox();
    toolbox.render(this.model);
    this.suppressSave = true;
    try {
      const item = toolbox.getToolboxItems()[selected];
      if (item?.isSelectable()) {
        toolbox.setSelectedItem(item);
      } else {
        this.currentIndex = selected;
        this.loadPane();
      }
      if (this.mode === 'continuous') this.loadPane();
    } finally {
      this.suppressSave = false;
    }
    this.workspace.resize();
  }
}

/**
 * Turns the host's supported blocks into palette entries, one per type. A
 * full state is preferred over a plain name, since it carries the block's
 * default fields and shadows. Otherwise the first entry for a type wins, in
 * the host's order.
 * @param {!Array<string|!Object>} blocks The host's list.
 * @returns {!Array<!Object>} Flyout block JSON.
 */
function paletteBlocks(blocks) {
  const byType = new Map();
  for (const entry of blocks) {
    const state = typeof entry === 'string' ? {type: entry} : entry;
    const existing = byType.get(state.type);
    if (
      !existing ||
      (typeof existing === 'string' && typeof entry !== 'string')
    ) {
      byType.set(state.type, entry);
    }
  }
  return [...byType.values()].map((entry) =>
    typeof entry === 'string'
      ? {kind: 'block', type: entry}
      : {kind: 'block', ...entry},
  );
}

/**
 * Hides the movable and deletable items in the editor's own workspace, as
 * they are in flyouts, and every lesson item on palette blocks and on a
 * dynamic category's read-only contents. Call once, after the lesson
 * authoring plugin registers its items. A real version needs an option in
 * the plugin rather than wrapping its preconditions.
 */
export function hideLockItemsInEditor() {
  const lockItems = [
    'lessonBlockMovable',
    'lessonBlockDeletable',
    'lessonAllBlocksMovable',
    'lessonAllBlocksDeletable',
  ];
  const allItems = [
    ...lockItems,
    'lessonBlockEditable',
    'lessonAllBlocksEditable',
    'lessonMakeShadow',
    'lessonMakeShadowsReal',
    'lessonRemoveShadows',
  ];
  for (const id of allItems) {
    const item = Blockly.ContextMenuRegistry.registry.getItem(id);
    const precondition = item.preconditionFn;
    item.preconditionFn = (scope, e) => {
      const workspace = scope.block?.workspace ?? scope.workspace;
      if (scope.block?.isInFlyout || scope.block?.readOnly) return 'hidden';
      const inEditor = workspace?.getToolbox?.() instanceof EditorToolbox;
      if (inEditor && lockItems.includes(id)) return 'hidden';
      return precondition(scope, e);
    };
  }
}
