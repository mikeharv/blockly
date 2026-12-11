/**
 * @license
 * Copyright 2026 Raspberry Pi Foundation
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * A small form shown under something being edited: a label's text, a
 * separator's gap, a category's name and colour.
 */

import * as Blockly from 'blockly';

/**
 * Shows the form, with a Done button, in core's widget div, as a field's
 * editor is. So it closes when the workspace hides its chaff, such as when
 * another category is selected or pane 3 is clicked, and when focus leaves
 * it. Closing it any way but Done changes nothing. Only one is open at a
 * time.
 * @param {!Blockly.WorkspaceSvg} workspace The editor's workspace.
 * @param {!DOMRect} box Where the thing being edited is on screen.
 * @param {function(function(string, !HTMLElement): !HTMLElement,
 *     !HTMLFormElement)} build Adds the controls, through the function it's
 *     given, which labels each one, or straight to the form.
 * @param {function()} apply Saves the controls' values, on Done.
 * @param {function()=} cancel Called on Escape.
 */
export function showEditPopover(workspace, box, build, apply, cancel) {
  const form = document.createElement('form');
  form.className = 'spikePopover';
  build((label, control) => {
    const wrapper = document.createElement('label');
    wrapper.append(label, control);
    form.append(wrapper);
    return control;
  }, form);
  const done = document.createElement('button');
  done.textContent = 'Done';
  form.append(done);
  // Hiding the widget div first gives focus back, so apply and cancel can
  // move it on.
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    Blockly.WidgetDiv.hideIfOwner(form);
    apply();
  });
  form.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    Blockly.WidgetDiv.hideIfOwner(form);
    cancel?.();
  });

  Blockly.WidgetDiv.show(form, workspace.RTL, () => {}, workspace);
  const div = Blockly.WidgetDiv.getDiv();
  div.append(form);
  // The widget div is positioned in its parent, not the window.
  const parent = div.parentElement.getBoundingClientRect();
  div.style.left = `${box.left - parent.left}px`;
  div.style.top = `${box.bottom + 4 - parent.top}px`;
  const first = form.querySelector('input, select');
  first?.focus();
  // So typing replaces the value.
  if (first instanceof HTMLInputElement) first.select();
}
