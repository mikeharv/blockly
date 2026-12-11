/**
 * @license
 * Copyright 2026 Raspberry Pi Foundation
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * What the editor's panes can hold, in one place. Each rule says what
 * happens to an item dropped or clicked into a pane, and why when it doesn't
 * go in. The panes show the outcome while dragging: core's delete look only
 * for DELETE, and a marker back in the item's old place for REFUSE.
 */

/** What happens to a dropped or clicked item. */
export const Outcome = {
  /** It goes in. */
  INSERT: 'insert',
  /** It goes back where it came from, or a click adds nothing. */
  REFUSE: 'refuse',
  /** It's thrown away. */
  DELETE: 'delete',
};

const READ_ONLY = 'Dynamic categories fill themselves when the lesson runs.';

/**
 * Pane 2 holds categories and separators from the palette. Anything else
 * dropped there is deleted, as dropping on core's toolbox deletes.
 * @param {!Object} element The dropped element.
 * @returns {string} The Outcome.
 */
export function toolboxDrop(element) {
  const holds =
    element.fromPalette &&
    (element.kind === 'category' || element.kind === 'sep');
  return holds ? Outcome.INSERT : Outcome.DELETE;
}

/**
 * A toolbox row dragged by the author moves within pane 2, and is deleted
 * on the palette, as dropping anything on a flyout deletes it. Anywhere
 * else it goes back.
 * @param {boolean} overToolbox Whether it's over pane 2.
 * @param {boolean} overPalette Whether it's over the palette.
 * @returns {{outcome: string, message: (string|undefined)}} What happens,
 *     and why when it doesn't go in.
 */
export function toolboxRowDrop(overToolbox, overPalette) {
  if (overToolbox) return {outcome: Outcome.INSERT};
  if (overPalette) return {outcome: Outcome.DELETE};
  return {
    outcome: Outcome.REFUSE,
    message:
      'Drop it on the toolbox to move it, or on the palette to delete it.',
  };
}

/**
 * Pane 3 holds anything but categories, except in a dynamic category's
 * contents, which can't change.
 * @param {string} kind The item's kind, or undefined for a block.
 * @param {boolean} isNew Whether the drag created it from the palette, so
 *     it has nowhere to go back to.
 * @param {boolean} readOnly Whether it's over a dynamic category's contents.
 * @returns {{outcome: string, message: (string|undefined)}} What happens,
 *     and why when it doesn't go in.
 */
export function paneDrop(kind, isNew, readOnly) {
  if (kind === 'category') {
    return {outcome: Outcome.DELETE, message: 'Categories go in the toolbox.'};
  }
  if (readOnly) {
    return {
      outcome: isNew ? Outcome.DELETE : Outcome.REFUSE,
      message: READ_ONLY,
    };
  }
  return {outcome: Outcome.INSERT};
}

/**
 * A clicked palette entry that isn't a category goes at the end of pane 3's
 * open section.
 * @param {boolean} hasSection Whether pane 3 shows anything to add to.
 * @param {boolean} readOnly Whether that's a dynamic category's contents.
 * @returns {{outcome: string, message: (string|undefined)}} What happens,
 *     and why when it doesn't go in.
 */
export function paneClick(hasSection, readOnly) {
  if (!hasSection) {
    return {
      outcome: Outcome.REFUSE,
      message: 'Select a category to add it to.',
    };
  }
  if (readOnly) return {outcome: Outcome.REFUSE, message: READ_ONLY};
  return {outcome: Outcome.INSERT};
}
