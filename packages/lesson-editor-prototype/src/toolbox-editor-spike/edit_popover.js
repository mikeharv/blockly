/**
 * @license
 * Copyright 2026 Raspberry Pi Foundation
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * A small form shown under something being edited: a label's text, a
 * separator's gap, a category's name and colour.
 */

/**
 * Shows the form, with a Done button. Escape closes it without changing
 * anything. Only one is open at a time.
 * @param {!DOMRect} box Where the thing being edited is on screen.
 * @param {function(function(string, !HTMLElement): !HTMLElement,
 *     !HTMLFormElement)} build Adds the controls, through the function it's
 *     given, which labels each one, or straight to the form.
 * @param {function()} apply Saves the controls' values, on Done.
 * @param {function()=} cancel Called on Escape.
 */
export function showEditPopover(box, build, apply, cancel) {
  document.querySelector('.spikePopover')?.remove();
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
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    form.remove();
    apply();
  });
  form.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    form.remove();
    cancel?.();
  });
  form.style.left = `${box.left}px`;
  form.style.top = `${box.bottom + 4}px`;
  document.body.append(form);
  const first = form.querySelector('input, select');
  first?.focus();
  // So typing replaces the value.
  if (first instanceof HTMLInputElement) first.select();
}
