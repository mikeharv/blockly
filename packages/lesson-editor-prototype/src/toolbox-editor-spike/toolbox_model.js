/**
 * @license
 * Copyright 2026 Raspberry Pi Foundation
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Converts a toolbox definition between a category toolbox and a flyout
 * toolbox, so the author can switch and back without losing categories.
 */

/**
 * @param {!Object} entry A toolbox entry.
 * @returns {boolean} Whether it's a category the author fills, not a
 *     dynamic one.
 */
function isStaticCategory(entry) {
  return entry?.kind === 'category' && !entry.custom;
}

/**
 * Merges the static categories' contents, in order. Dynamic categories are
 * dropped. The category toolbox is kept, and each item tagged with the
 * category it came from, so toCategories can restore them. Neither is
 * exported.
 * @param {!Object} model A category toolbox.
 * @returns {{model: !Object, stash: !Object, tags: !Array<number>,
 *     hidden: !Array<string>}} The flyout toolbox, the category toolbox to
 *     restore, each item's category, and the dynamic categories left out.
 */
export function toFlyout(model) {
  const contents = [];
  const tags = [];
  model.contents.forEach((entry, index) => {
    if (!isStaticCategory(entry)) return;
    for (const item of entry.contents ?? []) {
      contents.push(item);
      tags.push(index);
    }
  });
  return {
    model: {kind: 'flyoutToolbox', contents},
    stash: structuredClone(model),
    tags,
    hidden: model.contents.filter((e) => e.custom).map((e) => e.name),
  };
}

/**
 * Puts a flyout's items back into the categories they came from. An item
 * added while it was a flyout goes in the same category as the item before
 * it, or the first category. With no static category left, or nothing to
 * restore, they go in a new one.
 * @param {!Array<!Object>} contents The flyout's items.
 * @param {?Object} stash The category toolbox from toFlyout, if any.
 * @param {!Array<number|undefined>} tags Each item's original category.
 * @returns {!Object} The category toolbox.
 */
export function toCategories(contents, stash, tags) {
  if (!stash) {
    return {kind: 'categoryToolbox', contents: [newBlocksCategory(contents)]};
  }
  const model = structuredClone(stash);
  for (const entry of model.contents) {
    if (isStaticCategory(entry)) entry.contents = [];
  }
  let previous = model.contents.findIndex(isStaticCategory);
  if (previous === -1 && contents.length) {
    previous = model.contents.push(newBlocksCategory([])) - 1;
  }
  contents.forEach((item, i) => {
    const tag = isStaticCategory(model.contents[tags[i]]) ? tags[i] : previous;
    model.contents[tag].contents.push(item);
    previous = tag;
  });
  return model;
}

/**
 * @param {!Array<!Object>} contents Flyout item JSON.
 * @returns {!Object} A category for flyout contents that have no other.
 */
function newBlocksCategory(contents) {
  return {kind: 'category', name: 'Blocks', colour: '#888888', contents};
}
