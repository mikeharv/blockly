/**
 * @license
 * Copyright 2026 Raspberry Pi Foundation
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * A throwaway spike of the three-pane toolbox editor: palette, toolbox pane
 * and flyout pane. See the A3 design in the plan. This file is the host: the
 * prototype page's controls, and what it tells the editor (editor.js).
 */

import * as Blockly from 'blockly';
import {installAllBlocks as installColourBlocks} from '@blockly/field-colour';
import {javascriptGenerator} from 'blockly/javascript';
import {toolboxTestBlocks} from '@blockly/block-test';
import {registerLessonAuthoringContextMenuOptions} from '@blockly/plugin-lesson-authoring';
import {blocks} from '../blocks/p5';
import {toolbox as sourceToolbox} from '../toolbox';
import {ToolboxEditor, hideLockItemsInEditor} from './editor';
import '../index.css';
import './spike.css';

window.Blockly = Blockly;
installColourBlocks({javascript: javascriptGenerator});
Blockly.common.defineBlocks(blocks);

registerLessonAuthoringContextMenuOptions();
hideLockItemsInEditor();

const editorDiv = document.getElementById('editorDiv');
const continuousInput = document.getElementById('continuousInput');
const rendererSelect = document.getElementById('rendererSelect');
const testBlocksInput = document.getElementById('testBlocksInput');
const statusText = document.getElementById('status');

/** The host's static categories, which the palette offers in full. */
const sourceCategories = sourceToolbox.contents.filter(
  (item) => item.kind === 'category' && !item.custom,
);

/** The host's dynamic categories. */
const dynamicCategories = sourceToolbox.contents.filter((item) => item.custom);

/**
 * Lists the blocks in toolbox contents, at any depth, as supported-block
 * entries: a plain name where the entry is just a type, and the state
 * otherwise. Blocks written as XML are converted to states.
 * @param {!Array<!Object>} contents Toolbox contents.
 * @returns {!Array<string|!Object>} The entries.
 */
function blocksIn(contents) {
  return contents.flatMap((item) => {
    const kind = item.kind.toLowerCase();
    if (kind === 'category') {
      return Array.isArray(item.contents) ? blocksIn(item.contents) : [];
    }
    if (kind !== 'block') return [];
    if (item.blockxml) return [xmlToState(item.blockxml)];
    const {kind: _kind, ...state} = item;
    return [Object.keys(state).length === 1 ? state.type : state];
  });
}

/**
 * @param {string|!Node} xml A block in XML.
 * @returns {!Object} Its JSON state.
 */
function xmlToState(xml) {
  const workspace = new Blockly.Workspace();
  try {
    const dom =
      typeof xml === 'string' ? Blockly.utils.xml.textToDom(xml) : xml;
    const block = Blockly.Xml.domToBlock(dom, workspace);
    return Blockly.serialization.blocks.save(block, {saveIds: false});
  } finally {
    workspace.dispose();
  }
}

/**
 * The blocks the host supports. Each entry is either a block type name, or a
 * full block state for a block that should come with default field values or
 * shadows. Any Blockly app can give this. The spike takes it from the
 * prototype's toolbox, plus core's test blocks from @blockly/block-test when
 * "Test blocks" is ticked.
 * @returns {!Array<string|!Object>} The host's list.
 */
function supportedBlocks() {
  return [
    ...blocksIn(sourceCategories),
    ...(testBlocksInput.checked ? blocksIn(toolboxTestBlocks.contents) : []),
  ];
}

/** The button callbacks the host supports. */
const buttonCallbacks = [
  {text: 'Create variable...', callbackkey: 'CREATE_VARIABLE'},
];

/** A smaller starting toolbox than the host's, so editing is easy to see. */
const initialToolbox = {
  kind: 'categoryToolbox',
  contents: [
    sourceCategories.find((c) => c.name === 'Logic'),
    sourceCategories.find((c) => c.name === 'p5'),
    {kind: 'sep'},
    dynamicCategories[0],
  ],
};

const editor = new ToolboxEditor(editorDiv, {
  toolbox: initialToolbox,
  categories: sourceCategories,
  dynamicCategories,
  blocks: supportedBlocks,
  buttonCallbacks,
  // The category styles the host allows authors to choose from: every one
  // in the theme.
  categoryStyles: Object.keys(Blockly.Themes.Classic.categoryStyles),
  renderer: rendererSelect.value,
  continuous: continuousInput.checked,
  onMessage: (message) => (statusText.textContent = message),
});

continuousInput.addEventListener('change', () =>
  editor.setContinuous(continuousInput.checked),
);
rendererSelect.addEventListener('change', () =>
  editor.setRenderer(rendererSelect.value),
);
testBlocksInput.addEventListener('change', () => editor.refresh());

document.getElementById('logButton').addEventListener('click', () => {
  console.log(JSON.stringify(editor.getToolbox(), null, 2));
  statusText.textContent = 'Logged the toolbox JSON to the console.';
});

window.spikeEditor = editor;
